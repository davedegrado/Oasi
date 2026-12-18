import { useState } from 'react'
import { ChevronRight, FileCheck2, FileSignature, FileText, Lock, ShieldCheck, Upload } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useDatabase } from '@/hooks/useDatabase'
import { DOCUMENT_CATEGORY_LABEL } from '@/lib/labels'
import { cn } from '@/lib/utils'
import { documentSummary, memberDocuments, needsAction, type MemberDocumentRow, periodDue, FREE_TYPE, uploadsBlocked, MEDICAL_UPLOADS_ENABLED } from '@/services/documents'
import { DocumentStateBadge } from './DocumentBits'
import { fmtDay } from './documentUtils'
import { CheckDocumentDialog, DocumentDetailDialog, UploadDocumentDialog } from './DocumentDialogs'

type Mode = 'allieva' | 'admin'

/**
 * Documenti di un profilo. Atleta: carica, firma, sostituisce e consulta.
 * Amministrazione: verifica, approva, rifiuta, chiede la sostituzione, carica per conto dell'atleta.
 * Le insegnanti non vedono questa sezione (dati personali e sanitari).
 */
export function MemberDocumentsPanel({ memberId, mode }: { memberId: string; mode: Mode }) {
  const db = useDatabase()
  const rows = memberDocuments(db, memberId)
  const summary = documentSummary(rows)
  const [upload, setUpload] = useState<MemberDocumentRow | null>(null)
  const [detail, setDetail] = useState<MemberDocumentRow | null>(null)
  const [check, setCheck] = useState<MemberDocumentRow | null>(null)
  // Documenti registrati dalla segreteria: nessun caricamento da atleti e genitori
  const byAdmin = !!db.association.settings.documentsCheckedByAdmin
  const current = detail ? rows.find((r) => r.key === detail.key) ?? null : null

  return (
    <Card>
      <CardContent>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold">
              <FileText className="size-4 text-rosa-intenso" /> Documenti
            </h2>
            <p className="text-sm text-ink-muted">
              {summary.complete
                ? 'Documentazione obbligatoria completa.'
                : `${summary.missing.length} obbligatori mancanti · ${summary.toFix.length} da correggere · ${summary.pending.length} in verifica`}
            </p>
          </div>
          {summary.complete ? (
            <Badge tone="ok">
              <ShieldCheck /> In regola
            </Badge>
          ) : (
            summary.missing.length + summary.toFix.length > 0 && <Badge tone="warn">Da completare</Badge>
          )}
        </div>

        <ul className="space-y-2.5">
          {rows.map((row) => {
            const { type, doc, state } = row
            const action = needsAction(state)
            // Nessun caricamento: si segna in regola dalla segreteria
            const noUpload = uploadsBlocked(db, type)
            return (
              <li key={row.key} className={cn('rounded-2xl border p-3', action && mode === 'allieva' ? 'border-warn/40 bg-warn-soft/40' : 'border-line/70 bg-white')}>
                <div className="flex items-start gap-3">
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setDetail(row)} aria-label={`Dettaglio ${type.name}`}>
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold text-ink">
                      {row.title ?? (row.needsTitle ? `${type.name} · da caricare` : type.name)}
                      {type.required && <span className="text-[11px] font-semibold text-rosa-intenso uppercase">obbligatorio</span>}
                      {type.sensitive && <Lock className="size-3.5 text-ink-muted" aria-label="Dato riservato" />}
                    </p>
                    {type.recurrence === 'mensile' && (
                      <p className="mt-0.5 text-xs font-semibold text-ink-soft">Ogni mese · questo mese entro il {fmtDay(periodDue())}</p>
                    )}
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {DOCUMENT_CATEGORY_LABEL[type.category]}
                      {doc && (doc.checkedByAdmin ? ` · registrato dalla segreteria il ${fmtDay(doc.uploadedAt)}` : ` · v${doc.version} del ${fmtDay(doc.uploadedAt)}`)}
                      {doc?.expiresOn && ` · scade il ${fmtDay(doc.expiresOn)}`}
                      {doc?.signedByHand && ' · firmato a mano'}
                    </p>
                    {doc?.reviewNote && (state === 'da_sostituire' || state === 'rifiutato') && <p className="mt-1.5 rounded-xl bg-white/80 px-2.5 py-1.5 text-sm text-ink-soft">“{doc.reviewNote}”</p>}
                  </button>
                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <DocumentStateBadge state={state} />
                    {mode === 'allieva' && !noUpload && state !== 'approvato' && state !== 'in_verifica' && (
                      <Button size="sm" variant={state === 'mancante' ? 'primary' : 'outline'} onClick={() => setUpload(row)}>
                        <Upload /> {doc ? 'Sostituisci' : 'Carica'}
                      </Button>
                    )}
                    {mode === 'admin' && doc?.status === 'in_verifica' && (
                      <Button size="sm" onClick={() => setDetail(row)}>
                        Verifica <ChevronRight />
                      </Button>
                    )}
                    {mode === 'admin' && noUpload && type.id !== '' && doc?.status !== 'in_verifica' && (
                      <Button size="sm" variant={state === 'approvato' ? 'outline' : 'primary'} onClick={() => setCheck(row)}>
                        <FileCheck2 /> {doc?.current && doc.checkedByAdmin ? 'Modifica' : 'Segna in regola'}
                      </Button>
                    )}
                    {mode === 'admin' && !noUpload && !doc && (
                      <Button size="sm" variant="outline" onClick={() => setUpload(row)}>
                        <Upload /> Carica
                      </Button>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
          {rows.length === 0 && <p className="text-sm text-ink-muted">Nessun documento richiesto per ora.</p>}
        </ul>
        {/* Documento libero: non serve sapere prima che documento sia */}
        {!byAdmin && (
        <Button
          className="mt-3"
          size="sm"
          variant="soft"
          onClick={() => setUpload({ key: 'free:new', type: FREE_TYPE, state: 'mancante', previous: [], needsTitle: true })}
        >
          <Upload /> Carica un altro documento
        </Button>
        )}
        {mode === 'allieva' && byAdmin && (
          <p className="mt-4 flex items-start gap-2 text-xs text-ink-muted">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />I documenti li registra la segreteria: portali in sede. Qui vedi se sono in regola e quando scadono.
          </p>
        )}
        {mode === 'allieva' && !byAdmin && (
          <p className="mt-4 flex items-start gap-2 text-xs text-ink-muted">
            <FileSignature className="mt-0.5 size-3.5 shrink-0" />
            {MEDICAL_UPLOADS_ENABLED
              ? 'I moduli si firmano a mano e si caricano come scansione o foto. I documenti sono visibili solo a te e alla segreteria. Il certificato medico è un dato riservato e non è accessibile alle insegnanti.'
              : 'I moduli si firmano a mano e si caricano come scansione o foto. I documenti sono visibili solo a te e alla segreteria. Il certificato medico non si carica: portalo in segreteria, che lo segna in regola con la scadenza.'}
          </p>
        )}
      </CardContent>
      {upload && <UploadDocumentDialog row={upload} memberId={memberId} uploadedBy={mode === 'admin' ? 'admin' : memberId} onClose={() => setUpload(null)} />}
      {check && <CheckDocumentDialog row={check} memberId={memberId} onClose={() => setCheck(null)} />}
      {current && (
        <DocumentDetailDialog
          row={current}
          mode={mode}
          onClose={() => setDetail(null)}
          onReplace={uploadsBlocked(db, current.type) ? undefined : () => {
            setDetail(null)
            setUpload(current)
          }}
        />
      )}
    </Card>
  )
}
