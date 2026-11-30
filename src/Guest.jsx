import { useCallback, useEffect, useRef, useState } from 'react'
import { isSupabaseConfigured, supabase } from './supabase'
import './guest.css'

const words={
 fr:{menu:'Menu',cart:'Votre commande',add:'Ajouter',empty:'Votre panier est vide.',send:'Envoyer la commande',table:'Table',loading:'Chargement…',error:'Erreur',scan:'Scannez à nouveau le QR code de votre table.',order:'Commande',new:'Nouvelle',preparing:'En préparation',partial:'Partiellement prête',ready:'Prête',collected:'Récupérée',qty:'Qté',note:'Note pour la cuisine (facultatif)',total:'Total',sent:'Commande envoyée !',enable:'Activer les notifications',alerts:'Notifications',noOrders:'Vos commandes apparaîtront ici.',allReady:'Votre commande est prête à être récupérée.',itemReady:'Article prêt',available:'Disponible',search:'Rechercher un plat…',noResults:'Aucun plat ne correspond à cette recherche.',activeOnly:'Les notifications sont disponibles tant que cette page reste ouverte.',pushEnabled:'Notifications en arrière-plan activées.',permissionDenied:'Autorisation des notifications refusée.',notifyUnsupported:'Les notifications push ne sont pas prises en charge.',notifyFailed:'Impossible d’activer les notifications push.'},
 en:{menu:'Menu',cart:'Your order',add:'Add',empty:'Your cart is empty.',send:'Place order',table:'Table',loading:'Loading…',error:'Error',scan:'Scan your table QR code again.',order:'Order',new:'New',preparing:'Preparing',partial:'Partially ready',ready:'Ready',collected:'Collected',qty:'Qty',note:'Kitchen note (optional)',total:'Total',sent:'Order placed!',enable:'Enable notifications',alerts:'Notifications',noOrders:'Your orders will appear here.',allReady:'Your order is ready for collection.',itemReady:'Item ready',available:'Available',search:'Search menu…',noResults:'No menu items match your search.',activeOnly:'Notifications are available while this page stays open.',pushEnabled:'Background notifications enabled.',permissionDenied:'Notification permission was denied.',notifyUnsupported:'This browser does not support push notifications.',notifyFailed:'Could not enable push notifications.'},
 ar:{menu:'القائمة',cart:'طلبك',add:'إضافة',empty:'سلتك فارغة.',send:'إرسال الطلب',table:'الطاولة',loading:'جار التحميل…',error:'خطأ',scan:'امسح رمز QR للطاولة مجدداً.',order:'الطلب',new:'جديد',preparing:'قيد التحضير',partial:'جاهز جزئياً',ready:'جاهز',collected:'تم الاستلام',qty:'الكمية',note:'ملاحظة للمطبخ (اختياري)',total:'المجموع',sent:'تم إرسال طلبك!',enable:'تفعيل الإشعارات',alerts:'الإشعارات',noOrders:'ستظهر طلباتك هنا.',allReady:'طلبك جاهز للاستلام.',itemReady:'الطبق جاهز',available:'متوفر',search:'ابحث عن طبق…',noResults:'لا توجد أطباق مطابقة للبحث.',activeOnly:'الإشعارات متاحة ما دامت الصفحة مفتوحة.',pushEnabled:'تم تفعيل الإشعارات في الخلفية.',permissionDenied:'تم رفض إذن الإشعارات.',notifyUnsupported:'هذا المتصفح لا يدعم الإشعارات الفورية.',notifyFailed:'تعذر تفعيل الإشعارات.'}
}
const title=(x,l)=>l==='ar'?(x.title_ar||x.title_fr):l==='en'?(x.title_en||x.title_fr):x.title_fr
const body=(x,l)=>l==='ar'?(x.body_ar||x.body_fr):l==='en'?(x.body_en||x.body_fr):x.body_fr
const dish=(x,l)=>l==='ar'?(x.name_ar||x.name_fr):l==='en'?(x.name_en||x.name_fr):x.name_fr
const itemDish=(x,l)=>l==='ar'?(x.item_name_ar||x.item_name_fr):l==='en'?(x.item_name_en||x.item_name_fr):x.item_name_fr
const stateLabel=(s,t)=>({new:t.new,preparing:t.preparing,partially_ready:t.partial,ready:t.ready,collected:t.collected,cancelled:'Cancelled'}[s]||s)

