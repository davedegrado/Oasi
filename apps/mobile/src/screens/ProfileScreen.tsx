import { Text, View } from 'react-native'
import { router } from 'expo-router'
import { formatDate } from '@core/lib/dates'
import { useBackend, useLoad, useSession } from '../data/session'
import type { PlanItem } from '../data/types'
import { Badge, Button, Card, Empty, Loading, Muted, Screen, SectionTitle } from '../ui/kit'
import { colors } from '../ui/theme'

const ROLE: Record<string, string> = { atleta: 'Atleta', insegnante: 'Insegnante', admin: 'Amministrazione' }

function Plans() {
  const { data } = useLoad((b) => b.plans())
  if (!data) return <Loading />
  if (data.length === 0) return <Empty title="Nessun piano scelto" />
  return (
    <>
      {data.map((p: PlanItem) => (
        <Card key={p.id}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <Text style={{ flex: 1, fontSize: 16, fontWeight: '700', color: colors.ink }}>{p.planName}</Text>
            <Badge label={p.state === 'expired' ? 'Scaduto' : p.state === 'finished' ? 'Lezioni finite' : 'Valido'} tone={p.state === 'valid' ? 'ok' : p.state === 'finished' ? 'warn' : 'danger'} />
          </View>
          <Muted>
            {p.className ? `${p.className} · ` : ''}
            {formatDate(p.validFrom)} – {formatDate(p.validUntil, { year: true })}
            {p.lessonsLeft !== undefined ? ` · ${p.lessonsLeft} di ${p.lessonsTotal} lezioni residue` : ''}
          </Muted>
          <Muted>{p.autoAttendance ? 'Partecipazione automatica' : 'Con “ci sarò” a ogni lezione'}</Muted>
        </Card>
      ))}
    </>
  )
}

/** Profilo: chi sei, in quale palestra, i tuoi piani; esci o cambia profilo */
export function ProfileScreen() {
  const backend = useBackend()
  const { signOut } = useSession()
  const s = backend.session
  return (
    <Screen eyebrow="Profilo" title={s.name} subtitle={`${ROLE[s.role]} · ${s.tenantName}`}>
      <Card>
        <Muted>{s.mode === 'demo' ? 'Modalità dimostrativa: i dati sono salvati su questo telefono.' : 'Connesso alla piattaforma: i dati sono quelli della palestra.'}</Muted>
      </Card>
      {s.role === 'atleta' ? (
        <>
          <SectionTitle>I tuoi piani</SectionTitle>
          <Plans />
        </>
      ) : null}
      <Button
        variant="outline"
        label={s.mode === 'demo' ? 'Cambia profilo' : 'Esci'}
        onPress={async () => {
          await signOut()
          router.replace('/accesso')
        }}
      />
    </Screen>
  )
}
