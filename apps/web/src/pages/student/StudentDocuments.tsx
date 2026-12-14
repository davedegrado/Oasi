import { BackButton } from '@/components/common/BackButton'
import { PageHeader } from '@/components/common/PageHeader'
import { MemberDocumentsPanel } from '@/components/documents/MemberDocumentsPanel'
import { SharedDocumentsCard } from '@/components/documents/SharedDocumentsCard'
import { useCurrentStudent } from '@/hooks/useDemo'
import { useDatabase } from '@/hooks/useDatabase'

export function StudentDocuments() {
  const student = useCurrentStudent()
  const byAdmin = !!useDatabase().association.settings.documentsCheckedByAdmin
  return (
    <div className="animate-fade-up space-y-5">
      <BackButton fallback="/allieva/profilo" />
      <PageHeader
        eyebrow="Profilo"
        title="I miei documenti"
        description={
          byAdmin
            ? 'Qui vedi quali documenti sono in regola e quando scadono: li registra la segreteria.'
            : 'Carica i documenti richiesti (i moduli già firmati a mano) e controlla scadenze e verifiche.'
        }
      />
      <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
        <MemberDocumentsPanel memberId={student.id} mode="allieva" />
        <SharedDocumentsCard audience="allieve" />
      </div>
    </div>
  )
}
