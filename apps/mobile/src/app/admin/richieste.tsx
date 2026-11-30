import { useState } from 'react'
import { Text, View } from 'react-native'
import { relativeDayLabel } from '@core/lib/dates'
import { useBackend, useLoad } from '../../data/session'
import { Button, Card, Empty, ErrorBox, Loading, Muted, Screen } from '../../ui/kit'
import { colors, space } from '../../ui/theme'

/** Richieste di iscrizione da approvare, con il piano scelto dall'atleta */
export default function Richieste() {
  const backend = useBackend()
  const { data, error, loading, reload } = useLoad((b) => b.requests())
  const [failure, setFailure] = useState<string | null>(null)
  const decide = async (id: string, approve: boolean) => {
    setFailure(null)
    try {
      await backend.decide(id, approve)
    } catch (e) {
      setFailure(e instanceof Error ? e.message : 'Operazione non riuscita')
    }
  }
  return (
    <Screen eyebrow="Iscrizioni" title="Richieste da approvare" onRefresh={reload} refreshing={loading && !!data}>
      {error ? <ErrorBox message={error} /> : null}
      {failure ? <ErrorBox message={failure} /> : null}
      {!data ? (
        <Loading />
      ) : data.length === 0 ? (
        <Empty title="Nessuna richiesta in attesa" />
      ) : (
        data.map((r) => (
          <Card key={r.id} style={{ gap: space(2) }}>
            <Text style={{ fontSize: 16, color: colors.ink }}>
              <Text style={{ fontWeight: '700' }}>{r.memberName}</Text> chiede di entrare in <Text style={{ fontWeight: '700' }}>{r.className}</Text>
            </Text>
            {r.planName ? <Muted>Piano scelto: {r.planName}</Muted> : null}
            {r.note ? <Muted>“{r.note}”</Muted> : null}
            <Muted>{relativeDayLabel(r.date)}</Muted>
            <View style={{ flexDirection: 'row', gap: space(2), marginTop: 4 }}>
              <Button small variant="outline" label="Rifiuta" onPress={() => decide(r.id, false)} />
              <Button small label="Accetta" onPress={() => decide(r.id, true)} />
            </View>
          </Card>
        ))
      )}
    </Screen>
  )
}
