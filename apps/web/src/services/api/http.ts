import { accessToken } from '@/auth/supabase'
import { tenantHeaders } from '@/platform/platform'

export const API_URL: string = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')

export class ApiError extends Error {
  status: number
  code?: string
  constructor(status: number, message: string, code?: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

/**
 * Al massimo 6 richieste contemporanee: il caricamento iniziale ne fa decine, e il database
 * (pooler di Supabase) accetta poche connessioni alla volta. Le altre attendono il loro turno.
 */
const MAX_PARALLEL = 6
let active = 0
const waiting: (() => void)[] = []
async function slot<T>(work: () => Promise<T>): Promise<T> {
  if (active >= MAX_PARALLEL) await new Promise<void>((resolve) => waiting.push(resolve))
  active++
  try {
    return await work()
  } finally {
    active--
    waiting.shift()?.()
  }
}

/** Chiamata all'API: palestra (app nativa o percorso), token dell'utente, errori leggibili */
export async function api<T = unknown>(path: string, init: { method?: string; body?: unknown; auth?: boolean } = {}): Promise<T> {
  const method = init.method ?? 'GET'
  try {
    return await slot(() => request<T>(path, init))
  } catch (e) {
    // Una lettura che non arriva (rete o servizio un attimo occupato) si riprova una volta
    if (method === 'GET' && e instanceof ApiError && (e.status === 0 || e.status >= 500)) {
      await new Promise((r) => setTimeout(r, 800))
      return slot(() => request<T>(path, init))
    }
    throw e
  }
}

async function request<T>(path: string, init: { method?: string; body?: unknown; auth?: boolean }): Promise<T> {
  const token = init.auth === false ? null : await accessToken()
  const headers: Record<string, string> = { ...tenantHeaders() }
  if (token) headers.Authorization = `Bearer ${token}`
  if (init.body !== undefined) headers['Content-Type'] = 'application/json'
  let res: Response
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: init.method ?? 'GET',
      credentials: 'omit',
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    })
  } catch {
    throw new ApiError(0, 'Connessione non riuscita: controlla la rete e riprova.')
  }
  if (!res.ok) {
    let message = `Operazione non riuscita (${res.status}).`
    let code: string | undefined
    try {
      const problem = (await res.json()) as { title?: string; detail?: string; type?: string; errors?: Record<string, string[]> }
      message = problem.title ?? problem.detail ?? message
      code = problem.type
    } catch {
      /* risposta senza dettagli */
    }
    throw new ApiError(res.status, message, code)
  }
  if (res.status === 204) return undefined as T
  const text = await res.text()
  return (text ? JSON.parse(text) : undefined) as T
}

/** Invio di un modulo con file (documenti, foto) */
export async function apiForm<T = unknown>(path: string, form: FormData): Promise<T> {
  const token = await accessToken()
  const headers: Record<string, string> = { ...tenantHeaders() }
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(`${API_URL}${path}`, { method: 'POST', credentials: 'omit', headers, body: form })
  if (!res.ok) {
    let message = `Caricamento non riuscito (${res.status}).`
    try {
      message = ((await res.json()) as { title?: string }).title ?? message
    } catch {
      /* nessun dettaglio */
    }
    throw new ApiError(res.status, message)
  }
  const text = await res.text()
  return (text ? JSON.parse(text) : undefined) as T
}

/** File protetto (documenti): scaricato con il token dell'utente */
export async function apiBlob(path: string): Promise<Blob> {
  const token = await accessToken()
  const headers: Record<string, string> = { ...tenantHeaders() }
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(`${API_URL}${path}`, { credentials: 'omit', headers })
  if (!res.ok) throw new ApiError(res.status, res.status === 410 ? 'Il file di questa versione non è più disponibile.' : 'File non disponibile.')
  return res.blob()
}

/** Riferimento a un file dell'API al posto del contenuto (nella demo i file stanno nel browser) */
export const API_FILE_PREFIX = 'api:'
