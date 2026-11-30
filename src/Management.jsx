import { useCallback, useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { supabase } from './supabase'
import './management.css'

const words={
 fr:{tables:'Tables & QR',menu:'Menu',newTable:'Ajouter une table',number:'Numéro de table',capacity:'Places',add:'Ajouter',qr:'QR code de la table',print:'Imprimer les QR',copy:'Copier le lien',categories:'Catégories',category:'Catégorie',newCategory:'Nouvelle catégorie',fr:'Nom français',en:'Nom anglais',ar:'Nom arabe',item:'Plat / article',price:'Prix (DZD)',newItem:'Ajouter un article',save:'Enregistrer',available:'Disponible',unavailable:'Indisponible',emptyTables:'Aucune table enregistrée.',emptyMenu:'Aucun article enregistré.',saved:'Enregistré.',loading:'Chargement…',open:'Ouvrir la page client',delete:'Supprimer',active:'Active',inactive:'Désactivée',enable:'Activer',disable:'Désactiver'},
 en:{tables:'Tables & QR',menu:'Menu',newTable:'Add a table',number:'Table number',capacity:'Seats',add:'Add',qr:'Table QR code',print:'Print QR codes',copy:'Copy link',categories:'Categories',category:'Category',newCategory:'New category',fr:'French name',en:'English name',ar:'Arabic name',item:'Dish / item',price:'Price (DZD)',newItem:'Add menu item',save:'Save',available:'Available',unavailable:'Unavailable',emptyTables:'No tables created.',emptyMenu:'No menu items.',saved:'Saved.',loading:'Loading…',open:'Open customer page',delete:'Delete',active:'Active',inactive:'Disabled',enable:'Enable',disable:'Disable'},
 ar:{tables:'الطاولات ورموز QR',menu:'القائمة',newTable:'إضافة طاولة',number:'رقم الطاولة',capacity:'عدد المقاعد',add:'إضافة',qr:'رمز QR للطاولة',print:'طباعة الرموز',copy:'نسخ الرابط',categories:'الفئات',category:'الفئة',newCategory:'فئة جديدة',fr:'الاسم بالفرنسية',en:'الاسم بالإنجليزية',ar:'الاسم بالعربية',item:'الطبق',price:'السعر (دج)',newItem:'إضافة طبق',save:'حفظ',available:'متوفر',unavailable:'غير متوفر',emptyTables:'لا توجد طاولات.',emptyMenu:'لا توجد أطباق.',saved:'تم الحفظ.',loading:'جار التحميل…',open:'فتح صفحة الزبون',delete:'حذف',active:'نشطة',inactive:'معطلة',enable:'تفعيل',disable:'تعطيل'}
}
export default function Management({profile,lang}){
 const t=words[lang]||words.fr,dir=lang==='ar'?'rtl':'ltr'
 const money=v=>new Intl.NumberFormat(lang==='fr'?'fr-FR':lang==='ar'?'ar-DZ':'en-GB',{style:'currency',currency:'DZD',maximumFractionDigits:0}).format(Number(v||0))
 const [tab,setTab]=useState('tables'),[tables,setTables]=useState([]),[categories,setCategories]=useState([]),[items,setItems]=useState([])
 const [tableNumber,setTableNumber]=useState(''),[capacity,setCapacity]=useState('4')
 const [cat,setCat]=useState({name_fr:'',name_en:'',name_ar:''})
 const [item,setItem]=useState({category_id:'',name_fr:'',name_en:'',name_ar:'',description_fr:'',description_en:'',description_ar:'',price:''})
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[selectedQr,setSelectedQr]=useState(null)
 const load=useCallback(async()=>{
  const [a,b,c]=await Promise.all([
   supabase.from('dining_tables').select('id,table_number,qr_token,capacity,is_active').eq('restaurant_id',profile.restaurant_id).order('table_number'),
   supabase.from('menu_categories').select('id,name_fr,name_en,name_ar,sort_order,is_active').eq('restaurant_id',profile.restaurant_id).order('sort_order'),
   supabase.from('menu_items').select('id,category_id,name_fr,name_en,name_ar,price,is_available').eq('restaurant_id',profile.restaurant_id).order('name_fr')
  ])
  if(a.error||b.error||c.error)setMessage((a.error||b.error||c.error).message)
  setTables(a.data||[]);setCategories(b.data||[]);setItems(c.data||[])
 },[profile.restaurant_id])
 useEffect(()=>{load()},[load])
 const createTable=async e=>{e.preventDefault();setBusy(true);setMessage('');const {error}=await supabase.from('dining_tables').insert({restaurant_id:profile.restaurant_id,table_number:tableNumber.trim(),capacity:capacity?Number(capacity):null});if(error)setMessage(error.message);else{setTableNumber('');await load();setMessage(t.saved)}setBusy(false)}
 const toggleTable=async x=>{const {error}=await supabase.from('dining_tables').update({is_active:!x.is_active}).eq('id',x.id);if(error)setMessage(error.message);else{await load();setMessage(t.saved)}}
 const createCategory=async e=>{e.preventDefault();setBusy(true);const {error}=await supabase.from('menu_categories').insert({restaurant_id:profile.restaurant_id,...cat,sort_order:categories.length});if(error)setMessage(error.message);else{setCat({name_fr:'',name_en:'',name_ar:''});await load();setMessage(t.saved)}setBusy(false)}
 const createItem=async e=>{e.preventDefault();setBusy(true);const payload={restaurant_id:profile.restaurant_id,category_id:item.category_id||null,name_fr:item.name_fr.trim(),name_en:item.name_en.trim()||item.name_fr.trim(),name_ar:item.name_ar.trim()||item.name_fr.trim(),description_fr:item.description_fr||null,description_en:item.description_en||null,description_ar:item.description_ar||null,price:Number(item.price),currency:'DZD'};const {error}=await supabase.from('menu_items').insert(payload);if(error)setMessage(error.message);else{setItem({category_id:'',name_fr:'',name_en:'',name_ar:'',description_fr:'',description_en:'',description_ar:'',price:''});await load();setMessage(t.saved)}setBusy(false)}
 const toggle=async x=>{const {error}=await supabase.from('menu_items').update({is_available:!x.is_available}).eq('id',x.id);if(error)setMessage(error.message);else load()}
 const remove=async x=>{if(!confirm(t.delete+'?'))return;const {error}=await supabase.from('menu_items').delete().eq('id',x.id);if(error)setMessage(error.message);else load()}
 const url=x=>window.location.origin+'/?table='+x.qr_token
 const copyLink=async x=>{await navigator.clipboard.writeText(url(x));setMessage(t.saved)}
 const labelCategory=x=>lang==='ar'?(x.name_ar||x.name_fr):lang==='en'?(x.name_en||x.name_fr):x.name_fr
 const labelItem=x=>lang==='ar'?(x.name_ar||x.name_fr):lang==='en'?(x.name_en||x.name_fr):x.name_fr
 return <section className="manage-page" dir={dir}>
  <div className="manage-tabs"><button className={tab==='tables'?'active':''} onClick={()=>setTab('tables')}>{t.tables}</button><button className={tab==='menu'?'active':''} onClick={()=>setTab('menu')}>{t.menu}</button></div>
  {message&&<div className="manage-message">{message}</div>}
  {tab==='tables'?<><form className="manage-form table-form" onSubmit={createTable}><h2>{t.newTable}</h2><label>{t.number}<input required value={tableNumber} onChange={e=>setTableNumber(e.target.value)} placeholder="01"/></label><label>{t.capacity}<input type="number" min="1" max="30" value={capacity} onChange={e=>setCapacity(e.target.value)}/></label><button className="primary" disabled={busy}>{busy?t.loading:t.add}</button></form>
   <div className="manage-section-head"><h2>{t.tables}</h2><button className="secondary" onClick={()=>window.print()} disabled={!tables.length}>{t.print}</button></div>
   {!tables.length?<p className="muted">{t.emptyTables}</p>:<div className="qr-grid">{tables.map(x=><article className="qr-card" key={x.id}><div className="qr-meta"><b>{t.table} {x.table_number}</b><small>{x.capacity||'—'} seats · {x.is_active?t.active:t.inactive}</small></div><div className="qr-paper"><QRCodeSVG value={url(x)} size={156} level="H" includeMargin/></div><div className="qr-actions"><button className="secondary" onClick={()=>copyLink(x)}>{t.copy}</button><button className="secondary" onClick={()=>toggleTable(x)}>{x.is_active?t.disable:t.enable}</button><a href={url(x)} target="_blank" rel="noreferrer">{t.open}</a></div><small className="qr-url">{url(x)}</small></article>)}</div>}
  </>:<><div className="manage-grid"><form className="manage-form" onSubmit={createCategory}><h2>{t.newCategory}</h2>{['fr','en','ar'].map(l=><label key={l}>{t[l]}<input required={l==='fr'} value={cat['name_'+l]} onChange={e=>setCat(c=>({...c,['name_'+l]:e.target.value}))}/></label>)}<button className="primary" disabled={busy}>{t.add}</button></form>
  <form className="manage-form" onSubmit={createItem}><h2>{t.newItem}</h2><label>{t.category}<select value={item.category_id} onChange={e=>setItem(x=>({...x,category_id:e.target.value}))}><option value="">—</option>{categories.map(c=><option key={c.id} value={c.id}>{labelCategory(c)}</option>)}</select></label>{['fr','en','ar'].map(l=><label key={l}>{t[l]}<input required={l==='fr'} value={item['name_'+l]} onChange={e=>setItem(x=>({...x,['name_'+l]:e.target.value}))}/></label>)}<label>{t.price}<input type="number" min="0" step="1" required value={item.price} onChange={e=>setItem(x=>({...x,price:e.target.value}))}/></label><button className="primary" disabled={busy}>{t.save}</button></form></div>
  <div className="manage-section-head"><h2>{t.menu} · {items.length}</h2></div>{items.length?<div className="manage-items">{items.map(x=><article className="manage-item" key={x.id}><div><b>{labelItem(x)}</b><small>{money(x.price)} · {categories.find(c=>c.id===x.category_id)?labelCategory(categories.find(c=>c.id===x.category_id)):''}</small></div><div className="manage-item-actions"><button className={x.is_available?'available':'unavailable'} onClick={()=>toggle(x)}>{x.is_available?t.available:t.unavailable}</button><button className="delete-item" onClick={()=>remove(x)}>{t.delete}</button></div></article>)}</div>:<p className="muted">{t.emptyMenu}</p>}</>}
 </section>
}
