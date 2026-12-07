import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

export type AdSlot = {
  id: string
  enabled: boolean
  provider: string
  publisher_id: string | null
  ad_slot_id: string | null
  image_url: string | null
  destination_url: string | null
  alt_text: string | null
}

export function useAdSlots() {
  const [slots, setSlots] = useState<AdSlot[]>([])

  useEffect(() => {
    if (!supabase) return
    supabase
      .from('ad_slots')
      .select('id,enabled,provider,publisher_id,ad_slot_id,image_url,destination_url,alt_text')
      .eq('enabled', true)
      .then(({ data }) => {
        if (data) setSlots(data as AdSlot[])
      })
  }, [])

  return slots
}

function safeUrl(value: string | null) {
  if (!value) return null
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null
  } catch {
    return null
  }
}

function loadAdsense(publisherId: string) {
  if (document.querySelector('script[data-easydoc-adsense]')) return
  const script = document.createElement('script')
  script.async = true
  script.dataset.easydocAdsense = publisherId
  script.crossOrigin = 'anonymous'
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(publisherId)}`
  document.head.appendChild(script)
}

function AdUnit({ slot }: { slot: AdSlot }) {
  useEffect(() => {
    if (slot.provider !== 'adsense') return
    const publisherId = slot.publisher_id?.trim() ?? ''
    const adSlotId = slot.ad_slot_id?.trim() ?? ''
    if (!/^ca-pub-\d+$/.test(publisherId) || !/^\d+$/.test(adSlotId)) return
    loadAdsense(publisherId)
    try {
      ;(window.adsbygoogle = window.adsbygoogle || []).push({})
    } catch (error) {
      console.warn('Easy.Doc: AdSense could not display this advertisement:', error)
    }
  }, [slot])

  if (slot.provider === 'custom') {
    const imageUrl = safeUrl(slot.image_url)
    const destinationUrl = safeUrl(slot.destination_url)
    if (!imageUrl || !destinationUrl) return null
    return (
      <a href={destinationUrl} target="_blank" rel="noopener noreferrer sponsored">
        <img src={imageUrl} alt={slot.alt_text || 'Sponsored advertisement'} />
      </a>
    )
  }

  const publisherId = slot.publisher_id?.trim() ?? ''
  const adSlotId = slot.ad_slot_id?.trim() ?? ''
  if (!/^ca-pub-\d+$/.test(publisherId) || !/^\d+$/.test(adSlotId)) return null

  return (
    <ins
      className="adsbygoogle"
      style={{ display: 'block', width: '100%', minHeight: 250 }}
      data-ad-client={publisherId}
      data-ad-slot={adSlotId}
      data-ad-format="auto"
      data-full-width-responsive="true"
    />
  )
}

export function AdRail({ slots }: { slots: AdSlot[] }) {
  const desktop = slots.filter(slot => slot.id.startsWith('sidebar-'))
  const mobile = slots.find(slot => slot.id === 'mobile-1')
  if (desktop.length === 0 && !mobile) return null

  return (
    <>
      {desktop.length > 0 && (
        <aside className="ad-rail" aria-label="Advertisements">
          {desktop.map(slot => (
            <section key={slot.id} className="ad-slot">
              <span className="ad-label">Advertisement</span>
              <AdUnit slot={slot} />
            </section>
          ))}
        </aside>
      )}
      {mobile && (
        <section className="mobile-ad" aria-label="Advertisement">
          <span className="ad-label">Advertisement</span>
          <AdUnit slot={mobile} />
        </section>
      )}
    </>
  )
}

declare global {
  interface Window {
    adsbygoogle?: Record<string, unknown>[]
  }
}
