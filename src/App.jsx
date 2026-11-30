import { useEffect, useMemo, useState } from 'react'
import { isSupabaseConfigured, supabase } from './supabase'

const copy = {
  fr: { signIn:'Connexion équipe', email:'Adresse e-mail', password:'Mot de passe', login:'Se connecter', logout:'Déconnexion', dashboard:'Tableau de bord', kitchen:'Cuisine', waiter:'Serveur', tables:'Tables', orders:'Commandes', refresh:'Actualiser', noOrders:'Aucune commande pour le moment', setup:'Configuration nécessaire', setupText:'Ajoutez les variables Supabase dans les paramètres Cloudflare Pages ou dans votre fichier .env local.', role:'Espace', status:'Statut', table:'Table', items:'Articles', new:'Nouvelle', preparing:'En préparation', ready:'Prête', collected:'Récupérée', error:'Une erreur est survenue.' },
  en: { signIn:'Staff sign in', email:'Email address', password:'Password', login:'Sign in', logout:'Sign out', dashboard:'Dashboard', kitchen:'Kitchen', waiter:'Waiter', tables:'Tables', orders:'Orders', refresh:'Refresh', noOrders:'No orders yet', setup:'Setup required', setupText:'Add your Supabase variables in Cloudflare Pages settings or your local .env file.', role:'Workspace', status:'Status', table:'Table', items:'Items', new:'New', preparing:'Preparing', ready:'Ready', collected:'Collected', error:'Something went wrong.' },
  ar: { signIn:'دخول الموظفين', email:'البريد الإلكتروني', password:'كلمة المرور', login:'دخول', logout:'تسجيل الخروج', dashboard:'لوحة التحكم', kitchen:'المطبخ', waiter:'النادل', tables:'الطاولات', orders:'الطلبات', refresh:'تحديث', noOrders:'لا توجد طلبات حالياً', setup:'الإعداد مطلوب', setupText:'أضف إعدادات Supabase في Cloudflare Pages أو ملف .env المحلي.', role:'المساحة', status:'الحالة', table:'الطاولة', items:'العناصر', new:'جديد', preparing:'قيد التحضير', ready:'جاهز', collected:'تم الاستلام', error:'حدث خطأ.' }
}

