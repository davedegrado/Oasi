import { BrowserRouter, HashRouter, MemoryRouter, Navigate, Route, Routes } from 'react-router-dom'

// Nella versione pubblicata come pagina statica incorporata si usa un router in memoria
const Router = import.meta.env.VITE_ROUTER === 'memory' ? MemoryRouter : import.meta.env.VITE_ROUTER === 'hash' ? HashRouter : BrowserRouter
import { lazy, Suspense, type ReactNode } from 'react'
import { DemoProvider } from '@/context/DemoProvider'
import { AuthProvider } from '@/auth/AuthProvider'
import { DATA_SOURCE } from '@/tenant/config'
import { gymBasename } from '@/platform/platform'
import { ToastProvider } from '@/context/ToastProvider'
import { TenantProvider } from '@/tenant/TenantProvider'
import { AppShell } from '@/components/layout/AppShell'
import { RequireRole } from '@/components/layout/RequireRole'
import { UpdatePrompt } from '@/components/layout/UpdatePrompt'
import { NavigationTracker } from '@/components/common/NavigationTracker'
import { WelcomePage } from '@/pages/auth/WelcomePage'
import { StudentHome } from '@/pages/student/StudentHome'
import { StudentCalendar } from '@/pages/student/StudentCalendar'
import { StudentFigures } from '@/pages/student/StudentFigures'
import { StudentFigureDetail } from '@/pages/student/StudentFigureDetail'
import { StudentProgress } from '@/pages/student/StudentProgress'
import { StudentProfile } from '@/pages/student/StudentProfile'
import { StudentClasses } from '@/pages/student/StudentClasses'
import { StudentEvents } from '@/pages/student/StudentEvents'
import { StudentDocuments } from '@/pages/student/StudentDocuments'
import { TeacherDashboard } from '@/pages/teacher/TeacherDashboard'
import { TeacherLessons } from '@/pages/teacher/TeacherLessons'
import { TeacherLessonDetail } from '@/pages/teacher/TeacherLessonDetail'
import { TeacherStudents } from '@/pages/teacher/TeacherStudents'
import { TeacherProfile } from '@/pages/teacher/TeacherProfile'
import { AdminDashboard } from '@/pages/admin/AdminDashboard'
import { AdminUsers } from '@/pages/admin/AdminUsers'
import { AdminClasses } from '@/pages/admin/AdminClasses'
import { AdminEvents } from '@/pages/admin/AdminEvents'
import { AdminSettings } from '@/pages/admin/AdminSettings'
import { AdminPlans } from '@/pages/admin/AdminPlans'
import { AdminArchive } from '@/pages/admin/AdminArchive'
import { FigureEditorPage } from '@/pages/shared/FigureEditorPage'
import { ManageFiguresPage } from '@/pages/shared/ManageFiguresPage'
import { ManageFigureDetailPage } from '@/pages/shared/ManageFigureDetailPage'
import { StudentJourneyPage } from '@/pages/shared/StudentJourneyPage'
import { NotificationsPage } from '@/pages/shared/NotificationsPage'
import { LegalPage } from '@/legal/LegalPage'
import { InvitePage } from '@/pages/auth/InvitePage'

/** Console dello staff di NekoAir: caricata solo da chi la apre */
const ConsolePage = lazy(() => import('@/console/ConsolePage'))

/** Demo: ruoli simulati. Versione collegata all'API: accesso reale */
const SessionProvider = ({ children }: { children: ReactNode }) =>
  DATA_SOURCE === 'api' ? <AuthProvider>{children}</AuthProvider> : <DemoProvider>{children}</DemoProvider>

