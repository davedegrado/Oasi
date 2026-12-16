import { api } from '@/services/api/http'

export interface StaffMe {
  userId: string
  role: 'owner' | 'collaborator'
  permissions: string[]
}

export interface TenantRow {
  id: string
  slug: string
  displayName: string
  legalName: string
  status: TenantStatus
  isDemo: boolean
  createdAt: string
  planCode: string | null
  subscriptionStatus: string | null
  primaryHost: string | null
}

export type TenantStatus = 'trial' | 'active' | 'suspended' | 'archived' | 'deleting'

export interface TenantDetail {
  tenant: {
    id: string
    slug: string
    displayName: string
    legalName: string
    status: TenantStatus
    isDemo: boolean
    listedInApp: boolean
    branding: { appName: string; shortName: string; logoPath: string | null; colors: Record<string, string>; contacts: Record<string, string> } | null
    domains: { hostname: string; kind: string; isPrimary: boolean }[]
    modules: { key: string; name: string; description: string; isCore: boolean; enabled: boolean }[]
    usage: { members: number; activeMemberships: number; classes: number; lessonsLast30d: number } | null
  }
  admins: { memberId: string; firstName: string; lastName: string; email: string | null; status: 'active' | 'invited' | 'revoked'; invitedUntil: string | null }[]
  demoData: { members: number; events: number; announcements: number }
}

export interface AuditRow {
  id: string
  at: string
  action: string
  target: string | null
}

export interface PlanRow {
  code: string
  name: string
}

export interface ProfileInput {
  displayName: string
  legalName: string
  appName: string
  shortName: string
  colors: Record<string, string>
  contacts: Record<string, string>
  listedInApp: boolean
}

export const consoleApi = {
  me: () => api<StaffMe>('/v1/platform/me'),
  tenants: () => api<TenantRow[]>('/v1/platform/tenants'),
  plans: () => api<PlanRow[]>('/v1/platform/plans'),
  tenant: (id: string) => api<TenantDetail>(`/v1/platform/tenants/${id}`),
  audit: (id: string) => api<AuditRow[]>(`/v1/platform/audit?tenantId=${id}`),
  createTenant: (body: Record<string, unknown>) => api<{ id: string }>('/v1/platform/tenants', { method: 'POST', body }),
  saveProfile: (id: string, body: ProfileInput) => api(`/v1/platform/tenants/${id}/profile`, { method: 'PUT', body }),
  setStatus: (id: string, status: TenantStatus, reason: string) => api(`/v1/platform/tenants/${id}/status`, { method: 'PATCH', body: { status, reason } }),
  setModule: (id: string, key: string, enabled: boolean) => api(`/v1/platform/tenants/${id}/modules/${key}`, { method: 'PUT', body: { enabled } }),
  addDomain: (id: string, hostname: string, isPrimary: boolean) => api(`/v1/platform/tenants/${id}/domains`, { method: 'POST', body: { hostname, isPrimary } }),
  inviteAdmin: (id: string, body: { email: string; firstName: string; lastName: string }) =>
    api<{ link: string }>(`/v1/platform/tenants/${id}/admins`, { method: 'POST', body }),
  revokeAdmin: (id: string, memberId: string) => api(`/v1/platform/tenants/${id}/admins/${memberId}`, { method: 'DELETE' }),
  clearDemo: (id: string, confirmSlug: string) =>
    api<{ members: number; events: number; announcements: number }>(`/v1/platform/tenants/${id}/demo-data/clear`, { method: 'POST', body: { confirmSlug } }),
}

export const STATUS_LABEL: Record<TenantStatus, string> = {
  trial: 'In prova',
  active: 'Attiva',
  suspended: 'Sospesa',
  archived: 'Archiviata',
  deleting: 'In eliminazione',
}

export const STATUS_TONE: Record<TenantStatus, 'ok' | 'warn' | 'danger' | 'neutral'> = {
  trial: 'warn',
  active: 'ok',
  suspended: 'danger',
  archived: 'neutral',
  deleting: 'danger',
}
