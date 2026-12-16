import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/input'
import { Logo } from '@/components/common/Logo'
import { useAuth } from '@/hooks/useAuth'
import { ApiError, api } from '@/services/api/http'
import { DATA_SOURCE } from '@/tenant/config'
import { LegalLinks } from '@/legal/LegalLinks'

interface Preview {
  email: string
  firstName: string
  roles: string[]
  gym: string
}

const ROLE_TEXT: Record<string, string> = { admin: 'amministratrice', teacher: 'insegnante', student: 'atleta', guardian: 'genitore o tutore' }

/**
 * Invito (link ricevuto dalla palestra o dallo staff di NekoAir): chi non ha un account sceglie la password
 * e l'account nasce con l'email dell'invito; chi ce l'ha già entra con la sua password e accetta.
 */
export function InvitePage() {
  const auth = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const [preview, setPreview] = useState<Preview | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [mode, setMode] = useState<'new' | 'existing'>('new')
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (DATA_SOURCE !== 'api' || !token) return
    api<Preview>(`/v1/invitations/preview?token=${encodeURIComponent(token)}`, { auth: false }).then(setPreview, (e: Error) =>
      setLoadError(e instanceof ApiError && e.status === 404 ? 'Questo invito non è più valido: è già stato usato oppure è scaduto. Chiedi alla palestra di mandartene uno nuovo.' : e.message),
    )
  }, [token])

  const enter = async (e: FormEvent) => {
    e.preventDefault()
    if (!preview || !auth) return
    setError(null)
    if (mode === 'new') {
      if (password.length < 8) return setError('La password deve avere almeno 8 caratteri.')
      if (password !== again) return setError('Le due password non coincidono.')
    }
    setBusy(true)
    try {
      if (mode === 'new') {
        try {
          await api('/v1/invitations/register', { method: 'POST', auth: false, body: { token, password } })
        } catch (err) {
          if (err instanceof ApiError && err.code === 'account_exists') {
            setMode('existing')
            setPassword('')
            setError('Hai già un account con questa email: entra con la tua password per accettare l’invito.')
            setBusy(false)
            return
          }
          throw err
        }
        await auth.signIn(preview.email, password)
      } else {
        await auth.signIn(preview.email, password)
        await api('/v1/invitations/accept', { method: 'POST', body: { token } })
        auth.retry()
      }
      navigate('/', { replace: true })
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-page px-4 py-10">
      <div className="w-full max-w-md rounded-4xl bg-white p-6 shadow-float sm:p-8">
        <Logo />
        {DATA_SOURCE !== 'api' || !token ? (
          <p className="mt-6 text-sm text-ink-soft">Link di invito non valido.</p>
        ) : loadError ? (
          <div className="mt-6 grid gap-3 text-sm">
            <p className="font-semibold text-ink">Invito non valido</p>
            <p className="text-ink-soft">{loadError}</p>
            <Link to="/" className="font-semibold text-rosa-intenso hover:underline">Vai alla pagina di accesso</Link>
          </div>
        ) : !preview ? (
          <LoaderCircle className="mt-6 size-5 animate-spin text-ink-muted" />
        ) : (
          <form onSubmit={enter} className="mt-6 grid gap-3">
            <h1 className="font-display text-2xl font-extrabold text-ink">Ciao {preview.firstName}!</h1>
            <p className="text-[15px] text-ink-soft">
              Sei stata invitata in <strong className="text-ink">{preview.gym}</strong> come {preview.roles.map((r) => ROLE_TEXT[r] ?? r).join(' e ')}.
              {mode === 'new' ? ' Scegli la password per entrare.' : ' Entra con la password del tuo account.'}
            </p>
            <Field label="Email" htmlFor="inv-email">
              <Input id="inv-email" type="email" autoComplete="username" value={preview.email} readOnly />
            </Field>
            <Field label={mode === 'new' ? 'Scegli una password' : 'Password'} htmlFor="inv-pw" hint={mode === 'new' ? 'Almeno 8 caratteri.' : undefined}>
              <Input id="inv-pw" type="password" autoComplete={mode === 'new' ? 'new-password' : 'current-password'} required value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            {mode === 'new' && (
              <Field label="Ripeti la password" htmlFor="inv-pw2">
                <Input id="inv-pw2" type="password" autoComplete="new-password" required value={again} onChange={(e) => setAgain(e.target.value)} />
              </Field>
            )}
            {error && <p role="alert" className="rounded-2xl bg-danger-soft p-3 text-sm text-danger">{error}</p>}
            <Button type="submit" size="lg" disabled={busy}>
              {busy ? <LoaderCircle className="animate-spin" /> : <ArrowRight />} {mode === 'new' ? 'Crea l’account ed entra' : 'Entra e accetta l’invito'}
            </Button>
            <button
              type="button"
              className="justify-self-start text-sm font-semibold text-rosa-intenso hover:underline"
              onClick={() => {
                setMode(mode === 'new' ? 'existing' : 'new')
                setError(null)
              }}
            >
              {mode === 'new' ? 'Hai già un account NekoAir? Entra' : 'Non hai ancora un account? Scegli la password'}
            </button>
            <LegalLinks className="mt-2" linkClassName="text-ink-muted" />
          </form>
        )}
      </div>
    </div>
  )
}
