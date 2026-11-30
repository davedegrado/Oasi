import type { AttendanceMark, Lesson, OasiDatabase } from '@core/types'
import { LocalRepository } from '@core/services/localRepository'
import {
  eventParticipants,
  findClass,
  findStudent,
  findTeacher,
  isMakeupFor,
  lessonAccess,
  lessonRoster,
  lessonsForStudent,
  lessonsForTeacher,
  lessonTeacherId,
  myUpcomingEvents,
  pendingRequests,
  planUsage,
  upcomingEvents,
} from '@core/services/selectors'
import { EVENT_TYPE_LABEL } from '@core/lib/labels'
import { todayISO } from '@core/lib/dates'
import type { Backend, DemoPersona, LessonItem, Mark, Session } from './types'

/** Profili dimostrativi: gli stessi dati della demo web */
export const DEMO_PERSONAS: DemoPersona[] = [
  { role: 'atleta', id: 'stu-giulia', name: 'Giulia Bianchi', hint: 'Atleta · abbonamento con partecipazione automatica' },
  { role: 'atleta', id: 'stu-francesca', name: 'Francesca Moretti', hint: 'Atleta · pacchetto 5 lezioni, serve “ci sarò”' },
  { role: 'atleta', id: 'stu-beatrice', name: 'Beatrice Marchetti', hint: 'Atleta · piano scaduto' },
  { role: 'insegnante', id: 'tch-chiara', name: 'Chiara Ferrari', hint: 'Insegnante · cerchio' },
  { role: 'admin', id: 'admin', name: 'Segreteria', hint: 'Amministrazione' },
]

const toMark = (m: AttendanceMark | undefined): Mark => (m === 'presente' ? 'present' : m === 'assente' ? 'absent' : null)
const fromMark = (m: Mark): AttendanceMark | null => (m === 'present' ? 'presente' : m === 'absent' ? 'assente' : null)
const status = (l: Lesson): LessonItem['status'] => (l.status === 'annullata' ? 'cancelled' : l.status === 'variata' ? 'changed' : 'scheduled')

/** Modalità dimostrativa: stesso repository e stesse regole della Web App, dati salvati sul telefono */
export class DemoBackend implements Backend {
  private repo = new LocalRepository()
  readonly session: Session

  constructor(persona: DemoPersona) {
    this.session = { mode: 'demo', role: persona.role, memberId: persona.id, name: persona.name, tenantName: this.db.association.name }
  }

  private get db(): OasiDatabase {
    return this.repo.getSnapshot()
  }

  subscribe(listener: () => void) {
    return this.repo.subscribe(listener)
  }

  private lessonItem(l: Lesson, forStudent?: string): LessonItem {
    const db = this.db
    const cls = findClass(db, l.classId)
    const teacher = findTeacher(db, lessonTeacherId(db, l))
    let access: LessonItem['access'] = 'auto'
    if (forStudent) {
      const a = lessonAccess(db, forStudent, l)
      access = a.status === 'esaurito' ? 'exhausted' : a.status !== 'ok' ? 'none' : a.needsConfirm ? 'confirm' : 'auto'
    }
    return {
      id: l.id,
      className: cls?.name ?? 'Lezione',
      date: l.date,
      startTime: l.startTime,
      endTime: l.endTime,
      status: status(l),
      originalStartTime: l.originalStartTime,
      note: l.note,
      room: cls?.room,
      teacherName: teacher ? `${teacher.firstName} ${teacher.lastName}` : undefined,
      isMakeup: forStudent ? isMakeupFor(db, l.id, forStudent) : false,
      declaredAbsent: forStudent ? l.declarations?.[forStudent] === 'assente' : false,
      confirmed: forStudent ? l.declarations?.[forStudent] === 'presente' : false,
      actual: forStudent ? toMark(l.attendance[forStudent]) : null,
      access,
      expected: forStudent ? undefined : lessonRoster(db, l).filter((r) => r.declared !== 'assente').length,
    }
  }

  async myLessons(from: string, to: string) {
    const id = this.session.memberId
    return lessonsForStudent(this.db, id)
      .filter((l) => l.date >= from && l.date <= to)
      .map((l) => this.lessonItem(l, id))
  }

  setAbsent(lessonId: string, absent: boolean) {
    return this.repo.setDeclaration(lessonId, this.session.memberId, absent ? 'assente' : null)
  }

