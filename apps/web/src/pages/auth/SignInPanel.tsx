import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { ArrowRight, GraduationCap, LoaderCircle, LogOut, Shield, UserRound } from 'lucide-react'
import type { Role } from '@/types'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/input'
import { useAuth } from '@/hooks/useAuth'
import { useDemo } from '@/hooks/useDemo'
import { ROLE_HOME } from '@/context/demo-context'
import { cn } from '@/lib/utils'

const ROLE_CARD: Record<Role, { title: string; subtitle: string; icon: typeof UserRound; accent: string }> = {
  allieva: { title: 'Atleta', subtitle: 'Lezioni, piani, eventi e progressi', icon: UserRound, accent: 'bg-rosa-intenso text-white' },
  insegnante: { title: 'Insegnante', subtitle: 'Presenze, atleti e figure', icon: GraduationCap, accent: 'bg-cipria text-rosa-scuro' },
  admin: { title: 'Amministrazione', subtitle: 'Utenti, classi, eventi e configurazione', icon: Shield, accent: 'bg-ink text-white' },
}

/** Versione collegata all'API: accesso, scelta del ruolo (se più di uno) e stati di caricamento */
export function SignInPanel() {
  const auth = useAuth()!
  const { persona, selectRole } = useDemo()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ tone: 'error' | 'info'; text: string } | null>(null)

  if (persona) return <Navigate to={ROLE_HOME[persona.role]} replace />

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setMessage(null)
    try {
      await auth.signIn(email, password)
    } catch (err) {
      setMessage({ tone: 'error', text: (err as Error).message })
    } finally {
      setBusy(false)
    }
  }

  const reset = async () => {
    if (!email.trim()) return setMessage({ tone: 'error', text: 'Scrivi prima la tua email.' })
    try {
      await auth.sendResetLink(email)
      setMessage({ tone: 'info', text: 'Ti abbiamo inviato un’email per scegliere una nuova password.' })
    } catch (err) {
      setMessage({ tone: 'error', text: (err as Error).message })
    }
  }

  if (auth.status === 'loading')
    return (
      <p className="mt-7 flex items-center gap-2 text-sm text-ink-muted" aria-live="polite">
        <LoaderCircle className="size-4 animate-spin" /> Caricamento dei tuoi dati…
      </p>
    )

  if (auth.status === 'error' || auth.status === 'noAccess')
    return (
      <div className="mt-7 rounded-3xl bg-cipria-50 p-4 text-sm">
        <p className="font-semibold text-ink">{auth.status === 'noAccess' ? 'Il tuo account non fa parte di questa palestra' : 'Non riusciamo a caricare i dati'}</p>
        <p className="mt-1 text-ink-soft">
          {auth.status === 'noAccess' ? 'Chiedi alla segreteria di invitarti, oppure entra con un altro account.' : auth.error}
        </p>
        <div className="mt-3 flex gap-2">
          {auth.status === 'error' && (
            <Button size="sm" onClick={auth.retry}>
              Riprova
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={() => void auth.signOut()}>
            <LogOut /> Esci
          </Button>
        </div>
      </div>
    )

  if (auth.status === 'chooseRole')
    return (
      <div className="mt-7 grid gap-3">
        <p className="text-sm font-semibold text-ink">Come vuoi entrare?</p>
        {auth.roles.map((role) => {
          const { title, subtitle, icon: Icon, accent } = ROLE_CARD[role]
          return (
            <button
              key={role}
              type="button"
              onClick={() => selectRole(role)}
              className="group flex items-center gap-4 rounded-3xl border border-line bg-white p-4 text-left shadow-soft transition hover:-translate-y-0.5 hover:border-rosa hover:shadow-float"
            >
              <span className={cn('grid size-12 shrink-0 place-items-center rounded-full', accent)}>
                <Icon className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-[17px] font-bold text-ink">{title}</span>
                <span className="block text-sm text-ink-muted">{subtitle}</span>
              </span>
              <ArrowRight className="size-5 shrink-0 text-rosa" />
            </button>
          )
        })}
        <Button variant="ghost" onClick={() => void auth.signOut()}>
          <LogOut /> Esci
        </Button>
      </div>
    )

  return (
    <form onSubmit={submit} className="mt-7 grid gap-3">
      <Field label="Email" htmlFor="signin-email">
        <Input id="signin-email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Field label="Password" htmlFor="signin-password">
        <Input id="signin-password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      {message && (
        <p role={message.tone === 'error' ? 'alert' : 'status'} className={cn('rounded-2xl p-3 text-sm', message.tone === 'error' ? 'bg-danger-soft text-danger' : 'bg-cipria-50 text-ink')}>
          {message.text}
        </p>
      )}
      <Button type="submit" size="lg" disabled={busy}>
        {busy ? <LoaderCircle className="animate-spin" /> : <ArrowRight />} Entra
      </Button>
      <button type="button" onClick={reset} className="justify-self-start text-sm font-semibold text-rosa-intenso hover:underline">
        Password dimenticata?
      </button>
    </form>
  )
}
