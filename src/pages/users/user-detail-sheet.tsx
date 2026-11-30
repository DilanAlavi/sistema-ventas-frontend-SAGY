import { useQuery } from '@tanstack/react-query';
import { Lock, LogIn, LogOut, Pencil } from 'lucide-react';
import type { ReactNode } from 'react';
import { StatusBadge, Tag } from '@/components/common';
import { AuditDetails } from '@/pages/audit/audit-details';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api } from '@/lib/api';
import {
  AUDIT_ACTION_LABELS,
  AUDIT_ACTION_TONE,
  LOCATION_TYPE_LABELS,
  ROLE_BADGE_CLASS,
  ROLE_LABELS,
  SESSION_END_LABELS,
  describeUserAgent,
  formatCi,
  formatDateTime,
  formatDuration,
  formatTime,
  fullName,
  initials,
  timeAgo,
} from '@/lib/format';
import type { User, UserActivity } from '@/types';

function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="grid grid-cols-[130px_1fr] gap-2 py-2 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 font-medium break-words">{value || '—'}</dd>
    </div>
  );
}

interface Props {
  user: User | null;
  onOpenChange: (open: boolean) => void;
  onEdit?: (user: User) => void;
}

export function UserDetailSheet({ user, onOpenChange, onEdit }: Props) {
  const { data: activity, isLoading } = useQuery({
    queryKey: ['users', user?.id, 'activity'],
    queryFn: async () => (await api.get<UserActivity>(`/users/${user!.id}/activity`)).data,
    enabled: !!user,
  });

  const locked = user?.lockedUntil && new Date(user.lockedUntil) > new Date();

  return (
    <Sheet open={!!user} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
        {user && (
          <>
            <SheetHeader className="border-b px-6 py-5">
              <div className="flex items-center gap-4">
                <div className="flex size-14 shrink-0 items-center justify-center rounded-full bg-primary/10 text-lg font-semibold text-primary">
                  {initials(user)}
                </div>
                <div className="min-w-0">
                  <SheetTitle className="text-lg">{fullName(user)}</SheetTitle>
                  <SheetDescription>@{user.username}</SheetDescription>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Tag className={ROLE_BADGE_CLASS[user.role]}>{ROLE_LABELS[user.role]}</Tag>
                    <StatusBadge active={user.isActive} />
                    {locked && (
                      <Tag className="border-red-200 bg-red-50 text-red-700">
                        <Lock className="size-3" /> Bloqueado
                      </Tag>
                    )}
                  </div>
                </div>
              </div>
              {onEdit && (
                <Button size="sm" variant="outline" className="mt-3 w-fit" onClick={() => onEdit(user)}>
                  <Pencil /> Editar
                </Button>
              )}
            </SheetHeader>

            <Tabs defaultValue="info" className="flex-1 overflow-hidden">
              <TabsList className="mx-6 mt-4">
                <TabsTrigger value="info">Información</TabsTrigger>
                <TabsTrigger value="sessions">Entradas y salidas</TabsTrigger>
                <TabsTrigger value="logs">Acciones</TabsTrigger>
              </TabsList>

              <TabsContent value="info" className="overflow-y-auto px-6 pb-6">
                <dl className="divide-y">
                  <InfoRow label="Carnet (CI)" value={formatCi(user)} />
                  <InfoRow label="Correo" value={user.email} />
                  <InfoRow label="Celular" value={user.phone} />
                  <InfoRow label="Dirección" value={user.address} />
                  <InfoRow
                    label="Sede"
                    value={`${user.location.name} (${LOCATION_TYPE_LABELS[user.location.type]})`}
                  />
                  <InfoRow
                    label="Último ingreso"
                    value={
                      user.lastLoginAt
                        ? `${formatDateTime(user.lastLoginAt)} · ${timeAgo(user.lastLoginAt)}`
                        : 'Nunca'
                    }
                  />
                  <InfoRow label="Creado" value={formatDateTime(user.createdAt)} />
                  <InfoRow
                    label="Creado por"
                    value={user.createdBy ? `${fullName(user.createdBy)} (@${user.createdBy.username})` : 'Sistema'}
                  />
                </dl>
              </TabsContent>

              <TabsContent value="sessions" className="overflow-y-auto px-6 pb-6">
                {isLoading ? (
                  <LoadingList />
                ) : !activity?.sessions.length ? (
                  <p className="py-10 text-center text-sm text-muted-foreground">
                    Aún no ingresó al sistema.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {activity.sessions.map((s) => (
                      <li key={s.id} className="rounded-lg border p-3 text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium">{formatDateTime(s.startedAt).split(',')[0]}</span>
                          {s.endedAt ? (
                            <Tag className="border-slate-200 bg-slate-50 text-slate-600">
                              {s.endReason ? SESSION_END_LABELS[s.endReason] : 'Cerrada'}
                            </Tag>
                          ) : (
                            <Tag className="border-emerald-200 bg-emerald-50 text-emerald-700">
                              <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" />
                              En línea
                            </Tag>
                          )}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-muted-foreground">
                          <span className="inline-flex items-center gap-1.5">
                            <LogIn className="size-3.5 text-emerald-600" /> {formatTime(s.startedAt)}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <LogOut className="size-3.5 text-slate-500" />{' '}
                            {s.endedAt ? formatTime(s.endedAt) : '—'}
                          </span>
                          <span>Duración: {formatDuration(s.startedAt, s.endedAt)}</span>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {describeUserAgent(s.userAgent)} · IP {s.ipAddress ?? '—'}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </TabsContent>

              <TabsContent value="logs" className="overflow-y-auto px-6 pb-6">
                {isLoading ? (
                  <LoadingList />
                ) : !activity?.logs.length ? (
                  <p className="py-10 text-center text-sm text-muted-foreground">
                    Sin acciones registradas.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {activity.logs.map((log) => (
                      <li key={log.id} className="rounded-lg border p-3 text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <Tag className={AUDIT_ACTION_TONE[log.action] ?? 'bg-blue-50 text-blue-700 border-blue-200'}>
                            {AUDIT_ACTION_LABELS[log.action] ?? log.action}
                          </Tag>
                          <span className="text-xs text-muted-foreground">
                            {formatDateTime(log.createdAt)}
                          </span>
                        </div>
                        <AuditDetails log={log} className="mt-2" />
                      </li>
                    ))}
                  </ul>
                )}
              </TabsContent>
            </Tabs>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function LoadingList() {
  return (
    <div className="space-y-2">
      {Array.from({ length: 4 }).map((_, i) => (
        <Skeleton key={i} className="h-16 w-full" />
      ))}
    </div>
  );
}
