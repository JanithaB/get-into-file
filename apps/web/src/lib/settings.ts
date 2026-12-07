import { useEffect, useState } from 'react'
import { supabase } from './supabase'

export type WebsiteSettings = {
  siteName: string
  maintenance: boolean
}

const defaults: WebsiteSettings = {
  siteName: 'Easy.Doc',
  maintenance: false
}

function asBoolean(value: unknown) {
  if (typeof value === 'boolean') return value
  if (typeof value === 'string') return value.toLowerCase() === 'true'
  return value === 1
}

export function useWebsiteSettings() {
  const [settings, setSettings] = useState<WebsiteSettings>(defaults)

  useEffect(() => {
    if (!supabase) return
    let cancelled = false
    supabase
      .from('app_settings')
      .select('key,value')
      .in('key', ['site_name', 'maintenance_mode'])
      .then(({ data, error }) => {
        if (cancelled || error || !data) return
        const next = { ...defaults }
        for (const row of data) {
          if (row.key === 'site_name' && row.value) next.siteName = String(row.value)
          if (row.key === 'maintenance_mode') next.maintenance = asBoolean(row.value)
        }
        setSettings(next)
      })
    return () => {
      cancelled = true
    }
  }, [])

  return settings
}
