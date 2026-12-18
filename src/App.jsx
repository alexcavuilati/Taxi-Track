import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowDownLeft, ArrowRight, Bell, CalendarDays, CarFront,
  Check, CheckCircle2, ChevronDown, ChevronRight, CircleAlert, Clock3,
  CloudUpload, Fuel, LayoutDashboard, LogOut, Menu,
  Plus, Search, Settings2, ShieldCheck, TrendingUp, Upload, Wallet,
  X,
} from 'lucide-react'
import { isSupabaseConfigured, supabase } from './lib/supabase'

const FIJI_TIME_ZONE = 'Pacific/Fiji'
const today = new Date()
const fijiDate = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: FIJI_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}`
}
const isoToday = fijiDate(today)
const dateAtNoonFiji = (date) => new Date(`${date}T12:00:00+12:00`)
const money = (value) => new Intl.NumberFormat('en-FJ', {
  style: 'currency', currency: 'FJD', maximumFractionDigits: 0,
}).format(Number(value) || 0)
const shortDate = (date) => dateAtNoonFiji(date).toLocaleDateString('en-FJ', {
  timeZone: FIJI_TIME_ZONE,
  day: 'numeric', month: 'short',
})
const dateFromNow = (offset) => {
  const [year, month, day] = isoToday.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + offset)).toISOString().slice(0, 10)
}
const initials = (name = '') => name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()
const daysUntil = (date) => Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${isoToday}T00:00:00Z`)) / 86400000)

const seed = {
  drivers: [
    { id: 'd1', name: 'Jone Ratu', phone: '992 4810', plate: 'LT 482', vehicle: 'Toyota Prius', daily_target: 80, fitness_expiry: dateFromNow(14) },
    { id: 'd2', name: 'Mereani Vula', phone: '840 2361', plate: 'LT 716', vehicle: 'Toyota Axio', daily_target: 75, fitness_expiry: dateFromNow(39) },
    { id: 'd3', name: 'Samu Bale', phone: '902 1784', plate: 'LT 239', vehicle: 'Toyota Prius', daily_target: 80, fitness_expiry: dateFromNow(-3) },
    { id: 'd4', name: 'Semi Koro', phone: '773 4092', plate: 'LT 105', vehicle: 'Toyota Aqua', daily_target: 70, fitness_expiry: dateFromNow(9) },
  ],
  remittances: [
    { id: 'r1', driver_id: 'd1', amount: 80, paid_at: isoToday, note: 'Cash' },
    { id: 'r2', driver_id: 'd2', amount: 75, paid_at: isoToday, note: 'M-PAiSA' },
    { id: 'r3', driver_id: 'd1', amount: 72, paid_at: dateFromNow(-1), note: 'Cash' },
    { id: 'r4', driver_id: 'd3', amount: 80, paid_at: dateFromNow(-1), note: 'Cash' },
    { id: 'r5', driver_id: 'd4', amount: 65, paid_at: dateFromNow(-1), note: 'M-PAiSA' },
  ],
  expenses: [
    { id: 'e1', category: 'Fuel', amount: 64, spent_at: isoToday, note: 'Shell, Suva' },
    { id: 'e2', category: 'Maintenance', amount: 120, spent_at: dateFromNow(-1), note: 'Oil change · LT 239' },
    { id: 'e3', category: 'Fuel', amount: 52, spent_at: dateFromNow(-2), note: 'Mobil, Nabua' },
  ],
  subscription: null,
}

const navItems = [
  { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
  { id: 'remittances', label: 'Remittances', icon: Wallet },
  { id: 'expenses', label: 'Expenses', icon: Fuel },
  { id: 'fleet', label: 'My fleet', icon: CarFront },
]

function useFleetData(user) {
  const [data, setData] = useState(() => {
    if (isSupabaseConfigured) return { drivers: [], remittances: [], expenses: [], subscription: null }
    try {
      const saved = localStorage.getItem('taxi-track-demo')
      return saved ? { ...seed, ...JSON.parse(saved) } : seed
    } catch {
      return seed
    }
  })
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    if (!supabase || !user) return
    setLoading(true)
    setError('')
    setData({ drivers: [], remittances: [], expenses: [], subscription: null })
    const [drivers, remittances, expenses, subscriptions] = await Promise.all([
      supabase.from('drivers').select('*').order('created_at', { ascending: true }),
      supabase.from('remittances').select('*').order('paid_at', { ascending: false }),
      supabase.from('expenses').select('*').order('spent_at', { ascending: false }),
      supabase.from('subscription_requests').select('*').order('created_at', { ascending: false }).limit(1),
    ])
    const issue = [drivers, remittances, expenses, subscriptions].find((result) => result.error)
    if (issue) setError(issue.error.message)
    else setData({
      drivers: drivers.data || [],
      remittances: remittances.data || [],
      expenses: expenses.data || [],
      subscription: subscriptions.data?.[0] || null,
    })
    setLoading(false)
  }, [user])

  useEffect(() => {
    if (user) reload()
  }, [user, reload])

  useEffect(() => {
    if (!isSupabaseConfigured) {
      try { localStorage.setItem('taxi-track-demo', JSON.stringify(data)) } catch { /* Local demo remains usable if storage is unavailable. */ }
    }
  }, [data])

  const create = useCallback(async (table, record, localKey) => {
    setError('')
    if (supabase && user) {
      const { error: insertError } = await supabase.from(table).insert({ ...record, owner_id: user.id })
      if (insertError) {
        setError(insertError.message)
        return false
      }
      await reload()
      return true
    }
    setData((current) => ({ ...current, [localKey]: [{ ...record, id: crypto.randomUUID() }, ...current[localKey]] }))
    return true
  }, [user, reload])

  const submitSubscription = useCallback(async (file, details) => {
    setError('')
    if (supabase && user) {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-')
      const path = `${user.id}/${Date.now()}-${safeName}`
      const { error: uploadError } = await supabase.storage.from('payment-proofs').upload(path, file, { upsert: false })
      if (uploadError) {
        setError(uploadError.message)
        return false
      }
      const { error: insertError } = await supabase.from('subscription_requests').insert({
        owner_id: user.id,
        screenshot_path: path,
        status: 'pending',
        taxi_count: details.taxi_count,
        amount_fjd: details.amount_fjd,
        payment_method: details.payment_method,
      })
      if (insertError) {
        setError(insertError.message)
        return false
      }
      await reload()
      return true
    }
    setData((current) => ({
      ...current,
      subscription: { status: 'pending', file_name: file.name, ...details },
    }))
    return true
  }, [user, reload])

  return { data, loading, error, setError, create, submitSubscription }
}

function Brand({ compact = false }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#176b4b] text-white shadow-sm">
        <CarFront size={21} strokeWidth={2.25} />
      </div>
      {!compact && <div className="leading-tight"><div className="text-[15px] font-extrabold tracking-[-.04em] text-[#18372b]">taxi<span className="text-[#20865c]">track</span></div><div className="mt-0.5 text-[9px] font-bold uppercase tracking-[.15em] text-[#8b9891]">Fiji fleet manager</div></div>}
    </div>
  )
}

