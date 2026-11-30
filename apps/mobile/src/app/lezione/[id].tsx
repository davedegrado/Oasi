import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Redirect, router, useLocalSearchParams } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { addDays, formatDate, todayISO } from '@core/lib/dates'
import { useBackend, useLoad, useSession } from '../../data/session'
import type { Mark, RosterItem } from '../../data/types'
import { Badge, Card, Empty, ErrorBox, Loading, Muted, Screen } from '../../ui/kit'
import { colors, radius, space } from '../../ui/theme'

function MarkButton({ label, active, tone, onPress }: { label: string; active: boolean; tone: 'ok' | 'danger'; onPress: () => void }) {
  const color = tone === 'ok' ? colors.ok : colors.danger
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[st.mark, { borderColor: active ? color : colors.line, backgroundColor: active ? (tone === 'ok' ? colors.okSoft : colors.dangerSoft) : colors.white }]}
    >
      <Text style={{ fontWeight: '700', color: active ? color : colors.inkSoft }}>{label}</Text>
    </Pressable>
  )
}

/** Si apre solo con una sessione di insegnante (anche se l'app parte da questo indirizzo) */
export default function RegistroLezioneProtetto() {
  const { ready, backend } = useSession()
  if (!ready) return <Loading />
  if (!backend || backend.session.role !== 'insegnante') return <Redirect href="/" />
  return <RegistroLezione />
}

/** Registro della lezione: chi è atteso (con disdette, recuperi, "ci sarò") e presenze effettive */
function RegistroLezione() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const backend = useBackend()
  const today = todayISO()
  const { data, error, loading, reload } = useLoad(async (b) => {
    const [lessons, roster] = await Promise.all([b.teachingLessons(addDays(today, -3), addDays(today, 21)), b.roster(id)])
    return { lesson: lessons.find((l) => l.id === id), roster }
  }, [id])
  const [failure, setFailure] = useState<string | null>(null)

  const mark = async (r: RosterItem, actual: Mark) => {
    setFailure(null)
    try {
      await backend.setAttendance(id, r.memberId, r.actual === actual ? null : actual)
    } catch (e) {
      setFailure(e instanceof Error ? e.message : 'Presenza non salvata')
    }
  }

  const lesson = data?.lesson
  const present = data?.roster.filter((r) => r.actual === 'present').length ?? 0
  return (
    <Screen
      eyebrow={lesson ? formatDate(lesson.date, { weekday: true }) : 'Lezione'}
      title={lesson?.className ?? 'Registro'}
      subtitle={lesson ? `${lesson.startTime}–${lesson.endTime}${lesson.room ? ` · ${lesson.room}` : ''}` : undefined}
      onRefresh={reload}
      refreshing={loading && !!data}
    >
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={st.back}>
        <Ionicons name="chevron-back" size={18} color={colors.primaryStrong} />
        <Text style={{ color: colors.primaryStrong, fontWeight: '700' }}>Lezioni</Text>
      </Pressable>
      {error ? <ErrorBox message={error} /> : null}
      {failure ? <ErrorBox message={failure} /> : null}
      {!data ? (
        <Loading />
      ) : data.roster.length === 0 ? (
        <Empty title="Nessun atleta atteso" text="Nessuno ha un piano valido per questa lezione o ha detto “ci sarò”." />
      ) : (
        <>
          <Muted>
            {data.roster.length} attesi · {data.roster.filter((r) => r.declaredAbsent).length} disdette · {present} presenti
          </Muted>
          {data.roster.map((r) => (
            <Card key={r.memberId} style={{ gap: space(2) }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={st.name}>{r.name}</Text>
                {r.tag ? <Badge label={r.tag === 'recupero' ? 'Recupero' : 'Ci sarò'} tone="accent" /> : null}
                {r.declaredAbsent ? <Badge label="Ha disdetto" tone="danger" /> : null}
              </View>
              <View style={{ flexDirection: 'row', gap: space(2) }}>
                <MarkButton label="Presente" tone="ok" active={r.actual === 'present'} onPress={() => mark(r, 'present')} />
                <MarkButton label="Assente" tone="danger" active={r.actual === 'absent'} onPress={() => mark(r, 'absent')} />
              </View>
            </Card>
          ))}
        </>
      )}
    </Screen>
  )
}

const st = StyleSheet.create({
  back: { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start' },
  name: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.ink },
  mark: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: radius.pill, borderWidth: 1.5 },
})
