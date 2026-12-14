import type {
  AppNotification,
  AttendanceMark,
  ClassGroup,
  Closure,
  ClosureKind,
  CompetitiveLevel,
  DisciplineIconName,
  DisciplineInfo,
  DocumentCategory,
  DocumentType,
  EventGroup,
  EventType,
  FeePlan,
  Figure,
  FigureProgress,
  LearningStatus,
  Lesson,
  Level,
  MemberDocument,
  MemberPlan,
  NotificationKind,
  OasiDatabase,
  OasiEvent,
  ProgressMap,
  RequestStatus,
  Role,
  SharedDocument,
  Student,
  Teacher,
} from '@/types'
import type { DocumentUpload, OasiRepository } from '../repository'
import { API_FILE_PREFIX, ApiError, api, apiForm } from './http'
import { asset } from '@/lib/assets'
import { addDays, todayISO } from '@/lib/dates'

/**
 * Implementazione del livello dati sull'API (versione "ufficiale").
 *
 * Le schermate leggono uno snapshot sincrono (come nella demo): qui lo snapshot si costruisce
 * leggendo l'API con i permessi dell'utente collegato, e dopo ogni scrittura si rilegge.
 * Gli identificativi sono quelli del database (uuid); le regole (piani, finestre, capienza)
 * le applica l'API, che risponde con un messaggio leggibile quando un'operazione non è ammessa.
 */

/** Chi sta usando l'app: ruolo scelto e profilo nella palestra */
export interface Viewer {
  role: Role
  memberId: string
}

// ── Formati dell'API ───────────────────────────────────────────────
interface ApiLevel { id: string; name: string; rank: number }
interface ApiTenantConfig {
  branding: { appName: string; contacts?: Record<string, string | undefined> }
  disciplines: { id: string; slug: string; name: string; color: string; icon: string; apparatus: string[]; hasFigureArchive: boolean }[]
  levels?: ApiLevel[]
  modules?: string[]
}
interface ApiDiscipline { id: string; slug: string; name: string; description: string; color: string; icon: string; hasFigureArchive: boolean; isActive: boolean }
interface ApiClass {
  id: string; name: string; disciplineId: string; levelId: string | null; roomId: string | null; capacity: number; weekday: number
  startTime: string; endTime: string; description: string | null; isActive: boolean; enrolled: number; teacherIds: string[]
  disciplineIds: string[]; competitiveLevel: string; category: string | null; ageMin: number | null; ageMax: number | null
}
interface ApiMember {
  id: string; firstName: string; lastName: string; birthDate: string | null; hasAccount: boolean; roles: string[]
  isCompetitive: boolean; classIds: string[]; email: string | null; phone: string | null
}
interface ApiMemberDetail { member: ApiMember; administrative?: { membershipStatus: string; cardNumber: string | null; cardExpiresOn: string | null } }
interface ApiRoom { id: string; name: string }
interface ApiPlan {
  id: string; name: string; kind: string; amountCents: number; isActive: boolean; category: string | null; description: string | null
  weeklyFrequency: number | null; entries: number | null; validityMode: string; validityMonths: number | null; validFrom: string | null
  validUntil: string | null; autoAttendance: boolean; classCategories: string[] | null; competitiveLevel: string; position: number
}
interface ApiMemberPlan {
  id: string; memberId: string; planId: string; classId: string | null; status: string; validFrom: string; validUntil: string
  entriesTotal: number | null; entriesUsed: number; entriesReserved: number; createdAt?: string
}
interface ApiEnrollment { id: string; classId: string; memberId: string; status: string; requestedAt: string; decidedAt: string | null; note: string | null; planId: string | null }
interface ApiMakeup { id: string; memberId: string; missedLessonId: string | null; targetLessonId: string; status: string; requestedAt: string; note: string | null }
interface ApiClosure { id: string; kind: string; title: string; startDate: string; endDate: string; note: string; reminderSentAt: string | null }
interface ApiEvent {
  id: string; type: string; title: string; description: string | null; date: string; startTime: string; endTime: string; location: string | null
  imagePath: string | null; capacity: number; signupDeadline: string | null; signups: number; joined: boolean; isFeatured: boolean
  hasGroups: boolean; classIds: string[]
}
interface ApiGroup { id: string; name: string; songTitle: string | null; members: { memberId: string }[] }
interface ApiNotification { id: string; category: string; title: string; body: string; link: string | null; createdAt: string; read: boolean }
interface ApiFigure {
  id: string; disciplineId: string; name: string; levelId: string | null; difficulty: number; description: string | null
  attentionPoints: string[] | null; prerequisites: string[] | null; coverPath: string | null; authorMemberId: string | null
  createdAt: string; steps: { id: string; imagePath: string; caption: string }[]; apparatus: string | null; teacherNotes: string | null; videoPath: string | null
}
interface ApiProgress { figureId: string; status: string; studentNote: string; updatedAt: string }
interface ApiDocumentType {
  id: string; name: string; category: string; description: string | null; isRequired: boolean; signatureMode: string; validityMonths: number | null
  isSensitive: boolean; isActive: boolean; audience: string; requiredForCompetitive: boolean; expiryRequired: boolean; recurrence: string; requiredCount: number
}
interface ApiDocument {
  id: string; memberId: string; typeId: string | null; version: number; replacesDocumentId: string | null; title: string | null; periodKey: string | null
  status: string; fileAvailable: boolean; fileName: string | null; contentType: string | null; bytes: number | null; signatureMethod: string | null
  uploadedAt: string; expiresOn: string | null; reviewNote: string | null; reviewedAt: string | null
}
interface ApiLesson {
  id: string; classId: string; date: string; startTime: string; endTime: string; status: string; originalStartTime: string | null
  originalEndTime: string | null; note: string | null; declared: string | null; actual: string | null; substituteMemberId: string | null
  substitutionNote: string | null; isBooked: boolean; closureId?: string | null
}
interface ApiRosterEntry { memberId: string; isBooking: boolean; declared: string | null; actual: string | null }
interface ApiBooking { id: string; lessonId: string; memberId: string; status: string }

