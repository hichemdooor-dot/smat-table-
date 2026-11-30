import { createClient } from "npm:@supabase/supabase-js@2.119.2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });

function getAdmin() {
  const url = Deno.env.get("SUPABASE_URL");
  let key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!key) {
    try { const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"); key = keys.default || Object.values(keys)[0] || ""; } catch { /* no fallback */ }
  }
  if (!url || !key) throw new Error("Server configuration is incomplete");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  try {
    const raw = await req.text();
    if (raw.length > 12000) return reply({ error: "Request too large" }, 413);
    const body = JSON.parse(raw || "{}");
    const admin = getAdmin();
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return reply({ error: "Authentication required" }, 401);
    const { data: authData, error: authError } = await admin.auth.getUser(token);
    if (authError || !authData.user) return reply({ error: "Invalid session" }, 401);
    const requesterId = authData.user.id;
    const { data: requester, error: profileError } = await admin.from("profiles")
      .select("user_id,restaurant_id,role,is_active")
      .eq("user_id", requesterId).single();
    if (profileError || !requester?.is_active || !["owner", "admin"].includes(requester.role)) {
      return reply({ error: "Owner or admin access required" }, 403);
    }

    if (body.action === "list") {
      const { data: profiles, error } = await admin.from("profiles")
        .select("user_id,display_name,role,preferred_language,is_active,created_at")
        .eq("restaurant_id", requester.restaurant_id).order("created_at");
      if (error) throw error;
      const { data: users, error: usersError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      if (usersError) throw usersError;
      const emails = new Map((users.users || []).map((u: any) => [u.id, u.email || ""]));
      return reply({ staff: (profiles || []).map((p: any) => ({ ...p, email: emails.get(p.user_id) || "" })) });
    }

    if (body.action === "create") {
      const email = String(body.email || "").trim().toLowerCase();
      const displayName = String(body.display_name || "").trim().slice(0, 80);
      const password = String(body.password || "");
      const role = String(body.role || "");
      const language = ["fr", "en", "ar"].includes(body.preferred_language) ? body.preferred_language : "fr";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply({ error: "Enter a valid email address." }, 400);
      if (displayName.length < 2) return reply({ error: "Enter a staff display name." }, 400);
      if (password.length < 8 || password.length > 128) return reply({ error: "Password must contain between 8 and 128 characters." }, 400);
      if (!["waiter", "kitchen", "admin"].includes(role)) return reply({ error: "Invalid staff role." }, 400);
      if (role === "admin" && requester.role !== "owner") return reply({ error: "Only the owner can create an admin account." }, 403);
      const { data: created, error: createError } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: displayName } });
      if (createError || !created.user?.id) {
        const message = String(createError?.message || "");
        if (/already|registered|exists|email_exists/i.test(message)) return reply({ error: "This email address is already registered. Use a different email." }, 409);
        console.error("staff account creation failed", createError);
        return reply({ error: "Account creation failed. Check the email address and password requirements." }, 400);
      }
      const { error: insertError } = await admin.from("profiles").insert({ user_id: created.user.id, restaurant_id: requester.restaurant_id, display_name: displayName, role, preferred_language: language, is_active: true });
      if (insertError) {
        const { error: rollbackError } = await admin.auth.admin.deleteUser(created.user.id);
        if (rollbackError) console.error("staff account rollback failed", rollbackError);
        console.error("staff profile creation failed", insertError);
        return reply({ error: "The staff profile could not be created. No account was retained." }, 500);
      }
      return reply({ success: true, staff_id: created.user.id });
    }


    if (body.action === "delete") {
      const staffId = String(body.user_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(staffId) || staffId === requesterId) return reply({ error: "Invalid staff selection." }, 400);
      const { data: target, error: targetError } = await admin.from("profiles")
        .select("*").eq("user_id", staffId).eq("restaurant_id", requester.restaurant_id).single();
      if (targetError || !target) return reply({ error: "Staff member not found." }, 404);
      if (target.role === "owner") return reply({ error: "The owner account is protected." }, 403);
      if (target.role === "admin" && requester.role !== "owner") return reply({ error: "Only the owner can delete an admin." }, 403);
      const { error: profileDeleteError } = await admin.from("profiles").delete().eq("user_id", staffId).eq("restaurant_id", requester.restaurant_id);
      if (profileDeleteError) throw profileDeleteError;
      const { error: authDeleteError } = await admin.auth.admin.deleteUser(staffId);
      if (authDeleteError) {
        const { error: restoreError } = await admin.from("profiles").insert(target);
        if (restoreError) console.error("staff profile restore failed", restoreError);
        console.error("staff auth deletion failed", authDeleteError);
        return reply({ error: "The login account could not be deleted. The staff profile was restored where possible." }, 500);
      }
      return reply({ success: true, deleted: true });
    }
    if (body.action === "update") {
      const staffId = String(body.user_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(staffId) || staffId === requesterId) return reply({ error: "Invalid staff selection." }, 400);
      const { data: target, error } = await admin.from("profiles")
        .select("user_id,role").eq("user_id", staffId).eq("restaurant_id", requester.restaurant_id).single();
      if (error || !target) return reply({ error: "Staff member not found." }, 404);
      if (target.role === "owner") return reply({ error: "The owner account is protected." }, 403);
      if (target.role === "admin" && requester.role !== "owner") return reply({ error: "Only the owner can manage another admin." }, 403);
      const changes: Record<string, unknown> = {};
      if (typeof body.is_active === "boolean") changes.is_active = body.is_active;
      if (typeof body.display_name === "string") {
        const name = body.display_name.trim().slice(0, 80);
        if (name.length < 2) return reply({ error: "Display name must contain at least two characters." }, 400);
        changes.display_name = name;
      }
      if (typeof body.preferred_language === "string") {
        if (!["fr", "en", "ar"].includes(body.preferred_language)) return reply({ error: "Invalid language." }, 400);
        changes.preferred_language = body.preferred_language;
      }
      if (typeof body.role === "string") {
        if (!["waiter", "kitchen", "admin"].includes(body.role)) return reply({ error: "Invalid role." }, 400);
        if (body.role === "admin" && requester.role !== "owner") return reply({ error: "Only the owner can assign admin access." }, 403);
        changes.role = body.role;
      }
      if (!Object.keys(changes).length) return reply({ error: "No changes requested." }, 400);
      const { error: updateError } = await admin.from("profiles").update(changes)
        .eq("user_id", staffId).eq("restaurant_id", requester.restaurant_id);
      if (updateError) throw updateError;
      return reply({ success: true });
    }

    return reply({ error: "Unknown action" }, 400);
  } catch (error) {
    console.error("staff-admin", error);
    return reply({ error: "The staff operation could not be completed." }, 500);
  }
});
