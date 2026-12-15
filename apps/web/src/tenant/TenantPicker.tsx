import { useEffect, useState } from 'react'
import { ChevronRight, MapPin, Search } from 'lucide-react'
import { DEMO_TENANTS } from '@/data/tenants'
import { api } from '@/services/api/http'
import { asset } from '@/lib/assets'
import { DATA_SOURCE } from './config'
import { LegalLinks } from '@/legal/LegalLinks'

/** Colori di NekoAir, presi dal logo */
const NEKO = { black: '#000000', purple: '#7A2E9E', pink: '#E45AA2', mist: '#F6EEF8' }


interface GymItem {
  slug: string
  name: string
  city?: string | null
  logoUrl?: string | null
}

/** Palestre che compaiono nell'app: dalle API (solo quelle che l'hanno scelto) o, nella demo, quelle dimostrative */
async function searchGyms(q: string): Promise<GymItem[]> {
  if (DATA_SOURCE === 'demo') {
    const term = q.trim().toLowerCase()
    return DEMO_TENANTS.map((t) => ({ slug: t.slug, name: t.appName, city: t.contacts.address?.split(',').pop()?.trim().replace(/^\d+\s*/, ''), logoUrl: t.logoUrl })).filter(
      (g) => !term || g.name.toLowerCase().includes(term) || (g.city ?? '').toLowerCase().includes(term),
    )
  }
  return api<GymItem[]>(`/v1/public/tenants?q=${encodeURIComponent(q.trim())}`, { auth: false })
}

/**
 * App NekoAir: un'unica app per tutte le palestre (App Review Guidelines 4.2.6, modello "picker").
 * L'utente sceglie la sua palestra; poi l'app prende marchio, colori e dati di quella palestra.
 * Colori di NekoAir (nero, viola, rosa): nessuna palestra è ancora scelta.
 */
export function TenantPicker({ onChoose }: { onChoose: (slug: string) => void }) {
  const [q, setQ] = useState('')
  const [gyms, setGyms] = useState<GymItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    document.title = 'NekoAir'
  }, [])

  useEffect(() => {
    const t = setTimeout(() => {
      searchGyms(q).then(
        (list) => {
          setGyms(list)
          setError(null)
        },
        (e: Error) => setError(e.message),
      )
    }, 200)
    return () => clearTimeout(t)
  }, [q])

  return (
    <div className="min-h-dvh bg-white text-[#111111]">
      <div className="px-5 pb-8 text-white" style={{ background: NEKO.black, paddingTop: 'calc(env(safe-area-inset-top) + 8px)' }}>
        <img src={asset('images/logo-nekoair.webp')} alt="NekoAir" className="mx-auto h-auto w-full max-w-80" />
        <h1 className="mt-2 text-center font-display text-2xl font-extrabold">Trova la tua palestra</h1>
        <p className="mt-1 text-center text-sm text-white/70">Lezioni, presenze, eventi e documenti della tua palestra, in un’unica app.</p>
        <label className="mt-5 flex items-center gap-2 rounded-2xl bg-white px-4 py-3 text-[#111111]" style={{ boxShadow: `0 0 0 2px ${NEKO.purple}, 0 8px 30px -8px ${NEKO.pink}` }}>
          <Search className="size-5 shrink-0 text-[#777777]" aria-hidden />
          <span className="sr-only">Cerca per nome o città</span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Nome o città"
            className="w-full bg-transparent text-base outline-none placeholder:text-[#999999]"
            autoComplete="off"
          />
        </label>
      </div>

      <div className="mx-auto max-w-lg space-y-2 px-4 py-5">
        {error && <p className="rounded-2xl bg-[#FBE7E5] p-3 text-sm text-[#B4473F]">{error}</p>}
        {gyms?.length === 0 && <p className="p-4 text-center text-sm text-[#777777]">Nessuna palestra trovata. Chiedi alla tua palestra se usa NekoAir.</p>}
        {gyms?.map((g) => (
          <button
            key={g.slug}
            type="button"
            onClick={() => onChoose(g.slug)}
            className="flex w-full items-center gap-3 rounded-3xl border border-[#EADCF0] bg-white p-4 text-left transition hover:bg-[#F6EEF8] focus-visible:outline-2 focus-visible:outline-[#7A2E9E]"
          >
            <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-2xl font-display text-lg font-extrabold" style={{ background: NEKO.mist, color: NEKO.purple }}>
              {g.logoUrl ? <img src={g.logoUrl} alt="" className="size-full object-contain p-1" /> : g.name.slice(0, 1)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{g.name}</span>
              {g.city && (
                <span className="flex items-center gap-1 text-sm text-[#777777]">
                  <MapPin className="size-3.5" aria-hidden /> {g.city}
                </span>
              )}
            </span>
            <ChevronRight className="size-5" style={{ color: NEKO.pink }} aria-hidden />
          </button>
        ))}
        <LegalLinks className="justify-center pt-6" linkClassName="text-[#7A2E9E]" />
      </div>
    </div>
  )
}