// ── Conversioni ────────────────────────────────────────────────────
const mark = (v: string | null | undefined): AttendanceMark | undefined => (v === 'present' ? 'presente' : v === 'absent' ? 'assente' : undefined)
const toApiMark = (m: AttendanceMark | null) => (m === 'presente' ? 'present' : m === 'assente' ? 'absent' : null)
const LESSON_STATUS = { scheduled: 'regolare', cancelled: 'annullata', rescheduled: 'variata' } as const
const LESSON_STATUS_API = { regolare: 'scheduled', annullata: 'cancelled', variata: 'rescheduled' } as const
const CLOSURE_KIND: Record<string, ClosureKind> = { holiday: 'festivita', strike: 'sciopero', closure: 'chiusura' }
const CLOSURE_KIND_API: Record<ClosureKind, string> = { festivita: 'holiday', sciopero: 'strike', chiusura: 'closure' }
const EVENT_TYPE: Record<string, EventType> = { workshop: 'workshop', stage: 'stage', competition: 'gara', recital: 'saggio', show: 'spettacolo', exhibition: 'spettacolo', special: 'workshop', social: 'sociale' }
const EVENT_TYPE_API: Record<EventType, string> = { workshop: 'workshop', stage: 'stage', gara: 'competition', saggio: 'recital', spettacolo: 'show', sociale: 'social' }
const REQUEST_STATUS: Record<string, RequestStatus> = { requested: 'in_attesa', approved: 'approvata', rejected: 'rifiutata', withdrawn: 'rifiutata', cancelled: 'rifiutata' }
const PROGRESS: Record<string, LearningStatus> = { to_learn: 'da_imparare', planned: 'in_progetto', achieved: 'riuscita' }
const PROGRESS_API: Record<LearningStatus, string> = { da_imparare: 'to_learn', in_progetto: 'planned', riuscita: 'achieved' }
const COMPETITIVE: Record<string, CompetitiveLevel> = { none: 'nessuna', pre_competitive: 'preagonistica', competitive: 'agonistica' }
const COMPETITIVE_API: Record<CompetitiveLevel, string> = { nessuna: 'none', preagonistica: 'pre_competitive', agonistica: 'competitive' }
const DOC_CATEGORY: Record<string, DocumentCategory> = { personal: 'personale', enrollment: 'iscrizione', waiver: 'liberatoria', consent: 'consenso', medical: 'certificato_medico', other: 'altro' }
const DOC_CATEGORY_API: Record<DocumentCategory, string> = { personale: 'personal', iscrizione: 'enrollment', liberatoria: 'waiver', consenso: 'consent', certificato_medico: 'medical', altro: 'other' }
const AUDIENCE: Record<string, 'allieve' | 'insegnanti' | 'tutti'> = { students: 'allieve', teachers: 'insegnanti', all: 'tutti' }
const AUDIENCE_API = { allieve: 'students', insegnanti: 'teachers', tutti: 'all' } as const
const DOC_STATUS: Record<string, MemberDocument['status']> = { pending: 'in_verifica', approved: 'approvato', rejected: 'rifiutato', replacement_requested: 'da_sostituire' }
const NOTIFICATION_KIND: Record<string, NotificationKind> = {
  lessons: 'iscrizione', schedule_changes: 'variazione', attendance: 'variazione', makeups: 'recupero', events: 'evento', workshops: 'evento',
  documents: 'documento', teaching: 'comunicazione', admin: 'comunicazione',
}
const ICONS: DisciplineIconName[] = ['circle', 'wind', 'sparkles', 'music', 'flower', 'dumbbell', 'star']
const LEVELS: Level[] = ['base', 'intermedio', 'avanzato']