  setComing(lessonId: string, coming: boolean) {
    return this.repo.setDeclaration(lessonId, this.session.memberId, coming ? 'presente' : null)
  }

  async events() {
    const db = this.db
    const me = this.session.memberId
    const today = todayISO()
    const mine = new Map(myUpcomingEvents(db, me).map((x) => [x.event.id, x.groups]))
    return upcomingEvents(db).map((e) => ({
      id: e.id,
      title: e.title,
      typeLabel: EVENT_TYPE_LABEL[e.type],
      date: e.date,
      startTime: e.startTime,
      endTime: e.endTime,
      location: e.location,
      description: e.description,
      joined: e.participantIds.includes(me) || eventParticipants(db, e).some((p) => p.id === me),
      closed: !!e.signupDeadline && e.signupDeadline < today,
      full: e.participantIds.length >= e.capacity,
      participants: eventParticipants(db, e).length,
      capacity: e.capacity,
      myGroups: (mine.get(e.id) ?? []).map((g) => ({ name: g.name, song: g.song })),
    }))
  }

  async setEventParticipation(eventId: string, join: boolean) {
    const e = this.db.events.find((x) => x.id === eventId)
    if (!e || e.participantIds.includes(this.session.memberId) === join) return
    await this.repo.toggleEventParticipation(eventId, this.session.memberId)
  }

  async plans() {
    const db = this.db
    const today = todayISO()
    return db.memberPlans
      .filter((p) => p.studentId === this.session.memberId)
      .sort((a, b) => b.validUntil.localeCompare(a.validUntil))
      .map((mp) => {
        const plan = db.plans.find((p) => p.id === mp.planId)
        const usage = planUsage(db, mp)
        return {
          id: mp.id,
          planName: plan?.name ?? 'Piano',
          className: findClass(db, mp.classId)?.name,
          validFrom: mp.validFrom,
          validUntil: mp.validUntil,
          lessonsLeft: usage.remaining,
          lessonsTotal: mp.lessons,
          autoAttendance: plan?.autoAttendance !== false,
          state: mp.validUntil < today ? ('expired' as const) : usage.remaining === 0 ? ('finished' as const) : ('valid' as const),
        }
      })
  }

  async teachingLessons(from: string, to: string) {
    return lessonsForTeacher(this.db, this.session.memberId)
      .filter((l) => l.date >= from && l.date <= to)
      .map((l) => this.lessonItem(l))
  }

  async roster(lessonId: string) {
    const lesson = this.db.lessons.find((l) => l.id === lessonId)
    if (!lesson) return []
    return lessonRoster(this.db, lesson).map((r) => ({
      memberId: r.student.id,
      name: `${r.student.firstName} ${r.student.lastName}`,
      declaredAbsent: r.declared === 'assente',
      actual: toMark(r.actual ?? undefined),
      tag: r.isMakeup ? ('recupero' as const) : lessonAccess(this.db, r.student.id, lesson).needsConfirm ? ('ci sarò' as const) : undefined,
    }))
  }

  setAttendance(lessonId: string, memberId: string, actual: Mark) {
    return this.repo.setAttendance(lessonId, memberId, fromMark(actual))
  }

  async overview() {
    const db = this.db
    const today = todayISO()
    const soon = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
    return {
      athletes: db.students.length,
      activeClasses: db.classes.length,
      pendingRequests: pendingRequests(db, null).enrollments.length,
      expiringPlans: db.memberPlans.filter((p) => p.validUntil >= today && p.validUntil <= soon).length,
      missingDocuments: db.documents.filter((d) => d.current && d.status === 'da_sostituire').length,
      upcomingEvents: upcomingEvents(db).length,
    }
  }

  async requests() {
    const db = this.db
    return pendingRequests(db, null).enrollments.map((r) => {
      const s = findStudent(db, r.studentId)
      return {
        id: r.id,
        memberName: s ? `${s.firstName} ${s.lastName}` : 'Atleta',
        className: findClass(db, r.classId)?.name ?? 'Classe',
        planName: db.plans.find((p) => p.id === r.planId)?.name,
        note: r.note || undefined,
        date: r.createdAt,
      }
    })
  }

  decide(requestId: string, approve: boolean) {
    return this.repo.decideEnrollment(requestId, approve, 'admin')
  }

  async signOut() {}
}
