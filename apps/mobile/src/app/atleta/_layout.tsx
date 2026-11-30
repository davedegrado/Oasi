import { RoleTabs } from '../../screens/RoleTabs'

export default function AtletaLayout() {
  return (
    <RoleTabs
      role="atleta"
      tabs={[
        { name: 'index', title: 'Home', icon: 'home-outline' },
        { name: 'calendario', title: 'Lezioni', icon: 'calendar-outline' },
        { name: 'eventi', title: 'Eventi', icon: 'sparkles-outline' },
        { name: 'profilo', title: 'Profilo', icon: 'person-circle-outline' },
      ]}
    />
  )
}
