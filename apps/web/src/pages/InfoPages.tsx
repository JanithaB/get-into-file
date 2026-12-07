import { feedbackCategories } from '@easydoc/shared'
import { FormEvent, useState } from 'react'
import { supabase } from '../lib/supabase'

export function About() {
  return (
    <section className="info-card">
      <div className="eyebrow">About the website</div>
      <h1>About Easy.Doc</h1>
      <p>Easy.Doc provides simple PDF and image tools for everyday document tasks. Merging runs in your browser, so those files are processed on your device.</p>
      <p>PDF to DOCX is the exception once it is available: that file is uploaded for conversion and then deleted.</p>
    </section>
  )
}

export function Privacy() {
  return (
    <section className="info-card">
      <div className="eyebrow">Your privacy</div>
      <h1>Privacy policy</h1>
      <h2>PDF files</h2>
      <p>PDF files selected for merging are processed locally in your browser. Easy.Doc does not upload those files as part of merging.</p>
      <h2>Feedback</h2>
      <p>If you submit feedback, the category, optional name, message, and submission time are stored so they can be reviewed. Do not include passwords or other sensitive information.</p>
      <h2>Advertisements</h2>
      <p>When advertisements are enabled, the site loads the placements configured for Easy.Doc. Third-party advertising providers may use cookies according to their own policies. Visitors in regions that require a consent choice see Google’s consent message before personalized ads.</p>
    </section>
  )
}

export function Terms() {
  return (
    <section className="info-card">
      <div className="eyebrow">Please read</div>
      <h1>Terms and conditions</h1>
      <p>By using Easy.Doc, you agree to use the website lawfully. You are responsible for the documents you select, and you should check the downloaded file before relying on it.</p>
      <p>Features may change or be unavailable. You must not misuse the website or attempt to disrupt it.</p>
    </section>
  )
}

export function FeedbackForm() {
  const [status, setStatus] = useState<{ type: 'error' | 'success'; text: string } | null>(null)
  const [sending, setSending] = useState(false)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    if (String(data.get('company') ?? '')) return
    const category = String(data.get('category') ?? '')
    const name = String(data.get('name') ?? '').trim()
    const message = String(data.get('message') ?? '').trim()
    if (!feedbackCategories.includes(category as (typeof feedbackCategories)[number])) {
      setStatus({ type: 'error', text: 'Please choose a valid feedback type.' })
      return
    }
    if (name.length > 80 || message.length < 10 || message.length > 2000) {
      setStatus({ type: 'error', text: 'Enter a message between 10 and 2,000 characters. Names must be 80 characters or fewer.' })
      return
    }
    const last = Number(localStorage.getItem('easydoc-last-feedback') || 0)
    if (Date.now() - last < 30_000) {
      setStatus({ type: 'error', text: 'Please wait a little before sending another message.' })
      return
    }
    if (!supabase) {
      setStatus({ type: 'error', text: 'Feedback is temporarily unavailable.' })
      return
    }
    setSending(true)
    const { error } = await supabase.from('user_feedback').insert([{ category, name: name || null, message }])
    setSending(false)
    if (error) {
      setStatus({ type: 'error', text: 'We could not submit your feedback. Please try again later.' })
      return
    }
    localStorage.setItem('easydoc-last-feedback', String(Date.now()))
    form.reset()
    setStatus({ type: 'success', text: 'Thank you. Your feedback has been submitted.' })
  }

  return (
    <section className="info-card">
      <div className="eyebrow">We value your ideas</div>
      <h1>Feedback</h1>
      <form className="feedback-form" onSubmit={event => void onSubmit(event)}>
        <label>
          Feedback type
          <select name="category" required defaultValue="suggestion">
            <option value="suggestion">Suggestion</option>
            <option value="recommendation">Recommendation</option>
            <option value="comment">Comment</option>
            <option value="bug_report">Report a problem</option>
            <option value="other">Other</option>
          </select>
        </label>
        <label>
          Name <span>(optional)</span>
          <input name="name" type="text" maxLength={80} autoComplete="name" />
        </label>
        <label>
          Your message
          <textarea name="message" required minLength={10} maxLength={2000} rows={5} />
        </label>
        <div className="honeypot" aria-hidden="true">
          <label>Company <input name="company" type="text" tabIndex={-1} autoComplete="off" /></label>
        </div>
        <button type="submit" className="merge-button" disabled={sending}>{sending ? 'Sending…' : 'Send feedback'}</button>
        {status && <p className={`status-message ${status.type}`} role="status">{status.text}</p>}
      </form>
    </section>
  )
}
