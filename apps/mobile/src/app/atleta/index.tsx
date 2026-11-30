import { StyleSheet, Text, View } from 'react-native'
import { router } from 'expo-router'
import { addDays, formatDate, formatDateShort, relativeDayLabel, todayISO } from '@core/lib/dates'
import { useBackend, useLoad } from '../../data/session'
import { Button, Card, Empty, ErrorBox, Loading, Muted, Screen, SectionTitle } from '../../ui/kit'
import { LessonCard, isPast } from '../../ui/LessonCard'
import { colors, radius, space } from '../../ui/theme'

function greeting() {
  const h = new Date().getHours()
  return h < 13 ? 'Buongiorno' : h < 18 ? 'Buon pomeriggio' : 'Buonasera'
}

/** Home dell'atleta: prossima lezione, promemoria del prossimo evento, piano */
export default function AtletaHome() {
  const backend = useBackend()
  const today = todayISO()
  const { data, error, loading, reload } = useLoad(async (b) => {
    const [lessons, events, plans] = await Promise.all([b.myLessons(today, addDays(today, 28)), b.events(), b.plans()])
    return { lessons, events, plans }
  })
  const first = backend.session.name.split(' ')[0]

  const upcoming = (data?.lessons ?? []).filter((l) => !isPast(l) && l.status !== 'cancelled')
  const next = upcoming.find((l) => l.access === 'auto' || l.access === 'confirm' || l.confirmed)
  const blocked = !next && upcoming.length > 0
  const reminder = data?.events.find((e) => e.joined && e.typeLabel !== 'Evento sociale')
  const plan = data?.plans.find((p) => p.state === 'valid')

  return (
    <Screen eyebrow={formatDate(today, { weekday: true })} title={`${greeting()}, ${first}`} subtitle="Ecco cosa ti aspetta." onRefresh={reload} refreshing={loading && !!data}>
      {error ? <ErrorBox message={error} /> : null}
      {!data ? (
        <Loading />
      ) : (
        <>
          <SectionTitle>Prossima lezione</SectionTitle>
          {next ? (
            <LessonCard lesson={next} mode="atleta" />
          ) : blocked ? (
            <Empty title="Il tuo piano è terminato" text="Il piano è scaduto o hai usato tutte le sue lezioni: scegline uno nuovo in segreteria o dalla Web App." />
          ) : (
            <Empty title="Nessuna lezione in programma" text="Nelle prossime settimane non hai lezioni." />
          )}

          {reminder ? (
            <>
              <SectionTitle>Il tuo prossimo evento</SectionTitle>
              <Card style={st.event}>
                <View style={st.date}>
                  <Text style={st.dateDay}>{formatDateShort(reminder.date).split(' ')[0]}</Text>
                  <Text style={st.dateMonth}>{formatDateShort(reminder.date).split(' ')[1]}</Text>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={st.kicker}>
                    {reminder.typeLabel} · {relativeDayLabel(reminder.date)}, {reminder.startTime}
                  </Text>
                  <Text style={st.eventTitle}>{reminder.title}</Text>
                  <Muted>{reminder.location}</Muted>
                  {reminder.myGroups.map((g) => (
                    <Text key={g.name} style={st.group}>
                      <Text style={{ fontWeight: '700' }}>{g.name}</Text>
                      {g.song ? ` · ♪ ${g.song}` : ''}
                    </Text>
                  ))}
                </View>
              </Card>
            </>
          ) : null}

          <SectionTitle>Il tuo piano</SectionTitle>
          {plan ? (
            <Card>
              <Text style={st.eventTitle}>{plan.planName}</Text>
              <Muted>
                Valido fino al {formatDate(plan.validUntil, { year: true })}
                {plan.lessonsLeft !== undefined ? ` · ${plan.lessonsLeft} di ${plan.lessonsTotal} lezioni residue` : ''}
              </Muted>
              <Muted style={{ marginTop: 4 }}>{plan.autoAttendance ? 'Sei atteso a ogni lezione: disdici se non puoi venire.' : 'Premi “Ci sarò” sulle lezioni a cui vuoi partecipare.'}</Muted>
            </Card>
          ) : (
            <Empty title="Nessun piano valido" text="Scegli un piano per tornare a lezione." />
          )}
          <Button variant="outline" label="Tutte le lezioni" onPress={() => router.push('/atleta/calendario')} />
        </>
      )}
    </Screen>
  )
}

const st = StyleSheet.create({
  event: { flexDirection: 'row', gap: space(3) },
  date: { width: 58, borderRadius: radius.md, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', paddingVertical: 8 },
  dateDay: { fontSize: 22, fontWeight: '800', color: colors.white },
  dateMonth: { fontSize: 12, color: colors.white, textTransform: 'uppercase' },
  kicker: { fontSize: 12, fontWeight: '700', color: colors.inkMuted, textTransform: 'uppercase' },
  eventTitle: { fontSize: 17, fontWeight: '700', color: colors.ink },
  group: { fontSize: 14, color: colors.ink, marginTop: 2 },
})
