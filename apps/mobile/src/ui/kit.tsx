import type { ReactNode } from 'react'
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { colors, radius, space } from './theme'

/** Schermata con titolo, scorrimento e "trascina per aggiornare" */
export function Screen({ eyebrow, title, subtitle, children, onRefresh, refreshing = false }: {
  eyebrow?: string
  title: string
  subtitle?: string
  children: ReactNode
  onRefresh?: () => void
  refreshing?: boolean
}) {
  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={s.content}
        refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} /> : undefined}
      >
        {eyebrow ? <Text style={s.eyebrow}>{eyebrow}</Text> : null}
        <Text style={s.title}>{title}</Text>
        {subtitle ? <Text style={s.subtitle}>{subtitle}</Text> : null}
        <View style={{ gap: space(3), marginTop: space(5) }}>{children}</View>
      </ScrollView>
    </SafeAreaView>
  )
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <Text style={s.section}>{children}</Text>
}

type Variant = 'primary' | 'outline' | 'ghost' | 'danger'
export function Button({ label, onPress, variant = 'primary', disabled, small, icon }: {
  label: string
  onPress: () => void
  variant?: Variant
  disabled?: boolean
  small?: boolean
  icon?: ReactNode
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [s.button, small && s.buttonSmall, s[variant], disabled && { opacity: 0.45 }, pressed && { opacity: 0.8 }]}
    >
      {icon}
      <Text style={[s.buttonText, small && { fontSize: 14 }, variant === 'primary' || variant === 'danger' ? { color: colors.white } : { color: colors.ink }]}>{label}</Text>
    </Pressable>
  )
}

type Tone = 'ok' | 'warn' | 'danger' | 'neutral' | 'primary' | 'accent'
const TONES: Record<Tone, [string, string]> = {
  ok: [colors.okSoft, colors.ok],
  warn: [colors.warnSoft, colors.warn],
  danger: [colors.dangerSoft, colors.danger],
  neutral: [colors.surface, colors.inkSoft],
  primary: [colors.primarySoft, colors.primaryStrong],
  accent: [colors.accentSoft, '#8A6A22'],
}
export function Badge({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  const [bg, fg] = TONES[tone]
  return (
    <View style={[s.badge, { backgroundColor: bg }]}>
      <Text style={[s.badgeText, { color: fg }]}>{label}</Text>
    </View>
  )
}

export function Muted({ children, style }: { children: ReactNode; style?: object }) {
  return <Text style={[s.muted, style]}>{children}</Text>
}

export function Loading() {
  return <ActivityIndicator color={colors.primary} style={{ marginTop: space(6) }} />
}

export function ErrorBox({ message }: { message: string }) {
  return (
    <View style={[s.notice, { backgroundColor: colors.dangerSoft }]}>
      <Text style={{ color: colors.danger, fontSize: 14 }}>{message}</Text>
    </View>
  )
}

export function Empty({ title, text }: { title: string; text?: string }) {
  return (
    <Card style={{ alignItems: 'center', paddingVertical: space(8) }}>
      <Text style={s.emptyTitle}>{title}</Text>
      {text ? <Muted style={{ textAlign: 'center', marginTop: 4 }}>{text}</Muted> : null}
    </Card>
  )
}

export const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.page },
  content: { padding: space(4), paddingBottom: space(12) },
  eyebrow: { fontSize: 12, fontWeight: '700', letterSpacing: 1, color: colors.primary, textTransform: 'uppercase' },
  title: { fontSize: 28, fontWeight: '800', color: colors.ink, marginTop: 2 },
  subtitle: { fontSize: 15, color: colors.inkSoft, marginTop: 6, lineHeight: 21 },
  card: { backgroundColor: colors.white, borderRadius: radius.lg, padding: space(4), borderWidth: 1, borderColor: colors.line },
  section: { fontSize: 17, fontWeight: '700', color: colors.ink, marginTop: space(3) },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: radius.pill, paddingVertical: 12, paddingHorizontal: 18 },
  buttonSmall: { paddingVertical: 8, paddingHorizontal: 14 },
  buttonText: { fontSize: 15, fontWeight: '700' },
  primary: { backgroundColor: colors.primary },
  danger: { backgroundColor: colors.danger },
  outline: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  ghost: { backgroundColor: 'transparent' },
  badge: { alignSelf: 'flex-start', borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  muted: { fontSize: 14, color: colors.inkMuted, lineHeight: 19 },
  notice: { borderRadius: radius.md, padding: space(3) },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: colors.ink },
})
