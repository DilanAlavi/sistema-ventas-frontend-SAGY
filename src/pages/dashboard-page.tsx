import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Building2,
  LogIn,
  ShieldAlert,
  UserCheck,
  UserCircle,
  Users,
  Wifi,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useCurrentUser } from '@/auth/auth-context';
import { Tag } from '@/components/common';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';
import { LOCATION_TYPE_LABELS, ROLE_BADGE_CLASS, ROLE_LABELS, TIME_ZONE } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { DashboardSummary, Role } from '@/types';

function greeting() {
  const hour = Number(
    new Intl.DateTimeFormat('es-BO', { hour: 'numeric', hour12: false, timeZone: TIME_ZONE }).format(
      new Date(),
    ),
  );
  if (hour < 12) return 'Buenos días';
  if (hour < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

function StatCard({
  label,
  value,
  icon,
  tone,
  hint,
}: {
  label: string;
  value: ReactNode;
  icon: ReactNode;
  tone: string;
  hint?: string;
}) {
  return (
    <Card className="flex-row items-center gap-4 p-5">
      <div className={cn('flex size-12 shrink-0 items-center justify-center rounded-xl', tone)}>
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="text-2xl font-semibold tabular-nums">{value}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
    </Card>
  );
}

function QuickLink({ to, icon, title, description }: { to: string; icon: ReactNode; title: string; description: string }) {
  return (
    <Link
      to={to}
      className="group flex items-center gap-4 rounded-xl border bg-card p-4 transition hover:border-primary/40 hover:shadow-sm"
    >
      <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-medium">{title}</p>
        <p className="truncate text-sm text-muted-foreground">{description}</p>
      </div>
      <ArrowRight className="size-4 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary" />
    </Link>
  );
}

export function DashboardPage() {
  const user = useCurrentUser();
  const { data, isLoading } = useQuery({
    queryKey: ['dashboard'],
    queryFn: async () => (await api.get<DashboardSummary>('/dashboard/summary')).data,
    refetchInterval: 60_000,
  });

  const today = new Intl.DateTimeFormat('es-BO', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: TIME_ZONE,
  }).format(new Date());

  return (
    <>
      <div className="mb-8">
        <p className="text-sm text-muted-foreground first-letter:uppercase">{today}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
          {greeting()}, {user.firstName}
        </h1>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <Tag className={ROLE_BADGE_CLASS[user.role]}>{ROLE_LABELS[user.role]}</Tag>
          <span>
            {user.location.name} · {LOCATION_TYPE_LABELS[user.location.type]}
          </span>
        </div>
      </div>

      {isLoading || !data ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : data.scope === 'self' ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <StatCard
            label="Tus ingresos hoy"
            value={data.mySessionsToday}
            icon={<LogIn className="size-6" />}
            tone="bg-emerald-100 text-emerald-700"
          />
          <QuickLink
            to="/empresa/mi-perfil"
            icon={<UserCircle className="size-5" />}
            title="Mi perfil"
            description="Revisa tu información registrada"
          />
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Usuarios activos"
              value={data.activeUsers}
              hint={data.inactiveUsers ? `${data.inactiveUsers} inactivo(s)` : undefined}
              icon={<UserCheck className="size-6" />}
              tone="bg-blue-100 text-blue-700"
            />
            <StatCard
              label="En línea ahora"
              value={data.openSessions}
              icon={<Wifi className="size-6" />}
              tone="bg-emerald-100 text-emerald-700"
            />
            <StatCard
              label="Ingresos hoy"
              value={data.loginsToday}
              icon={<LogIn className="size-6" />}
              tone="bg-violet-100 text-violet-700"
            />
            <StatCard
              label="Intentos fallidos hoy"
              value={data.failedLoginsToday}
              icon={<ShieldAlert className="size-6" />}
              tone={data.failedLoginsToday > 0 ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-600'}
            />
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.2fr]">
            <Card className="p-5">
              <h2 className="font-semibold">Usuarios por rol</h2>
              <div className="mt-4 space-y-3">
                {(['ADMIN', 'BRANCH_ADMIN', 'SELLER', 'INVENTORY'] as Role[])
                  .filter((r) => data.scope === 'all' || r !== 'ADMIN')
                  .map((r) => {
                    const count = data.usersByRole[r] ?? 0;
                    const pct = data.activeUsers ? (count / data.activeUsers) * 100 : 0;
                    return (
                      <div key={r}>
                        <div className="mb-1 flex justify-between text-sm">
                          <span>{ROLE_LABELS[r]}</span>
                          <span className="font-medium tabular-nums">{count}</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-muted">
                          <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
              </div>
            </Card>

            <div className="grid content-start gap-3">
              <h2 className="font-semibold">Accesos rápidos</h2>
              <QuickLink
                to="/empresa/usuarios"
                icon={<Users className="size-5" />}
                title="Usuarios"
                description="Crear, editar y desactivar usuarios"
              />
              <QuickLink
                to="/empresa/auditoria"
                icon={<ShieldAlert className="size-5" />}
                title="Auditoría"
                description="Entradas, salidas y acciones de cada persona"
              />
              <QuickLink
                to="/empresa/sedes"
                icon={<Building2 className="size-5" />}
                title="Sedes"
                description={
                  data.scope === 'all' ? `${data.locations} sedes activas` : 'Información de tu sede'
                }
              />
            </div>
          </div>
        </>
      )}
    </>
  );
}
