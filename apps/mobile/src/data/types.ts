/**
 * Ciò che le schermate dell'app conoscono. Due implementazioni:
 * - DemoBackend: dati e regole della demo web (stesso codice), salvati sul telefono;
 * - ApiBackend: le API della piattaforma (Railway), con l'accesso di Supabase.
 * Le schermate non sanno quale delle due stanno usando.
 */
export type Role = 'atleta' | 'insegnante' | 'admin'
export type Mark = 'present' | 'absent' | null

export interface Session {
  mode: 'demo' | 'api'
  role: Role
  /** id della persona nella palestra (atleta, insegnante) */
  memberId: string
  name: string
  tenantName: string
}

/**
 * Accesso dell'atleta alla lezione secondo il piano:
 * auto = atteso (può disdire) · confirm = serve "ci sarò" · none = piano scaduto · exhausted = lezioni finite
 */
export type LessonAccess = 'auto' | 'confirm' | 'none' | 'exhausted'

export interface LessonItem {
  id: string
  className: string
  date: string
  startTime: string
  endTime: string
  status: 'scheduled' | 'changed' | 'cancelled'
  originalStartTime?: string
  note?: string
  room?: string
  teacherName?: string
  isMakeup: boolean
  /** Atleta: assenza annunciata */
  declaredAbsent: boolean
  /** Atleta: "ci sarò" detto (piani senza partecipazione automatica) */
  confirmed: boolean
  actual: Mark
  access: LessonAccess
  /** Insegnante: quanti sono attesi */
  expected?: number
}

export interface EventItem {
  id: string
  title: string
  typeLabel: string
  date: string
  startTime: string
  endTime: string
  location: string
  description: string
  joined: boolean
  closed: boolean
  full: boolean
  participants: number
  capacity: number
  /** I gruppi dell'utente, con la canzone */
  myGroups: { name: string; song: string }[]
}

export interface PlanItem {
  id: string
  planName: string
  className?: string
  validFrom: string
  validUntil: string
  lessonsLeft?: number
  lessonsTotal?: number
  autoAttendance: boolean
  state: 'valid' | 'expired' | 'finished'
}

export interface RosterItem {
  memberId: string
  name: string
  declaredAbsent: boolean
  actual: Mark
  tag?: 'recupero' | 'ci sarò'
}

export interface RequestItem {
  id: string
  memberName: string
  className: string
  planName?: string
  note?: string
  date: string
}

export interface Overview {
  athletes: number
  activeClasses: number
  pendingRequests: number
  expiringPlans: number
  missingDocuments: number
  upcomingEvents: number
}

export interface DemoPersona {
  role: Role
  id: string
  name: string
  hint: string
}

export interface Backend {
  readonly session: Session
  /** Avvisa le schermate quando i dati cambiano */
  subscribe(listener: () => void): () => void
  myLessons(from: string, to: string): Promise<LessonItem[]>
  /** Partecipazione automatica: annuncia (o ritira) l'assenza */
  setAbsent(lessonId: string, absent: boolean): Promise<void>
  /** Senza partecipazione automatica: "ci sarò" (o lo ritira) */
  setComing(lessonId: string, coming: boolean): Promise<void>
  events(): Promise<EventItem[]>
  setEventParticipation(eventId: string, join: boolean): Promise<void>
  plans(): Promise<PlanItem[]>
  teachingLessons(from: string, to: string): Promise<LessonItem[]>
  roster(lessonId: string): Promise<RosterItem[]>
  setAttendance(lessonId: string, memberId: string, actual: Mark): Promise<void>
  overview(): Promise<Overview>
  requests(): Promise<RequestItem[]>
  decide(requestId: string, approve: boolean): Promise<void>
  signOut(): Promise<void>
}
