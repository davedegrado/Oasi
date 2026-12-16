import { Route, Routes } from 'react-router-dom'
import { ToastProvider } from '@/context/ToastProvider'
import { ConsoleAuth } from './ConsoleAuth'
import { ConsoleFrame } from './ConsoleFrame'
import { TenantList } from './TenantList'
import { TenantDetailPage } from './TenantDetailPage'

/** Console di NekoAir (/console): solo per lo staff della piattaforma */
export default function ConsolePage() {
  return (
    <ToastProvider>
      <ConsoleAuth>
        {(me, email, signOut) => (
          <ConsoleFrame email={email} onSignOut={signOut}>
            <Routes>
              <Route index element={<TenantList me={me} />} />
              <Route path="palestre/:id" element={<TenantDetailPage me={me} />} />
            </Routes>
          </ConsoleFrame>
        )}
      </ConsoleAuth>
    </ToastProvider>
  )
}
