export type Role = 'ADMIN' | 'BRANCH_ADMIN' | 'SELLER' | 'INVENTORY';
export type LocationType = 'HEADQUARTERS' | 'BRANCH' | 'WAREHOUSE';
export type CiExtension = 'LP' | 'CB' | 'SC' | 'OR' | 'PT' | 'CH' | 'TJ' | 'BE' | 'PD';
export type SessionEndReason = 'MANUAL' | 'INACTIVITY' | 'EXPIRED' | 'FORCED';

export interface LocationSummary {
  id: string;
  code: string;
  name: string;
  type: LocationType;
}

export interface Location extends LocationSummary {
  address: string | null;
  phone: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: { users: number };
}

export interface UserSummary {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
}

export interface User {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  secondLastName: string | null;
  ciNumber: string;
  ciComplement: string | null;
  ciExtension: CiExtension;
  email: string;
  phone: string;
  address: string;
  role: Role;
  isActive: boolean;
  lastLoginAt: string | null;
  lockedUntil: string | null;
  createdAt: string;
  updatedAt: string;
  locationId: string;
  location: LocationSummary;
  createdBy: UserSummary | null;
}

export interface Company {
  id: number;
  name: string;
  address: string | null;
  phone: string | null;
  logo: string | null;
}

export interface Paginated<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

type AuditUser = UserSummary & {
  role: Role;
  location: { id: string; name: string };
};

export interface UserSession {
  id: string;
  userId: string;
  startedAt: string;
  lastActivityAt: string;
  endedAt: string | null;
  endReason: SessionEndReason | null;
  ipAddress: string | null;
  userAgent: string | null;
  user?: AuditUser;
}

export interface AuditLog {
  id: string;
  userId: string | null;
  sessionId: string | null;
  action: string;
  entity: string | null;
  entityId: string | null;
  locationId: string | null;
  details: Record<string, unknown> | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  user?: AuditUser | null;
}

export interface UserActivity {
  sessions: UserSession[];
  logs: AuditLog[];
}

export type DashboardSummary =
  | { scope: 'self'; mySessionsToday: number }
  | {
      scope: 'all' | 'location';
      activeUsers: number;
      inactiveUsers: number;
      usersByRole: Partial<Record<Role, number>>;
      locations: number;
      loginsToday: number;
      failedLoginsToday: number;
      openSessions: number;
    };
