import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, LoaderCircle, Plus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input, Select } from '@/components/ui/input'
import { consoleApi, STATUS_LABEL, STATUS_TONE, type PlanRow, type StaffMe, type TenantRow } from './consoleApi'

export function TenantList({ me }: { me: StaffMe }) {
  const [tenants, setTenants] = useState<TenantRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [reload, setReload] = useState(0)
  const canWrite = me.permissions.includes('tenants.write')

  useEffect(() => {
    consoleApi.tenants().then(setTenants, (e: Error) => setError(e.message))
  }, [reload])

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-ink">Palestre</h1>
          <p className="text-sm text-ink-muted">Configurazione di base, amministratori e stato di ogni palestra.</p>
        </div>
        {canWrite && (
          <Button onClick={() => setCreating(true)}>
            <Plus /> Nuova palestra
          </Button>
        )}
      </div>
      {error && <p className="mt-4 rounded-2xl bg-danger-soft p-3 text-sm text-danger">{error}</p>}
      {!tenants && !error && <LoaderCircle className="mt-6 size-5 animate-spin text-ink-muted" />}
      <div className="mt-5 grid gap-2.5">
        {tenants?.map((t) => (
          <Link
            key={t.id}
            to={`/console/palestre/${t.id}`}
            className="flex items-center gap-3 rounded-3xl border border-line bg-white p-4 transition hover:border-rosa hover:shadow-soft"
          >
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-display font-bold text-ink">{t.displayName}</span>
                <Badge tone={STATUS_TONE[t.status]}>{STATUS_LABEL[t.status]}</Badge>
                {t.isDemo && <Badge tone="warn">Dati di prova</Badge>}
              </span>
              <span className="mt-0.5 block truncate text-sm text-ink-muted">
                {t.primaryHost ?? t.slug} {t.planCode && `· piano ${t.planCode}`}
              </span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-rosa-intenso" />
          </Link>
        ))}
      </div>
      {creating && (
        <NewTenantDialog
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false)
            setReload((r) => r + 1)
          }}
        />
      )}
    </div>
  )
}

const slugify = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 63)

/** Nuova palestra: dominio <nome>.nekoair.com, piano, nome dell'app. Il resto si completa nella sua scheda. */
function NewTenantDialog({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [plans, setPlans] = useState<PlanRow[]>([])
  const [f, setF] = useState({ displayName: '', legalName: '', slug: '', subdomain: '', shortName: '', planCode: '', disciplines: '' })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }))

  useEffect(() => {
    consoleApi.plans().then((p) => {
      setPlans(p)
      setF((x) => ({ ...x, planCode: x.planCode || p[0]?.code || '' }))
    }, (e: Error) => setError(e.message))
  }, [])

  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      const slug = f.slug || slugify(f.displayName)
      await consoleApi.createTenant({
        slug,
        displayName: f.displayName.trim(),
        legalName: f.legalName.trim(),
        planCode: f.planCode,
        billingCycle: 'monthly',
        hostname: `${f.subdomain || slug.replace(/-/g, '')}.nekoair.com`,
        appName: f.displayName.trim(),
        shortName: f.shortName.trim() || f.displayName.trim().slice(0, 12),
        disciplines: f.disciplines.split(',').map((d) => d.trim()).filter(Boolean),
      })
      onCreated()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  const slug = f.slug || slugify(f.displayName)
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Nuova palestra"
      description="Parte in prova per 30 giorni. Marchio, contatti e amministratori si completano nella sua scheda."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Annulla
          </Button>
          <Button onClick={save} disabled={busy || !f.displayName.trim() || !f.legalName.trim()}>
            {busy && <LoaderCircle className="animate-spin" />} Crea palestra
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        {error && <p className="rounded-2xl bg-danger-soft p-3 text-sm text-danger">{error}</p>}
        <Field label="Nome" htmlFor="nt-name">
          <Input id="nt-name" value={f.displayName} onChange={(e) => set('displayName', e.target.value)} />
        </Field>
        <Field label="Ragione sociale" htmlFor="nt-legal">
          <Input id="nt-legal" value={f.legalName} onChange={(e) => set('legalName', e.target.value)} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Identificativo" htmlFor="nt-slug" hint="Lettere minuscole, numeri e trattini.">
            <Input id="nt-slug" value={slug} onChange={(e) => set('slug', slugify(e.target.value))} />
          </Field>
          <Field label="Indirizzo" htmlFor="nt-sub" hint={`${f.subdomain || slug.replace(/-/g, '')}.nekoair.com`}>
            <Input id="nt-sub" placeholder={slug.replace(/-/g, '')} value={f.subdomain} onChange={(e) => set('subdomain', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))} />
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nome breve (icona)" htmlFor="nt-short" hint="Massimo 12 caratteri.">
            <Input id="nt-short" maxLength={12} value={f.shortName} onChange={(e) => set('shortName', e.target.value)} />
          </Field>
          <Field label="Piano" htmlFor="nt-plan">
            <Select id="nt-plan" value={f.planCode} onChange={(e) => set('planCode', e.target.value)}>
              {plans.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Discipline" htmlFor="nt-disc" hint="Separate da virgola, es. Cerchio, Tessuti.">
          <Input id="nt-disc" value={f.disciplines} onChange={(e) => set('disciplines', e.target.value)} />
        </Field>
        <p className="text-xs text-ink-muted">Il nuovo indirizzo va aggiunto anche su Cloudflare (dominio personalizzato del Worker).</p>
      </div>
    </Dialog>
  )
}
