import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { relativeDayLabel } from '@core/lib/dates'
import { useBackend } from '../data/session'
import type { LessonItem } from '../data/types'
import { Badge, Button, Card } from './kit'
import { colors, radius, space } from './theme'

export const isPast = (l: LessonItem) => new Date(`${l.date}T${l.endTime}:00`).getTime() < Date.now()

/** Partecipazione dell'atleta secondo il piano: disdici, "ci sarò", oppure lezione non disponibile */
function AthleteActions({ lesson }: { lesson: LessonItem }) {
  const backend = useBackend()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Operazione non riuscita')
    } finally {
      setBusy(false)
    }
  }

  if (lesson.status === 'cancelled') return null
  if (isPast(lesson))
    return <Text style={st.info}>{lesson.actual === 'present' ? 'Presenza registrata ✓' : lesson.actual === 'absent' ? 'Assenza registrata' : 'Registro non ancora compilato'}</Text>

  let content
  if ((lesson.access === 'none' || lesson.access === 'exhausted') && !lesson.confirmed)
    content = (
      <View style={st.row}>
        <Ionicons name="lock-closed" size={16} color={colors.inkMuted} />
        <Text style={[st.info, { flex: 1 }]}>{lesson.access === 'exhausted' ? 'Lezioni del piano finite' : 'Piano scaduto: lezione non disponibile'}</Text>
      </View>
    )
  else if (lesson.access === 'confirm')
    content = lesson.confirmed ? (
      <View style={st.row}>
        <Text style={[st.state, { color: colors.ok }]}>✓ Ci sarai</Text>
        <Button small variant="outline" label="Non ci sarò" disabled={busy} onPress={() => run(() => backend.setComing(lesson.id, false))} />
      </View>
    ) : (
      <View style={st.row}>
        <Text style={[st.info, { flex: 1 }]}>Dimmi se vieni</Text>
        <Button small label="Ci sarò" disabled={busy} onPress={() => run(() => backend.setComing(lesson.id, true))} />
      </View>
    )
  else
    content = lesson.declaredAbsent ? (
      <View style={st.row}>
        <Text style={[st.state, { color: colors.danger }]}>Hai disdetto</Text>
        <Button small variant="outline" label="Annulla disdetta" disabled={busy} onPress={() => run(() => backend.setAbsent(lesson.id, false))} />
      </View>
    ) : (
      <View style={st.row}>
        <Text style={[st.state, { color: colors.ok }]}>✓ Ci sarai</Text>
        <Button small variant="outline" label="Disdici" disabled={busy} onPress={() => run(() => backend.setAbsent(lesson.id, true))} />
      </View>
    )

  return (
    <View style={{ gap: 6 }}>
      {content}
      {error ? <Text style={{ color: colors.danger, fontSize: 13 }}>{error}</Text> : null}
    </View>
  )
}

export function LessonCard({ lesson, mode, onPress }: { lesson: LessonItem; mode: 'atleta' | 'insegnante'; onPress?: () => void }) {
  const body = (
    <Card style={lesson.status === 'cancelled' ? { opacity: 0.6 } : undefined}>
      <View style={{ flexDirection: 'row', gap: space(3) }}>
        <View style={st.time}>
          <Text style={st.timeText}>{lesson.startTime}</Text>
          <Text style={st.timeSub}>{lesson.endTime}</Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={st.day}>{relativeDayLabel(lesson.date)}</Text>
          <Text style={st.name}>{lesson.className}</Text>
          {lesson.room || lesson.teacherName ? <Text style={st.info}>{[lesson.room, lesson.teacherName].filter(Boolean).join(' · ')}</Text> : null}
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
            {lesson.status === 'cancelled' ? <Badge label="Annullata" tone="danger" /> : null}
            {lesson.status === 'changed' ? <Badge label={`Orario variato${lesson.originalStartTime ? ` (era ${lesson.originalStartTime})` : ''}`} tone="warn" /> : null}
            {lesson.isMakeup ? <Badge label="Recupero" tone="accent" /> : null}
            {mode === 'insegnante' && lesson.expected !== undefined ? <Badge label={`${lesson.expected} attesi`} tone="primary" /> : null}
          </View>
        </View>
        {onPress ? <Ionicons name="chevron-forward" size={20} color={colors.inkMuted} /> : null}
      </View>
      {lesson.note && lesson.status !== 'scheduled' ? <Text style={[st.info, { marginTop: space(2) }]}>{lesson.note}</Text> : null}
      {mode === 'atleta' ? (
        <View style={st.actions}>
          <AthleteActions lesson={lesson} />
        </View>
      ) : null}
    </Card>
  )
  return onPress ? (
    <Pressable accessibilityRole="button" onPress={onPress}>
      {body}
    </Pressable>
  ) : (
    body
  )
}

const st = StyleSheet.create({
  time: { width: 64, borderRadius: radius.md, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', paddingVertical: 8 },
  timeText: { fontSize: 18, fontWeight: '800', color: colors.primaryStrong },
  timeSub: { fontSize: 12, color: colors.primaryStrong },
  day: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', color: colors.inkMuted, letterSpacing: 0.5 },
  name: { fontSize: 17, fontWeight: '700', color: colors.ink },
  info: { fontSize: 14, color: colors.inkMuted },
  state: { flex: 1, fontSize: 15, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  actions: { marginTop: space(3), paddingTop: space(3), borderTopWidth: 1, borderTopColor: colors.line },
})
