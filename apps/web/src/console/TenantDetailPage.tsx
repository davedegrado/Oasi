import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Check, Copy, LoaderCircle, Mail, Trash2, UserMinus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input, Select } from '@/components/ui/input'
import { useToast } from '@/hooks/useToast'
import { cn } from '@/lib/utils'
import { consoleApi, STATUS_LABEL, STATUS_TONE, type AuditRow, type StaffMe, type TenantDetail, type TenantStatus } from './consoleApi'

export function TenantDetailPage({ me }: { me: StaffMe }) {
  const { id = '' } = useParams()
  const [data, setData] = useState<TenantDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [rev, setRev] = useState(0)
  const can = (p: string) => me.permissions.includes(p)

  const load = useCallback(
    () =>
      consoleApi.tenant(id).then(
        (d) => {
          setData(d)
          setRev((r) => r + 1)
        },
        (e: Error) => setError(e.message),
      ),
    [id],
  )
  useEffect(() => {
    void load()
  }, [load])

  if (error) return <p className="rounded-2xl bg-danger-soft p-3 text-sm text-danger">{error}</p>
  if (!data) return <LoaderCircle className="size-5 animate-spin text-ink-muted" />
  const t = data.tenant

  return (
    <div className="grid gap-5">
      <div>
        <Link to="/console" className="inline-flex items-center gap-1.5 text-sm font-semibold text-rosa-intenso hover:underline">
          <ArrowLeft className="size-4" /> Palestre
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <h1 className="font-display text-2xl font-extrabold text-ink">{t.displayName}</h1>
          <Badge tone={STATUS_TONE[t.status]}>{STATUS_LABEL[t.status]}</Badge>
          {t.isDemo && <Badge tone="warn">Dati di prova</Badge>}
        </div>
        <p className="text-sm text-ink-muted">
          {t.slug}
          {t.usage && ` · ${t.usage.activeMemberships} accessi attivi · ${t.usage.classes} classi · ${t.usage.lessonsLast30d} lezioni negli ultimi 30 giorni`}
        </p>
      </div>

      <AdminsSection data={data} canWrite={can('tenants.write')} onChange={load} />
      <ProfileSection data={data} canWrite={can('tenants.write')} onChange={load} />
      <ModulesSection data={data} canWrite={can('modules.write')} onChange={load} />
      <DomainsSection data={data} canWrite={can('domains')} onChange={load} />
      {(data.demoData.members > 0 || data.demoData.events > 0 || data.demoData.announcements > 0) && (
        <DemoSection data={data} canWrite={can('tenants.write')} onChange={load} />
      )}
      <StatusSection data={data} canWrite={can('tenants.write')} onChange={load} />
      <AuditSection id={t.id} rev={rev} />
    </div>
  )
}

