import { feedbackStatuses, type FeedbackStatus } from '@easydoc/shared'
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

type Row = {
  id: string
  category: string
  name: string | null
  message: string
  status: FeedbackStatus
  created_at: string
}

export function FeedbackPage() {
  const [rows, setRows] = useState<Row[]>([])
  const [filter, setFilter] = useState('all')
  const [message, setMessage] = useState('Loading feedback…')

  async function load() {
    if (!supabase) return
    const { data, error } = await supabase
      .from('user_feedback')
      .select('id,category,name,message,status,created_at')
      .order('created_at', { ascending: false })
    if (error) {
      setMessage(error.message)
      return
    }
    setRows((data ?? []) as Row[])
    setMessage(`${data?.length ?? 0} submission(s) loaded.`)
  }

  useEffect(() => {
    void load()
  }, [])

  const visible = filter === 'all' ? rows : rows.filter(row => row.status === filter)

  async function updateStatus(id: string, status: FeedbackStatus) {
    if (!supabase) return
    const { error } = await supabase.from('user_feedback').update({ status }).eq('id', id)
    setMessage(error ? error.message : 'Feedback status updated.')
    if (!error) await load()
  }

  async function remove(id: string) {
    if (!supabase || !window.confirm('Delete this feedback? This cannot be undone.')) return
    const { error } = await supabase.from('user_feedback').delete().eq('id', id)
    setMessage(error ? error.message : 'Feedback deleted.')
    if (!error) await load()
  }

  return (
    <section className="stack">
      <div className="row">
        <label>
          Filter
          <select value={filter} onChange={event => setFilter(event.target.value)}>
            <option value="all">All statuses</option>
            {feedbackStatuses.map(status => (
              <option key={status} value={status}>{status}</option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => void load()}>Refresh</button>
        <span>{message}</span>
      </div>
      <div className="stats">
        <span>Total {rows.length}</span>
        <span>New {rows.filter(row => row.status === 'new').length}</span>
        <span>Reviewed {rows.filter(row => row.status === 'reviewed').length}</span>
        <span>Resolved {rows.filter(row => row.status === 'resolved').length}</span>
      </div>
      {visible.map(row => (
        <article key={row.id} className="panel">
          <header className="row">
            <strong>{row.category.replaceAll('_', ' ')}</strong>
            <time>{new Date(row.created_at).toLocaleString()}</time>
          </header>
          <p>{row.name ? `From: ${row.name}` : 'Anonymous visitor'}</p>
          <p>{row.message}</p>
          <div className="row">
            <select value={row.status} onChange={event => void updateStatus(row.id, event.target.value as FeedbackStatus)}>
              {feedbackStatuses.map(status => (
                <option key={status} value={status}>{status}</option>
              ))}
            </select>
            <button type="button" onClick={() => void remove(row.id)}>Delete</button>
          </div>
        </article>
      ))}
    </section>
  )
}
