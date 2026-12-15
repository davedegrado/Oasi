import type { ReactNode } from 'react'

/** Grassetto (**…**) e dati da completare ([[…]], evidenziati) */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\[\[[A-Z0-9_]+\]\])/g).map((part, i) => {
    if (part.startsWith('**')) return <strong key={i} className="font-semibold text-ink">{part.slice(2, -2)}</strong>
    if (part.startsWith('[['))
      return (
        <mark key={i} className="rounded bg-[#FFF1B8] px-1 font-mono text-[0.85em] text-[#6B5200]" title="Dato da completare">
          {part.slice(2, -2)}
        </mark>
      )
    return part
  })
}

/** Testo legale in formato semplice: "## titolo", "- elenco", "| tabella", paragrafi separati da riga vuota */
export function LegalText({ text }: { text: string }) {
  const blocks = text.trim().split(/\n\s*\n/)
  return (
    <div className="space-y-4 text-[15px] leading-relaxed text-ink-soft">
      {blocks.map((block, i) => {
        const lines = block.split('\n')
        if (block.startsWith('## '))
          return (
            <h2 key={i} className="pt-3 font-display text-lg font-bold text-ink">
              {block.slice(3)}
            </h2>
          )
        if (lines.every((l) => l.startsWith('- ')))
          return (
            <ul key={i} className="list-disc space-y-2 pl-5 marker:text-rosa">
              {lines.map((l, j) => (
                <li key={j}>{inline(l.slice(2))}</li>
              ))}
            </ul>
          )
        if (lines.every((l) => l.startsWith('|'))) {
          const [head, ...rows] = lines.map((l) => l.slice(1).split('|').map((c) => c.trim()))
          return (
            <div key={i} className="overflow-x-auto rounded-2xl border border-line">
              <table className="w-full min-w-[34rem] text-left text-sm">
                <thead className="bg-cipria-50 text-ink">
                  <tr>{head.map((c, j) => <th key={j} className="p-2.5 font-semibold">{c}</th>)}</tr>
                </thead>
                <tbody>
                  {rows.map((r, j) => (
                    <tr key={j} className="border-t border-line align-top">
                      {r.map((c, k) => <td key={k} className="p-2.5">{inline(c)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
        return <p key={i}>{inline(lines.join(' '))}</p>
      })}
    </div>
  )
}
