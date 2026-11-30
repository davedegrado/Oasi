import { Fragment } from 'react'
import { router } from 'expo-router'
import { addDays, formatDate, todayISO } from '@core/lib/dates'
import { useLoad } from '../../data/session'
import { Empty, ErrorBox, Loading, Screen, SectionTitle } from '../../ui/kit'
import { LessonCard } from '../../ui/LessonCard'

/** Lezioni dell'insegnante (anche quelle in cui sostituisce): oggi e prossimi giorni, poi il registro */
export default function InsegnanteLezioni() {
  const today = todayISO()
  const { data, error, loading, reload } = useLoad((b) => b.teachingLessons(addDays(today, -3), addDays(today, 21)))
  const lessons = data ?? []
  const days = [...new Set(lessons.map((l) => l.date))]
  return (
    <Screen eyebrow="Lezioni" title="Le tue lezioni" subtitle="Tocca una lezione per vedere chi viene e compilare il registro." onRefresh={reload} refreshing={loading && !!data}>
      {error ? <ErrorBox message={error} /> : null}
      {!data ? <Loading /> : days.length === 0 ? <Empty title="Nessuna lezione in programma" /> : null}
      {days.map((d) => (
        <Fragment key={d}>
          <SectionTitle>{d === today ? 'Oggi' : formatDate(d, { weekday: true })}</SectionTitle>
          {lessons
            .filter((l) => l.date === d)
            .map((l) => (
              <LessonCard key={l.id} lesson={l} mode="insegnante" onPress={() => router.push(`/lezione/${l.id}`)} />
            ))}
        </Fragment>
      ))}
    </Screen>
  )
}