function Section({ title, description, children, action }: { title: string; description?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="rounded-4xl border border-line bg-white p-5 shadow-soft">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-ink">{title}</h2>
          {description && <p className="text-sm text-ink-muted">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

interface SectionProps {
  data: TenantDetail
  canWrite: boolean
  onChange: () => void
}

// ── Amministratori ───────────────────────────────────────────────────

function AdminsSection({ data, canWrite, onChange }: SectionProps) {
  const { toast } = useToast()
  const [inviting, setInviting] = useState(false)
  const [revoking, setRevoking] = useState<TenantDetail['admins'][number] | null>(null)
  const admins = data.admins.filter((a) => a.status !== 'revoked')

  return (
    <Section
      title="Amministratori"
      description="Chi gestisce la palestra nell’app. Ricevono un invito e scelgono la loro password."
      action={canWrite && <Button size="sm" onClick={() => setInviting(true)}><Mail /> Invita</Button>}
    >
      {admins.length === 0 && <p className="text-sm text-ink-muted">Nessun amministratore: invita la persona che gestirà la palestra.</p>}
      <ul className="grid gap-2">
        {admins.map((a) => (
          <li key={`${a.memberId}-${a.status}`} className="flex items-center gap-3 rounded-3xl bg-cipria-50 p-3">
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-ink">{a.firstName} {a.lastName}</span>
              <span className="block truncate text-sm text-ink-muted">{a.email}</span>
            </span>
            {a.status === 'invited' ? (
              <Badge tone="warn">Invito fino al {new Date(a.invitedUntil!).toLocaleDateString('it-IT')}</Badge>
            ) : (
              <Badge tone="ok">Attivo</Badge>
            )}
            {canWrite && (
              <Button size="icon-sm" variant="ghost" aria-label={`Togli ${a.firstName} dagli amministratori`} onClick={() => setRevoking(a)}>
                <UserMinus />
              </Button>
            )}
          </li>
        ))}
      </ul>
      {inviting && <InviteAdminDialog tenantId={data.tenant.id} gym={data.tenant.displayName} onClose={() => { setInviting(false); onChange() }} />}
      {revoking && (
        <Dialog
          open
          onOpenChange={(o) => !o && setRevoking(null)}
          title="Togliere il ruolo di amministratore?"
          description={`${revoking.firstName} ${revoking.lastName} non potrà più gestire ${data.tenant.displayName}. Se aveva solo questo ruolo, perde l’accesso alla palestra.`}
          footer={
            <>
              <Button variant="outline" onClick={() => setRevoking(null)}>Annulla</Button>
              <Button
                variant="danger"
                onClick={async () => {
                  try {
                    await consoleApi.revokeAdmin(data.tenant.id, revoking.memberId)
                    toast('Ruolo di amministratore tolto')
                  } catch (e) {
                    toast((e as Error).message, 'info')
                  }
                  setRevoking(null)
                  onChange()
                }}
              >
                Togli il ruolo
              </Button>
            </>
          }
        >
          <span />
        </Dialog>
      )}
    </Section>
  )
}

function InviteAdminDialog({ tenantId, gym, onClose }: { tenantId: string; gym: string; onClose: () => void }) {
  const [f, setF] = useState({ firstName: '', lastName: '', email: '' })
  const [link, setLink] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const invite = async () => {
    setBusy(true)
    setError(null)
    try {
      setLink((await consoleApi.inviteAdmin(tenantId, { ...f, email: f.email.trim() })).link)
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }

  const copy = async () => {
    await navigator.clipboard.writeText(link!)
    setCopied(true)
  }

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={link ? 'Invito pronto' : `Invita un amministratore di ${gym}`}
      description={link ? 'Manda questo link alla persona (email, WhatsApp…). Vale 72 ore e una sola volta.' : 'Riceverà un link per scegliere la password ed entrare come amministratrice.'}
      footer={
        link ? (
          <Button onClick={onClose}>Fatto</Button>
        ) : (
          <>
            <Button variant="outline" onClick={onClose}>Annulla</Button>
            <Button onClick={invite} disabled={busy || !f.firstName.trim() || !f.lastName.trim() || !f.email.includes('@')}>
              {busy ? <LoaderCircle className="animate-spin" /> : <Mail />} Crea invito
            </Button>
          </>
        )
      }
    >
      {link ? (
        <div className="grid gap-3">
          <p className="rounded-2xl bg-cipria-50 p-3 font-mono text-xs break-all text-ink">{link}</p>
          <Button variant="outline" onClick={copy}>
            {copied ? <Check /> : <Copy />} {copied ? 'Copiato' : 'Copia il link'}
          </Button>
          <p className="text-xs text-ink-muted">Se l’invio delle email è configurato, la persona riceve anche un’email con lo stesso link.</p>
        </div>
      ) : (
        <div className="grid gap-3">
          {error && <p className="rounded-2xl bg-danger-soft p-3 text-sm text-danger">{error}</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nome" htmlFor="ia-first">
              <Input id="ia-first" value={f.firstName} onChange={(e) => setF({ ...f, firstName: e.target.value })} />
            </Field>
            <Field label="Cognome" htmlFor="ia-last">
              <Input id="ia-last" value={f.lastName} onChange={(e) => setF({ ...f, lastName: e.target.value })} />
            </Field>
          </div>
          <Field label="Email" htmlFor="ia-email" hint="Sarà l’email con cui entra nell’app.">
            <Input id="ia-email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          </Field>
        </div>
      )}
    </Dialog>
  )
}

// ── Configurazione di base ───────────────────────────────────────────

const COLOR_FIELDS: { key: string; label: string }[] = [
  { key: 'primary', label: 'Principale' },
  { key: 'primaryMid', label: 'Intermedio' },
  { key: 'primarySoft', label: 'Tenue' },
  { key: 'primaryStrong', label: 'Scuro' },
  { key: 'accent', label: 'Accento' },
  { key: 'background', label: 'Sfondo' },
  { key: 'ink', label: 'Testo' },
  { key: 'themeColor', label: 'Barra del telefono' },
]

const CONTACT_FIELDS: { key: string; label: string; type?: string }[] = [
  { key: 'email', label: 'Email', type: 'email' },
  { key: 'phone', label: 'Telefono', type: 'tel' },
  { key: 'address', label: 'Indirizzo' },
  { key: 'website', label: 'Sito' },
  { key: 'legalForm', label: 'Forma giuridica (es. ASD/APS)' },
  { key: 'affiliation', label: 'Affiliazione (es. UISP)' },
  { key: 'instagram', label: 'Instagram' },
  { key: 'facebook', label: 'Facebook' },
]

function ProfileSection({ data, canWrite, onChange }: SectionProps) {
  const { toast } = useToast()
  const t = data.tenant
  const initial = () => ({
    displayName: t.displayName,
    legalName: t.legalName,
    appName: t.branding?.appName ?? t.displayName,
    shortName: t.branding?.shortName ?? '',
    colors: Object.fromEntries(COLOR_FIELDS.map(({ key }) => [key, t.branding?.colors[key] ?? ''])) as Record<string, string>,
    contacts: Object.fromEntries(CONTACT_FIELDS.map(({ key }) => [key, t.branding?.contacts[key] ?? ''])) as Record<string, string>,
    listedInApp: t.listedInApp,
  })
  const [f, setF] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const validHex = (v: string) => /^#[0-9a-fA-F]{6}$/.test(v)

  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      await consoleApi.saveProfile(t.id, { ...f, colors: Object.fromEntries(Object.entries(f.colors).filter(([, v]) => validHex(v))) })
      toast('Configurazione salvata: l’app la mostra entro un minuto')
      onChange()
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }

  return (
    <Section title="Configurazione di base" description="Nomi, marchio e contatti. L’amministratrice della palestra non può cambiarli.">
      <fieldset disabled={!canWrite} className="grid gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nome della palestra" htmlFor="pf-name">
            <Input id="pf-name" value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} />
          </Field>
          <Field label="Ragione sociale" htmlFor="pf-legal">
            <Input id="pf-legal" value={f.legalName} onChange={(e) => setF({ ...f, legalName: e.target.value })} />
          </Field>
          <Field label="Nome dell’app" htmlFor="pf-app">
            <Input id="pf-app" value={f.appName} onChange={(e) => setF({ ...f, appName: e.target.value })} />
          </Field>
          <Field label="Nome breve (sotto l’icona)" htmlFor="pf-short" hint="Massimo 12 caratteri.">
            <Input id="pf-short" maxLength={12} value={f.shortName} onChange={(e) => setF({ ...f, shortName: e.target.value })} />
          </Field>
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold text-ink-soft">Colori</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {COLOR_FIELDS.map(({ key, label }) => (
              <label key={key} className="flex items-center gap-2 rounded-2xl border border-line p-2 text-sm">
                <input
                  type="color"
                  className="size-8 shrink-0 cursor-pointer rounded-lg border-0 bg-transparent p-0"
                  value={validHex(f.colors[key]) ? f.colors[key] : '#ffffff'}
                  onChange={(e) => setF({ ...f, colors: { ...f.colors, [key]: e.target.value.toUpperCase() } })}
                />
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-ink">{label}</span>
                  <span className="block font-mono text-xs text-ink-muted">{f.colors[key] || '—'}</span>
                </span>
              </label>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold text-ink-soft">Contatti mostrati nell’app</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {CONTACT_FIELDS.map(({ key, label, type }) => (
              <Field key={key} label={label} htmlFor={`pf-c-${key}`}>
                <Input id={`pf-c-${key}`} type={type ?? 'text'} value={f.contacts[key]} onChange={(e) => setF({ ...f, contacts: { ...f.contacts, [key]: e.target.value } })} />
              </Field>
            ))}
          </div>
        </div>

        <label className="flex items-start gap-3 text-sm text-ink">
          <input type="checkbox" className="mt-0.5 size-5 accent-[var(--color-rosa-intenso)]" checked={f.listedInApp} onChange={(e) => setF({ ...f, listedInApp: e.target.checked })} />
          <span>
            <span className="font-semibold">Compare nell’elenco palestre di NekoAir</span>
            <span className="block text-ink-muted">Si può trovare su nekoair.com e nell’app NekoAir, oltre che dal suo indirizzo.</span>
          </span>
        </label>

        {error && <p className="rounded-2xl bg-danger-soft p-3 text-sm text-danger">{error}</p>}
        {canWrite && (
          <div className="flex gap-2">
            <Button onClick={save} disabled={busy}>
              {busy && <LoaderCircle className="animate-spin" />} Salva
            </Button>
            <Button variant="ghost" onClick={() => setF(initial())}>Annulla modifiche</Button>
          </div>
        )}
        <p className="text-xs text-ink-muted">Logo e immagini si aggiornano per ora dal repository (cartella delle immagini e dati della palestra).</p>
      </fieldset>
    </Section>
  )
}

