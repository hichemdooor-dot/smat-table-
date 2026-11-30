import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import webpush from "npm:web-push@3.6.7";

function adminClient() {
  const url = Deno.env.get("SUPABASE_URL");
  let key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!key) {
    try { const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"); key = keys.default || Object.values(keys)[0] || ""; } catch { /* no fallback */ }
  }
  if (!url || !key) throw new Error("Server configuration is incomplete");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
async function digest(value: string) {
  const data = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(data)].map(x => x.toString(16).padStart(2, "0")).join("");
}
function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  try {
    const raw = await req.text();
    if (raw.length > 4000) return new Response("Request too large", { status: 413 });
    const body = JSON.parse(raw || "{}");
    const notificationId = String(body.notification_id || "");
    if (!isUuid(notificationId)) return new Response("Invalid notification", { status: 400 });

    const db = adminClient();
    const { data: config, error: configError } = await db.rpc("smart_table_get_push_config");
    if (configError || !config?.webhook_secret || !config?.vapid_public_key || !config?.vapid_private_key) {
      return new Response("Push configuration unavailable", { status: 503 });
    }
    const provided = req.headers.get("x-smart-table-hook") || "";
    if (!provided || await digest(provided) !== await digest(config.webhook_secret)) {
      return new Response("Unauthorized", { status: 401 });
    }

    const { data: notification, error: notificationError } = await db.from("notifications")
      .select("id,guest_session_id,notification_type,title_fr,title_en,title_ar,body_fr,body_en,body_ar")
      .eq("id", notificationId).single();
    if (notificationError || !notification?.guest_session_id) {
      return new Response("Notification not found", { status: 404 });
    }

    const [{ data: guest, error: guestError }, { data: subscriptions, error: subscriptionError }] = await Promise.all([
      db.from("guest_sessions").select("language,dining_tables(qr_token)").eq("id", notification.guest_session_id).single(),
      db.from("device_subscriptions").select("id,endpoint,p256dh_key,auth_key").eq("guest_session_id", notification.guest_session_id),
    ]);
    if (guestError) throw guestError;
    if (subscriptionError) throw subscriptionError;
    if (!subscriptions?.length) return Response.json({ success: true, sent: 0, reason: "no_subscribers" });

    const lang = ["fr", "en", "ar"].includes(guest.language) ? guest.language : "fr";
    const title = lang === "ar" ? notification.title_ar : lang === "en" ? notification.title_en : notification.title_fr;
    const message = lang === "ar" ? notification.body_ar : lang === "en" ? notification.body_en : notification.body_fr;
    const qr = guest.dining_tables?.qr_token;
    const target = qr ? "/?table=" + qr : "/";
    const payload = JSON.stringify({
      title: title || "SMART TABLE",
      body: message || "Your order has an update.",
      tag: notification.id,
      url: target,
      notification_type: notification.notification_type,
    });

    webpush.setVapidDetails("https://github.com/hichemdooor-dot/smat-table-", config.vapid_public_key, config.vapid_private_key);
    let sent = 0;
    let failures = 0;
    const tasks = subscriptions.map(async (sub: any) => {
      try {
        await webpush.sendNotification({
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh_key, auth: sub.auth_key },
        }, payload, { TTL: 3600, urgency: "high" });
        sent++;
      } catch (error) {
        failures++;
        const status = Number((error as any)?.statusCode || 0);
        if (status === 404 || status === 410) {
          await db.from("device_subscriptions").delete().eq("id", sub.id);
        }
        console.error("push delivery failed", { status, endpointHost: (() => { try { return new URL(sub.endpoint).host; } catch { return "invalid"; } })() });
      }
    });
    await Promise.all(tasks);

    if (sent > 0) {
      await db.from("notifications").update({ delivery_status: "sent", sent_at: new Date().toISOString() }).eq("id", notification.id);
    } else if (failures > 0) {
      await db.from("notifications").update({ delivery_status: "failed" }).eq("id", notification.id);
    }
    return Response.json({ success: true, sent, failures });
  } catch (error) {
    console.error("push-dispatch error", error);
    return new Response("Push delivery failed", { status: 500 });
  }
});