export default function App() {
  return (
    <Router basename={gymBasename()}>
      <Routes>
      {/* Termini e informativa: pubblici, anche senza palestra e senza accesso */}
      <Route path="/termini" element={<LegalPage doc="terms" />} />
      <Route path="/privacy" element={<LegalPage doc="privacy" />} />
      {DATA_SOURCE === 'api' && (
        <Route path="/console/*" element={<Suspense fallback={<div className="min-h-dvh bg-black" />}><ConsolePage /></Suspense>} />
      )}
      <Route path="*" element={
      <TenantProvider>
      <SessionProvider>
        <ToastProvider>
          <UpdatePrompt />
          <NavigationTracker />
          <Routes>
            <Route path="/" element={<WelcomePage />} />
            <Route path="/invito" element={<InvitePage />} />

            <Route
              path="/allieva"
              element={
                <RequireRole role="allieva">
                  <AppShell role="allieva" />
                </RequireRole>
              }
            >
              <Route index element={<StudentHome />} />
              <Route path="calendario" element={<StudentCalendar />} />
              <Route path="figure" element={<StudentFigures />} />
              <Route path="figure/:id" element={<StudentFigureDetail />} />
              <Route path="progressi" element={<StudentProgress />} />
              <Route path="profilo" element={<StudentProfile />} />
              <Route path="classi" element={<StudentClasses />} />
              <Route path="eventi" element={<StudentEvents />} />
              <Route path="documenti" element={<StudentDocuments />} />
              <Route path="notifiche" element={<NotificationsPage />} />
            </Route>

            <Route
              path="/insegnante"
              element={
                <RequireRole role="insegnante">
                  <AppShell role="insegnante" />
                </RequireRole>
              }
            >
              <Route index element={<TeacherDashboard />} />
              <Route path="lezioni" element={<TeacherLessons />} />
              <Route path="lezioni/:id" element={<TeacherLessonDetail />} />
              <Route path="allieve" element={<TeacherStudents />} />
              <Route path="allieve/:id" element={<StudentJourneyPage backTo="/insegnante/allieve" backLabel="Utenti" figureBase="/insegnante/figure" />} />
              <Route path="figure" element={<ManageFiguresPage basePath="/insegnante/figure" />} />
              <Route path="figure/nuova" element={<FigureEditorPage basePath="/insegnante/figure" />} />
              <Route path="figure/:id" element={<ManageFigureDetailPage basePath="/insegnante/figure" studentBase="/insegnante/allieve" />} />
              <Route path="figure/:id/modifica" element={<FigureEditorPage basePath="/insegnante/figure" />} />
              <Route path="profilo" element={<TeacherProfile />} />
              <Route path="eventi" element={<AdminEvents />} />
              <Route path="notifiche" element={<NotificationsPage />} />
            </Route>

            <Route
              path="/admin"
              element={
                <RequireRole role="admin">
                  <AppShell role="admin" />
                </RequireRole>
              }
            >
              <Route index element={<AdminDashboard />} />
              <Route path="utenti" element={<AdminUsers />} />
              <Route path="utenti/:id" element={<StudentJourneyPage backTo="/admin/utenti" backLabel="Utenti" figureBase="/admin/figure" showAdmin />} />
              <Route path="classi" element={<AdminClasses />} />
              <Route path="archivio" element={<AdminArchive />} />
              <Route path="figure" element={<ManageFiguresPage basePath="/admin/figure" />} />
              <Route path="figure/nuova" element={<FigureEditorPage basePath="/admin/figure" />} />
              <Route path="figure/:id" element={<ManageFigureDetailPage basePath="/admin/figure" studentBase="/admin/utenti" />} />
              <Route path="figure/:id/modifica" element={<FigureEditorPage basePath="/admin/figure" />} />
              <Route path="eventi" element={<AdminEvents />} />
              <Route path="piani" element={<AdminPlans />} />
              <Route path="quote" element={<Navigate to="/admin/piani" replace />} />
              <Route path="gestione" element={<AdminSettings />} />
              <Route path="notifiche" element={<NotificationsPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ToastProvider>
      </SessionProvider>
      </TenantProvider>
      } />
      </Routes>
    </Router>
  )
}
