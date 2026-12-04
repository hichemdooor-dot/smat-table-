import { useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'

const labels = {
 fr:{title:'Performance du restaurant',subtitle:'Vue des ventes et des articles les plus commandés.',revenue:'Valeur des commandes',orders:'Commandes',average:'Moyenne par commande',best:'Articles populaires',daily:'Valeur des commandes sur 7 jours',empty:'Aucune vente sur cette période.',count:'commandes',items:'articles vendus'},
 en:{title:'Restaurant performance',subtitle:'Sales overview and most ordered menu items.',revenue:'Order value',orders:'Orders',average:'Average order value',best:'Popular items',daily:'Order value over the last 7 days',empty:'No sales in this period.',count:'orders',items:'items sold'},
 ar:{title:'أداء المطعم',subtitle:'ملخص المبيعات والأطباق الأكثر طلباً.',revenue:'قيمة الطلبات',orders:'الطلبات',average:'متوسط قيمة الطلب',best:'الأطباق الأكثر طلباً',daily:'قيمة الطلبات خلال آخر 7 أيام',empty:'لا توجد مبيعات خلال هذه الفترة.',count:'طلبات',items:'أطباق مباعة'}
}
export default function Analytics({profile,lang='fr'}){
 const t=labels[lang]||labels.fr,dir=lang==='ar'?'rtl':'ltr'
 const [orders,setOrders]=useState([]),[busy,setBusy]=useState(true),[error,setError]=useState('')
 useEffect(()=>{
  let active=true
  const since=new Date();since.setDate(since.getDate()-6);since.setHours(0,0,0,0)
  supabase.from('orders').select('id,created_at,status,order_items(quantity,unit_price,status,item_name_fr,item_name_en,item_name_ar)')
   .eq('restaurant_id',profile.restaurant_id).gte('created_at',since.toISOString()).neq('status','cancelled')
   .order('created_at',{ascending:true}).limit(2000)
   .then(({data,error})=>{if(!active)return;if(error)setError(error.message);else setOrders(data||[])})
   .catch(err=>{if(active)setError(err.message||'Could not load analytics')})
   .finally(()=>{if(active)setBusy(false)})
  return()=>{active=false}
 },[profile.restaurant_id])
 const dateKey=value=>{const d=new Date(value);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
 const money=v=>new Intl.NumberFormat(lang==='fr'?'fr-FR':lang==='ar'?'ar-DZ':'en-GB',{style:'currency',currency:'DZD',maximumFractionDigits:0}).format(v||0)
 const stats=useMemo(()=>{
  const activeOrders=orders.filter(o=>(o.order_items||[]).some(i=>i.status!=='cancelled'))
  const revenue=activeOrders.reduce((s,o)=>s+(o.order_items||[]).filter(i=>i.status!=='cancelled').reduce((n,i)=>n+Number(i.unit_price||0)*Number(i.quantity||0),0),0)
  const quantities={}
  const days=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-(6-i));d.setHours(0,0,0,0);return {key:dateKey(d),label:d.toLocaleDateString(lang==='fr'?'fr-FR':lang==='ar'?'ar-DZ':'en-GB',{weekday:'short'}),value:0}})
  const dayMap=new Map(days.map(d=>[d.key,d]))
  for(const order of orders){
   const key=dateKey(order.created_at)
   if(dayMap.has(key))dayMap.get(key).value+=(order.order_items||[]).filter(i=>i.status!=='cancelled').reduce((n,i)=>n+Number(i.unit_price||0)*Number(i.quantity||0),0)
   for(const item of (order.order_items||[]).filter(i=>i.status!=='cancelled')){const name=lang==='ar'?(item.item_name_ar||item.item_name_fr):lang==='en'?(item.item_name_en||item.item_name_fr):(item.item_name_fr||'—');quantities[name]=(quantities[name]||0)+Number(item.quantity||0)}
  }
  return {revenue,activeOrders:activeOrders.length,days,best:Object.entries(quantities).sort((a,b)=>b[1]-a[1]).slice(0,5)}
 },[orders,lang])
 const average=stats.activeOrders?stats.revenue/stats.activeOrders:0,maxDay=Math.max(1,...stats.days.map(d=>d.value))
 return <section className="analytics-page" dir={dir}>
  <div className="manage-visual-banner"><div><span>SMART TABLE · INSIGHTS</span><h2>{t.title}</h2></div></div>
  <p className="analytics-subtitle">{lang==='fr'?'Montants calculés à partir des commandes enregistrées, pas des paiements encaissés.':lang==='ar'?'المبالغ محسوبة من الطلبات المسجلة وليست المدفوعات المحصلة.':'Amounts are calculated from recorded orders, not confirmed payments.'}</p>
  <p className="analytics-subtitle">{t.subtitle}</p>
  {error&&<p className="error">{error}</p>}
  {busy?<p>{lang==='fr'?'Chargement…':lang==='ar'?'جار التحميل…':'Loading…'}</p>:<>
   <div className="analytics-stats">
    <article><span>{t.revenue}</span><strong>{money(stats.revenue)}</strong></article>
    <article><span>{t.orders}</span><strong>{stats.activeOrders}</strong></article>
    <article><span>{t.average}</span><strong>{money(average)}</strong></article>
   </div>
   <div className="analytics-grid">
    <section className="analytics-card"><h3>{t.daily}</h3><div className="analytics-bars">{stats.days.map(d=><div className="analytics-bar-col" key={d.key}><strong>{d.value?money(d.value):'—'}</strong><div className="analytics-bar-track"><i style={{height:(d.value/maxDay*100)+'%'}}/></div><small>{d.label}</small></div>)}</div></section>
    <section className="analytics-card"><h3>{t.best}</h3>{stats.best.length?stats.best.map(([name,count],i)=><div className="analytics-best" key={name}><b>{i+1}. {name}</b><span>{count} {t.items}</span></div>):<p className="analytics-empty">{t.empty}</p>}</section>
   </div>
  </>}
 </section>
}
