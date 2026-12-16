import { useState, type FormEvent } from 'react'
import { LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/input'
import { supabase } from './supabase'

/** Nuova password dopo il link ricevuto per email (anche per il primo accesso dello staff) */
export function NewPassword({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (password.length < 8) return setError('La password deve avere almeno 8 caratteri.')
    if (password !== again) return setError('Le due password non coincidono.')
    setBusy(true)
    const { error: err } = await (await supabase()).auth.updateUser({ password })
    setBusy(false)
    if (err) return setError(err.message)
    onDone()
  }

  return (
    <form onSubmit={submit} className="grid gap-3">
      <p className="font-display text-lg font-bold text-ink">Scegli la nuova password</p>
      <Field label="Nuova password" htmlFor="np-1" hint="Almeno 8 caratteri.">
        <Input id="np-1" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <Field label="Ripeti la password" htmlFor="np-2">
        <Input id="np-2" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
      </Field>
      {error && <p role="alert" className="rounded-2xl bg-danger-soft p-3 text-sm text-danger">{error}</p>}
      <Button type="submit" disabled={busy}>
        {busy && <LoaderCircle className="animate-spin" />} Salva password
      </Button>
    </form>
  )
}
