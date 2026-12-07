import { FormEvent, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

export function SettingsPage({ adminId }: { adminId: string }) {
  const [siteName, setSiteName] = useState('Easy.Doc')
  const [maintenance, setMaintenance] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!supabase) return
    supabase
      .from('app_settings')
      .select('key,value')
      .in('key', ['site_name', 'maintenance_mode'])
      .then(({ data, error }) => {
        if (error) {
          setMessage(error.message)
          return
        }
        for (const row of data ?? []) {
          if (row.key === 'site_name' && row.value) setSiteName(String(row.value))
          if (row.key === 'maintenance_mode') setMaintenance(row.value === true || row.value === 'true')
        }
      })
  }, [])

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    const trimmed = siteName.trim()
    if (!trimmed) {
      setMessage('Please enter a website name.')
      return
    }
    setMessage('Saving…')
    const { error } = await supabase.from('app_settings').upsert(
      [
        { key: 'site_name', value: trimmed, updated_at: new Date().toISOString(), updated_by: adminId },
        { key: 'maintenance_mode', value: maintenance, updated_at: new Date().toISOString(), updated_by: adminId }
      ],
      { onConflict: 'key' }
    )
    setMessage(error ? error.message : 'Settings saved.')
  }

  return (
    <form className="panel" onSubmit={event => void onSubmit(event)}>
      <label>Website name <input value={siteName} onChange={event => setSiteName(event.target.value)} maxLength={80} required /></label>
      <label className="row">
        <input type="checkbox" checked={maintenance} onChange={event => setMaintenance(event.target.checked)} />
        Maintenance mode
      </label>
      <button type="submit">Save settings</button>
      {message && <p role="status">{message}</p>}
    </form>
  )
}