function App() {
  const [lang, setLang] = useState(localStorage.getItem('st-lang') || 'fr')
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const t = copy[lang]
  const dir = lang === 'ar' ? 'rtl' : 'ltr'

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => listener.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session || !supabase) { setProfile(null); return }
    let active = true
    supabase.from('profiles').select('display_name,role,restaurant_id,preferred_language,is_active').eq('id', session.user.id).single()
      .then(({ data, error }) => {
        if (!active) return
        if (error) setMessage(error.message)
        else if (!data?.is_active) setMessage('Compte désactivé.')
        else { setProfile(data); if (data.preferred_language) setLang(data.preferred_language) }
      })
    return () => { active = false }
  }, [session])

  const loadOrders = async () => {
    if (!supabase || !profile) return
    setLoading(true); setMessage('')
    const { data, error } = await supabase.from('orders')
      .select('id,order_number,status,created_at,table_id,dining_tables(table_number),order_items(id,item_name_fr,item_name_en,item_name_ar,quantity,status)')
      .eq('restaurant_id', profile.restaurant_id)
      .order('created_at', { ascending: false }).limit(80)
    if (error) setMessage(error.message)
    else setOrders(data || [])
    setLoading(false)
  }

  useEffect(() => {
    if (!profile) return
    loadOrders()
    const channel = supabase.channel('smart-table-orders')
      .on('postgres_changes', { event:'*', schema:'public', table:'orders', filter:`restaurant_id=eq.${profile.restaurant_id}` }, loadOrders)
      .on('postgres_changes', { event:'*', schema:'public', table:'order_items' }, loadOrders)
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [profile])

  const signIn = async (event) => {
    event.preventDefault(); setMessage('')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) setMessage(error.message)
  }
  const signOut = async () => { await supabase.auth.signOut(); setOrders([]); setProfile(null) }
  const statusLabel = (status) => ({NEW:t.new, PREPARING:t.preparing, PARTIALLY_READY:'Partiellement prête', READY:t.ready, COLLECTED:t.collected, CANCELLED:'Annulée'}[status] || status)

  const counts = useMemo(() => ({
    active: orders.filter(o => !['COLLECTED','CANCELLED'].includes(o.status)).length,
    ready: orders.filter(o => o.status === 'READY').length,
    new: orders.filter(o => o.status === 'NEW').length
  }), [orders])

  if (!isSupabaseConfigured) return <main className="setup" dir={dir}>
    <header className="brand"><span className="brand-mark">ST</span><div><b>SMART TABLE</b><small>Restaurant workflow</small></div><select value={lang} onChange={e => {setLang(e.target.value);localStorage.setItem('st-lang',e.target.value)}}><option value="fr">FR</option><option value="en">EN</option><option value="ar">AR</option></select></header>
    <section className="setup-card"><div className="eyebrow">SMART TABLE · V0.1</div><h1>{t.setup}</h1><p>{t.setupText}</p><code>VITE_SUPABASE_URL</code><code>VITE_SUPABASE_ANON_KEY</code><p className="muted">Supabase project: shdupwsntbqgkbrwxrpu</p></section>
  </main>

  if (!session) return <main className="auth-shell" dir={dir}>
    <div className="auth-brand"><span className="brand-mark">ST</span><h1>SMART TABLE</h1><p>Restaurant order management</p></div>
    <form className="auth-card" onSubmit={signIn}><div className="eyebrow">{t.signIn}</div><label>{t.email}<input type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)} /></label><label>{t.password}<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} /></label><button className="primary" type="submit">{t.login}</button>{message && <p className="error">{message}</p>}<select className="language" value={lang} onChange={e=>{setLang(e.target.value);localStorage.setItem('st-lang',e.target.value)}}><option value="fr">Français</option><option value="en">English</option><option value="ar">العربية</option></select></form>
  </main>

  if (!profile) return <main className="auth-shell"><div className="auth-card"><p>{message || 'Chargement du profil…'}</p><button className="secondary" onClick={signOut}>{t.logout}</button></div></main>

  const isKitchen = profile.role === 'kitchen'
  return <main className="app-shell" dir={dir}>
    <aside className="sidebar"><div className="brand"><span className="brand-mark">ST</span><div><b>SMART TABLE</b><small>Restaurant workflow</small></div></div><div className="nav-label">{t.role}</div><div className="nav-item active">▦　{isKitchen ? t.kitchen : profile.role === 'waiter' ? t.waiter : t.dashboard}</div><div className="sidebar-bottom"><div className="user-chip"><span className="avatar">{(profile.display_name || 'S').slice(0,1).toUpperCase()}</span><div><b>{profile.display_name || session.user.email}</b><small>{profile.role}</small></div></div><button className="logout" onClick={signOut}>{t.logout}</button></div></aside>
    <section className="main-panel"><header className="topbar"><div><div className="eyebrow">{profile.role.toUpperCase()}</div><h1>{isKitchen ? t.kitchen : t.dashboard}</h1></div><div className="top-actions"><select value={lang} onChange={e=>{setLang(e.target.value);localStorage.setItem('st-lang',e.target.value)}}><option value="fr">FR</option><option value="en">EN</option><option value="ar">AR</option></select><button className="secondary" onClick={loadOrders}>{loading ? '…' : '↻ '+t.refresh}</button></div></header>
      <div className="stats"><article className="stat-card"><span>{t.orders}</span><strong>{orders.length}</strong><small>Total récent</small></article><article className="stat-card"><span>En cours</span><strong>{counts.active}</strong><small>Commandes actives</small></article><article className="stat-card"><span>{t.ready}</span><strong>{counts.ready}</strong><small>À récupérer</small></article><article className="stat-card"><span>{t.new}</span><strong>{counts.new}</strong><small>À traiter</small></article></div>
      <section className="orders-panel"><div className="panel-heading"><div><h2>{t.orders}</h2><p>Suivi en temps réel</p></div><span className="live"><i/> LIVE</span></div>
        {message && <p className="error">{message}</p>}
        {orders.length === 0 ? <div className="empty"><div className="empty-icon">▤</div><b>{t.noOrders}</b><p>Les commandes apparaîtront ici dès leur création.</p></div> : <div className="order-list">{orders.map(order=><article className="order-card" key={order.id}><div className="order-top"><div><span className="order-number">#{order.order_number}</span><span className="table-tag">{t.table} {order.dining_tables?.table_number ?? '—'}</span></div><span className={'status status-'+order.status?.toLowerCase()}>{statusLabel(order.status)}</span></div><div className="order-items">{(order.order_items || []).map(item=><div className="order-line" key={item.id}><span>{item.quantity} × {lang==='ar' ? item.item_name_ar : lang==='en' ? item.item_name_en : item.item_name_fr}</span><span className={'mini-status '+(item.status==='READY'?'is-ready':'')}>{statusLabel(item.status)}</span></div>)}</div><small className="order-time">{new Date(order.created_at).toLocaleString(lang==='fr'?'fr-FR':lang==='ar'?'ar-DZ':'en-GB')}</small></article>)}</div>}
      </section>
      <footer>SMART TABLE · Phase 1 · {profile.restaurant_id}</footer>
    </section>
  </main>
}

export default App
