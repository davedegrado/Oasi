import { useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { asset } from '@/lib/assets'
import { LEGAL, LEGAL_VERSIONS, formatVersion, isDraft, type LegalDoc } from './legal'
import { LegalText } from './LegalText'

/** Termini o informativa di NekoAir: pagina pubblica, leggibile anche senza accesso e senza palestra */
export function LegalPage({ doc }: { doc: LegalDoc }) {
  const navigate = useNavigate()
  const { title } = LEGAL[doc]
  const other: LegalDoc = doc === 'terms' ? 'privacy' : 'terms'

  useEffect(() => {
    document.title = `${title} · NekoAir`
    window.scrollTo(0, 0)
  }, [title])

  return (
    <div className="min-h-dvh overflow-y-auto bg-white">
      <header className="bg-black px-4 pb-5 text-white" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)' }}>
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <button
            type="button"
            onClick={() => (history.length > 1 ? navigate(-1) : navigate('/'))}
            className="grid size-10 shrink-0 place-items-center rounded-full bg-white/10 hover:bg-white/20"
            aria-label="Indietro"
          >
            <ArrowLeft className="size-5" />
          </button>
          <img src={asset('images/logo-nekoair.webp')} alt="NekoAir" className="h-11 w-auto" />
        </div>
        <div className="mx-auto mt-4 max-w-2xl">
          <h1 className="font-display text-2xl font-extrabold">{title}</h1>
          <p className="mt-1 text-sm text-white/70">Versione del {formatVersion(LEGAL_VERSIONS[doc])}</p>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-6 pb-[max(2rem,env(safe-area-inset-bottom))]">
        {isDraft(doc) && (
          <p className="mb-5 rounded-2xl bg-[#FFF1B8]/60 p-3 text-sm text-[#6B5200]">
            Testo in bozza: i dati evidenziati sono ancora da completare.
          </p>
        )}
        <LegalText text={LEGAL[doc].text} />
        <p className="mt-8 border-t border-line pt-5 text-sm">
          <Link to={LEGAL[other].path} className="font-semibold text-rosa-intenso hover:underline">
            {LEGAL[other].title}
          </Link>
        </p>
      </main>
    </div>
  )
}
