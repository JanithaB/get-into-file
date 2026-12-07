import { adSlotIds, adSlotLabels, type AdSlotId } from '@easydoc/shared'
import { FormEvent, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

type Draft = {
  id: AdSlotId
  enabled: boolean
  provider: string
  publisher_id: string
  ad_slot_id: string
  image_url: string
  destination_url: string
  alt_text: string
}

function empty(id: AdSlotId): Draft {
  return {
    id,
    enabled: false,
    provider: 'adsense',
    publisher_id: '',
    ad_slot_id: '',
    image_url: '',
    destination_url: '',
    alt_text: ''
  }
}

function validUrl(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

export function AdsPage({ adminId }: { adminId: string }) {
  const [rows, setRows] = useState<Draft[]>(adSlotIds.map(empty))
  const [message, setMessage] = useState('Slots stay off until you enable them. AdSense should stay off until the site is approved.')

  useEffect(() => {
    if (!supabase) return
    supabase
      .from('ad_slots')
      .select('id,enabled,provider,publisher_id,ad_slot_id,image_url,destination_url,alt_text')
      .then(({ data, error }) => {
        if (error) {
          setMessage(error.message)
          return
        }
        setRows(current =>
          current.map(row => {
            const saved = data?.find(item => item.id === row.id)
            if (!saved) return row
            return {
              ...row,
              enabled: Boolean(saved.enabled),
              provider: saved.provider || 'adsense',
              publisher_id: saved.publisher_id ?? '',
              ad_slot_id: saved.ad_slot_id ?? '',
              image_url: saved.image_url ?? '',
              destination_url: saved.destination_url ?? '',
              alt_text: saved.alt_text ?? ''
            }
          })
        )
      })
  }, [])

  function update(id: AdSlotId, patch: Partial<Draft>) {
    setRows(current => current.map(row => (row.id === id ? { ...row, ...patch } : row)))
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    const incomplete = rows.find(row => {
      if (!row.enabled) return false
      if (row.provider === 'custom') return !validUrl(row.image_url) || !validUrl(row.destination_url)
      return !row.publisher_id.trim() || !row.ad_slot_id.trim()
    })
    if (incomplete) {
      setMessage(`${adSlotLabels[incomplete.id]} is enabled but missing its required fields.`)
      return
    }
    setMessage('Saving…')
    const { error } = await supabase.from('ad_slots').upsert(
      rows.map(row => ({
        id: row.id,
        label: adSlotLabels[row.id],
        enabled: row.enabled,
        provider: row.provider,
        publisher_id: row.publisher_id.trim() || null,
        ad_slot_id: row.ad_slot_id.trim() || null,
        image_url: row.image_url.trim() || null,
        destination_url: row.destination_url.trim() || null,
        alt_text: row.alt_text.trim() || null,
        updated_at: new Date().toISOString(),
        updated_by: adminId
      })),
      { onConflict: 'id' }
    )
    setMessage(error ? error.message : 'Advertisement settings saved.')
  }

  return (
    <form className="stack" onSubmit={event => void onSubmit(event)}>
      <p>{message}</p>
      {rows.map(row => (
        <fieldset key={row.id} className="panel">
          <legend>{adSlotLabels[row.id]}</legend>
          <label className="row">
            <input type="checkbox" checked={row.enabled} onChange={event => update(row.id, { enabled: event.target.checked })} />
            Enabled
          </label>
          <label>
            Type
            <select value={row.provider} onChange={event => update(row.id, { provider: event.target.value })}>
              <option value="adsense">Google AdSense</option>
              <option value="custom">Custom advertisement</option>
            </select>
          </label>
          {row.provider === 'adsense' ? (
            <>
              <label>Publisher ID <input value={row.publisher_id} onChange={event => update(row.id, { publisher_id: event.target.value })} placeholder="ca-pub-XXXXXXXXXXXXXXXX" /></label>
              <label>Ad slot ID <input value={row.ad_slot_id} onChange={event => update(row.id, { ad_slot_id: event.target.value })} /></label>
            </>
          ) : (
            <>
              <label>Image URL <input value={row.image_url} onChange={event => update(row.id, { image_url: event.target.value })} /></label>
              <label>Destination URL <input value={row.destination_url} onChange={event => update(row.id, { destination_url: event.target.value })} /></label>
              <label>Alternative text <input value={row.alt_text} onChange={event => update(row.id, { alt_text: event.target.value })} /></label>
            </>
          )}
        </fieldset>
      ))}
      <button type="submit">Save advertisement settings</button>
    </form>
  )
}