export default function Guest({qrToken}){
 const [lang,setLang]=useState(localStorage.getItem('st-guest-lang')||'fr')
 const [token,setToken]=useState('')
 const [info,setInfo]=useState(null)
 const [categories,setCategories]=useState([])
 const [items,setItems]=useState([])
 const [cart,setCart]=useState([])
 const [orders,setOrders]=useState([])
 const [notifications,setNotifications]=useState([])
 const [notes,setNotes]=useState('')
 const [search,setSearch]=useState('')
 const [activeCategory,setActiveCategory]=useState('all')
 const [loading,setLoading]=useState(true)
 const [sending,setSending]=useState(false)
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')
 const seen=useRef(null)
 const t=words[lang],dir=lang==='ar'?'rtl':'ltr'
 const money=v=>new Intl.NumberFormat(lang==='fr'?'fr-FR':lang==='ar'?'ar-DZ':'en-GB',{style:'currency',currency:'DZD',maximumFractionDigits:0}).format(Number(v||0))
 const call=async(action,extra={})=>{const {data,error}=await supabase.functions.invoke('guest-api',{body:{action,token,...extra}});if(error)throw error;if(data?.error)throw new Error(data.error);return data}
 const refresh=useCallback(async(tkn)=>{const data=await call('state',{token:tkn});setOrders(data.orders||[]);const next=data.notifications||[];if(seen.current){const fresh=next.filter(n=>!seen.current.has(n.id));if(fresh.length){const latest=fresh[0];setNotice(body(latest,lang));if('vibrate'in navigator)navigator.vibrate([180,70,180]);if('Notification'in window&&Notification.permission==='granted'&&'serviceWorker'in navigator){navigator.serviceWorker.ready.then(async reg=>{const existing=await reg.pushManager?.getSubscription();if(!existing)await reg.showNotification(title(latest,lang),{body:body(latest,lang),tag:latest.id,icon:import.meta.env.BASE_URL+'icons/smart-table.svg',vibrate:[180,70,180]});}).catch(()=>{});}}}seen.current=new Set(next.map(n=>n.id));},[lang])
 useEffect(()=>{let alive=true;(async()=>{setLoading(true);setError('');try{if(!isSupabaseConfigured)throw new Error('App not configured yet');let tkn=sessionStorage.getItem('st_guest_'+qrToken);let details=null;if(!tkn){details=await call('start',{qr_token:qrToken,language:lang});tkn=details.token;sessionStorage.setItem('st_guest_'+qrToken,tkn);}else{details={token:tkn};}if(!alive)return;setToken(tkn);const m=await call('menu',{token:tkn});if(!alive)return;setInfo({restaurant:m.restaurant,table_number:m.table_number});setCategories(m.categories||[]);setItems(m.items||[]);await refresh(tkn);}catch(e){if(alive)setError(e.message||t.scan);}finally{if(alive)setLoading(false)}})();return()=>{alive=false}},[qrToken])
 useEffect(()=>{if(!token)return;const timer=setInterval(()=>refresh(token).catch(e=>setError(e.message||t.error)),5000);return()=>clearInterval(timer)},[token,refresh])
 const changeLang=v=>{setLang(v);localStorage.setItem('st-guest-lang',v)}
 const add=x=>setCart(c=>{const found=c.find(z=>z.id===x.id);return found?c.map(z=>z.id===x.id?{...z,quantity:z.quantity+1}:z):[...c,{...x,quantity:1}]})
 const total=cart.reduce((s,x)=>s+Number(x.price)*x.quantity,0)
 const submit=async()=>{if(!cart.length||sending)return;setSending(true);setError('');try{const result=await call('place_order',{items:cart.map(x=>({item_id:x.id,quantity:x.quantity})),notes});setCart([]);setNotes('');setNotice(t.sent+' #'+result.order_number);await refresh(token);}catch(e){setError(e.message||t.error);}finally{setSending(false)}}
 const enableNotifications=async()=>{
  if(!('Notification'in window)){setNotice(t.notifyUnsupported);return;}
  const permission=await Notification.requestPermission();
  if(permission!=='granted'){setNotice(t.permissionDenied);return;}
  if(!('serviceWorker'in navigator)||!('PushManager'in window)){setNotice(t.activeOnly);return;}
  try{
   const config=await call('push_config');
   const toBytes=(value)=>{const normalized=value.replaceAll('-','+').replaceAll('_','/');const padded=normalized+'='.repeat((4-normalized.length%4)%4);const raw=atob(padded);return Uint8Array.from(raw,c=>c.charCodeAt(0));};
   const registration=await navigator.serviceWorker.ready;
   let subscription=await registration.pushManager.getSubscription();
   if(!subscription)subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:toBytes(config.public_key)});
   await call('subscribe',{subscription:subscription.toJSON()});
   setNotice(t.pushEnabled);
  }catch(e){setNotice(e.message||t.notifyFailed);}
 }
 const shown=items.filter(x=>(activeCategory==='all'||x.category_id===activeCategory)&&(!search||[x.name_fr,x.name_en,x.name_ar].some(s=>s?.toLowerCase().includes(search.toLowerCase()))))
 if(loading)return <main className="guest-loading"><span className="brand-mark">ST</span><p>{t.loading}</p></main>
 if(error&&!token)return <main className="guest-error"><h1>SMART TABLE</h1><p>{error}</p><button onClick={()=>location.reload()}>{t.scan}</button></main>
 return <main className="guest-shell" dir={dir}>
  <header className="guest-header"><div className="guest-brand"><span className="brand-mark">ST</span><div><b>{info?.restaurant||'SMART TABLE'}</b><small>{t.table} {info?.table_number||'—'}</small></div></div><div className="guest-head-actions"><select value={lang} onChange={e=>changeLang(e.target.value)}><option value="fr">FR</option><option value="en">EN</option><option value="ar">AR</option></select><button className="guest-notify" title={t.enable} aria-label={t.enable} onClick={enableNotifications}>♢ <span>{t.enable}</span></button></div></header>
  {notice&&<button className="guest-toast" onClick={()=>setNotice('')}>{notice}　×</button>}
  <section className="guest-intro"><div className="eyebrow">SMART TABLE · DINE IN</div><h1>{t.menu}</h1><p>{t.table} {info?.table_number} · {info?.restaurant}</p></section>
  <div className="guest-content"><section className="guest-menu"><div className="guest-menu-tools"><input value={search} onChange={e=>setSearch(e.target.value)} placeholder={t.search}/></div><div className="category-strip"><button className={activeCategory==='all'?'selected':''} onClick={()=>setActiveCategory('all')}>{t.menu}</button>{categories.map(c=><button key={c.id} className={activeCategory===c.id?'selected':''} onClick={()=>setActiveCategory(c.id)}>{lang==='ar'?c.name_ar:lang==='en'?c.name_en:c.name_fr}</button>)}</div>{shown.length?shown.map(x=><article className="guest-item" key={x.id}><div className="guest-item-copy"><b>{dish(x,lang)}</b><p>{lang==='ar'?x.description_ar:lang==='en'?x.description_en:x.description_fr}</p><strong>{money(x.price)}</strong></div><button className="guest-add" onClick={()=>add(x)}>{t.add} ＋</button></article>):<div className="guest-empty">{items.length?t.noResults:'Menu is being prepared.'}</div>}</section>
   <aside className="guest-side"><section className="guest-cart"><h2>{t.cart}</h2>{cart.length?cart.map(x=><div className="guest-cart-line" key={x.id}><div><b>{dish(x,lang)}</b><small>{money(x.price)}</small></div><div className="guest-qty"><button onClick={()=>setCart(c=>c.map(z=>z.id===x.id?{...z,quantity:Math.max(1,z.quantity-1)}:z))}>−</button><b>{x.quantity}</b><button onClick={()=>add(x)}>＋</button><button className="guest-remove" onClick={()=>setCart(c=>c.filter(z=>z.id!==x.id))}>×</button></div></div>):<p className="guest-muted">{t.empty}</p>}<label className="guest-notes">{t.note}<textarea rows="2" value={notes} onChange={e=>setNotes(e.target.value)} maxLength="500"/></label><div className="guest-total"><b>{t.total}</b><strong>{money(total)}</strong></div><button className="guest-submit" disabled={!cart.length||sending} onClick={submit}>{sending?t.loading:t.send}</button>{error&&<p className="guest-error-text">{error}</p>}</section>
   <section className="guest-live"><h2>{t.order}</h2>{orders.length?orders.map(o=><article className="guest-order" key={o.id}><div className="guest-order-head"><b>#{o.order_number}</b><span className={'status status-'+o.status}>{stateLabel(o.status,t)}</span></div>{(o.order_items||[]).map(i=><div className="guest-order-line" key={i.id}><span>{i.quantity} × {itemDish(i,lang)}</span><small className={i.status==='ready'?'ready-text':''}>{stateLabel(i.status,t)}</small></div>)}</article>):<p className="guest-muted">{t.noOrders}</p>}</section></aside></div>
  <footer className="guest-footer">SMART TABLE · {t.table} {info?.table_number}</footer>
 </main>
}
