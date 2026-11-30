import { RoleTabs } from '../../screens/RoleTabs'

export default function AdminLayout() {
  return (
    <RoleTabs
      role="admin"
      tabs={[
        { name: 'index', title: 'Panoramica', icon: 'grid-outline' },
        { name: 'richieste', title: 'Richieste', icon: 'mail-unread-outline' },
        { name: 'profilo', title: 'Profilo', icon: 'person-circle-outline' },
      ]}
    />
  )
}