function App() {
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured)
  const [page, setPage] = useState('dashboard')
  const [modal, setModal] = useState(null)
  const [search, setSearch] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const dataStore = useFleetData(user)
  const { data, loading, error, setError, create, submitSubscription } = dataStore

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false)
      return
    }
    supabase.auth.getSession().then(({ data: sessionData }) => {
      setUser(sessionData.session?.user || null)
      setAuthLoading(false)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user || null))
    return () => listener.subscription.unsubscribe()
  }, [])

  const flash = (message) => {
    setNotice(message)
    window.setTimeout(() => setNotice(''), 3500)
  }

  if (authLoading) return <div className="flex min-h-screen items-center justify-center text-sm text-[#65736c]">Loading your fleet…</div>
  if (isSupabaseConfigured && !user) return <SignIn />

  const activePage = page === 'subscription' ? 'subscription' : page
  return (
    <div className="min-h-screen bg-[#f6f7f5] text-[#17231e]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[246px] flex-col border-r border-[#e9ede9] bg-white px-5 pb-5 pt-6 lg:flex">
        <div className="px-2"><Brand /></div>
        <div className="mt-10 px-3 text-[10px] font-bold uppercase tracking-[.14em] text-[#9aa49e]">Workspace</div>
        <nav className="mt-3 space-y-1">
          {navItems.map((item) => <NavButton key={item.id} item={item} active={activePage === item.id} onClick={() => setPage(item.id)} />)}
        </nav>
        <div className="mt-8 px-3 text-[10px] font-bold uppercase tracking-[.14em] text-[#9aa49e]">Account</div>
        <nav className="mt-3">
          <button onClick={() => setPage('subscription')} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] font-semibold transition ${activePage === 'subscription' ? 'bg-[#eaf4ee] text-[#176b4b]' : 'text-[#69766f] hover:bg-[#f5f7f5]'}`}>
            <ShieldCheck size={17} /> Subscription <span className="ml-auto rounded-full bg-[#fff3d8] px-2 py-0.5 text-[9px] font-bold text-[#a06b12]">PRO</span>
          </button>
        </nav>
        <div className="mt-auto rounded-2xl bg-[#f2f7f3] p-4">
          <div className="flex items-center gap-2 text-[12px] font-bold text-[#234234]"><ShieldCheck size={15} className="text-[#20865c]" /> Built for Fiji roads</div>
          <p className="mb-0 mt-2 text-[11px] leading-relaxed text-[#7b8981]">Keep your fleet on track. From Suva to Lautoka.</p>
        </div>
        <div className="mt-4 flex items-center gap-3 border-t border-[#edf0ed] px-1 pt-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#dcece2] text-[12px] font-bold text-[#176b4b]">AK</div>
          <div className="min-w-0 flex-1"><div className="truncate text-[12px] font-bold">Amit Kumar</div><div className="text-[10px] text-[#89958e]">{user?.email || 'Fleet owner'}</div></div>
          {user && <button aria-label="Sign out" onClick={() => supabase.auth.signOut()} className="text-[#909b94] hover:text-[#176b4b]"><LogOut size={16} /></button>}
        </div>
      </aside>

      <div className="lg:pl-[246px]">
        <header className="sticky top-0 z-20 border-b border-[#e9ede9] bg-[#f6f7f5]/95 backdrop-blur-md">
          <div className="mx-auto flex h-[68px] max-w-[1440px] items-center justify-between px-4 sm:px-7 lg:px-10">
            <div className="flex items-center gap-3">
              <button onClick={() => setMenuOpen(!menuOpen)} className="rounded-lg p-2 text-[#65736c] hover:bg-white lg:hidden" aria-label="Open menu"><Menu size={20} /></button>
              <div className="lg:hidden"><Brand compact /></div>
              <div className="hidden lg:block">
                <p className="m-0 text-[11px] font-medium text-[#89958e]">{new Intl.DateTimeFormat('en-FJ', { timeZone: FIJI_TIME_ZONE, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(today)}</p>
                <h1 className="m-0 mt-0.5 text-[16px] font-extrabold tracking-[-.03em]">{pageTitle(activePage)}</h1>
              </div>
            </div>
            <div className="flex items-center gap-2 sm:gap-3">
              <label className="hidden h-9 w-[220px] items-center gap-2 rounded-xl border border-[#e8ece8] bg-white px-3 md:flex">
                <Search size={15} className="text-[#9ca69f]" />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search drivers, plates..." className="w-full bg-transparent text-[11px] outline-none placeholder:text-[#aab2ad]" />
                <kbd className="rounded border border-[#eaeeea] px-1 text-[9px] text-[#a4ada7]">⌘ K</kbd>
              </label>
              <button className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#e8ece8] bg-white text-[#69766f]" aria-label="Notifications" onClick={() => setPage('fleet')}>
                <Bell size={16} /><span className="absolute right-[8px] top-[7px] h-1.5 w-1.5 rounded-full bg-[#e49b41]" />
              </button>
              <button onClick={() => setModal({ type: 'remittance' })} className="hidden h-9 items-center gap-2 rounded-xl bg-[#176b4b] px-3.5 text-[11px] font-bold text-white shadow-sm hover:bg-[#12583e] sm:flex"><Plus size={15} /> Log remittance</button>
            </div>
          </div>
          {menuOpen && <div className="absolute left-0 right-0 top-[68px] border-b border-[#e9ede9] bg-white px-4 py-3 shadow-lg lg:hidden">{navItems.map((item) => <NavButton key={item.id} item={item} active={activePage === item.id} onClick={() => { setPage(item.id); setMenuOpen(false) }} />)}<button onClick={() => { setPage('subscription'); setMenuOpen(false) }} className="mt-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] font-semibold text-[#69766f]"><ShieldCheck size={17} /> Subscription</button></div>}
        </header>

        <main className="mx-auto max-w-[1440px] px-4 pb-28 pt-6 sm:px-7 sm:pt-8 lg:px-10 lg:pb-10">
          <div className="mb-6 lg:hidden">
            <p className="m-0 text-[11px] font-medium text-[#89958e]">{new Intl.DateTimeFormat('en-FJ', { timeZone: FIJI_TIME_ZONE, weekday: 'long', day: 'numeric', month: 'long' }).format(today)}</p>
            <h1 className="m-0 mt-1 text-[22px] font-extrabold tracking-[-.045em]">{pageTitle(activePage)}</h1>
          </div>
          {error && <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-[#f1cdca] bg-[#fff5f4] px-4 py-3 text-[12px] text-[#9b3b32]"><span>{error}</span><button aria-label="Dismiss error" onClick={() => setError('')}><X size={15} /></button></div>}
          {loading && <div className="mb-4 text-[12px] text-[#7a8780]">Syncing your fleet…</div>}
          {activePage === 'dashboard' && <Dashboard data={data} setPage={setPage} setModal={setModal} search={search} />}
          {activePage === 'remittances' && <Remittances data={data} setModal={setModal} search={search} />}
          {activePage === 'expenses' && <Expenses data={data} setModal={setModal} />}
          {activePage === 'fleet' && <Fleet data={data} setModal={setModal} search={search} />}
          {activePage === 'subscription' && <Subscription subscription={data.subscription} onSubmit={submitSubscription} flash={flash} taxiCount={data.drivers.length} />}
        </main>
      </div>

      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-20 flex border-t border-[#e8ece8] bg-white/95 px-2 pt-2 backdrop-blur-md lg:hidden">
        {[...navItems.slice(0, 4), { id: 'subscription', label: 'Account', icon: Settings2 }].map((item) => (
          <button key={item.id} onClick={() => setPage(item.id)} className={`flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl py-1.5 text-[9px] font-semibold ${activePage === item.id ? 'text-[#176b4b]' : 'text-[#8d9891]'}`}>
            <item.icon size={19} strokeWidth={activePage === item.id ? 2.4 : 1.8} /><span>{item.label}</span>
          </button>
        ))}
      </nav>
      {notice && <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-[#18372b] px-4 py-3 text-[12px] font-semibold text-white shadow-xl lg:bottom-8">{notice}</div>}
      {modal && <Modal modal={modal} close={() => setModal(null)} data={data} create={create} flash={flash} />}
    </div>
  )
}

function pageTitle(page) {
  return ({ dashboard: 'Good morning, Amit', remittances: 'Daily remittances', expenses: 'Expenses', fleet: 'My fleet', subscription: 'Subscription' })[page] || 'Overview'
}

function NavButton({ item, active, onClick }) {
  const Icon = item.icon
  return <button onClick={onClick} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] font-semibold transition ${active ? 'bg-[#eaf4ee] text-[#176b4b]' : 'text-[#69766f] hover:bg-[#f5f7f5] hover:text-[#30473a]'}`}><Icon size={17} strokeWidth={active ? 2.2 : 1.9} /><span>{item.label}</span>{active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#20865c]" />}</button>
}

