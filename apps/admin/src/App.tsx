import type { User } from '@supabase/supabase-js'
import { FormEvent, useEffect, useState } from 'react'
import { isAdmin, supabase } from './lib/supabase'
import { AdsPage } from './pages/AdsPage'
import { AnalyticsPage } from './pages/AnalyticsPage'
import { FeedbackPage } from './pages/FeedbackPage'
import { SettingsPage } from './pages/SettingsPage'

const pages = [
  ['overview', 'Overview'],
  ['ads', 'Advertisements'],
  ['feedback', 'Feedback'],
  ['analytics', 'Analytics'],
  ['settings', 'Settings']
] as const

type Page = (typeof pages)[number][0]

export function App() {
  const [user, setUser] = useState<User | null>(null)
  const [ready, setReady] = useState(false)
  const [page, setPage] = useState<Page>('overview')
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!supabase) {
      setReady(true)
      return
    }
    supabase.auth.getSession().then(({ data }) => {
      const next = data.session?.user ?? null
      setUser(next && isAdmin(next.app_metadata?.role) ? next : null)
      setReady(true)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const next = session?.user ?? null
      if (next && !isAdmin(next.app_metadata?.role)) {
        void supabase?.auth.signOut()
        setMessage('This account is not authorised as an Easy.Doc administrator.')
        setUser(null)
        return
      }
      setUser(next)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  if (!ready) return <p className="center">Loading…</p>
  if (!supabase) return <p className="center">Supabase is not configured. Add the repository .env file.</p>
  const client = supabase
  if (!user) return <Login message={message} setMessage={setMessage} />

  return (
    <div className="admin-shell">
      <aside>
        <img src="/easydoc-logo.png" alt="Easy.Doc" />
        {pages.map(([id, label]) => (
          <button key={id} type="button" className={page === id ? 'active' : ''} onClick={() => setPage(id)}>
            {label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => void client.auth.signOut()}
        >
          Sign out
        </button>
      </aside>
      <main>
        <header>
          <strong>{pages.find(item => item[0] === page)?.[1]}</strong>
          <span>{user.email}</span>
        </header>
        {page === 'overview' && <AnalyticsPage overview />}
        {page === 'ads' && <AdsPage adminId={user.id} />}
        {page === 'feedback' && <FeedbackPage />}
        {page === 'analytics' && <AnalyticsPage />}
        {page === 'settings' && <SettingsPage adminId={user.id} />}
      </main>
    </div>
  )
}

function Login({ message, setMessage }: { message: string; setMessage: (value: string) => void }) {
  const [pending, setPending] = useState(false)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    const data = new FormData(event.currentTarget)
    setPending(true)
    setMessage('Signing in…')
    const { error } = await supabase.auth.signInWithPassword({
      email: String(data.get('email') ?? ''),
      password: String(data.get('password') ?? '')
    })
    setPending(false)
    setMessage(error ? error.message : '')
  }

  return (
    <form className="login" onSubmit={event => void onSubmit(event)}>
      <img src="/easydoc-logo.png" alt="Easy.Doc" />
      <h1>Admin access</h1>
      <label>Email <input name="email" type="email" required autoComplete="username" /></label>
      <label>Password <input name="password" type="password" required autoComplete="current-password" /></label>
      <button type="submit" disabled={pending}>Sign in</button>
      {message && <p role="status">{message}</p>}
    </form>
  )
}
