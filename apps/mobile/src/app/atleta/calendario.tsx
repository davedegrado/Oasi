import { Fragment } from 'react'
import { addDays, formatDate, todayISO } from '@core/lib/dates'
import { useLoad } from '../../data/session'
import { Empty, ErrorBox, Loading, Screen, SectionTitle } from '../../ui/kit'
import { LessonCard } from '../../ui/LessonCard'

/** Le lezioni delle prossime settimane, raggruppate per giorno */
export default function Calendario() {
  const today = todayISO()
  const { data, error, loading, reload } = useLoad((b) => b.myLessons(addDays(today, -7), addDays(today, 35)))
  const lessons = (data ?? []).filter((l) => l.date >= today)
  const days = [...new Set(lessons.map((l) => l.date))]

  return (
    <Screen
      eyebrow="Lezioni"
      title="Le tue lezioni"
      subtitle="Con la partecipazione automatica sei atteso a ogni lezione e disdici se non puoi venire; con i piani a lezioni premi “Ci sarò”."
      onRefresh={reload}
      refreshing={loading && !!data}
    >
      {error ? <ErrorBox message={error} /> : null}
      {!data ? <Loading /> : days.length === 0 ? <Empty title="Nessuna lezione in programma" /> : null}
      {days.map((d) => (
        <Fragment key={d}>
          <SectionTitle>{formatDate(d, { weekday: true })}</SectionTitle>
          {lessons
            .filter((l) => l.date === d)
            .map((l) => (
              <LessonCard key={l.id} lesson={l} mode="atleta" />
            ))}
        </Fragment>
      ))}
    </Screen>
  )
}