function Dashboard({ data, setPage, setModal, search }) {
  const todayRemittances = data.remittances.filter((item) => item.paid_at === isoToday)
  const paidIds = new Set(todayRemittances.map((item) => item.driver_id))
  const outstanding = data.drivers.filter((driver) => !paidIds.has(driver.id))
  const totalCollected = todayRemittances.reduce((sum, item) => sum + Number(item.amount), 0)
  const week = Array.from({ length: 7 }, (_, index) => {
    const date = dateFromNow(index - 6)
    return {
      day: dateAtNoonFiji(date).toLocaleDateString('en-FJ', { timeZone: FIJI_TIME_ZONE, weekday: 'short' }),
      date,
      amount: data.remittances.filter((item) => item.paid_at === date).reduce((sum, item) => sum + Number(item.amount), 0),
    }
  })
  const maxAmount = Math.max(100, ...week.map((day) => day.amount))
  const dueFitness = data.drivers.map((driver) => ({ ...driver, days: daysUntil(driver.fitness_expiry) })).filter((driver) => driver.days <= 30).sort((a, b) => a.days - b.days)
  const recent = [...data.remittances].sort((a, b) => b.paid_at.localeCompare(a.paid_at)).slice(0, 5)
  return (
    <div className="animate-rise-in">
      <div className="mb-6 flex items-end justify-between gap-3">
        <div><p className="mb-1 text-[12px] text-[#87938b]">Here’s your fleet at a glance.</p><div className="text-[11px] font-semibold text-[#54645a]">{new Intl.DateTimeFormat('en-FJ', { timeZone: FIJI_TIME_ZONE, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(today)}</div></div>
        <button onClick={() => setModal({ type: 'remittance' })} className="flex h-10 shrink-0 items-center gap-2 rounded-xl bg-[#176b4b] px-3.5 text-[11px] font-bold text-white sm:hidden"><Plus size={15} /> Log payment</button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Collected today" value={money(totalCollected)} foot={`${todayRemittances.length} of ${data.drivers.length} drivers paid`} icon={ArrowDownLeft} tone="green" delta="+12.8%" />
        <StatCard label="Still to collect" value={money(outstanding.reduce((sum, item) => sum + Number(item.daily_target), 0))} foot={`${outstanding.length} driver${outstanding.length === 1 ? '' : 's'} outstanding`} icon={Clock3} tone="amber" />
        <StatCard label="Fuel & expenses" value={money(data.expenses.filter((item) => item.spent_at === isoToday).reduce((sum, item) => sum + Number(item.amount), 0))} foot="Today's recorded spend" icon={Fuel} tone="blue" />
        <StatCard label="Active vehicles" value={String(data.drivers.length).padStart(2, '0')} foot="All vehicles on the road" icon={CarFront} tone="purple" />
      </div>

      <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-[1.55fr_1fr]">
        <section className="rounded-2xl border border-[#e9ede9] bg-white p-4 sm:p-5">
          <div className="flex items-start justify-between"><div><h2 className="m-0 text-[14px] font-extrabold tracking-[-.02em]">Remittance overview</h2><p className="mb-0 mt-1 text-[10px] text-[#929d96]">Cash collected over the last 7 days</p></div><button className="flex items-center gap-1 rounded-lg border border-[#ebefeb] px-2.5 py-1.5 text-[10px] font-semibold text-[#718078]"><CalendarDays size={13} /> This week <ChevronDown size={12} /></button></div>
          <div className="mt-5 flex items-end gap-1">
            <span className="text-[24px] font-extrabold tracking-[-.05em]">{money(week.reduce((sum, day) => sum + day.amount, 0))}</span><span className="mb-1 ml-1 flex items-center gap-1 text-[9px] font-bold text-[#23815a]"><TrendingUp size={12} /> 8.2%</span>
          </div>
          <div className="mt-5 flex h-[150px] items-end justify-between gap-2 border-b border-[#edf0ed] px-1">
            {week.map((day, index) => <div key={day.date} className="flex h-full flex-1 flex-col items-center justify-end gap-2"><div className="relative flex w-full max-w-[36px] items-end justify-center" style={{ height: '118px' }}><div className={`w-full rounded-t-[7px] transition-all ${index === 6 ? 'bg-[#176b4b]' : 'bg-[#dcece2] hover:bg-[#9dceb0]'}`} style={{ height: `${Math.max(7, day.amount / maxAmount * 100)}%` }} title={`${day.day}: ${money(day.amount)}`} /></div><span className={`mb-[-22px] text-[9px] ${index === 6 ? 'font-bold text-[#176b4b]' : 'text-[#9aa59e]'}`}>{day.day}</span></div>)}
          </div>
          <div className="mt-7 flex items-center justify-between rounded-xl bg-[#f7f9f7] px-3 py-2.5"><div className="flex items-center gap-2 text-[10px] text-[#758178]"><span className="h-2 w-2 rounded-full bg-[#176b4b]" /> Daily target progress</div><span className="text-[10px] font-bold text-[#30473a]">{data.drivers.length ? `${Math.round(paidIds.size / data.drivers.length * 100)}%` : '0%'}</span></div>
        </section>

        <section className="rounded-2xl border border-[#e9ede9] bg-white p-4 sm:p-5">
          <div className="flex items-start justify-between"><div><h2 className="m-0 text-[14px] font-extrabold tracking-[-.02em]">Today’s drivers</h2><p className="mb-0 mt-1 text-[10px] text-[#929d96]">{todayRemittances.length} paid · {outstanding.length} pending</p></div><button onClick={() => setPage('remittances')} className="text-[10px] font-bold text-[#176b4b]">View all <ArrowRight size={12} className="ml-1 inline" /></button></div>
          <div className="mt-3 divide-y divide-[#f0f2f0]">
            {data.drivers.filter((driver) => !search || `${driver.name} ${driver.plate}`.toLowerCase().includes(search.toLowerCase())).slice(0, 5).map((driver) => {
              const payment = todayRemittances.find((item) => item.driver_id === driver.id)
              return <div key={driver.id} className="flex items-center gap-2.5 py-3">
                <Avatar name={driver.name} />
                <div className="min-w-0 flex-1"><div className="truncate text-[11px] font-bold">{driver.name}</div><div className="mt-0.5 text-[9px] text-[#929d96]">{driver.plate} · {driver.vehicle}</div></div>
                {payment ? <div className="text-right"><div className="text-[11px] font-bold">{money(payment.amount)}</div><div className="mt-0.5 flex items-center justify-end gap-1 text-[9px] font-semibold text-[#25845b]"><CheckCircle2 size={11} /> Paid</div></div>
                  : <button onClick={() => setModal({ type: 'remittance', driverId: driver.id })} className="rounded-lg border border-[#e5ece6] px-2.5 py-1.5 text-[9px] font-bold text-[#176b4b] hover:bg-[#f3f8f4]">Record</button>}
              </div>
            })}
            {!data.drivers.length && <EmptyState text="Add a driver to start tracking daily collections." />}
          </div>
        </section>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-[1.55fr_1fr]">
        <section className="rounded-2xl border border-[#e9ede9] bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between"><div><h2 className="m-0 text-[14px] font-extrabold tracking-[-.02em]">Recent remittances</h2><p className="mb-0 mt-1 text-[10px] text-[#929d96]">Latest driver payments</p></div><button onClick={() => setPage('remittances')} className="text-[10px] font-bold text-[#176b4b]">See all <ArrowRight size={12} className="ml-1 inline" /></button></div>
          <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[400px] border-collapse text-left"><thead><tr className="border-b border-[#edf0ed] text-[9px] font-semibold uppercase tracking-[.09em] text-[#a0aaa3]"><th className="pb-2.5">Driver</th><th className="pb-2.5">Date</th><th className="pb-2.5">Method</th><th className="pb-2.5 text-right">Amount</th></tr></thead><tbody>{recent.map((payment) => {
            const driver = data.drivers.find((item) => item.id === payment.driver_id)
            return <tr key={payment.id} className="border-b border-[#f3f4f3] last:border-0"><td className="py-2.5"><div className="flex items-center gap-2"><Avatar name={driver?.name || 'Driver'} small /><span className="text-[10px] font-semibold">{driver?.name || 'Unknown driver'}</span></div></td><td className="py-2.5 text-[10px] text-[#7f8c83]">{payment.paid_at === isoToday ? 'Today' : shortDate(payment.paid_at)}</td><td className="py-2.5 text-[10px] text-[#7f8c83]">{payment.note || 'Cash'}</td><td className="py-2.5 text-right text-[10px] font-bold">{money(payment.amount)}</td></tr>
          })}</tbody></table>{!recent.length && <EmptyState text="Payments will appear here once recorded." />}</div>
        </section>
        <section className="rounded-2xl border border-[#e9ede9] bg-white p-4 sm:p-5">
          <div className="flex items-start justify-between"><div><h2 className="m-0 text-[14px] font-extrabold tracking-[-.02em]">Fitness renewals</h2><p className="mb-0 mt-1 text-[10px] text-[#929d96]">LTA vehicle fitness expiry</p></div><span className="rounded-full bg-[#fff4df] px-2 py-1 text-[9px] font-bold text-[#a16c17]">{dueFitness.length} upcoming</span></div>
          <div className="mt-3 space-y-2.5">{dueFitness.slice(0, 4).map((driver) => <div key={driver.id} className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 ${driver.days <= 7 ? 'bg-[#fff4f1]' : 'bg-[#faf9f5]'}`}><div className={`flex h-8 w-8 items-center justify-center rounded-lg ${driver.days <= 7 ? 'bg-[#ffe6df] text-[#bf5a43]' : 'bg-[#fff0d6] text-[#ad7c24]'}`}><CalendarDays size={15} /></div><div className="min-w-0 flex-1"><div className="text-[10px] font-bold">{driver.plate} <span className="font-normal text-[#909a93]">· {driver.name}</span></div><div className="mt-0.5 text-[9px] text-[#929d96]">Expires {shortDate(driver.fitness_expiry)}</div></div><span className={`whitespace-nowrap text-[9px] font-bold ${driver.days <= 7 ? 'text-[#bf5a43]' : 'text-[#a16c17]'}`}>{driver.days < 0 ? 'Expired' : `${driver.days} days`}</span></div>)}
            {!dueFitness.length && <div className="rounded-xl bg-[#f1f7f3] p-4 text-[11px] text-[#5d7464]"><CheckCircle2 size={15} className="mr-1 inline text-[#228358]" /> All fitness certificates are up to date.</div>}
          </div>
          <button onClick={() => setPage('fleet')} className="mt-3 text-[10px] font-bold text-[#176b4b]">View fleet details <ChevronRight size={13} className="inline" /></button>
        </section>
      </div>
    </div>
  )
}

function StatCard({ label, value, foot, icon: Icon, tone, delta }) {
  const tones = { green: 'bg-[#e9f4ed] text-[#176b4b]', amber: 'bg-[#fff3dc] text-[#a16c17]', blue: 'bg-[#eaf2fa] text-[#4779aa]', purple: 'bg-[#f0ecf9] text-[#7659a1]' }
  return <div className="rounded-2xl border border-[#e9ede9] bg-white p-4 sm:p-[18px]"><div className="flex items-center justify-between"><span className="text-[10px] font-semibold text-[#89958e]">{label}</span><span className={`flex h-8 w-8 items-center justify-center rounded-[10px] ${tones[tone]}`}><Icon size={16} /></span></div><div className="mt-3 flex items-end gap-2"><span className="text-[23px] font-extrabold tracking-[-.055em] sm:text-[25px]">{value}</span>{delta && <span className="mb-1 text-[9px] font-bold text-[#25845b]">{delta}</span>}</div><div className="mt-1.5 text-[9px] text-[#929d96]">{foot}</div></div>
}

function Avatar({ name, small = false }) {
  const colors = ['bg-[#e4f0e8] text-[#36805a]', 'bg-[#f3e9de] text-[#a16d39]', 'bg-[#e9edf7] text-[#596eaa]', 'bg-[#f1e7ef] text-[#9d5e8a]']
  const index = [...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % colors.length
  return <div className={`flex shrink-0 items-center justify-center rounded-full font-bold ${small ? 'h-7 w-7 text-[8px]' : 'h-8 w-8 text-[9px]'} ${colors[index]}`}>{initials(name)}</div>
}

function EmptyState({ text }) {
  return <div className="py-8 text-center text-[11px] text-[#99a39d]">{text}</div>
}

function Remittances({ data, setModal, search }) {
  const [filter, setFilter] = useState('All')
  const rows = [...data.remittances].sort((a, b) => b.paid_at.localeCompare(a.paid_at)).filter((item) => {
    const driver = data.drivers.find((entry) => entry.id === item.driver_id)
    return (!search || `${driver?.name} ${driver?.plate}`.toLowerCase().includes(search.toLowerCase())) && (filter === 'All' || (filter === 'Today' ? item.paid_at === isoToday : item.paid_at !== isoToday))
  })
  const collected = data.remittances.filter((item) => item.paid_at === isoToday).reduce((sum, item) => sum + Number(item.amount), 0)
  return <div className="animate-rise-in">
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><p className="m-0 text-[12px] text-[#89958e]">Keep track of daily driver collections and missed targets.</p><button onClick={() => setModal({ type: 'remittance' })} className="flex h-10 items-center gap-2 rounded-xl bg-[#176b4b] px-3.5 text-[11px] font-bold text-white"><Plus size={15} /> Log remittance</button></div>
    <div className="mb-5 grid gap-3 sm:grid-cols-3"><SmallMetric label="Collected today" value={money(collected)} color="green" /><SmallMetric label="Payments logged" value={String(data.remittances.filter((item) => item.paid_at === isoToday).length)} color="blue" /><SmallMetric label="Outstanding drivers" value={String(data.drivers.length - new Set(data.remittances.filter((item) => item.paid_at === isoToday).map((item) => item.driver_id)).size)} color="amber" /></div>
    <section className="rounded-2xl border border-[#e9ede9] bg-white p-4 sm:p-5">
      <div className="mb-4 flex items-center justify-between"><div><h2 className="m-0 text-[14px] font-extrabold">Payment history</h2><p className="mb-0 mt-1 text-[10px] text-[#929d96]">{rows.length} records</p></div><div className="flex rounded-lg bg-[#f4f6f4] p-1">{['All', 'Today', 'Previous'].map((option) => <button key={option} onClick={() => setFilter(option)} className={`rounded-md px-2.5 py-1.5 text-[9px] font-semibold ${filter === option ? 'bg-white text-[#176b4b] shadow-sm' : 'text-[#87938b]'}`}>{option}</button>)}</div></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[560px] border-collapse text-left"><thead><tr className="border-b border-[#edf0ed] text-[9px] font-bold uppercase tracking-[.1em] text-[#a0aaa3]"><th className="pb-3">Driver</th><th className="pb-3">Vehicle</th><th className="pb-3">Date</th><th className="pb-3">Method</th><th className="pb-3 text-right">Amount</th></tr></thead><tbody>{rows.map((row) => {
        const driver = data.drivers.find((item) => item.id === row.driver_id)
        return <tr key={row.id} className="border-b border-[#f1f3f1] last:border-0"><td className="py-3"><div className="flex items-center gap-2.5"><Avatar name={driver?.name || 'Driver'} /><span className="text-[11px] font-bold">{driver?.name || 'Unknown driver'}</span></div></td><td className="py-3 text-[10px] text-[#758178]">{driver?.plate || '—'}</td><td className="py-3 text-[10px] text-[#758178]">{row.paid_at === isoToday ? 'Today' : shortDate(row.paid_at)}</td><td className="py-3"><span className="rounded-md bg-[#f5f7f5] px-2 py-1 text-[9px] font-semibold text-[#708077]">{row.note || 'Cash'}</span></td><td className="py-3 text-right text-[11px] font-bold">{money(row.amount)}</td></tr>
      })}</tbody></table>{!rows.length && <EmptyState text="No remittances match this view." />}</div>
    </section>
  </div>
}

function SmallMetric({ label, value, color }) {
  const c = { green: 'text-[#176b4b]', blue: 'text-[#4779aa]', amber: 'text-[#a16c17]' }
  return <div className="rounded-2xl border border-[#e9ede9] bg-white p-4"><div className="text-[10px] font-semibold text-[#89958e]">{label}</div><div className={`mt-2 text-[22px] font-extrabold tracking-[-.05em] ${c[color]}`}>{value}</div></div>
}

function Expenses({ data, setModal }) {
  const total = data.expenses.reduce((sum, item) => sum + Number(item.amount), 0)
  const fuel = data.expenses.filter((item) => item.category === 'Fuel').reduce((sum, item) => sum + Number(item.amount), 0)
  const latest = [...data.expenses].sort((a, b) => b.spent_at.localeCompare(a.spent_at))
  return <div className="animate-rise-in">
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><p className="m-0 text-[12px] text-[#89958e]">Log fuel fills, maintenance and other day-to-day fleet costs.</p><button onClick={() => setModal({ type: 'expense' })} className="flex h-10 items-center gap-2 rounded-xl bg-[#176b4b] px-3.5 text-[11px] font-bold text-white"><Plus size={15} /> Add expense</button></div>
    <div className="mb-5 grid gap-3 sm:grid-cols-3"><SmallMetric label="Total recorded" value={money(total)} color="green" /><SmallMetric label="Fuel expenses" value={money(fuel)} color="blue" /><SmallMetric label="Transactions" value={String(data.expenses.length)} color="amber" /></div>
    <section className="rounded-2xl border border-[#e9ede9] bg-white p-4 sm:p-5"><div className="mb-4"><h2 className="m-0 text-[14px] font-extrabold">Expense history</h2><p className="mb-0 mt-1 text-[10px] text-[#929d96]">All fleet expenses</p></div><div className="overflow-x-auto"><table className="w-full min-w-[510px] border-collapse text-left"><thead><tr className="border-b border-[#edf0ed] text-[9px] font-bold uppercase tracking-[.1em] text-[#a0aaa3]"><th className="pb-3">Description</th><th className="pb-3">Category</th><th className="pb-3">Date</th><th className="pb-3 text-right">Amount</th></tr></thead><tbody>{latest.map((item) => <tr key={item.id} className="border-b border-[#f1f3f1] last:border-0"><td className="py-3"><div className="flex items-center gap-2.5"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#eaf2fa] text-[#4779aa]"><Fuel size={15} /></span><span className="text-[11px] font-semibold">{item.note || item.category}</span></div></td><td className="py-3"><span className="rounded-md bg-[#f5f7f5] px-2 py-1 text-[9px] font-semibold text-[#708077]">{item.category}</span></td><td className="py-3 text-[10px] text-[#758178]">{item.spent_at === isoToday ? 'Today' : shortDate(item.spent_at)}</td><td className="py-3 text-right text-[11px] font-bold">{money(item.amount)}</td></tr>)}</tbody></table>{!latest.length && <EmptyState text="No expenses recorded yet." />}</div></section>
  </div>
}

function Fleet({ data, setModal, search }) {
  const filtered = data.drivers.filter((driver) => !search || `${driver.name} ${driver.plate} ${driver.vehicle}`.toLowerCase().includes(search.toLowerCase()))
  return <div className="animate-rise-in">
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><p className="m-0 text-[12px] text-[#89958e]">Drivers, vehicles and LTA fitness certificate dates.</p><button onClick={() => setModal({ type: 'driver' })} className="flex h-10 items-center gap-2 rounded-xl bg-[#176b4b] px-3.5 text-[11px] font-bold text-white"><Plus size={15} /> Add driver</button></div>
    <div className="mb-5 grid gap-3 sm:grid-cols-3"><SmallMetric label="Vehicles in fleet" value={String(data.drivers.length)} color="green" /><SmallMetric label="Renewal due in 30 days" value={String(data.drivers.filter((driver) => daysUntil(driver.fitness_expiry) <= 30).length)} color="amber" /><SmallMetric label="Daily target" value={money(data.drivers.reduce((sum, item) => sum + Number(item.daily_target), 0))} color="blue" /></div>
    <section className="rounded-2xl border border-[#e9ede9] bg-white p-4 sm:p-5"><div className="mb-4"><h2 className="m-0 text-[14px] font-extrabold">Your drivers</h2><p className="mb-0 mt-1 text-[10px] text-[#929d96]">{filtered.length} vehicles registered</p></div><div className="grid gap-3 md:grid-cols-2">{filtered.map((driver) => {
      const days = daysUntil(driver.fitness_expiry)
      return <article key={driver.id} className="rounded-xl border border-[#edf0ed] p-4"><div className="flex items-start gap-3"><Avatar name={driver.name} /><div className="min-w-0 flex-1"><div className="text-[12px] font-bold">{driver.name}</div><div className="mt-0.5 text-[10px] text-[#8e9992]">{driver.phone || 'No phone number'}</div></div><span className="rounded-lg bg-[#f1f6f2] px-2 py-1 text-[10px] font-bold text-[#3d6650]">{driver.plate}</span></div><div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#f0f2f0] pt-3"><div><div className="text-[9px] font-semibold uppercase tracking-wide text-[#9ba59e]">Vehicle</div><div className="mt-1 text-[10px] font-semibold">{driver.vehicle || '—'}</div></div><div><div className="text-[9px] font-semibold uppercase tracking-wide text-[#9ba59e]">Daily target</div><div className="mt-1 text-[10px] font-semibold">{money(driver.daily_target)}</div></div><div className="col-span-2 flex items-center justify-between rounded-lg bg-[#faf9f5] px-2.5 py-2"><span className="flex items-center gap-1.5 text-[10px] text-[#7f8b82]"><CalendarDays size={13} /> LTA fitness expiry</span><span className={`text-[10px] font-bold ${days < 30 ? 'text-[#b97922]' : 'text-[#4d7759]'}`}>{shortDate(driver.fitness_expiry)} {days < 0 ? '(expired)' : days < 30 ? `· ${days} days` : ''}</span></div></div></article>
    })}{!filtered.length && <div className="col-span-full"><EmptyState text="No drivers yet. Add your first driver to get started." /></div>}</div></section>
  </div>
}

function Subscription({ subscription, onSubmit, flash, taxiCount: fleetTaxiCount }) {
  const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [taxiCount, setTaxiCount] = useState(Math.max(1, fleetTaxiCount))
  const [paymentMethod, setPaymentMethod] = useState('My Cash')
  const inputRef = useRef(null)
  const amount = taxiCount * 20
  const expiresAt = subscription?.expires_at ? new Date(subscription.expires_at) : null
  const daysRemaining = expiresAt ? Math.ceil((expiresAt.getTime() - Date.now()) / 86400000) : null
  const expiryLabel = expiresAt?.toLocaleDateString('en-FJ', {
    timeZone: FIJI_TIME_ZONE, day: 'numeric', month: 'long', year: 'numeric',
  })
  const send = async (event) => {
    event.preventDefault()
    if (!file) return
    setBusy(true)
    const success = await onSubmit(file, {
      taxi_count: taxiCount,
      amount_fjd: amount,
      payment_method: paymentMethod,
    })
    setBusy(false)
    if (success) {
      setFile(null)
      if (inputRef.current) inputRef.current.value = ''
      flash('Payment screenshot submitted for review.')
    }
  }
  return <div className="animate-rise-in">
    <div className="mb-5"><p className="m-0 text-[12px] text-[#89958e]">Sign up, pay for your taxis, and get 31 days of TaxiTrack access after your payment is confirmed.</p></div>
    <div className="grid gap-5 xl:grid-cols-[1fr_1.2fr]">
      <section className="overflow-hidden rounded-2xl bg-[#18372b] p-5 text-white sm:p-7">
        <div className="flex items-center justify-between"><span className="rounded-full bg-white/10 px-3 py-1 text-[9px] font-bold uppercase tracking-[.15em] text-[#c8dfd0]">TaxiTrack Pro</span><ShieldCheck size={20} className="text-[#75c398]" /></div>
        <h2 className="mb-0 mt-8 text-[26px] font-extrabold tracking-[-.05em]">Your fleet, <span className="text-[#77c99a]">under control.</span></h2>
        <p className="mb-0 mt-2 max-w-[360px] text-[11px] leading-relaxed text-[#c3d3c9]">Everything you need to run a smoother taxi business in Fiji.</p>
        <div className="mt-7 space-y-3">{['Unlimited driver & vehicle records', 'Daily cash remittance tracking', 'Fuel and fleet expense history', 'LTA fitness expiry reminders'].map((feature) => <div key={feature} className="flex items-center gap-2 text-[11px] text-[#e2eee6]"><span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#2a6145] text-[#9be0b4]"><Check size={12} /></span>{feature}</div>)}</div>
        <div className="mt-8 flex items-end justify-between border-t border-white/10 pt-5"><div><span className="text-[25px] font-extrabold tracking-[-.05em]">FJ$20</span><span className="ml-1 text-[10px] text-[#b4c8bb]">/ taxi / 31 days</span></div><div className="text-right text-[9px] leading-relaxed text-[#b4c8bb]">About FJ$0.65 per taxi per day<br />Renew every 31 days</div></div>
      </section>
      <section className="rounded-2xl border border-[#e9ede9] bg-white p-5 sm:p-7">
        <div className="flex items-center gap-2"><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#eaf4ee] text-[#176b4b]"><Wallet size={17} /></div><div><h2 className="m-0 text-[14px] font-extrabold">Activate your subscription</h2><p className="m-0 mt-0.5 text-[10px] text-[#929d96]">Choose a payment option, then upload your receipt</p></div></div>
        {subscription?.status === 'pending' && <div className="mt-5 flex items-start gap-2 rounded-xl border border-[#f1dba9] bg-[#fff9e9] p-3 text-[10px] leading-relaxed text-[#8c671c]"><Clock3 size={15} className="mt-0.5 shrink-0" /><span><b>Payment under review.</b> We’ve received {subscription.file_name ? `“${subscription.file_name}”` : 'your screenshot'} for {subscription.taxi_count || 1} taxi{subscription.taxi_count === 1 ? '' : 's'} ({money(subscription.amount_fjd || 20)}) via {subscription.payment_method || 'your selected method'}. Your 31 days start once payment is confirmed.</span></div>}
        {subscription?.status === 'active' && <div className="mt-5 flex items-start gap-2 rounded-xl border border-[#cce7d4] bg-[#f1faf3] p-3 text-[10px] leading-relaxed text-[#36764d]"><CheckCircle2 size={15} className="mt-0.5 shrink-0" /><span><b>Subscription active.</b> {expiryLabel ? daysRemaining > 0 ? `Your 31-day access runs until ${expiryLabel} (${daysRemaining} days left).` : `Your 31-day access ended ${expiryLabel}. Payment is due now.` : 'Your fleet is ready to go.'} Payment is due every 31 days.</span></div>}
        {subscription?.status === 'rejected' && <div className="mt-5 flex items-start gap-2 rounded-xl border border-[#f1cdca] bg-[#fff5f4] p-3 text-[10px] leading-relaxed text-[#9b3b32]"><CircleAlert size={15} className="mt-0.5 shrink-0" /><span><b>Payment needs review.</b> Please check your payment and submit a new screenshot.</span></div>}
        <div className="mt-5 rounded-xl bg-[#f7f9f7] p-4"><div className="text-[10px] font-bold text-[#45564a]">1. Pay after signing up</div><p className="mb-3 mt-1.5 text-[10px] leading-relaxed text-[#7f8b82]">FJ$20 per taxi gives you exactly 31 days of access. Your next payment is due 31 days after activation.</p><div className="space-y-2"><button type="button" onClick={() => setPaymentMethod('My Cash')} className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left ${paymentMethod === 'My Cash' ? 'border-[#7eb493] bg-[#f5faf6]' : 'border-[#e8ece8] bg-white'}`}><span className="text-[10px] font-bold text-[#344b3b]">My Cash</span><span className="font-mono text-[12px] font-bold tracking-wider text-[#204832]">7228698</span></button><button type="button" onClick={() => setPaymentMethod('M-PAiSA')} className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left ${paymentMethod === 'M-PAiSA' ? 'border-[#7eb493] bg-[#f5faf6]' : 'border-[#e8ece8] bg-white'}`}><span className="text-[10px] font-bold text-[#344b3b]">M-PAiSA</span><span className="font-mono text-[12px] font-bold tracking-wider text-[#204832]">8317210</span></button></div><label className="mt-3 block text-[10px] font-bold text-[#45564a]">Number of taxis<input type="number" min="1" step="1" required value={taxiCount} onChange={(event) => setTaxiCount(Math.max(1, Number(event.target.value) || 1))} className={inputClass} /></label><div className="mt-2 flex items-center justify-between rounded-lg bg-white px-3 py-2"><span className="text-[10px] text-[#718078]">Total for 31 days</span><span className="text-[12px] font-extrabold text-[#176b4b]">{money(amount)}</span></div></div>
        <form onSubmit={send} className="mt-4"><div className="mb-2 text-[10px] font-bold text-[#45564a]">2. Upload your payment screenshot</div><input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(event) => {
          const selected = event.target.files?.[0] || null
          if (selected && (!['image/png', 'image/jpeg', 'image/webp'].includes(selected.type) || selected.size > 5 * 1024 * 1024)) {
            setFile(null)
            event.target.value = ''
            flash('Choose a PNG, JPG or WebP image under 5 MB.')
            return
          }
          setFile(selected)
        }} />
          <button type="button" onClick={() => inputRef.current?.click()} className="flex min-h-[112px] w-full flex-col items-center justify-center rounded-xl border border-dashed border-[#cdd8cf] bg-[#fbfcfb] px-4 py-4 text-center hover:border-[#60a27a] hover:bg-[#f6faf6]"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#eaf4ee] text-[#32815a]"><CloudUpload size={19} /></span><span className="mt-2 text-[10px] font-bold text-[#46584b]">{file ? file.name : 'Tap to choose a screenshot'}</span><span className="mt-1 text-[9px] text-[#9aa49e]">PNG, JPG or WebP · Max 5 MB</span></button>
          <button disabled={!file || busy} className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#176b4b] text-[11px] font-bold text-white disabled:cursor-not-allowed disabled:opacity-45">{busy ? 'Submitting…' : <><Upload size={14} /> Submit for activation</>}</button>
        </form>
        <p className="mb-0 mt-3 text-center text-[9px] leading-relaxed text-[#99a39d]">Your payment proof is shared securely with our team for review.</p>
      </section>
    </div>
  </div>
}

function Modal({ modal, close, data, create, flash }) {
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [form, setForm] = useState({
    driver_id: modal.driverId || data.drivers[0]?.id || '',
    amount: modal.type === 'remittance' ? (modal.driverId ? data.drivers.find((driver) => driver.id === modal.driverId)?.daily_target || '' : data.drivers[0]?.daily_target || '') : '',
    note: 'Cash', paid_at: isoToday, category: 'Fuel', spent_at: isoToday,
    name: '', phone: '', plate: '', vehicle: '', daily_target: '', fitness_expiry: '',
  })
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }))
  const title = { remittance: 'Log driver remittance', expense: 'Add fleet expense', driver: 'Add a driver' }[modal.type]
  const submit = async (event) => {
    event.preventDefault()
    setSaving(true)
    setFormError('')
    let success
    if (modal.type === 'remittance') {
      success = await create('remittances', { driver_id: form.driver_id, amount: Number(form.amount), note: form.note, paid_at: form.paid_at }, 'remittances')
    } else if (modal.type === 'expense') {
      success = await create('expenses', { category: form.category, amount: Number(form.amount), note: form.description, spent_at: form.spent_at }, 'expenses')
    } else {
      success = await create('drivers', { name: form.name, phone: form.phone, plate: form.plate, vehicle: form.vehicle, daily_target: Number(form.daily_target), fitness_expiry: form.fitness_expiry }, 'drivers')
    }
    setSaving(false)
    if (!success) {
      setFormError('Could not save this record. Check the connection and try again.')
      return
    }
    close()
    flash(modal.type === 'remittance' ? 'Remittance recorded.' : modal.type === 'expense' ? 'Expense added.' : 'Driver added to your fleet.')
  }
  return <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#16221c]/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) close() }}>
    <section className="max-h-[92vh] w-full overflow-y-auto rounded-t-[24px] bg-white p-5 shadow-2xl sm:max-w-[430px] sm:rounded-2xl sm:p-6">
      <div className="mb-5 flex items-start justify-between"><div><h2 className="m-0 text-[17px] font-extrabold tracking-[-.03em]">{title}</h2><p className="m-0 mt-1 text-[10px] text-[#929d96]">Add a record to your fleet activity.</p></div><button onClick={close} className="rounded-lg p-1.5 text-[#8d9891] hover:bg-[#f4f6f4]" aria-label="Close dialog"><X size={18} /></button></div>
      {formError && <p className="mb-3 rounded-lg bg-[#fff3f1] px-3 py-2 text-[10px] text-[#a44036]">{formError}</p>}
      {modal.type === 'remittance' && <form onSubmit={submit} className="space-y-3.5">
        <Field label="Driver"><select required value={form.driver_id} onChange={(e) => { update('driver_id', e.target.value); update('amount', data.drivers.find((driver) => driver.id === e.target.value)?.daily_target || '') }} className={inputClass}><option value="" disabled>Select a driver</option>{data.drivers.map((driver) => <option key={driver.id} value={driver.id}>{driver.name} · {driver.plate}</option>)}</select></Field>
        <Field label="Amount (FJD)"><input required type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => update('amount', e.target.value)} className={inputClass} placeholder="80" /></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Payment method"><select value={form.note} onChange={(e) => update('note', e.target.value)} className={inputClass}><option>Cash</option><option>M-PAiSA</option><option>Bank transfer</option></select></Field><Field label="Date"><input required type="date" value={form.paid_at} onChange={(e) => update('paid_at', e.target.value)} className={inputClass} /></Field></div>
        <button disabled={!data.drivers.length || saving} className={submitClass}>{saving ? 'Saving…' : 'Save remittance'}</button>
      </form>}
      {modal.type === 'expense' && <form onSubmit={submit} className="space-y-3.5">
        <Field label="Category"><select value={form.category} onChange={(e) => update('category', e.target.value)} className={inputClass}><option>Fuel</option><option>Maintenance</option><option>Insurance</option><option>Licensing</option><option>Other</option></select></Field>
        <Field label="Description"><input required value={form.description || ''} onChange={(e) => update('description', e.target.value)} className={inputClass} placeholder="e.g. Fuel fill · Shell Suva" /></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Amount (FJD)"><input required type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => update('amount', e.target.value)} className={inputClass} placeholder="64" /></Field><Field label="Date"><input required type="date" value={form.spent_at} onChange={(e) => update('spent_at', e.target.value)} className={inputClass} /></Field></div>
        <button disabled={saving} className={submitClass}>{saving ? 'Saving…' : 'Save expense'}</button>
      </form>}
      {modal.type === 'driver' && <form onSubmit={submit} className="space-y-3.5">
        <Field label="Driver name"><input required value={form.name} onChange={(e) => update('name', e.target.value)} className={inputClass} placeholder="e.g. Jone Ratu" /></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Phone"><input value={form.phone} onChange={(e) => update('phone', e.target.value)} className={inputClass} placeholder="992 0000" /></Field><Field label="Vehicle plate"><input required value={form.plate} onChange={(e) => update('plate', e.target.value.toUpperCase())} className={inputClass} placeholder="LT 482" /></Field></div>
        <Field label="Vehicle model"><input required value={form.vehicle} onChange={(e) => update('vehicle', e.target.value)} className={inputClass} placeholder="Toyota Prius" /></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Daily target (FJD)"><input required type="number" min="0" value={form.daily_target} onChange={(e) => update('daily_target', e.target.value)} className={inputClass} placeholder="80" /></Field><Field label="LTA fitness expiry"><input required type="date" value={form.fitness_expiry} onChange={(e) => update('fitness_expiry', e.target.value)} className={inputClass} /></Field></div>
        <button disabled={saving} className={submitClass}>{saving ? 'Saving…' : 'Add to fleet'}</button>
      </form>}
    </section>
  </div>
}

const inputClass = 'mt-1.5 h-10 w-full rounded-lg border border-[#e3e9e4] bg-white px-3 text-[11px] text-[#283b2e] outline-none focus:border-[#65a17b] focus:ring-2 focus:ring-[#eaf4ee]'
const submitClass = 'mt-2 flex h-10 w-full items-center justify-center rounded-xl bg-[#176b4b] text-[11px] font-bold text-white hover:bg-[#12583e] disabled:opacity-50'

function Field({ label, children }) {
  return <label className="block text-[10px] font-bold text-[#526258]">{label}{children}</label>
}

function SignIn() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const sendLink = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    const { error: authError } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin } })
    setBusy(false)
    if (authError) setError(authError.message)
    else setSent(true)
  }
  return <div className="flex min-h-screen items-center justify-center bg-[#f6f7f5] p-4">
    <div className="w-full max-w-[390px] rounded-2xl border border-[#e9ede9] bg-white p-7 shadow-sm">
      <Brand />
      {!sent ? <><h1 className="mb-0 mt-8 text-[22px] font-extrabold tracking-[-.05em]">Welcome back.</h1><p className="mb-0 mt-2 text-[12px] leading-relaxed text-[#87938b]">Enter your email and we’ll send you a secure sign-in link.</p>
        {error && <p className="mt-4 rounded-lg bg-[#fff3f1] px-3 py-2 text-[10px] text-[#a44036]">{error}</p>}
        <form onSubmit={sendLink} className="mt-5"><label className="text-[10px] font-bold text-[#526258]">Email address<input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} className={`${inputClass} mt-1.5`} placeholder="you@example.com" /></label><button disabled={busy} className={`${submitClass} mt-4`}>{busy ? 'Sending link…' : 'Send sign-in link'}</button></form>
        <p className="mb-0 mt-5 text-center text-[9px] leading-relaxed text-[#a0aaa3]">Your fleet data is private and only visible to your account.</p>
      </> : <div className="py-7 text-center"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#eaf4ee] text-[#176b4b]"><CheckCircle2 size={24} /></div><h1 className="mb-0 mt-4 text-[19px] font-extrabold">Check your inbox</h1><p className="mb-0 mt-2 text-[11px] leading-relaxed text-[#87938b]">We sent a secure sign-in link to <b className="text-[#3e5144]">{email}</b>.</p></div>}
    </div>
  </div>
}

export default App
