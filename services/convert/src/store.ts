import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { SupabaseClient } from '@supabase/supabase-js'
import { env } from './env.js'

export type FileStore = {
  put(key: string, data: Uint8Array): Promise<void>
  get(key: string): Promise<Uint8Array>
  remove(key: string): Promise<void>
}

export function createFileStore(client: SupabaseClient | null): FileStore {
  if (env.bucket) {
    if (!client) throw new Error('CONVERT_BUCKET is set, but Supabase is not configured.')
    return {
      async put(key, data) {
        const { error } = await client.storage.from(env.bucket).upload(key, data, { upsert: true, contentType: 'application/octet-stream' })
        if (error) throw error
      },
      async get(key) {
        const { data, error } = await client.storage.from(env.bucket).download(key)
        if (error || !data) throw error ?? new Error(`Missing file ${key}`)
        return new Uint8Array(await data.arrayBuffer())
      },
      async remove(key) {
        await client.storage.from(env.bucket).remove([key])
      }
    }
  }

  return {
    async put(key, data) {
      const file = path.join(env.tmpDir, key)
      await mkdir(path.dirname(file), { recursive: true })
      await writeFile(file, data)
    },
    async get(key) {
      return new Uint8Array(await readFile(path.join(env.tmpDir, key)))
    },
    async remove(key) {
      await rm(path.join(env.tmpDir, key), { force: true })
    }
  }
}
