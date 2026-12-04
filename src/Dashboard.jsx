import { useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'
import Icon from './Icon.jsx'

const copy={
 fr:{hello:'Bonjour',today:'Aujourd’hui',overview:'Voici un aperçu de votre restaurant aujourd’hui',orders:'Commandes',revenue:'Valeur des commandes',tables:'Tables occupées',average:'Moyenne par commande',sales:'Valeur des commandes',week:'7 derniers jours',live:'Commandes en cours',all:'Voir tout',popular:'Plats les plus commandés',quick:'Accès rapide',newOrder:'Nouvelle commande',qr:'Générer QR Table',print:'Commandes & impression',menu:'Gérer le menu',prep:'En préparation',waiting:'En attente',ready:'Prête',empty:'Aucune commande en cours',items:'commandes',loading:'Chargement…'},
 en:{hello:'Hello',today:'Today',overview:'Here is your restaurant overview for today',orders:'Orders',revenue:'Order value',tables:'Occupied tables',average:'Average order value',sales:'Order value',week:'Last 7 days',live:'Active orders',all:'View all',popular:'Most ordered dishes',quick:'Quick access',newOrder:'New order',qr:'Generate table QR',print:'Orders & printing',menu:'Manage menu',prep:'Preparing',waiting:'Waiting',ready:'Ready',empty:'No active orders',items:'orders',loading:'Loading…'},
 ar:{hello:'مرحباً',today:'اليوم',overview:'إليك نظرة عامة على مطعمك اليوم',orders:'الطلبات',revenue:'قيمة الطلبات',tables:'الطاولات المشغولة',average:'متوسط قيمة الطلب',sales:'قيمة الطلبات',week:'آخر 7 أيام',live:'الطلبات الحالية',all:'عرض الكل',popular:'الأطباق الأكثر طلباً',quick:'وصول سريع',newOrder:'طلب جديد',qr:'إنشاء رمز الطاولة',print:'الطلبات والطباعة',menu:'إدارة القائمة',prep:'قيد التحضير',waiting:'في الانتظار',ready:'جاهز',empty:'لا توجد طلبات حالياً',items:'طلبات',loading:'جار التحميل…'}
}
const foodFallback=['https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=180&h=140&fit=crop','https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=180&h=140&fit=crop','https://images.unsplash.com/photo-1544025162-d76694265947?w=180&h=140&fit=crop']
export default function Dashboard({profile,lang,orders=[],tables=[],onNavigate,onNewOrder}){
 const t=copy[lang]||copy.fr,dir=lang==='ar'?'rtl':'ltr'
 const [salesOrders,setSalesOrders]=useState([]),[dishes,setDishes]=useState([]),[busy,setBusy]=useState(true),[error,setError]=useState('')
 useEffect(()=>{let active=true;const since=new Date();since.setDate(since.getDate()-6);since.setHours(0,0,0,0)
  Promise.all([
   supabase.from('orders').select('id,created_at,status,order_items(quantity,unit_price,status,item_name_fr,item_name_en,item_name_ar)').eq('restaurant_id',profile.restaurant_id).gte('created_at',since.toISOString()).neq('status','cancelled').order('created_at',{ascending:true}).limit(2000),
   supabase.from('menu_items').select('id,name_fr,name_en,name_ar,image_url').eq('restaurant_id',profile.restaurant_id)
  ]).then(([a,b])=>{if(!active)return;if(a.error||b.error){setError((a.error||b.error).message)}else{setSalesOrders(a.data||[]);setDishes(b.data||[])}}).catch(e=>{if(active)setError(e.message||'Could not load dashboard data')}).finally(()=>{if(active)setBusy(false)})
  return()=>{active=false}
 },[profile.restaurant_id,orders])
 const money=v=>new Intl.NumberFormat(lang==='fr'?'fr-FR':lang==='ar'?'ar-DZ':'en-GB',{style:'currency',currency:'DZD',maximumFractionDigits:0}).format(Number(v||0))
 const dateKey=value=>{const d=new Date(value);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
 const metrics=useMemo(()=>{
  const days=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-(6-i));d.setHours(0,0,0,0);return {key:dateKey(d),label:d.toLocaleDateString(lang==='fr'?'fr-FR':lang==='ar'?'ar-DZ':'en-GB',{day:'2-digit',month:'short'}),value:0}})
  const map=new Map(days.map(x=>[x.key,x]));const popular={}
  let revenue=0,todayRevenue=0,todayOrders=0
  const today=dateKey(new Date())
  for(const o of salesOrders){const saleItems=(o.order_items||[]).filter(i=>i.status!=='cancelled');const amount=saleItems.reduce((s,i)=>s+Number(i.unit_price||0)*Number(i.quantity||0),0);revenue+=amount;const key=dateKey(o.created_at);if(map.has(key))map.get(key).value+=amount;if(key===today&&saleItems.length){todayRevenue+=amount;todayOrders++}
   for(const item of saleItems){const name=lang==='ar'?(item.item_name_ar||item.item_name_fr):lang==='en'?(item.item_name_en||item.item_name_fr):item.item_name_fr;const k=name||'—';popular[k]=(popular[k]||0)+Number(item.quantity||0)}
  }
  return {days,revenue,todayRevenue,todayOrders,average:todayOrders?todayRevenue/todayOrders:0,popular:Object.entries(popular).sort((a,b)=>b[1]-a[1]).slice(0,3)}
 },[salesOrders,lang])
 const activeTables=new Set(orders.filter(o=>!['collected','cancelled'].includes(o.status)).map(o=>o.table_id).filter(Boolean)).size
 const max=Math.max(1,...metrics.days.map(d=>d.value)),chartTicks=Array.from({length:5},(_,i)=>max*(1-i/4)),compact=v=>v>=1000?(v/1000).toFixed(v>=10000?0:1).replace(/\.0$/,'')+'k':Math.round(v).toString(),points=metrics.days.map((d,i)=>({x:30+i*66,y:174-(d.value/max)*130})),line=points.map(p=>p.x+','+p.y).join(' ')
 const dishFor=name=>dishes.find(x=>[x.name_fr,x.name_en,x.name_ar].includes(name))
 const status=o=>o.status==='ready'?t.ready:o.status==='new'?t.waiting:t.prep
 return <section className="st-dashboard" dir={dir}>
  <div className="st-welcome"><div><h2>{t.hello} {profile.display_name||'Admin'} <span>👋</span></h2><p>{t.overview}</p></div><div className="st-date"><Icon name="calendar" size={18}/><span>{t.today}<b>{new Date().toLocaleDateString(lang==='fr'?'fr-FR':lang==='ar'?'ar-DZ':'en-GB',{day:'2-digit',month:'short',year:'numeric'})}</b></span></div></div>
  {error&&<div className="st-dashboard-error" role="alert">{error}</div>}
  <div className="st-kpis">
   <article className="st-kpi green"><div className="st-kpi-top"><Icon name="cart" size={27}/><small>{t.today}</small></div><strong>{metrics.todayOrders}</strong><span>{t.orders}</span></article>
   <article className="st-kpi purple"><div className="st-kpi-top"><Icon name="coins" size={27}/><small>{t.today}</small></div><strong>{money(metrics.todayRevenue)}</strong><span>{t.revenue}</span></article>
   <article className="st-kpi orange"><div className="st-kpi-top"><Icon name="users" size={27}/><small>{tables.length?'/ '+tables.length:'—'}</small></div><strong>{activeTables}</strong><span>{t.tables}</span></article>
   <article className="st-kpi blue"><div className="st-kpi-top"><Icon name="chart" size={27}/></div><strong>{money(metrics.average)}</strong><span>{t.average}</span></article>
  </div>
  <div className="st-dashboard-grid">
   <section className="st-panel st-sales"><h3>{t.sales} <span>({t.week})</span></h3>{busy?<p>{t.loading}</p>:<><div className="st-chart"><div className="st-chart-y">{chartTicks.map((v,i)=><span key={i}>{compact(v)}</span>)}</div><svg viewBox="0 0 430 200" preserveAspectRatio="none" role="img" aria-label={t.sales}><defs><linearGradient id="stArea" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#9854ed" stopOpacity=".55"/><stop offset="100%" stopColor="#9854ed" stopOpacity=".02"/></linearGradient></defs>{[44,76,108,140,174].map(y=><line key={y} x1="28" y1={y} x2="425" y2={y} stroke="#34405d" strokeDasharray="3 5"/>)}<polygon points={'30,174 '+line+' 426,174'} fill="url(#stArea)"/><polyline points={line} fill="none" stroke="#a45af0" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>{points.map((p,i)=><circle key={i} cx={p.x} cy={p.y} r="4.5" fill="#fff" stroke="#a45af0" strokeWidth="3"/>)}</svg></div><div className="st-chart-labels">{metrics.days.map(d=><small key={d.key}>{d.label}</small>)}</div></>}</section>
   <section className="st-panel st-live"><div className="st-panel-heading"><h3>{t.live}</h3><button onClick={()=>onNavigate('orders-list')}>{t.all} <span>→</span></button></div>{[...orders].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)).slice(0,3).length?[...orders].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)).slice(0,3).map(o=><article className="st-live-order" key={o.id}><span className={'st-order-icon '+(o.status==='new'?'cup':'chef')}><Icon name={o.status==='new'?'coffee':'chef'} size={21}/></span><div><b>#{o.order_number}</b><small>Table {o.dining_tables?.table_number??'—'}</small></div><time>{new Date(o.created_at).toLocaleTimeString(lang==='fr'?'fr-FR':'en-GB',{hour:'2-digit',minute:'2-digit'})}</time><strong className={'st-pill '+o.status}>{status(o)}</strong></article>):<p className="st-empty">{t.empty}</p>}</section>
   <section className="st-panel st-popular"><div className="st-panel-heading"><h3>{t.popular}</h3><button onClick={()=>onNavigate('analytics')}>{t.all} <span>→</span></button></div>{metrics.popular.length?metrics.popular.map(([name,count],i)=>{const dish=dishFor(name);return <article className="st-popular-row" key={name}><img src={dish?.image_url||foodFallback[i]} alt={name} loading="lazy" onError={e=>{e.currentTarget.onerror=null;e.currentTarget.src=foodFallback[i]}}/><div><b>{name}</b><small>{count} {t.items}</small></div><strong>{i===0?'♛':i+1}</strong></article>}):<p className="st-empty">{t.empty}</p>}</section>
   <section className="st-panel st-quick"><h3>{t.quick}</h3><div className="st-quick-grid"><button className="q-purple" onClick={onNewOrder}><Icon name="plus" size={30}/><span>{t.newOrder}</span></button><button className="q-blue" onClick={()=>onNavigate('tables')}><Icon name="qr" size={30}/><span>{t.qr}</span></button><button className="q-green" onClick={()=>onNavigate('orders-list')}><Icon name="printer" size={30}/><span>{t.print}</span></button><button className="q-pink" onClick={()=>onNavigate('menu')}><Icon name="utensils" size={30}/><span>{t.menu}</span></button></div></section>
  </div>
 </section>
}
