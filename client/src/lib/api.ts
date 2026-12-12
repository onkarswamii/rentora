// All requests go to same-origin /api (Vite proxy in dev, Vercel rewrite in production),
// so the httpOnly session cookie is first-party.
export const BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? '/api'

export class ApiError extends Error {
  status: number
  code: string
  fields: Record<string, string>
  constructor(status: number, message: string, code = 'ERROR', fields: Record<string, string> = {}) {
    super(message)
    this.status = status
    this.code = code
    this.fields = fields
  }
}

async function handle<T>(res: Response): Promise<T> {
  const text = await res.text()
  let data: any = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    /* non-JSON */
  }
  if (!res.ok) {
    const e = data?.error
    throw new ApiError(
      res.status,
      e?.message ?? (res.status >= 500 ? 'The server had a problem. Please try again.' : 'Request failed.'),
      e?.code,
      e?.details?.fields ?? {},
    )
  }
  return data as T
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, {
      method: opts.method ?? (opts.body ? 'POST' : 'GET'),
      credentials: 'include',
      headers: opts.body instanceof FormData ? undefined : opts.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: opts.body instanceof FormData ? opts.body : opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: opts.signal,
    })
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err
    throw new ApiError(0, 'Could not reach Rentora. Check your connection and try again.', 'NETWORK')
  }
  return handle<T>(res)
}

/** Multipart upload with progress reporting (fetch has no upload progress). */
export function upload<T = any>(path: string, form: FormData, onProgress?: (pct: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${BASE}${path}`)
    xhr.withCredentials = true
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100))
    xhr.onload = () => handle<T>(new Response(xhr.responseText, { status: xhr.status })).then(resolve, reject)
    xhr.onerror = () => reject(new ApiError(0, 'Upload failed. Check your connection and try again.', 'NETWORK'))
    xhr.send(form)
  })
}

export const qs = (params: Record<string, unknown>) => {
  const s = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '' && v !== false) s.set(k, String(v))
  const str = s.toString()
  return str ? `?${str}` : ''
}
