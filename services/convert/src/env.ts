export const env = {
  supabaseUrl: process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL ?? '',
  serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
  tmpDir: process.env.CONVERT_TMP_DIR ?? './tmp',
  bucket: process.env.CONVERT_BUCKET ?? '',
  gotenbergUrl: process.env.GOTENBERG_URL ?? '',
  maxQueue: Number(process.env.MAX_QUEUE ?? 20),
  port: Number(process.env.PORT ?? 8787),
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173'
}

export const maxUploadBytes = 20 * 1024 * 1024
export const jobTtlMs = 15 * 60 * 1000
