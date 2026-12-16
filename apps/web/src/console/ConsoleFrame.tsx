import { useEffect, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import { asset } from '@/lib/assets'

/** Colori di NekoAir per i componenti condivisi (pulsanti, campi, finestre) */
const THEME: Record<string, string> = {
  '--color-rosa-intenso': '#7A2E9E',
  '--color-rosa-scuro': '#5B1F77',
  '--color-rosa': '#E45AA2',
  '--color-cipria': '#EEDDF4',
  '--color-cipria-50': '#F8F2FA',
  '--color-cipria-100': '#F3EAF7',
  '--color-page': '#F6F3F7',
  '--color-line': '#E6DDEA',
  '--color-ink': '#141214',
}

export function ConsoleFrame({ children, email, onSignOut }: { children: ReactNode; email?: string | null; onSignOut?: () => void }) {
  useEffect(() => {
    const root = document.documentElement.style
    for (const [k, v] of Object.entries(THEME)) root.setProperty(k, v)
    document.title = 'Console · NekoAir'
    return () => {
      for (const k of Object.keys(THEME)) root.removeProperty(k)
    }
  }, [])

  return (
    <div className="min-h-dvh bg-page">
      <header className="bg-black px-4 pb-4 text-white" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)' }}>
        <div className="mx-auto flex max-w-5xl items-center gap-3">
          <Link to="/console" className="flex items-center gap-3">
            <img src={asset('images/logo-nekoair.webp')} alt="NekoAir" className="h-10 w-auto" />
            <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold tracking-wide uppercase">Console</span>
          </Link>
          {onSignOut && (
            <div className="ml-auto flex items-center gap-3 text-sm">
              <span className="hidden text-white/70 sm:inline">{email}</span>
              <button type="button" onClick={onSignOut} className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 hover:bg-white/20">
                <LogOut className="size-4" /> Esci
              </button>
            </div>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6 pb-[max(2rem,env(safe-area-inset-bottom))]">{children}</main>
    </div>
  )
}
