import { createClient } from "npm:@supabase/supabase-js@2.119.2";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,x-client-info,apikey,content-type","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:cors});
function admin(){
 const url=Deno.env.get("SUPABASE_URL");
 let key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
 if(!key){try{const keys=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}");key=keys.default||Object.values(keys)[0]||"";}catch{}}
 if(!url||!key)throw new Error("Server configuration is incomplete");
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}
function newToken(){const b=crypto.getRandomValues(new Uint8Array(32));return btoa(String.fromCharCode(...b)).replaceAll("+","-").replaceAll("/","_").replaceAll("=","");}
async function hash(s:string){const d=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s));return [...new Uint8Array(d)].map(x=>x.toString(16).padStart(2,"0")).join("");}
async function sessionFor(db:any,token:string){
 if(!token||token.length<32||token.length>128)return null;
 const {data,error}=await db.from("guest_sessions").select("id,restaurant_id,table_id,language,expires_at,is_active,dining_tables(table_number),restaurants(name,default_language,is_active)").eq("session_token_hash",await hash(token)).eq("is_active",true).gt("expires_at",new Date().toISOString()).single();
 return error||!data||!data.restaurants?.is_active?null:data;
}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 try{
  const raw=await req.text();if(raw.length>32000)return reply({error:"Request too large"},413);
  const body=JSON.parse(raw||"{}"),db=admin();
  if(body.action==="start"){
   const qr=String(body.qr_token||"");
   if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(qr))return reply({error:"Invalid table QR code"},400);
   const {data:table,error}=await db.from("dining_tables").select("id,restaurant_id,table_number,is_active,restaurants(name,default_language,is_active)").eq("qr_token",qr).single();
   if(error||!table||!table.is_active||!table.restaurants?.is_active)return reply({error:"This table is not available"},404);
   const since=new Date(Date.now()-10*60*1000).toISOString();
   const {count:recent,error:rateError}=await db.from("guest_sessions").select("id",{count:"exact",head:true}).eq("table_id",table.id).gte("created_at",since);
   if(rateError)throw rateError;
   if((recent||0)>=25)return reply({error:"Too many scans at this table. Please try again shortly."},429);
   const token=newToken(),language=["fr","en","ar"].includes(body.language)?body.language:(table.restaurants.default_language||"fr");
   const {data:s,error:e}=await db.from("guest_sessions").insert({restaurant_id:table.restaurant_id,table_id:table.id,session_token_hash:await hash(token),language,expires_at:new Date(Date.now()+12*60*60*1000).toISOString()}).select("id,expires_at").single();
   if(e)throw e;
   const {error:attachError}=await db.from("orders").update({guest_session_id:s.id}).eq("restaurant_id",table.restaurant_id).eq("table_id",table.id).is("guest_session_id",null).in("status",["new","preparing","partially_ready","ready"]).gte("created_at",new Date(Date.now()-12*60*60*1000).toISOString());
   if(attachError)throw attachError;

   // Backfill ready notifications when a guest first scans after the kitchen finished the ticket.
   const {data:readyOrders,error:readyError}=await db.from("orders")
    .select("id,status,order_items(id,item_name_fr,item_name_en,item_name_ar,status)")
    .eq("restaurant_id",table.restaurant_id).eq("table_id",table.id).eq("guest_session_id",s.id)
    .in("status",["partially_ready","ready"]);
   if(readyError)throw readyError;
   const backfill:any[]=[];
   for(const order of readyOrders||[]){
    for(const item of order.order_items||[]){
     if(item.status==="ready")backfill.push({
      restaurant_id:table.restaurant_id,order_id:order.id,order_item_id:item.id,guest_session_id:s.id,
      notification_type:"item_ready",title_fr:"Article prêt",title_en:"Item ready",title_ar:"الطبق جاهز",
      body_fr:"Votre article « "+item.item_name_fr+" » est prêt.",
      body_en:"Your item “"+item.item_name_en+"” is ready.",
      body_ar:"الطبق « "+item.item_name_ar+" » جاهز.",delivery_status:"pending"
     });
    }
    if(order.status==="ready")backfill.push({
     restaurant_id:table.restaurant_id,order_id:order.id,guest_session_id:s.id,
     notification_type:"order_ready",title_fr:"Commande prête",title_en:"Order ready",title_ar:"الطلب جاهز",
     body_fr:"Votre commande est entièrement prête à être récupérée.",
     body_en:"Your full order is ready for collection.",
     body_ar:"طلبك جاهز بالكامل للاستلام.",delivery_status:"pending"
    });
   }
   if(backfill.length){const {error:backfillError}=await db.from("notifications").insert(backfill);if(backfillError)throw backfillError;}
   return reply({token,session_id:s.id,expires_at:s.expires_at,restaurant:table.restaurants.name,table_number:table.table_number,language});
  }
  const guest=await sessionFor(db,String(body.token||""));
  if(!guest)return reply({error:"Your table session expired. Scan the QR code again."},401);
  if(body.action==="push_config"){
   let {data:config,error:configError}=await db.rpc("smart_table_get_push_config");
   if(configError)throw configError;
   if(!config?.vapid_public_key||!config?.vapid_private_key||!config?.webhook_secret){
    const pair=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]);
    const pub=await crypto.subtle.exportKey("jwk",pair.publicKey);
    const priv=await crypto.subtle.exportKey("jwk",pair.privateKey);
    if(!pub.x||!pub.y||!priv.d)throw new Error("Could not initialize push keys");
    const decode=(value:string)=>Uint8Array.from(atob(value.replaceAll("-","+").replaceAll("_","/")+"===".slice((value.length+3)%4)),c=>c.charCodeAt(0));
    const encode=(value:Uint8Array)=>btoa(String.fromCharCode(...value)).replaceAll("+","-").replaceAll("/","_").replaceAll("=","");
    const publicKey=encode(new Uint8Array([4,...decode(pub.x),...decode(pub.y)]));
    const privateKey=priv.d;
    const hookSecret=encode(crypto.getRandomValues(new Uint8Array(48)));
    const {error:saveError}=await db.rpc("smart_table_store_push_config",{p_vapid_public_key:publicKey,p_vapid_private_key:privateKey,p_webhook_secret:hookSecret});
    if(saveError){
      const {data:retryConfig,error:retryError}=await db.rpc("smart_table_get_push_config");
      if(retryError||!retryConfig?.vapid_public_key)throw saveError;
      config=retryConfig;
    }else{
      const {data:savedConfig,error:savedError}=await db.rpc("smart_table_get_push_config");
      if(savedError)throw savedError;
      config=savedConfig;
    }
   }
   return reply({public_key:config.vapid_public_key});
  }

  if(body.action==="subscribe"){
   const subscription=body.subscription||{};
   const endpoint=String(subscription.endpoint||"");
   const p256dh=String(subscription.keys?.p256dh||"");
   const auth=String(subscription.keys?.auth||"");
   let parsed:URL;
   try{parsed=new URL(endpoint)}catch{return reply({error:"Invalid push endpoint."},400)}
   if(parsed.protocol!=="https:"||endpoint.length>2048||p256dh.length<20||auth.length<12||p256dh.length>256||auth.length>256){
    return reply({error:"Invalid push subscription."},400);
   }
   const {error}=await db.from("device_subscriptions").upsert({
    guest_session_id:guest.id,endpoint,p256dh_key:p256dh,auth_key:auth,last_seen_at:new Date().toISOString()
   },{onConflict:"endpoint"});
   if(error)throw error;

   // Retry pending ready alerts now that this guest has opted in on this device.
   const [{data:pending,error:pendingError},{data:pushConfig,error:pushConfigError}]=await Promise.all([
    db.from("notifications").select("id").eq("guest_session_id",guest.id).eq("delivery_status","pending").order("created_at",{ascending:true}).limit(20),
    db.rpc("smart_table_get_push_config")
   ]);
   if(pendingError)throw pendingError;
   if(pushConfigError)throw pushConfigError;
   const baseUrl=Deno.env.get("SUPABASE_URL")||"https://shdupwsntbqgkbrwxrpu.supabase.co";
   for(const notice of pending||[]){
    await fetch(baseUrl+"/functions/v1/push-dispatch",{
     method:"POST",
     headers:{"Content-Type":"application/json","x-smart-table-hook":pushConfig.webhook_secret},
     body:JSON.stringify({notification_id:notice.id})
    });
   }
   return reply({success:true});
  }

  if(body.action==="unsubscribe"){
   const endpoint=String(body.endpoint||"");
   const {error}=await db.from("device_subscriptions").delete().eq("guest_session_id",guest.id).eq("endpoint",endpoint);
   if(error)throw error;
   return reply({success:true});
  }

  if(body.action==="menu"){
   const [c,i]=await Promise.all([db.from("menu_categories").select("id,name_fr,name_en,name_ar,sort_order").eq("restaurant_id",guest.restaurant_id).eq("is_active",true).order("sort_order"),db.from("menu_items").select("id,category_id,name_fr,name_en,name_ar,description_fr,description_en,description_ar,price,currency").eq("restaurant_id",guest.restaurant_id).eq("is_available",true).order("sort_order").order("name_fr")]);
   if(c.error)throw c.error;if(i.error)throw i.error;
   return reply({categories:c.data||[],items:i.data||[],table_number:guest.dining_tables.table_number,restaurant:guest.restaurants.name});
  }
  if(body.action==="place_order"){
   const items=Array.isArray(body.items)?body.items:[];
   if(!items.length||items.length>40)return reply({error:"Choose between 1 and 40 menu items."},400);
   const safe=items.map((x:any)=>({item_id:String(x.item_id||""),quantity:Number(x.quantity||1)}));
   if(safe.some((x:any)=>!/^[0-9a-f-]{36}$/i.test(x.item_id)||!Number.isInteger(x.quantity)||x.quantity<1||x.quantity>50))return reply({error:"Invalid item or quantity."},400);
   const {data,error}=await db.rpc("create_guest_order",{p_restaurant_id:guest.restaurant_id,p_table_id:guest.table_id,p_guest_session_id:guest.id,p_items:safe,p_notes:String(body.notes||"").slice(0,500)||null}).single();
   if(error)throw error;return reply({order_id:data.order_id,order_number:data.order_number});
  }
  if(body.action==="state"){
   const [o,n]=await Promise.all([db.from("orders").select("id,order_number,status,created_at,ready_at,order_items(id,item_name_fr,item_name_en,item_name_ar,quantity,status,ready_at)").eq("restaurant_id",guest.restaurant_id).eq("table_id",guest.table_id).gte("created_at",new Date(Date.now()-12*60*60*1000).toISOString()).order("created_at",{ascending:false}).limit(25),db.from("notifications").select("id,order_id,order_item_id,notification_type,title_fr,title_en,title_ar,body_fr,body_en,body_ar,created_at").eq("guest_session_id",guest.id).order("created_at",{ascending:false}).limit(30)]);
   if(o.error)throw o.error;if(n.error)throw n.error;
   return reply({orders:o.data||[],notifications:n.data||[],table_number:guest.dining_tables.table_number});
  }
  return reply({error:"Unknown action"},400);
 }catch(error){console.error("guest-api",error);return reply({error:"The request could not be completed. Please try again."},500);}
});