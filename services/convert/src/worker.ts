import { env, jobTtlMs } from './env.js'
import { createFileStore } from './store.js'
import { createServiceClient } from './supabase.js'

const client = createServiceClient()
if (!client) {
  console.error('Set VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the repository .env before starting the worker.')
  process.exit(1)
}
const store = createFileStore(client)
const service = client

type Job = {
  id: string
  source_key: string
  attempts: number
}

async function claim(): Promise<Job | null> {
  const { data, error } = await service.rpc('claim_conversion_job')
  if (error) throw error
  const row = Array.isArray(data) ? data[0] : data
  if (!row?.id || !row.source_key) return null
  return row as Job
}

async function convert(job: Job) {
  if (!env.gotenbergUrl) throw new Error('GOTENBERG_URL is not configured.')
  const pdf = await store.get(job.source_key)
  const form = new FormData()
  const body = pdf.buffer.slice(pdf.byteOffset, pdf.byteOffset + pdf.byteLength) as ArrayBuffer
  form.append('files', new Blob([body]), 'source.pdf')
  const response = await fetch(`${env.gotenbergUrl.replace(/\/$/, '')}/forms/libreoffice/convert`, {
    method: 'POST',
    body: form
  })
  if (!response.ok) throw new Error(`Converter returned ${response.status}.`)
  const outputKey = `${job.id}/converted.docx`
  await store.put(outputKey, new Uint8Array(await response.arrayBuffer()))
  const { error } = await service
    .from('conversion_jobs')
    .update({ status: 'done', output_key: outputKey, updated_at: new Date().toISOString(), error: null })
    .eq('id', job.id)
  if (error) throw error
}

async function fail(job: Job, error: unknown) {
  const message = error instanceof Error ? error.message : 'Conversion failed.'
  const status = job.attempts >= 2 ? 'failed' : 'queued'
  await service
    .from('conversion_jobs')
    .update({ status, error: message, updated_at: new Date().toISOString() })
    .eq('id', job.id)
}

async function expire() {
  const { data } = await service
    .from('conversion_jobs')
    .select('id,source_key,output_key')
    .lt('expires_at', new Date().toISOString())
    .in('status', ['queued', 'running', 'done'])
  for (const job of data ?? []) {
    if (job.source_key) await store.remove(job.source_key)
    if (job.output_key) await store.remove(job.output_key)
    await service
      .from('conversion_jobs')
      .update({ status: 'expired', source_key: null, output_key: null, updated_at: new Date().toISOString() })
      .eq('id', job.id)
  }
}

async function tick() {
  await expire()
  if (!env.gotenbergUrl) return
  const job = await claim()
  if (!job) return
  try {
    await convert(job)
  } catch (error) {
    console.error('Conversion failed:', error)
    await fail(job, error)
  }
}

console.log(`Easy.Doc conversion worker started. Jobs expire after ${jobTtlMs / 60000} minutes.`)
setInterval(() => {
  void tick().catch(error => console.error(error))
}, 2000)
void tick()
