import { useState } from 'react'
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { apiConfigured, useSession } from '../data/session'
import { DEMO_PERSONAS } from '../data/demo'
import type { DemoPersona } from '../data/types'
import { Button, Card, ErrorBox, Muted, Screen, SectionTitle } from '../ui/kit'
import { colors, radius, space } from '../ui/theme'

/**
 * Accesso. Con il backend configurato: email e password (Supabase Auth).
 * Sempre disponibile la modalità dimostrativa, con gli stessi profili della demo web.
 */
export default function Accesso() {
  const { signIn, enterDemo } = useSession()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const login = async () => {
    setBusy(true)
    setError(null)
    try {
      await signIn(email, password)
      router.replace('/')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Accesso non riuscito')
    } finally {
      setBusy(false)
    }
  }
  const demo = async (p: DemoPersona) => {
    await enterDemo(p)
    router.replace('/')
  }

  return (
    <Screen eyebrow="Oasi Metropolitana" title="Accedi" subtitle="Lezioni, recuperi, eventi e documenti della tua palestra.">
      {apiConfigured ? (
        <Card style={{ gap: space(3) }}>
          <Text style={st.label}>Email</Text>
          <TextInput style={st.input} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="nome@esempio.it" />
          <Text style={st.label}>Password</Text>
          <TextInput style={st.input} value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" placeholder="••••••••" />
          {error ? <ErrorBox message={error} /> : null}
          <Button label={busy ? 'Accesso in corso…' : 'Accedi'} onPress={login} disabled={busy || !email || !password} />
        </Card>
      ) : (
        <Card style={{ backgroundColor: colors.accentSoft, borderColor: colors.accentSoft }}>
          <Muted style={{ color: '#6B5420' }}>
            Modalità dimostrativa: nessun backend configurato. Con EXPO_PUBLIC_API_URL e le chiavi di Supabase l’app usa le API reali e l’accesso con email e password.
          </Muted>
        </Card>
      )}

      <SectionTitle>Prova la demo</SectionTitle>
      <Muted>Gli stessi dati e le stesse regole della demo web, salvati su questo telefono.</Muted>
      {DEMO_PERSONAS.map((p) => (
        <Pressable key={p.id} accessibilityRole="button" onPress={() => demo(p)}>
          <Card style={st.persona}>
            <View style={st.avatar}>
              <Ionicons name={p.role === 'admin' ? 'briefcase-outline' : p.role === 'insegnante' ? 'school-outline' : 'person-outline'} size={20} color={colors.primaryStrong} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={st.name}>{p.name}</Text>
              <Muted>{p.hint}</Muted>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.inkMuted} />
          </Card>
        </Pressable>
      ))}
    </Screen>
  )
}

const st = StyleSheet.create({
  label: { fontSize: 14, fontWeight: '600', color: colors.inkSoft },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: colors.ink, backgroundColor: colors.white },
  persona: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 16, fontWeight: '700', color: colors.ink },
})
