import { supabase } from './supabase'

const visitorKey = 'easydoc-analytics-visitor-id'

function visitorId() {
  try {
    const existing = localStorage.getItem(visitorKey)
    if (existing) return existing
    const id = crypto.randomUUID()
    localStorage.setItem(visitorKey, id)
    return id
  } catch {
    return crypto.randomUUID()
  }
}

const id = visitorId()

export function recordAnalyticsEvent(eventType: string) {
  if (!supabase) return
  const allowed =
    eventType === 'page_view' ||
    eventType.endsWith('_attempt') ||
    eventType.endsWith('_success') ||
    eventType.endsWith('_failure') ||
    /^(tool_open|tool_success):[a-z0-9-]+$/.test(eventType)
  if (!allowed) return

  void supabase
    .from('analytics_events')
    .insert([{ event_type: eventType, visitor_id: id, page_path: window.location.pathname }])
    .then(({ error }) => {
      if (error) console.warn('Easy.Doc analytics event was not recorded:', error.message)
    })
}
