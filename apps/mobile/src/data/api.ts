import { config } from '../config'
import { supabase } from './supabase'
import type { Backend, EventItem, LessonItem, Mark, Overview, PlanItem, RequestItem, Role, RosterItem, Session } from './types'

/** Errore restituito dalle API (problem+json): il titolo è già un messaggio per l'utente */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly type?: string,
  ) {
    super(message)
  }
}

async function token(): Promise<string> {
  const { data } = await supabase!.auth.getSession()
  if (!data.session) throw new ApiError(401, 'Sessione scaduta: accedi di nuovo.')
  return data.session.access_token
}

/**
 * Chiamata alle API della piattaforma (le stesse della Web App).
 * La palestra si individua con l'header X-Oasi-App (identificativo dell'app),
 * l'utente con il token di Supabase Auth.
 */
export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`${config.apiUrl}${path}`, {
    method: init.method ?? 'GET',
    headers: {
      Authorization: `Bearer ${await token()}`,
      'X-Oasi-App': config.tenantAppId,
      ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  })
  if (!res.ok) {
    let message = `Operazione non riuscita (${res.status})`
    let type: string | undefined
    try {
      const problem = (await res.json()) as { title?: string; type?: string }
      message = problem.title ?? message
      type = problem.type
    } catch {
      /* risposta senza corpo */
    }
    throw new ApiError(res.status, message, type)
  }
  if (res.status === 204) return undefined as T
  const text = await res.text()
  return (text ? JSON.parse(text) : undefined) as T
}

// ── Forme delle risposte delle API (solo i campi usati) ──
interface MeDto {
  current: { memberId: string; roles: string[]; name: string } | null
  profile: { firstName: string; lastName: string } | null
}
interface LessonDto {
  id: string
  className: string
  date: string
  startTime: string
  endTime: string
  status: string
  originalStartTime?: string | null
  note?: string | null
  isMakeup: boolean
  declared?: string | null
  actual?: string | null
  substituteName?: string | null
  planAccess?: string | null
  isBooked: boolean
}
interface EventDto {
  id: string
  type: string
  title: string
  description: string
  date: string
  startTime: string
  endTime: string
  location: string
  capacity: number
  signupDeadline?: string | null
  signups: number
  joined: boolean
}
const EVENT_TYPES: Record<string, string> = {
  workshop: 'Workshop', stage: 'Stage', competition: 'Gara', recital: 'Saggio', show: 'Spettacolo', exhibition: 'Esibizione', special: 'Evento speciale', social: 'Evento sociale',
}

const lessonStatus = (s: string): LessonItem['status'] => (s === 'cancelled' ? 'cancelled' : s === 'changed' || s === 'rescheduled' ? 'changed' : 'scheduled')
const mark = (s?: string | null): Mark => (s === 'present' ? 'present' : s === 'absent' ? 'absent' : null)

function lessonItem(l: LessonDto): LessonItem {
  return {
    id: l.id,
    className: l.className,
    date: l.date,
    startTime: l.startTime,
    endTime: l.endTime,
    status: lessonStatus(l.status),
    originalStartTime: l.originalStartTime ?? undefined,
    note: l.note ?? undefined,
    teacherName: l.substituteName ?? undefined,
    isMakeup: l.isMakeup,
    declaredAbsent: l.declared === 'absent',
    confirmed: l.isBooked,
    actual: mark(l.actual),
    access: l.planAccess === 'confirm' ? 'confirm' : l.planAccess === 'none' ? 'none' : 'auto',
  }
}

function roleOf(roles: string[]): Role {
  if (roles.includes('admin') || roles.includes('owner')) return 'admin'
  if (roles.includes('teacher')) return 'insegnante'
  return 'atleta'
}

/** Backend reale: API su Railway, accesso e file con Supabase */
export class ApiBackend implements Backend {
  private listeners = new Set<() => void>()

  private constructor(readonly session: Session) {}

