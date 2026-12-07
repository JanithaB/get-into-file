import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { env, jobTtlMs, maxUploadBytes } from './env.js'
import { createFileStore } from './store.js'
import { createServiceClient } from './supabase.js'

const client = createServiceClient()
const store = createFileStore(client)
const recentUploads = new Map<string, number[]>()

const app = new Hono()
app.use('*', cors({ origin: env.corsOrigin }))

app.get('/health', c => c.json({ ok: true, converter: Boolean(env.gotenbergUrl) }))

app.post('/convert/pdf-to-docx', async c => {
  if (!client) return c.json({ error: 'Conversion storage is not configured.' }, 503)

  const ip = c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || 'local'
  const now = Date.now()
  const hits = (recentUploads.get(ip) ?? []).filter(time => now - time < 10 * 60 * 1000)
  if (hits.length >= 5) return c.json({ error: 'Too many conversions. Try again shortly.' }, 429)
  hits.push(now)
  recentUploads.set(ip, hits)

  const { count, error: countError } = await client
    .from('conversion_jobs')
    .select('id', { count: 'exact', head: true })
    .in('status', ['queued', 'running'])
  if (countError) return c.json({ error: countError.message }, 500)
  if ((count ?? 0) >= env.maxQueue) return c.json({ error: 'Conversion is busy. Try again shortly.' }, 429)

  const form = await c.req.formData()
  const file = form.get('file')
  if (!(file instanceof File)) return c.json({ error: 'Choose a PDF file.' }, 400)
  if (file.size > maxUploadBytes) return c.json({ error: 'That PDF is larger than 20 MB.' }, 400)
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (bytes.length < 5 || new TextDecoder().decode(bytes.subarray(0, 5)) !== '%PDF-') {
    return c.json({ error: 'That file is not a PDF.' }, 400)
  }

  const id = crypto.randomUUID()
  const sourceKey = `${id}/source.pdf`
  await store.put(sourceKey, bytes)
  const { error } = await client.from('conversion_jobs').insert({
    id,
    status: 'queued',
    source_key: sourceKey,
    expires_at: new Date(Date.now() + jobTtlMs).toISOString()
  })
  if (error) {
    await store.remove(sourceKey)
    return c.json({ error: error.message }, 500)
  }
  return c.json({ id, status: 'queued' }, 202)
})

app.get('/convert/jobs/:id', async c => {
  if (!client) return c.json({ error: 'Conversion storage is not configured.' }, 503)
  const { data, error } = await client
    .from('conversion_jobs')
    .select('id,status,error')
    .eq('id', c.req.param('id'))
    .maybeSingle()
  if (error) return c.json({ error: error.message }, 500)
  if (!data) return c.json({ error: 'That conversion could not be found.' }, 404)
  return c.json(data)
})

app.get('/convert/jobs/:id/download', async c => {
  if (!client) return c.json({ error: 'Conversion storage is not configured.' }, 503)
  const { data, error } = await client
    .from('conversion_jobs')
    .select('id,status,source_key,output_key')
    .eq('id', c.req.param('id'))
    .maybeSingle()
  if (error) return c.json({ error: error.message }, 500)
  if (!data || data.status !== 'done' || !data.output_key) return c.json({ error: 'The Word file is not ready.' }, 409)
  const bytes = await store.get(data.output_key)
  await Promise.all([
    data.source_key ? store.remove(data.source_key) : Promise.resolve(),
    store.remove(data.output_key)
  ])
  await client
    .from('conversion_jobs')
    .update({ status: 'downloaded', source_key: null, output_key: null, updated_at: new Date().toISOString() })
    .eq('id', data.id)
  return c.body(bytes.slice().buffer, 200, {
    'content-type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'content-disposition': 'attachment; filename="converted.docx"'
  })
})

serve({ fetch: app.fetch, port: env.port }, () => {
  console.log(`Easy.Doc conversion API listening on ${env.port}`)
})
