import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { formatDate } from '@core/lib/dates'
import { useBackend, useLoad } from '../data/session'
import type { EventItem } from '../data/types'
import { Badge, Button, Card, Empty, ErrorBox, Loading, Muted, Screen } from '../ui/kit'
import { colors, space } from '../ui/theme'

function EventCard({ event }: { event: EventItem }) {
  const backend = useBackend()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const toggle = async () => {
    setBusy(true)
    setError(null)
    try {
      await backend.setEventParticipation(event.id, !event.joined)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Operazione non riuscita')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card style={{ gap: space(2) }}>
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
        <Badge label={event.typeLabel} tone="accent" />
        {event.joined ? <Badge label="Partecipi" tone="ok" /> : null}
      </View>
      <Text style={st.title}>{event.title}</Text>
      <Muted>
        {formatDate(event.date, { weekday: true })} · {event.startTime}–{event.endTime}
      </Muted>
      <Muted>{event.location}</Muted>
      {event.description ? <Text style={st.text} numberOfLines={3}>{event.description}</Text> : null}
      {event.myGroups.length > 0 ? (
        <View style={st.groups}>
          {event.myGroups.map((g) => (
            <Text key={g.name} style={st.text}>
              <Text style={{ fontWeight: '700' }}>{g.name}</Text>
              {g.song ? ` · ♪ ${g.song}` : ''}
            </Text>
          ))}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(3), marginTop: 4 }}>
        <Muted style={{ flex: 1 }}>
          {event.participants}/{event.capacity} partecipanti
        </Muted>
        <Button
          small
          variant={event.joined ? 'outline' : 'primary'}
          label={event.joined ? 'Annulla' : event.closed ? 'Iscrizioni chiuse' : event.full ? 'Posti esauriti' : 'Partecipo'}
          disabled={busy || (!event.joined && (event.closed || event.full))}
          onPress={toggle}
        />
      </View>
      {error ? <Text style={{ color: colors.danger, fontSize: 13 }}>{error}</Text> : null}
    </Card>
  )
}

/** Eventi: gare, saggi, spettacoli, workshop, stage. Stessa vista per atleti e insegnanti */
export function EventsScreen() {
  const { data, error, loading, reload } = useLoad((b) => b.events())
  return (
    <Screen eyebrow="Eventi" title="Workshop, gare e saggi" subtitle="Aderisci entro la scadenza: i posti sono limitati." onRefresh={reload} refreshing={loading && !!data}>
      {error ? <ErrorBox message={error} /> : null}
      {!data ? <Loading /> : data.length === 0 ? <Empty title="Nessun evento in programma" /> : data.map((e) => <EventCard key={e.id} event={e} />)}
    </Screen>
  )
}

const st = StyleSheet.create({
  title: { fontSize: 18, fontWeight: '800', color: colors.ink },
  text: { fontSize: 14, color: colors.inkSoft, lineHeight: 20 },
  groups: { backgroundColor: colors.surface, borderRadius: 14, padding: space(3), gap: 2 },
})
