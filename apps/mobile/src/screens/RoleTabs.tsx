import { Redirect, Tabs } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import type { ComponentProps } from 'react'
import { useSession } from '../data/session'
import type { Role } from '../data/types'
import { colors } from '../ui/theme'
import { Loading } from '../ui/kit'

type IconName = ComponentProps<typeof Ionicons>['name']

/** Barra in basso dell'area di un ruolo; senza sessione (o con un altro ruolo) si torna all'ingresso */
export function RoleTabs({ role, tabs }: { role: Role; tabs: { name: string; title: string; icon: IconName; hidden?: boolean }[] }) {
  const { ready, backend } = useSession()
  if (!ready) return <Loading />
  if (!backend || backend.session.role !== role) return <Redirect href="/" />
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primaryStrong,
        tabBarInactiveTintColor: colors.inkMuted,
        tabBarStyle: { borderTopColor: colors.line, backgroundColor: colors.white },
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
      }}
    >
      {tabs.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            href: t.hidden ? null : undefined,
            tabBarIcon: ({ color, size }) => <Ionicons name={t.icon} color={String(color)} size={size} />,
          }}
        />
      ))}
    </Tabs>
  )
}