  /** Dopo l'accesso: chi è l'utente in questa palestra e con quale ruolo */
  static async connect(): Promise<ApiBackend> {
    const me = await api<MeDto>('/v1/me')
    if (!me.current) throw new ApiError(403, 'Questo account non è collegato alla palestra.')
    const name = me.profile ? `${me.profile.firstName} ${me.profile.lastName}` : 'Utente'
    return new ApiBackend({ mode: 'api', role: roleOf(me.current.roles), memberId: me.current.memberId, name, tenantName: me.current.name })
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private changed() {
    this.listeners.forEach((l) => l())
  }

  async myLessons(from: string, to: string) {
    return (await api<LessonDto[]>(`/v1/lessons?from=${from}&to=${to}`)).map(lessonItem)
  }

  async setAbsent(lessonId: string, absent: boolean) {
    await api(`/v1/lessons/${lessonId}/declaration`, { method: 'PUT', body: { declared: absent ? 'absent' : null } })
    this.changed()
  }

  async setComing(lessonId: string, coming: boolean) {
    if (coming) await api('/v1/bookings', { method: 'POST', body: { lessonId } })
    else {
      const bookings = await api<{ id: string; lessonId: string; status: string }[]>(`/v1/bookings?memberId=${this.session.memberId}`)
      const booking = bookings.find((b) => b.lessonId === lessonId && b.status === 'booked')
      if (booking) await api(`/v1/bookings/${booking.id}`, { method: 'DELETE' })
    }
    this.changed()
  }

  async events(): Promise<EventItem[]> {
    const [list, reminders] = await Promise.all([
      api<EventDto[]>('/v1/events'),
      api<{ event: { id: string }; groups: { name: string; songTitle: string }[] }[]>('/v1/events/reminders').catch(() => []),
    ])
    const groups = new Map(reminders.map((r) => [r.event.id, r.groups]))
    const now = new Date().toISOString()
    return list.map((e) => ({
      id: e.id,
      title: e.title,
      typeLabel: EVENT_TYPES[e.type] ?? e.type,
      date: e.date,
      startTime: e.startTime,
      endTime: e.endTime,
      location: e.location,
      description: e.description,
      joined: e.joined,
      closed: !!e.signupDeadline && e.signupDeadline < now,
      full: e.signups >= e.capacity,
      participants: e.signups,
      capacity: e.capacity,
      myGroups: (groups.get(e.id) ?? []).map((g) => ({ name: g.name, song: g.songTitle })),
    }))
  }

  async setEventParticipation(eventId: string, join: boolean) {
    await api(`/v1/events/${eventId}/signup`, { method: join ? 'POST' : 'DELETE', body: join ? {} : undefined })
    this.changed()
  }

  async plans(): Promise<PlanItem[]> {
    const rows = await api<
      { id: string; planName: string; className?: string | null; validFrom: string; validUntil: string; entriesTotal?: number | null; entriesLeft?: number | null; autoAttendance: boolean; status: string }[]
    >('/v1/member-plans')
    return rows.map((r) => ({
      id: r.id,
      planName: r.planName,
      className: r.className ?? undefined,
      validFrom: r.validFrom,
      validUntil: r.validUntil,
      lessonsLeft: r.entriesLeft ?? undefined,
      lessonsTotal: r.entriesTotal ?? undefined,
      autoAttendance: r.autoAttendance,
      state: r.status === 'expired' || r.status === 'cancelled' ? 'expired' : r.entriesLeft === 0 ? 'finished' : 'valid',
    }))
  }

  async teachingLessons(from: string, to: string) {
    return (await api<LessonDto[]>(`/v1/lessons?from=${from}&to=${to}&scope=teaching`)).map(lessonItem)
  }

  async roster(lessonId: string): Promise<RosterItem[]> {
    const rows = await api<{ memberId: string; firstName: string; lastName: string; isMakeup: boolean; isBooking: boolean; declared?: string | null; actual?: string | null }[]>(
      `/v1/lessons/${lessonId}/roster`,
    )
    return rows.map((r) => ({
      memberId: r.memberId,
      name: `${r.firstName} ${r.lastName}`,
      declaredAbsent: r.declared === 'absent',
      actual: mark(r.actual),
      tag: r.isMakeup ? 'recupero' : r.isBooking ? 'ci sarò' : undefined,
    }))
  }

  async setAttendance(lessonId: string, memberId: string, actual: Mark) {
    await api(`/v1/lessons/${lessonId}/attendance/${memberId}`, { method: 'PUT', body: { actual } })
    this.changed()
  }

  async overview(): Promise<Overview> {
    const [members, classes, requests, report, events] = await Promise.all([
      api<unknown[]>('/v1/members'),
      api<{ isActive?: boolean }[]>('/v1/classes'),
      api<unknown[]>('/v1/enrollments?status=requested'),
      api<{ expiringPlans: unknown[]; missingDocuments: unknown[] }>('/v1/reports/overview').catch(() => ({ expiringPlans: [], missingDocuments: [] })),
      api<unknown[]>('/v1/events').catch(() => []),
    ])
    return {
      athletes: members.length,
      activeClasses: classes.filter((c) => c.isActive !== false).length,
      pendingRequests: requests.length,
      expiringPlans: report.expiringPlans.length,
      missingDocuments: report.missingDocuments.length,
      upcomingEvents: events.length,
    }
  }

  async requests(): Promise<RequestItem[]> {
    const rows = await api<{ id: string; memberName: string; className: string; planName?: string | null; note?: string | null; requestedAt: string }[]>(
      '/v1/enrollments?status=requested',
    )
    return rows.map((r) => ({ id: r.id, memberName: r.memberName, className: r.className, planName: r.planName ?? undefined, note: r.note ?? undefined, date: r.requestedAt.slice(0, 10) }))
  }

  async decide(requestId: string, approve: boolean) {
    await api(`/v1/enrollments/${requestId}/decision`, { method: 'POST', body: { approve } })
    this.changed()
  }

  async signOut() {
    await supabase?.auth.signOut()
  }
}
