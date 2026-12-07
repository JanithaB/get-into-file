import { tools } from '@easydoc/shared'
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

type EventRow = { event_type: string; visitor_id: string | null; created_at: string }

export function AnalyticsPage({ overview = false }: { overview?: boolean }) {
  const [range, setRange] = useState(overview ? '30' : '7')
  const [rows, setRows] = useState<EventRow[]>([])
  const [message, setMessage] = useState('Loading analytics…')

  async function load(days: string) {
    if (!supabase) return
    const start = new Date()
    start.setDate(start.getDate() - (Number(days) - 1))
    start.setHours(0, 0, 0, 0)
    const { data, error } = await supabase
      .from('analytics_events')
      .select('event_type,visitor_id,created_at')
      .gte('created_at', start.toISOString())
      .order('created_at', { ascending: false })
      .limit(5000)
    if (error) {
      setMessage(error.message)
      return
    }
    setRows((data ?? []) as EventRow[])
    setMessage(`${data?.length ?? 0} events in the last ${days} days.`)
  }

  useEffect(() => {
    void load(range)
  }, [range])

  const pageViews = rows.filter(row => row.event_type === 'page_view')
  const visitors = new Set(pageViews.map(row => row.visitor_id).filter(Boolean))
  const merges = rows.filter(row => row.event_type === 'merge_attempt').length
  const successes = rows.filter(row => row.event_type === 'merge_success').length
  const counts = tools.map(tool => ({
    label: tool.label,
    count: rows.filter(row => row.event_type === `tool_open:${tool.id}`).length
  }))

  return (
    <section className="stack">
      <div className="row">
        <label>
          Period
          <select value={range} onChange={event => setRange(event.target.value)}>
            <option value="1">Today</option>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
          </select>
        </label>
        <button type="button" onClick={() => void load(range)}>Refresh</button>
        <span>{message}</span>
      </div>
      <div className="stats">
        <span>Visitors {visitors.size}</span>
        <span>Page views {pageViews.length}</span>
        <span>Merge attempts {merges}</span>
        <span>Successful merges {successes}</span>
      </div>
      {!overview && (
        <div className="stack">
          {counts.map(tool => (
            <div key={tool.label} className="bar-row">
              <span>{tool.label}</span>
              <div className="bar"><div style={{ width: `${counts[0] ? (tool.count / Math.max(1, ...counts.map(item => item.count))) * 100 : 0}%` }} /></div>
              <strong>{tool.count}</strong>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