/** Immagini: percorsi dell'API ("/images/…") serviti dalla Web App, o indirizzi completi */
const image = (path: string | null | undefined) => (!path ? '' : /^https?:/.test(path) ? path : asset(path.replace(/^\//, '')))
const day = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : undefined)

function emptyDatabase(): OasiDatabase {
  return {
    version: 0,
    association: {
      name: '', legalForm: '', affiliation: '', address: '', email: '', phone: '', website: '', season: '', rooms: [],
      settings: { maxStudentsPerClass: 0, absenceNoticeHours: 0, remindersEnabled: false, progressVisibleToTeachers: true, trialLessonEnabled: false },
    },
    teachers: [], students: [], classes: [], lessons: [], figures: [], progress: {}, events: [], announcements: [],
    enrollmentRequests: [], makeupRequests: [], closures: [], notifications: [], disciplines: [], documentTypes: [], documents: [],
    sharedDocuments: [], plans: [], memberPlans: [],
  }
}

/** Legge senza far fallire tutto lo snapshot se una sezione non è disponibile per il ruolo */
async function optional<T>(p: Promise<T>, fallback: T): Promise<T> {
  try {
    return await p
  } catch (e) {
    if (e instanceof ApiError && (e.status === 403 || e.status === 404)) return fallback
    throw e
  }
}

const unsupported = (what: string) => Promise.reject(new Error(`${what}: non ancora disponibile nella versione collegata.`))

export class ApiRepository implements OasiRepository {
  private db: OasiDatabase = emptyDatabase()
  private listeners = new Set<() => void>()
  private viewer: Viewer | null = null
  /** id del database ↔ dati che servono alle scritture */
  private levelIds = new Map<Level, string>()
  private levelOf = new Map<string, Level>()
  private disciplineIds = new Map<string, string>()
  private disciplineSlugs = new Map<string, string>()
  private roomIds = new Map<string, string>()
  private bookings: ApiBooking[] = []
  private loading: Promise<void> | null = null

  getSnapshot = () => this.db
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }
  private emit() {
    for (const l of this.listeners) l()
  }

  /** Imposta chi usa l'app e legge i dati (null = uscita) */
  async setViewer(viewer: Viewer | null) {
    this.viewer = viewer
    if (!viewer) {
      this.db = emptyDatabase()
      this.emit()
      return
    }
    await this.refresh()
  }

  /** Rilegge tutto (dopo ogni scrittura). Le letture contemporanee si uniscono. */
  refresh(): Promise<void> {
    if (!this.viewer) return Promise.resolve()
    this.loading ??= this.load(this.viewer).finally(() => (this.loading = null))
    return this.loading
  }

  private async load(v: Viewer) {
    const staff = v.role !== 'allieva'
    const admin = v.role === 'admin'
    const today = todayISO()
    const scope = admin ? '&scope=all' : v.role === 'insegnante' ? '&scope=teaching' : ''

    // Configurazione della palestra: dice anche quali moduli sono attivi (si legge solo ciò che esiste)
    const cfg = await api<ApiTenantConfig>('/v1/public/tenant-config', { auth: false })
    const on = (module: string) => (cfg.modules ?? []).includes(module)
    const when = <T,>(module: string, path: string, fallback: T) => (on(module) ? optional(api<T>(path), fallback) : Promise.resolve(fallback))

    const [
      settings, disciplines, classes, teachersLite, members, rooms, plans, memberPlans, enrollments, makeups,
      closures, events, pastEvents, notifications, figures, documentTypes, sharedDocs, lessonsBefore, lessonsAfter, bookings,
    ] = await Promise.all([
      optional(api<Record<string, unknown>>('/v1/settings'), {}),
      when<ApiDiscipline[]>('classes', admin ? '/v1/disciplines?includeInactive=true' : '/v1/disciplines', []),
      when<ApiClass[]>('classes', '/v1/classes', []),
      when<{ id: string; firstName: string; lastName: string }[]>('students', '/v1/members/teachers', []),
      staff ? when<ApiMember[]>('students', '/v1/members', []) : Promise.resolve([] as ApiMember[]),
      when<ApiRoom[]>('classes', '/v1/rooms', []),
      when<ApiPlan[]>('payments', admin ? '/v1/plans?includeInactive=true' : '/v1/plans', []),
      when<ApiMemberPlan[]>('payments', v.role === 'insegnante' ? '/v1/member-plans?scope=teaching' : '/v1/member-plans', []),
      when<ApiEnrollment[]>('bookings', '/v1/enrollments', []),
      when<ApiMakeup[]>('makeups', '/v1/makeups', []),
      when<ApiClosure[]>('calendar', '/v1/closures', []),
      when<ApiEvent[]>('events', '/v1/events', []),
      when<ApiEvent[]>('events', '/v1/events?past=true', []),
      optional(api<ApiNotification[]>('/v1/notifications'), []),
      when<ApiFigure[]>('figure_archive', '/v1/figures', []),
      when<ApiDocumentType[]>('documents', '/v1/document-types', []),
      when<Record<string, unknown>[]>('documents', '/v1/shared-documents', []),
      when<ApiLesson[]>('calendar', `/v1/lessons?from=${addDays(today, -56)}&to=${addDays(today, -1)}${scope}`, []),
      when<ApiLesson[]>('calendar', `/v1/lessons?from=${today}&to=${addDays(today, 56)}${scope}`, []),
      when<ApiBooking[]>('bookings', '/v1/bookings', []),
    ])
    this.bookings = bookings

    // Livelli e discipline: l'interfaccia usa nomi brevi (slug) e tre livelli
    this.levelIds.clear()
    this.levelOf.clear()
    ;(cfg.levels ?? []).sort((a, b) => a.rank - b.rank).forEach((l, i) => {
      const level = LEVELS[Math.min(i, LEVELS.length - 1)]
      this.levelOf.set(l.id, level)
      if (!this.levelIds.has(level)) this.levelIds.set(level, l.id)
    })
    const allDisciplines: ApiDiscipline[] = disciplines.length
      ? disciplines
      : cfg.disciplines.map((d) => ({ ...d, description: '', isActive: true }))
    this.disciplineIds.clear()
    this.disciplineSlugs.clear()
    for (const d of allDisciplines) {
      this.disciplineIds.set(d.slug, d.id)
      this.disciplineSlugs.set(d.id, d.slug)
    }
    const slug = (id: string | null | undefined) => (id ? (this.disciplineSlugs.get(id) ?? id) : '')
    const level = (id: string | null | undefined): Level => (id ? (this.levelOf.get(id) ?? 'base') : 'base')
    this.roomIds.clear()
    for (const r of rooms) this.roomIds.set(r.name, r.id)
    const roomName = new Map(rooms.map((r) => [r.id, r.name]))

    // Persone: insegnanti e atleti
    const approved = enrollments.filter((e) => e.status === 'approved')
    const classesOf = (memberId: string) => approved.filter((e) => e.memberId === memberId).map((e) => e.classId)
    const memberById = new Map(members.map((m) => [m.id, m]))
    const teachers: Teacher[] = teachersLite.map((t) => {
      const full = memberById.get(t.id)
      const taught = classes.filter((c) => c.teacherIds.includes(t.id))
      return {
        id: t.id, firstName: t.firstName, lastName: t.lastName, avatar: '', bio: '', since: 0,
        disciplines: [...new Set(taught.map((c) => slug(c.disciplineId)))],
        email: full?.email ?? '', phone: full?.phone ?? '', invitePending: full ? !full.hasAccount : undefined,
      }
    })

    let studentRows: ApiMember[] = members.filter((m) => m.roles.includes('student') || m.roles.includes('guardian'))
    if (!staff) {
      const me = await optional(api<ApiMemberDetail>(`/v1/members/${v.memberId}`), null)
      studentRows = me ? [me.member] : []
    }
    // Tessera: per l'amministrazione e per l'atleta stessa
    const details = new Map<string, ApiMemberDetail>()
    if (admin || !staff) {
      const ids = admin ? studentRows.map((s) => s.id) : [v.memberId]
      const list = await Promise.all(ids.map((id) => optional(api<ApiMemberDetail>(`/v1/members/${id}`), null)))
      list.forEach((d) => d && details.set(d.member.id, d))
    }
    const classById = new Map(classes.map((c) => [c.id, c]))
    const students: Student[] = studentRows.map((m) => {
      const classIds = m.classIds?.length ? m.classIds : classesOf(m.id)
      const first = classById.get(classIds[0] ?? '')
      const adm = details.get(m.id)?.administrative
      // Prima iscrizione o primo piano: la data da cui la persona frequenta
      const since = [...enrollments.filter((e) => e.memberId === m.id).map((e) => e.requestedAt.slice(0, 10)), ...memberPlans.filter((p) => p.memberId === m.id).map((p) => p.validFrom)].sort()[0]
      return {
        id: m.id, firstName: m.firstName, lastName: m.lastName, avatar: '', birthDate: m.birthDate ?? '', email: m.email ?? '', phone: m.phone ?? '',
        level: level(first?.levelId), mainDiscipline: slug(first?.disciplineId ?? allDisciplines[0]?.id), classIds, joinedAt: since ?? today, goals: [],
        competitive: m.isCompetitive, invitePending: !m.hasAccount,
        membership: {
          status: adm?.membershipStatus === 'suspended' ? 'sospesa' : adm?.membershipStatus === 'trial' ? 'prova' : 'attiva',
          cardNumber: adm?.cardNumber ?? '', expiresAt: adm?.cardExpiresOn ?? '', medicalCertificateExpiresAt: '',
        },
      }
    })

    // Classi: chi non vede gli iscritti (atleti) riceve solo il numero di posti occupati
    const classGroups: ClassGroup[] = classes.map((c) => {
      // Iscritti: dalle iscrizioni e, se il modulo non c'è, dalle classi indicate nell'elenco delle persone
      const ids = [...new Set([...approved.filter((e) => e.classId === c.id).map((e) => e.memberId), ...studentRows.filter((m) => m.classIds?.includes(c.id)).map((m) => m.id)])]
      const studentIds = staff ? ids : [...ids, ...Array.from({ length: Math.max(0, c.enrolled - ids.length) }, (_, i) => `posto-${c.id}-${i}`)]
      return {
        id: c.id, name: c.name, discipline: slug(c.disciplineId), level: level(c.levelId), teacherId: c.teacherIds[0] ?? '',
        weekday: c.weekday === 0 ? 7 : c.weekday, startTime: c.startTime, endTime: c.endTime, room: c.roomId ? (roomName.get(c.roomId) ?? '') : '',
        capacity: c.capacity, studentIds, description: c.description ?? '',
        extraDisciplines: c.disciplineIds.map(slug).filter((d) => d !== slug(c.disciplineId)),
        competitiveLevel: COMPETITIVE[c.competitiveLevel] ?? 'nessuna', category: c.category ?? undefined,
      }
    })

    // Lezioni: presenze e "ci sarò" dall'elenco della lezione (insegnanti e segreteria, ultime e prossime settimane)
    const apiLessons = [...lessonsBefore, ...lessonsAfter]
    const rosters = new Map<string, ApiRosterEntry[]>()
    if (staff) {
      const window = apiLessons.filter((l) => l.date >= addDays(today, -21) && l.date <= addDays(today, 7))
      const lists = await Promise.all(window.map((l) => optional(api<ApiRosterEntry[]>(`/v1/lessons/${l.id}/roster`), [])))
      window.forEach((l, i) => rosters.set(l.id, lists[i]))
    }
    const lessons: Lesson[] = apiLessons.map((l) => {
      const attendance: Record<string, AttendanceMark> = {}
      const declarations: Record<string, AttendanceMark> = {}
      const booked: string[] = []
      const roster = rosters.get(l.id)
      if (roster) {
        for (const r of roster) {
          const a = mark(r.actual)
          const d = mark(r.declared)
          if (a) attendance[r.memberId] = a
          if (d) declarations[r.memberId] = d
          if (r.isBooking) booked.push(r.memberId)
        }
      } else if (!staff) {
        const a = mark(l.actual)
        const d = mark(l.declared)
        if (a) attendance[v.memberId] = a
        if (d) declarations[v.memberId] = d
        // "Ci sarò" (piano senza partecipazione automatica): nella demo è una presenza annunciata
        if (l.isBooked) declarations[v.memberId] = 'presente'
      }
      return {
        id: l.id, classId: l.classId, date: l.date, startTime: l.startTime, endTime: l.endTime,
        status: LESSON_STATUS[l.status as keyof typeof LESSON_STATUS] ?? 'regolare', note: l.note ?? undefined,
        originalStartTime: l.originalStartTime ?? undefined, originalEndTime: l.originalEndTime ?? undefined,
        attendance, declarations, bookings: booked, closureId: l.closureId ?? undefined,
        substituteTeacherId: l.substituteMemberId ?? undefined, substitutionNote: l.substitutionNote ?? undefined,
      }
    })

    // Figure e progressi
    const figureList: Figure[] = figures.map((f) => ({
      id: f.id, name: f.name, discipline: slug(f.disciplineId), level: level(f.levelId),
      difficulty: Math.min(5, Math.max(1, f.difficulty)) as Figure['difficulty'], teacherId: f.authorMemberId ?? '', cover: image(f.coverPath),
      steps: f.steps.map((s) => ({ id: s.id, image: image(s.imagePath), caption: s.caption })), description: f.description ?? '',
      attentionPoints: f.attentionPoints ?? [], prerequisites: f.prerequisites ?? [], createdAt: day(f.createdAt) ?? '',
    }))
    const progress: ProgressMap = {}
    const progressOwners = staff ? students.map((s) => s.id) : [v.memberId]
    const progressLists = await Promise.all(
      progressOwners.map((id) => when<ApiProgress[]>('progress', staff ? `/v1/progress?memberId=${id}` : '/v1/progress', [])),
    )
    progressOwners.forEach((id, i) => {
      const map: Record<string, FigureProgress> = {}
      for (const p of progressLists[i]) map[p.figureId] = { status: PROGRESS[p.status] ?? 'da_imparare', note: p.studentNote ?? '', updatedAt: p.updatedAt }
      progress[id] = map
    })

    // Eventi: partecipanti (insegnanti e segreteria vedono i nomi, gli atleti solo il numero) e gruppi
    const allEvents = [...new Map([...events, ...pastEvents].map((e) => [e.id, e])).values()]
    const [signups, groups] = await Promise.all([
      Promise.all(allEvents.map((e) => (staff ? optional(api<{ memberId: string }[]>(`/v1/events/${e.id}/signups`), []) : Promise.resolve([])))),
      Promise.all(allEvents.map((e) => (e.hasGroups && (staff || e.joined) ? optional(api<ApiGroup[]>(`/v1/events/${e.id}/groups`), []) : Promise.resolve([])))),
    ])
    const eventList: OasiEvent[] = allEvents.map((e, i) => {
      const named = signups[i].map((s) => s.memberId)
      const participantIds = staff
        ? named
        : [...(e.joined ? [v.memberId] : []), ...Array.from({ length: Math.max(0, e.signups - (e.joined ? 1 : 0)) }, (_, k) => `iscritto-${e.id}-${k}`)]
      return {
        id: e.id, title: e.title, type: EVENT_TYPE[e.type] ?? 'workshop', date: e.date, startTime: e.startTime, endTime: e.endTime,
        location: e.location ?? '', description: e.description ?? '', image: image(e.imagePath), capacity: e.capacity, participantIds,
        signupDeadline: day(e.signupDeadline), featured: e.isFeatured, classIds: e.classIds,
        groups: groups[i].map((g) => ({ id: g.id, name: g.name, song: g.songTitle ?? '', memberIds: g.members.map((m) => m.memberId), createdBy: '' })),
      }
    })

    // Documenti
    const docRows = !on('documents')
      ? []
      : admin
      ? await optional(api<ApiDocument[]>('/v1/documents?includeHistory=true'), [])
      : await optional(
          api<{ documents: ApiDocument[]; history: ApiDocument[] }>(`/v1/members/${v.memberId}/documents`).then((r) => [...r.documents, ...r.history]),
          [],
        )
    const currentIds = new Set(docRows.filter((d) => !docRows.some((o) => o.replacesDocumentId === d.id)).map((d) => d.id))
    const documents: MemberDocument[] = docRows.map((d) => ({
      id: d.id, memberId: d.memberId, typeId: d.typeId ?? '', version: d.version, replacesId: d.replacesDocumentId ?? undefined,
      current: currentIds.has(d.id), status: DOC_STATUS[d.status] ?? 'in_verifica', fileName: d.fileName ?? undefined,
      fileType: d.contentType ?? undefined, fileSize: d.bytes ?? undefined,
      fileData: d.fileAvailable ? `${API_FILE_PREFIX}/v1/documents/${d.id}/file` : undefined,
      signedByHand: d.signatureMethod === 'upload_signed', checkedByAdmin: d.signatureMethod === 'admin_check', uploadedAt: d.uploadedAt, uploadedBy: d.memberId, expiresOn: d.expiresOn ?? undefined,
      reviewNote: d.reviewNote ?? undefined, reviewedAt: d.reviewedAt ?? undefined, periodKey: d.periodKey ?? undefined, title: d.title ?? undefined,
      history: [d.signatureMethod === 'admin_check' ? { action: 'registrato', at: d.uploadedAt, by: 'admin' } : { action: 'caricato', at: d.uploadedAt, by: d.memberId }],
    }))

    const s = settings as {
      booking?: { opensHoursBefore?: number; closesHoursBefore?: number }
      classes?: { categories?: string[]; maxDisciplines?: number }
      makeups?: { allowLowerLevel?: boolean; requestOpensDaysBefore?: number | null; requestClosesDaysBefore?: number | null }
      documents?: { mode?: string }
      maxStudentsPerClass?: number; absenceNoticeHours?: number; remindersEnabled?: boolean; progressVisibleToTeachers?: boolean; feedbackVisibleToAllTeachers?: boolean; trialLessonEnabled?: boolean
    }
    const contacts = cfg.branding.contacts ?? {}
    const readerKey = v.role === 'allieva' ? `student:${v.memberId}` : v.role === 'insegnante' ? `teacher:${v.memberId}` : 'admin'

    this.db = {
      version: Date.now(),
      association: {
        name: cfg.branding.appName, legalForm: contacts.legalForm ?? '', affiliation: contacts.affiliation ?? '', address: contacts.address ?? '',
        email: contacts.email ?? '', phone: contacts.phone ?? '', website: contacts.website ?? '', season: contacts.season ?? '',
        rooms: rooms.map((r) => r.name),
        settings: {
          maxStudentsPerClass: s.maxStudentsPerClass ?? 0, absenceNoticeHours: s.absenceNoticeHours ?? 0,
          bookingOpensHours: s.booking?.opensHoursBefore, bookingClosesHours: s.booking?.closesHoursBefore,
          makeupOpensDays: s.makeups?.requestOpensDaysBefore ?? undefined, makeupClosesDays: s.makeups?.requestClosesDaysBefore ?? undefined,
          classCategories: s.classes?.categories, maxDisciplines: s.classes?.maxDisciplines, makeupLowerLevelAllowed: s.makeups?.allowLowerLevel,
          remindersEnabled: s.remindersEnabled ?? false, progressVisibleToTeachers: s.progressVisibleToTeachers ?? true,
          feedbackVisibleToAllTeachers: s.feedbackVisibleToAllTeachers ?? false, trialLessonEnabled: s.trialLessonEnabled ?? false,
          documentsCheckedByAdmin: s.documents?.mode === 'admin_check',
        },
      },
      teachers,
      students,
      classes: classGroups,
      lessons,
      figures: figureList,
      progress,
      events: eventList,
      announcements: [],
      enrollmentRequests: enrollments.map((e) => ({
        id: e.id, classId: e.classId, studentId: e.memberId, planId: e.planId ?? undefined, note: e.note ?? '',
        status: REQUEST_STATUS[e.status] ?? 'in_attesa', createdAt: e.requestedAt, decidedAt: e.decidedAt ?? undefined,
      })),
      makeupRequests: makeups.map((r) => ({
        id: r.id, studentId: r.memberId, targetLessonId: r.targetLessonId, missedLessonId: r.missedLessonId ?? undefined, note: r.note ?? '',
        status: REQUEST_STATUS[r.status] ?? 'in_attesa', createdAt: r.requestedAt,
      })),
      closures: closures.map<Closure>((c) => ({
        id: c.id, kind: CLOSURE_KIND[c.kind] ?? 'chiusura', title: c.title, startDate: c.startDate, endDate: c.endDate, note: c.note ?? '',
        reminderSentAt: c.reminderSentAt ?? undefined,
      })),
      notifications: notifications.map<AppNotification>((n) => ({
        id: n.id, kind: NOTIFICATION_KIND[n.category] ?? 'comunicazione', title: n.title, body: n.body, to: [readerKey],
        link: n.link ? { [v.role]: n.link } : undefined, createdAt: n.createdAt, readBy: n.read ? [readerKey] : [],
      })),
      disciplines: allDisciplines.map<DisciplineInfo>((d) => ({
        id: d.slug, name: d.name, shortName: d.name.split(' ')[0], description: d.description ?? '', color: d.color,
        icon: (ICONS.includes(d.icon as DisciplineIconName) ? d.icon : 'star') as DisciplineIconName, hasFigureArchive: d.hasFigureArchive, isActive: d.isActive,
      })),
      documentTypes: documentTypes.map<DocumentType>((t) => ({
        id: t.id, name: t.name, category: DOC_CATEGORY[t.category] ?? 'altro', description: t.description ?? '', required: t.isRequired,
        signatureMode: t.signatureMode === 'upload_signed' ? 'caricamento_firmato' : 'nessuna', validityMonths: t.validityMonths ?? undefined,
        sensitive: t.isSensitive, active: t.isActive, requiredForCompetitive: t.requiredForCompetitive, expiryRequired: t.expiryRequired,
        audience: AUDIENCE[t.audience] ?? 'allieve', recurrence: t.recurrence === 'monthly' ? 'mensile' : undefined, requiredCount: t.requiredCount,
      })),
      documents,
      sharedDocuments: sharedDocs.map<SharedDocument>((d) => ({
        id: String(d.id), title: String(d.title ?? ''), description: String(d.description ?? ''), fileName: String(d.file_name ?? ''),
        fileType: String(d.content_type ?? ''), fileData: `${API_FILE_PREFIX}/v1/shared-documents/${String(d.id)}/file`,
        audience: AUDIENCE[String(d.audience)] ?? 'tutti', uploadedAt: String(d.uploaded_at ?? ''),
      })),
      plans: plans.map<FeePlan>((p) => ({
        id: p.id, name: p.name, priceCents: p.amountCents, lessons: p.entries ?? undefined, weeklyFrequency: p.weeklyFrequency ?? undefined,
        validity: p.validityMode === 'period' ? 'periodo' : 'mesi', months: p.validityMonths ?? undefined, validFrom: p.validFrom ?? undefined,
        validUntil: p.validUntil ?? undefined, autoAttendance: p.autoAttendance, areas: p.classCategories ?? undefined, note: p.description ?? undefined,
        active: p.isActive,
      })),
      memberPlans: memberPlans
        .filter((mp) => mp.status !== 'cancelled')
        .map<MemberPlan>((mp, i) => ({
          id: mp.id, studentId: mp.memberId, planId: mp.planId, classId: mp.classId ?? undefined, validFrom: mp.validFrom, validUntil: mp.validUntil,
          lessons: mp.entriesTotal ?? undefined, refunded: 0,
          // L'API elenca dal più recente: l'ordine diventa la data di creazione (vince il piano scelto per ultimo)
          createdAt: mp.createdAt ?? new Date(Date.UTC(2000, 0, 1) + (memberPlans.length - i) * 60_000).toISOString(),
        })),
    }
    this.emit()
  }

  /** Esegue la scrittura sull'API e rilegge i dati */
  private async write(work: () => Promise<unknown>) {
    await work()
    await this.refresh()
  }

  private me() {
    if (!this.viewer) throw new Error('Accesso richiesto.')
    return this.viewer
  }

  // ── Progressi e lezioni ────────────────────────────────────────────
  updateProgress: OasiRepository['updateProgress'] = (studentId, figureId, patch) =>
    this.write(() => {
      const current = this.db.progress[studentId]?.[figureId]
      const status = patch.status ?? current?.status ?? 'da_imparare'
      const query = this.me().role === 'allieva' ? '' : `?memberId=${studentId}`
      return api(`/v1/progress/${figureId}${query}`, { method: 'PUT', body: { status: PROGRESS_API[status], note: patch.note ?? current?.note ?? '' } })
    })

  setAttendance: OasiRepository['setAttendance'] = (lessonId, studentId, m) =>
    this.write(() => api(`/v1/lessons/${lessonId}/attendance/${studentId}`, { method: 'PUT', body: { actual: toApiMark(m) } }))

  setAllAttendance: OasiRepository['setAllAttendance'] = (lessonId, m) =>
    this.write(async () => {
      const roster = await api<ApiRosterEntry[]>(`/v1/lessons/${lessonId}/roster`)
      for (const r of roster) await api(`/v1/lessons/${lessonId}/attendance/${r.memberId}`, { method: 'PUT', body: { actual: toApiMark(m) } })
    })

  updateLesson: OasiRepository['updateLesson'] = (lessonId, patch) =>
    this.write(() => {
      const lesson = this.db.lessons.find((l) => l.id === lessonId)
      const status = patch.status ?? lesson?.status ?? 'regolare'
      return api(`/v1/lessons/${lessonId}`, {
        method: 'PUT',
        body: { status: LESSON_STATUS_API[status], startTime: patch.startTime ?? lesson?.startTime, endTime: patch.endTime ?? lesson?.endTime, note: patch.note ?? lesson?.note ?? null },
      })
    })

  setDeclaration: OasiRepository['setDeclaration'] = (lessonId, studentId, m) =>
    this.write(async () => {
      const booking = this.bookings.find((b) => b.lessonId === lessonId && b.memberId === studentId && b.status === 'booked')
      const lesson = await this.lessonAccess(lessonId, studentId)
      // Piano senza partecipazione automatica: "ci sarò" è una prenotazione della lezione
      if (m === 'presente' && lesson === 'confirm') return api('/v1/bookings', { method: 'POST', body: { lessonId, memberId: studentId } })
      if (m === null && booking) return api(`/v1/bookings/${booking.id}`, { method: 'DELETE' })
      return api(`/v1/lessons/${lessonId}/declaration`, { method: 'PUT', body: { memberId: studentId, declared: toApiMark(m) } })
    })

  /** Accesso alla lezione secondo il piano ("auto" | "confirm" | "none"), come lo calcola l'API */
  private async lessonAccess(lessonId: string, studentId: string) {
    const lesson = this.db.lessons.find((l) => l.id === lessonId)
    if (!lesson) return null
    const query = this.me().role === 'allieva' ? '' : `&memberId=${studentId}`
    const list = await api<(ApiLesson & { planAccess: string | null })[]>(`/v1/lessons?from=${lesson.date}&to=${lesson.date}${query}`)
    return list.find((l) => l.id === lessonId)?.planAccess ?? 'confirm'
  }

  // ── Iscrizioni, piani, recuperi ────────────────────────────────────
  requestEnrollment: OasiRepository['requestEnrollment'] = (classId, studentId, note, planId) =>
    this.write(() => api('/v1/enrollments', { method: 'POST', body: { classId, memberId: studentId, note, planId: planId || null } }))

  choosePlan: OasiRepository['choosePlan'] = (studentId, classId, planId) =>
    this.write(() => api('/v1/member-plans', { method: 'POST', body: { classId, planId, memberId: studentId } }))

  requestMakeup: OasiRepository['requestMakeup'] = (studentId, targetLessonId, missedLessonId, note) =>
    this.write(() => api('/v1/makeups', { method: 'POST', body: { memberId: studentId, targetLessonId, missedLessonId: missedLessonId ?? null, note } }))

  decideEnrollment: OasiRepository['decideEnrollment'] = (requestId, approve) =>
    this.write(() => api(`/v1/enrollments/${requestId}/decision`, { method: 'POST', body: { approve } }))

  decideMakeup: OasiRepository['decideMakeup'] = (requestId, approve) =>
    this.write(() => api(`/v1/makeups/${requestId}/decision`, { method: 'POST', body: { approve } }))

  cancelRequest: OasiRepository['cancelRequest'] = (kind, requestId) =>
    kind === 'makeup' ? this.write(() => api(`/v1/makeups/${requestId}/cancel`, { method: 'POST' })) : unsupported('Ritiro della richiesta di iscrizione')

  // ── Persone ────────────────────────────────────────────────────────
  addStudent: OasiRepository['addStudent'] = (s) =>
    this.write(() => api('/v1/invitations', { method: 'POST', body: { email: s.email, firstName: s.firstName, lastName: s.lastName, roles: ['student'] } }))

  addTeacher: OasiRepository['addTeacher'] = (t) =>
    this.write(() => api('/v1/invitations', { method: 'POST', body: { email: t.email, firstName: t.firstName, lastName: t.lastName, roles: ['teacher'] } }))

  assignCard: OasiRepository['assignCard'] = (studentId, cardNumber, expiresAt) =>
    this.write(() => api(`/v1/members/${studentId}/card`, { method: 'PUT', body: { cardNumber, expiresOn: expiresAt } }))

  updateStudent: OasiRepository['updateStudent'] = (studentId, patch) =>
    this.write(async () => {
      if (patch.competitive !== undefined) await api(`/v1/members/${studentId}/competitive`, { method: 'PUT', body: { isCompetitive: patch.competitive } })
      if (patch.phone !== undefined || patch.goals !== undefined)
        await api(`/v1/members/${studentId}/profile`, { method: 'PUT', body: { phone: patch.phone ?? null, goals: patch.goals ?? null } })
    })

  // ── Chiusure ───────────────────────────────────────────────────────
  saveClosure: OasiRepository['saveClosure'] = (c) =>
    this.write(() => {
      const body = { kind: CLOSURE_KIND_API[c.kind], title: c.title, startDate: c.startDate, endDate: c.endDate, note: c.note }
      return this.db.closures.some((x) => x.id === c.id) ? api(`/v1/closures/${c.id}`, { method: 'PUT', body }) : api('/v1/closures', { method: 'POST', body })
    })
  deleteClosure: OasiRepository['deleteClosure'] = (id) => this.write(() => api(`/v1/closures/${id}`, { method: 'DELETE' }))
  sendClosureReminder: OasiRepository['sendClosureReminder'] = (id) => this.write(() => api(`/v1/closures/${id}/reminder`, { method: 'POST' }))

  // ── Notifiche ──────────────────────────────────────────────────────
  /** Le notifiche le crea l'API quando succede qualcosa (iscrizioni, variazioni, eventi): qui non serve */
  notify: OasiRepository['notify'] = () => Promise.resolve()
  markNotificationsRead: OasiRepository['markNotificationsRead'] = (_key, ids) =>
    this.write(() => api('/v1/notifications/read', { method: 'POST', body: { ids } }))

  // ── Figure ─────────────────────────────────────────────────────────
  saveFigure: OasiRepository['saveFigure'] = (f) =>
    this.write(() => {
      const body = {
        disciplineId: this.disciplineIds.get(f.discipline), apparatus: null, name: f.name, levelId: this.levelIds.get(f.level) ?? null,
        difficulty: f.difficulty, description: f.description, attentionPoints: f.attentionPoints, prerequisites: f.prerequisites,
        coverPath: f.cover || null, steps: f.steps.map((s) => ({ imagePath: s.image, caption: s.caption })),
      }
      return this.db.figures.some((x) => x.id === f.id) ? api(`/v1/figures/${f.id}`, { method: 'PUT', body }) : api('/v1/figures', { method: 'POST', body })
    })
  deleteFigure: OasiRepository['deleteFigure'] = (id) => this.write(() => api(`/v1/figures/${id}`, { method: 'DELETE' }))

  // ── Classi ─────────────────────────────────────────────────────────
  saveClass: OasiRepository['saveClass'] = (c) =>
    this.write(() => {
      const body = {
        name: c.name, disciplineId: this.disciplineIds.get(c.discipline), levelId: this.levelIds.get(c.level) ?? null, roomId: this.roomIds.get(c.room) ?? null,
        capacity: c.capacity, weekday: c.weekday, startTime: c.startTime, endTime: c.endTime, description: c.description,
        teacherIds: c.teacherId ? [c.teacherId] : [], disciplineIds: (c.extraDisciplines ?? []).map((d) => this.disciplineIds.get(d)).filter(Boolean),
        competitiveLevel: COMPETITIVE_API[c.competitiveLevel ?? 'nessuna'], category: c.category ?? null,
      }
      return this.db.classes.some((x) => x.id === c.id) ? api(`/v1/classes/${c.id}`, { method: 'PUT', body }) : api('/v1/classes', { method: 'POST', body })
    })
  deleteClass: OasiRepository['deleteClass'] = () => unsupported('Eliminazione della classe')

  // ── Eventi ─────────────────────────────────────────────────────────
  saveEvent: OasiRepository['saveEvent'] = (e) =>
    this.write(() => {
      const body = {
        type: EVENT_TYPE_API[e.type], title: e.title, description: e.description, date: e.date, startTime: e.startTime, endTime: e.endTime,
        location: e.location, imagePath: e.image || null, capacity: e.capacity, signupDeadline: e.signupDeadline ? `${e.signupDeadline}T00:00:00Z` : null,
        isPublished: true, isFeatured: e.featured ?? false, classIds: e.classIds ?? [],
      }
      return this.db.events.some((x) => x.id === e.id) ? api(`/v1/events/${e.id}`, { method: 'PUT', body }) : api('/v1/events', { method: 'POST', body })
    })
  deleteEvent: OasiRepository['deleteEvent'] = (id) => this.write(() => api(`/v1/events/${id}`, { method: 'DELETE' }))
  toggleEventParticipation: OasiRepository['toggleEventParticipation'] = (eventId, studentId) =>
    this.write(() => {
      const event = this.db.events.find((e) => e.id === eventId)
      const joined = event?.participantIds.includes(studentId)
      return joined
        ? api(`/v1/events/${eventId}/signup?memberId=${studentId}`, { method: 'DELETE' })
        : api(`/v1/events/${eventId}/signup`, { method: 'POST', body: { memberId: studentId } })
    })
  saveEventGroup: OasiRepository['saveEventGroup'] = (eventId, g: EventGroup) =>
    this.write(() => {
      const body = { name: g.name, songTitle: g.song, memberIds: g.memberIds }
      const exists = this.db.events.find((e) => e.id === eventId)?.groups?.some((x) => x.id === g.id)
      return exists ? api(`/v1/events/${eventId}/groups/${g.id}`, { method: 'PUT', body }) : api(`/v1/events/${eventId}/groups`, { method: 'POST', body })
    })
  deleteEventGroup: OasiRepository['deleteEventGroup'] = (eventId, groupId) =>
    this.write(() => api(`/v1/events/${eventId}/groups/${groupId}`, { method: 'DELETE' }))

  // ── Discipline, sale, impostazioni ─────────────────────────────────
  saveDiscipline: OasiRepository['saveDiscipline'] = (d) =>
    this.write(async () => {
      const body = { name: d.name, description: d.description, color: d.color, icon: d.icon, hasFigureArchive: d.hasFigureArchive }
      const id = this.disciplineIds.get(d.id)
      if (!id) {
        await api('/v1/disciplines', { method: 'POST', body })
        return
      }
      await api(`/v1/disciplines/${id}`, { method: 'PUT', body })
      const before = this.db.disciplines.find((x) => x.id === d.id)
      if (before && before.isActive !== d.isActive) await api(`/v1/disciplines/${id}/active`, { method: 'PATCH', body: { isActive: d.isActive } })
    })
  addRoom: OasiRepository['addRoom'] = (name) => this.write(() => api('/v1/rooms', { method: 'POST', body: { name } }))
  renameRoom: OasiRepository['renameRoom'] = (from, to) => this.write(() => api(`/v1/rooms/${this.roomIds.get(from)}`, { method: 'PUT', body: { name: to } }))
  deleteRoom: OasiRepository['deleteRoom'] = (name) => this.write(() => api(`/v1/rooms/${this.roomIds.get(name)}`, { method: 'DELETE' }))
  updateAssociation: OasiRepository['updateAssociation'] = (patch) =>
    this.write(() => {
      const s = patch.settings
      if (!s) return unsupported('Modifica dei dati dell’associazione')
      return api('/v1/settings', {
        method: 'PUT',
        body: {
          maxStudentsPerClass: s.maxStudentsPerClass, absenceNoticeHours: s.absenceNoticeHours, remindersEnabled: s.remindersEnabled,
          progressVisibleToTeachers: s.progressVisibleToTeachers, feedbackVisibleToAllTeachers: s.feedbackVisibleToAllTeachers ?? false, trialLessonEnabled: s.trialLessonEnabled,
          booking: { opensHoursBefore: s.bookingOpensHours, closesHoursBefore: s.bookingClosesHours },
          makeups: { allowLowerLevel: s.makeupLowerLevelAllowed, requestOpensDaysBefore: s.makeupOpensDays ?? null, requestClosesDaysBefore: s.makeupClosesDays ?? null },
          classes: { categories: s.classCategories, maxDisciplines: s.maxDisciplines },
          documents: { mode: s.documentsCheckedByAdmin ? 'admin_check' : 'upload' },
        },
      })
    })

  // ── Documenti ──────────────────────────────────────────────────────
  saveDocumentType: OasiRepository['saveDocumentType'] = (t) =>
    this.write(() => {
      const body = {
        name: t.name, category: DOC_CATEGORY_API[t.category], description: t.description, isRequired: t.required,
        signatureMode: t.signatureMode === 'caricamento_firmato' ? 'upload_signed' : 'none', validityMonths: t.validityMonths ?? null,
        isSensitive: t.sensitive, isActive: t.active, audience: AUDIENCE_API[t.audience ?? 'allieve'], requiredForCompetitive: t.requiredForCompetitive ?? false,
        expiryRequired: t.expiryRequired ?? false, recurrence: t.recurrence === 'mensile' ? 'monthly' : 'none', requiredCount: t.requiredCount ?? 1,
      }
      return this.db.documentTypes.some((x) => x.id === t.id)
        ? api(`/v1/document-types/${t.id}`, { method: 'PUT', body })
        : api('/v1/document-types', { method: 'POST', body })
    })

  uploadDocument: OasiRepository['uploadDocument'] = (input: DocumentUpload) =>
    this.write(async () => {
      const blob = await (await fetch(input.fileData)).blob()
      const form = new FormData()
      form.append('file', new File([blob], input.fileName, { type: input.fileType }))
      form.append('memberId', input.memberId)
      if (input.typeId) form.append('typeId', input.typeId)
      if (input.title) form.append('title', input.title)
      if (input.expiresOn) form.append('expiresOn', input.expiresOn)
      if (input.signedUpload) form.append('signed', 'true')
      await apiForm('/v1/documents', form)
    })

  reviewDocument: OasiRepository['reviewDocument'] = (documentId, decision, note) =>
    this.write(() => {
      const action = decision === 'approva' ? 'approve' : decision === 'rifiuta' ? 'reject' : 'request_replacement'
      return api(`/v1/documents/${documentId}/review`, { method: 'POST', body: { action, note } })
    })

  setDocumentExpiry: OasiRepository['setDocumentExpiry'] = (documentId, expiresOn) =>
    this.write(() => api(`/v1/documents/${documentId}/expiry`, { method: 'PUT', body: { expiresOn } }))

  checkDocument: OasiRepository['checkDocument'] = (memberId, typeId, expiresOn, title) =>
    this.write(() => api(`/v1/members/${memberId}/document-checks/${typeId}`, { method: 'PUT', body: { expiresOn, title: title ?? null } }))

  uncheckDocument: OasiRepository['uncheckDocument'] = (memberId, typeId, title) =>
    this.write(() => api(`/v1/members/${memberId}/document-checks/${typeId}${title ? `?title=${encodeURIComponent(title)}` : ''}`, { method: 'DELETE' }))

  saveSharedDocument: OasiRepository['saveSharedDocument'] = (doc) =>
    this.write(async () => {
      if (!doc.fileData || doc.fileData.startsWith(API_FILE_PREFIX)) throw new Error('Allega il file.')
      const blob = await (await fetch(doc.fileData)).blob()
      const form = new FormData()
      form.append('file', new File([blob], doc.fileName, { type: doc.fileType }))
      form.append('title', doc.title)
      form.append('description', doc.description)
      form.append('audience', AUDIENCE_API[doc.audience])
      await apiForm('/v1/shared-documents', form)
    })
  deleteSharedDocument: OasiRepository['deleteSharedDocument'] = () => unsupported('Eliminazione del documento condiviso')

  // ── Piani ──────────────────────────────────────────────────────────
  savePlan: OasiRepository['savePlan'] = (p) =>
    this.write(() => {
      const body = {
        name: p.name, amountCents: p.priceCents, kind: p.lessons ? 'package' : 'subscription', description: p.note ?? null,
        weeklyFrequency: p.weeklyFrequency ?? null, entries: p.lessons ?? null, validityMode: p.validity === 'periodo' ? 'period' : 'months',
        validityMonths: p.months ?? null, validFrom: p.validFrom ?? null, validUntil: p.validUntil ?? null, autoAttendance: p.autoAttendance,
        classCategories: p.areas ?? [], isActive: p.active,
      }
      return this.db.plans.some((x) => x.id === p.id) ? api(`/v1/plans/${p.id}`, { method: 'PUT', body }) : api('/v1/plans', { method: 'POST', body })
    })
  refundEntry: OasiRepository['refundEntry'] = () => unsupported('Restituzione di una lezione')

  setSubstitute: OasiRepository['setSubstitute'] = (lessonId, teacherId, note) =>
    this.write(() => api(`/v1/lessons/${lessonId}/substitute`, { method: 'PUT', body: { memberId: teacherId, note } }))

  /** Nella versione collegata non ci sono dati dimostrativi da ripristinare: si rileggono i dati */
  reset: OasiRepository['reset'] = () => this.refresh()
}