// ── Moduli ───────────────────────────────────────────────────────────

function ModulesSection({ data, canWrite, onChange }: SectionProps) {
  const { toast } = useToast()
  const [busy, setBusy] = useState<string | null>(null)
  return (
    <Section title="Funzioni incluse" description="Moduli attivi per questa palestra (dal piano, con eventuali eccezioni).">
      <ul className="grid gap-2 sm:grid-cols-2">
        {data.tenant.modules.map((m) => (
          <li key={m.key}>
            <label className={cn('flex items-start gap-3 rounded-3xl border border-line p-3 text-sm', m.enabled && 'bg-cipria-50')}>
              <input
                type="checkbox"
                className="mt-0.5 size-5 shrink-0 accent-[var(--color-rosa-intenso)]"
                checked={m.enabled || m.isCore}
                disabled={!canWrite || m.isCore || busy === m.key}
                onChange={async (e) => {
                  setBusy(m.key)
                  try {
                    await consoleApi.setModule(data.tenant.id, m.key, e.target.checked)
                    onChange()
                  } catch (err) {
                    toast((err as Error).message, 'info')
                  }
                  setBusy(null)
                }}
              />
              <span>
                <span className="block font-semibold text-ink">{m.name}{m.isCore && ' · sempre attivo'}</span>
                <span className="block text-ink-muted">{m.description}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </Section>
  )
}

// ── Domini ───────────────────────────────────────────────────────────

function DomainsSection({ data, canWrite, onChange }: SectionProps) {
  const { toast } = useToast()
  const [host, setHost] = useState('')
  return (
    <Section title="Indirizzi" description="Domini da cui si apre l’app della palestra. Ogni nuovo indirizzo va collegato anche su Cloudflare.">
      <ul className="grid gap-2">
        {data.tenant.domains.map((d) => (
          <li key={d.hostname} className="flex flex-wrap items-center gap-2 text-sm">
            <a href={`https://${d.hostname}`} target="_blank" rel="noreferrer" className="font-semibold text-rosa-intenso hover:underline">{d.hostname}</a>
            {d.isPrimary && <Badge tone="rosa">Principale</Badge>}
          </li>
        ))}
      </ul>
      {canWrite && (
        <div className="mt-3 flex gap-2">
          <Input placeholder="es. app.palestra.it" value={host} onChange={(e) => setHost(e.target.value.trim().toLowerCase())} />
          <Button
            variant="outline"
            disabled={!host.includes('.')}
            onClick={async () => {
              try {
                await consoleApi.addDomain(data.tenant.id, host, false)
                setHost('')
                onChange()
              } catch (e) {
                toast((e as Error).message, 'info')
              }
            }}
          >
            Aggiungi
          </Button>
        </div>
      )}
    </Section>
  )
}

// ── Dati dimostrativi ────────────────────────────────────────────────

function DemoSection({ data, canWrite, onChange }: SectionProps) {
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const d = data.demoData
  return (
    <Section
      title="Dati di prova"
      description={`${d.members} persone, ${d.events} eventi e ${d.announcements} avvisi inventati.`}
      action={canWrite && <Button size="sm" variant="danger" onClick={() => setOpen(true)}><Trash2 /> Elimina</Button>}
    >
      <p className="text-sm text-ink-soft">
        Si eliminano le persone di prova con presenze, iscrizioni, piani, progressi e documenti, più eventi e avvisi di prova. Restano configurazione, classi,
        piani del listino, figure e tipologie di documenti. Gli account di prova perdono l’accesso.
      </p>
      {open && (
        <Dialog
          open
          onOpenChange={(o) => !o && setOpen(false)}
          title="Eliminare i dati di prova?"
          description="Non si può annullare."
          footer={
            <>
              <Button variant="outline" onClick={() => setOpen(false)}>Annulla</Button>
              <Button
                variant="danger"
                disabled={confirm !== data.tenant.slug || busy}
                onClick={async () => {
                  setBusy(true)
                  try {
                    const r = await consoleApi.clearDemo(data.tenant.id, confirm)
                    toast(`Eliminati ${r.members} persone, ${r.events} eventi e ${r.announcements} avvisi di prova`)
                    setOpen(false)
                    onChange()
                  } catch (e) {
                    toast((e as Error).message, 'info')
                  }
                  setBusy(false)
                }}
              >
                {busy && <LoaderCircle className="animate-spin" />} Elimina definitivamente
              </Button>
            </>
          }
        >
          <Field label={`Per confermare scrivi ${data.tenant.slug}`} htmlFor="demo-confirm">
            <Input id="demo-confirm" autoComplete="off" value={confirm} onChange={(e) => setConfirm(e.target.value.trim())} />
          </Field>
        </Dialog>
      )}
    </Section>
  )
}

// ── Stato ────────────────────────────────────────────────────────────

function StatusSection({ data, canWrite, onChange }: SectionProps) {
  const { toast } = useToast()
  const [status, setStatus] = useState<TenantStatus>(data.tenant.status)
  const [reason, setReason] = useState('')
  return (
    <Section title="Stato" description="Una palestra sospesa o archiviata non è più raggiungibile dall’app.">
      <fieldset disabled={!canWrite} className="grid gap-3 sm:grid-cols-[12rem_1fr_auto] sm:items-end">
        <Field label="Stato" htmlFor="st-status">
          <Select id="st-status" value={status} onChange={(e) => setStatus(e.target.value as TenantStatus)}>
            {(['trial', 'active', 'suspended', 'archived'] as const).map((s) => (
              <option key={s} value={s}>{STATUS_LABEL[s]}</option>
            ))}
          </Select>
        </Field>
        <Field label="Motivo" htmlFor="st-reason">
          <Input id="st-reason" placeholder="es. Contratto firmato" value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <Button
          variant="outline"
          disabled={status === data.tenant.status || !reason.trim()}
          onClick={async () => {
            try {
              await consoleApi.setStatus(data.tenant.id, status, reason.trim())
              setReason('')
              toast('Stato aggiornato')
              onChange()
            } catch (e) {
              toast((e as Error).message, 'info')
            }
          }}
        >
          Cambia stato
        </Button>
      </fieldset>
    </Section>
  )
}

// ── Registro ─────────────────────────────────────────────────────────

const ACTION_LABEL: Record<string, string> = {
  'tenant.create': 'Palestra creata',
  'tenant.status': 'Stato cambiato',
  'tenant.module': 'Funzione cambiata',
  'tenant.domain.add': 'Indirizzo aggiunto',
  'tenant.profile': 'Configurazione salvata',
  'tenant.admin.invite': 'Amministratore invitato',
  'tenant.admin.revoke': 'Amministratore tolto',
  'tenant.demo.clear': 'Dati di prova eliminati',
  'invitation.accept': 'Invito accettato',
  'support.request': 'Richiesta di assistenza',
  'support.approve': 'Assistenza approvata',
}

function AuditSection({ id, rev }: { id: string; rev: number }) {
  const [rows, setRows] = useState<AuditRow[] | null>(null)
  useEffect(() => {
    consoleApi.audit(id).then((r) => setRows(r.filter((x) => x.action in ACTION_LABEL).slice(0, 20)), () => setRows([]))
  }, [id, rev])
  return (
    <Section title="Registro" description="Ultime operazioni sulla configurazione della palestra.">
      {rows?.length === 0 && <p className="text-sm text-ink-muted">Nessuna operazione registrata.</p>}
      <ul className="grid gap-1.5 text-sm">
        {rows?.map((r) => (
          <li key={r.id} className="flex flex-wrap gap-x-3">
            <span className="text-ink-muted tabular-nums">{new Date(r.at).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' })}</span>
            <span className="font-semibold text-ink">{ACTION_LABEL[r.action]}</span>
            {r.target && r.action !== 'invitation.accept' && <span className="truncate text-ink-soft">{r.target}</span>}
          </li>
        ))}
      </ul>
    </Section>
  )
}
