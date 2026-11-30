import { StyleSheet, Text, View } from 'react-native'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import type { ComponentProps } from 'react'
import { formatDate, todayISO } from '@core/lib/dates'
import { useBackend, useLoad } from '../../data/session'
import { Button, Card, ErrorBox, Loading, Screen } from '../../ui/kit'
import { colors, radius, space } from '../../ui/theme'

function Stat({ icon, label, value }: { icon: ComponentProps<typeof Ionicons>['name']; label: string; value: number }) {
  return (
    <Card style={st.stat}>
      <View style={st.icon}>
        <Ionicons name={icon} size={18} color={colors.primaryStrong} />
      </View>
      <Text style={st.value}>{value}</Text>
      <Text style={st.label}>{label}</Text>
    </Card>
  )
}

/** Panoramica per l'amministrazione: numeri essenziali e cose da fare */
export default function AdminPanoramica() {
  const backend = useBackend()
  const { data, error, loading, reload } = useLoad((b) => b.overview())
  return (
    <Screen eyebrow={formatDate(todayISO(), { weekday: true })} title={`Panoramica ${backend.session.tenantName.split(' ')[0]}`} onRefresh={reload} refreshing={loading && !!data}>
      {error ? <ErrorBox message={error} /> : null}
      {!data ? (
        <Loading />
      ) : (
        <>
          <View style={st.grid}>
            <Stat icon="people-outline" label="Atleti" value={data.athletes} />
            <Stat icon="school-outline" label="Corsi attivi" value={data.activeClasses} />
            <Stat icon="mail-unread-outline" label="Richieste" value={data.pendingRequests} />
            <Stat icon="time-outline" label="Piani in scadenza" value={data.expiringPlans} />
            <Stat icon="document-text-outline" label="Documenti da sistemare" value={data.missingDocuments} />
            <Stat icon="sparkles-outline" label="Eventi in programma" value={data.upcomingEvents} />
          </View>
          {data.pendingRequests > 0 ? <Button label={`Gestisci ${data.pendingRequests} richieste`} onPress={() => router.push('/admin/richieste')} /> : null}
        </>
      )}
    </Screen>
  )
}

const st = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space(3) },
  stat: { flexBasis: '47%', flexGrow: 1, gap: 4 },
  icon: { width: 34, height: 34, borderRadius: radius.sm, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  value: { fontSize: 28, fontWeight: '800', color: colors.ink, marginTop: 6 },
  label: { fontSize: 13, color: colors.inkMuted },
})
