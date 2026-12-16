import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { LoaderCircle, LogOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/input'
import { supabase } from '@/auth/supabase'
import { ApiError } from '@/services/api/http'
import { consoleApi, type StaffMe } from './consoleApi'
import { ConsoleFrame } from './ConsoleFrame'
import { NewPassword } from '@/auth/NewPassword'

type State =
  | { kind: 'loading' }
  | { kind: 'signedOut' }
  | { kind: 'recovery' }
  | { kind: 'notStaff'; email: string | null }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; me: StaffMe; email: string | null }

/** Accesso alla console: account Supabase registrato in platform.staff */
export function ConsoleAuth({ children }: { children: (me: StaffMe, email: string | null, signOut: () => void) => ReactNode }) {
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    let unsubscribe: (() => void) | undefined
    const load = async () => {
      const client = await supabase()
      const { data } = await client.auth.getSession()
      if (cancelled) return
      if (!data.session) return setState({ kind: 'signedOut' })
      const email = data.session.user?.email ?? null
      try {
        const me = await consoleApi.me()
        if (!cancelled) setState({ kind: 'ready', me, email })
      } catch (e) {
        if (cancelled) return
        if (e instanceof ApiError && e.status === 403) setState({ kind: 'notStaff', email })
        else setState({ kind: 'error', message: (e as Error).message })
      }
    }
    supabase().then((client) => {
      const { data } = client.auth.onAuthStateChange((event) => {
        // Link "password dimenticata": si entra già autenticati e si sceglie la nuova password
        if (event === 'PASSWORD_RECOVERY') return setState({ kind: 'recovery' })
        if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') void load()
      })
      unsubscribe = () => data.subscription.unsubscribe()
    }, (e: Error) => setState({ kind: 'error', message: e.message }))
    void load()
    return () => {
      cancelled = true
      unsubscribe?.()
    }
  }, [attempt])

  const signOut = () => void supabase().then((c) => c.auth.signOut())

  if (state.kind === 'ready') return <>{children(state.me, state.email, signOut)}</>

  return (
    <ConsoleFrame>
      <div className="mx-auto mt-8 max-w-sm rounded-4xl bg-white p-6 shadow-soft">
        {state.kind === 'loading' && (
          <p className="flex items-center gap-2 text-sm text-ink-muted">
            <LoaderCircle className="size-4 animate-spin" /> Caricamento…
          </p>
        )}
        {state.kind === 'signedOut' && <SignIn />}
        {state.kind === 'recovery' && <NewPassword onDone={() => setAttempt((a) => a + 1)} />}
        {state.kind === 'notStaff' && (
          <div className="grid gap-3 text-sm">
            <p className="font-semibold text-ink">Area riservata allo staff di NekoAir</p>
            <p className="text-ink-soft">L’account {state.email ?? ''} non fa parte dello staff della piattaforma.</p>
            <Button variant="outline" onClick={signOut}>
              <LogOut /> Esci
            </Button>
          </div>
        )}
        {state.kind === 'error' && (
          <div className="grid gap-3 text-sm">
            <p className="font-semibold text-ink">Non riusciamo a caricare la console</p>
            <p className="text-ink-soft">{state.message}</p>
            <Button onClick={() => setAttempt((a) => a + 1)}>Riprova</Button>
          </div>
        )}
      </div>
    </ConsoleFrame>
  )
}

function SignIn() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ tone: 'error' | 'info'; text: string } | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setMessage(null)
    const { error } = await (await supabase()).auth.signInWithPassword({ email: email.trim(), password })
    if (error) setMessage({ tone: 'error', text: error.message === 'Invalid login credentials' ? 'Email o password non corrette.' : error.message })
    setBusy(false)
  }

  const reset = async () => {
    if (!email.trim()) return setMessage({ tone: 'error', text: 'Scrivi prima la tua email.' })
    const { error } = await (await supabase()).auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}${location.pathname}` })
    setMessage(error ? { tone: 'error', text: error.message } : { tone: 'info', text: 'Ti abbiamo inviato un’email per scegliere la password.' })
  }

  return (
    <form onSubmit={submit} className="grid gap-3">
      <p className="font-display text-lg font-bold text-ink">Accedi alla console</p>
      <Field label="Email" htmlFor="console-email">
        <Input id="console-email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Field label="Password" htmlFor="console-password">
        <Input id="console-password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      {message && (
        <p role={message.tone === 'error' ? 'alert' : 'status'} className={message.tone === 'error' ? 'rounded-2xl bg-danger-soft p-3 text-sm text-danger' : 'rounded-2xl bg-cipria-50 p-3 text-sm text-ink'}>
          {message.text}
        </p>
      )}
      <Button type="submit" disabled={busy}>
        {busy && <LoaderCircle className="animate-spin" />} Entra
      </Button>
      <button type="button" onClick={reset} className="justify-self-start text-sm font-semibold text-rosa-intenso hover:underline">
        Password dimenticata o primo accesso?
      </button>
    </form>
  )
}
