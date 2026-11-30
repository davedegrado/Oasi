import { RoleTabs } from '../../screens/RoleTabs'

export default function InsegnanteLayout() {
  return (
    <RoleTabs
      role="insegnante"
      tabs={[
        { name: 'index', title: 'Lezioni', icon: 'calendar-outline' },
        { name: 'eventi', title: 'Eventi', icon: 'sparkles-outline' },
        { name: 'profilo', title: 'Profilo', icon: 'person-circle-outline' },
      ]}
    />
  )
}
