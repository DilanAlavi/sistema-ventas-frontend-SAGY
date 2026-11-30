import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { LogIn, LogOut, Search, X } from 'lucide-react';
import { useState } from 'react';
import { useCurrentUser } from '@/auth/auth-context';
import { EmptyState, PageHeader, Pagination, Tag } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useDebounce } from '@/hooks/use-debounce';
import { api } from '@/lib/api';
import {
  AUDIT_ACTION_LABELS,
  AUDIT_ACTION_TONE,
  ROLE_LABELS,
  SESSION_END_LABELS,
  dayEndIso,
  dayStartIso,
  describeUserAgent,
  formatDate,
  formatDateTime,
  formatDuration,
  formatTime,
} from '@/lib/format';
import type { AuditLog, LocationSummary, Paginated, UserSession } from '@/types';
import { AuditDetails } from './audit-details';

const ALL = 'all';
const PAGE_SIZE = 15;

interface Filters {
  search: string;
  locationId: string;
  from: string;
  to: string;
}

function useFilterParams(f: Filters) {
  const search = useDebounce(f.search);
  return {
    search: search || undefined,
    locationId: f.locationId === ALL ? undefined : f.locationId,
    from: f.from ? dayStartIso(f.from) : undefined,
    to: f.to ? dayEndIso(f.to) : undefined,
  };
}

function PersonCell({ user }: { user?: AuditLog['user'] }) {
  if (!user) return <span className="text-muted-foreground">Desconocido</span>;
  return (
    <div className="min-w-0">
      <p className="truncate font-medium">
        {user.firstName} {user.lastName}
      </p>
      <p className="truncate text-xs text-muted-foreground">
        @{user.username} · {ROLE_LABELS[user.role]} · {user.location.name}
      </p>
    </div>
  );
}

function SessionsTab({ filters }: { filters: Filters }) {
  const [status, setStatus] = useState<string>(ALL);
  const [page, setPage] = useState(1);
  const base = useFilterParams(filters);
  const params = { ...base, status: status === ALL ? undefined : status, page, pageSize: PAGE_SIZE };

  const { data, isLoading } = useQuery({
    queryKey: ['audit', 'sessions', params],
    queryFn: async () => (await api.get<Paginated<UserSession>>('/audit/sessions', { params })).data,
    placeholderData: keepPreviousData,
  });

  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className="flex items-center justify-between gap-2 border-b p-3">
        <p className="px-1 text-sm text-muted-foreground">
          Hora de entrada, hora de salida y duración de cada sesión.
        </p>
        <Select
          value={status}
          onValueChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todas</SelectItem>
            <SelectItem value="open">En línea</SelectItem>
            <SelectItem value="closed">Cerradas</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40 hover:bg-muted/40">
            <TableHead className="pl-4">Usuario</TableHead>
            <TableHead>Fecha</TableHead>
            <TableHead>Entrada</TableHead>
            <TableHead>Salida</TableHead>
            <TableHead className="hidden lg:table-cell">Duración</TableHead>
            <TableHead className="hidden xl:table-cell">Motivo de salida</TableHead>
            <TableHead className="hidden pr-4 2xl:table-cell">Dispositivo</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading &&
            Array.from({ length: 6 }).map((_, i) => (
              <TableRow key={i}>
                <TableCell colSpan={7} className="px-4">
                  <Skeleton className="h-8 w-full" />
                </TableCell>
              </TableRow>
            ))}
          {data?.data.map((s) => (
            <TableRow key={s.id}>
              <TableCell className="max-w-56 pl-4">
                <PersonCell user={s.user} />
              </TableCell>
              <TableCell>{formatDate(s.startedAt)}</TableCell>
              <TableCell>
                <span className="inline-flex items-center gap-1.5">
                  <LogIn className="size-3.5 text-emerald-600" />
                  {formatTime(s.startedAt)}
                </span>
              </TableCell>
              <TableCell>
                {s.endedAt ? (
                  <span className="inline-flex items-center gap-1.5">
                    <LogOut className="size-3.5 text-slate-500" />
                    {formatTime(s.endedAt)}
                  </span>
                ) : (
                  <Tag className="border-emerald-200 bg-emerald-50 text-emerald-700">
                    <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" />
                    En línea
                  </Tag>
                )}
              </TableCell>
              <TableCell className="hidden lg:table-cell">
                {formatDuration(s.startedAt, s.endedAt)}
              </TableCell>
              <TableCell className="hidden xl:table-cell">
                {s.endReason ? SESSION_END_LABELS[s.endReason] : '—'}
              </TableCell>
              <TableCell className="hidden pr-4 text-xs text-muted-foreground 2xl:table-cell">
                {describeUserAgent(s.userAgent)}
                <br />
                IP {s.ipAddress ?? '—'}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {!isLoading && data?.data.length === 0 && <EmptyState title="Sin sesiones registradas" />}
      {data && (
        <Pagination
          page={data.page}
          totalPages={data.totalPages}
          total={data.total}
          pageSize={data.pageSize}
          onPageChange={setPage}
        />
      )}
    </Card>
  );
}

function LogsTab({ filters }: { filters: Filters }) {
  const [action, setAction] = useState<string>(ALL);
  const [page, setPage] = useState(1);
  const base = useFilterParams(filters);
  const params = { ...base, action: action === ALL ? undefined : action, page, pageSize: PAGE_SIZE };

  const { data, isLoading } = useQuery({
    queryKey: ['audit', 'logs', params],
    queryFn: async () => (await api.get<Paginated<AuditLog>>('/audit/logs', { params })).data,
    placeholderData: keepPreviousData,
  });

  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className="flex items-center justify-between gap-2 border-b p-3">
        <p className="px-1 text-sm text-muted-foreground">Qué hizo cada persona y cuándo.</p>
        <Select
          value={action}
          onValueChange={(v) => {
            setAction(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todas las acciones</SelectItem>
            {Object.entries(AUDIT_ACTION_LABELS).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40 hover:bg-muted/40">
            <TableHead className="pl-4">Fecha y hora</TableHead>
            <TableHead>Usuario</TableHead>
            <TableHead>Acción</TableHead>
            <TableHead className="hidden md:table-cell">Detalle</TableHead>
            <TableHead className="hidden pr-4 2xl:table-cell">Dispositivo</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading &&
            Array.from({ length: 6 }).map((_, i) => (
              <TableRow key={i}>
                <TableCell colSpan={5} className="px-4">
                  <Skeleton className="h-8 w-full" />
                </TableCell>
              </TableRow>
            ))}
          {data?.data.map((log) => (
            <TableRow key={log.id} className="align-top">
              <TableCell className="pl-4 whitespace-nowrap">{formatDateTime(log.createdAt)}</TableCell>
              <TableCell className="max-w-56">
                <PersonCell user={log.user} />
              </TableCell>
              <TableCell>
                <Tag className={AUDIT_ACTION_TONE[log.action] ?? 'border-blue-200 bg-blue-50 text-blue-700'}>
                  {AUDIT_ACTION_LABELS[log.action] ?? log.action}
                </Tag>
              </TableCell>
              <TableCell className="hidden max-w-80 whitespace-normal md:table-cell">
                <AuditDetails log={log} />
              </TableCell>
              <TableCell className="hidden pr-4 text-xs text-muted-foreground 2xl:table-cell">
                {describeUserAgent(log.userAgent)}
                <br />
                IP {log.ipAddress ?? '—'}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {!isLoading && data?.data.length === 0 && <EmptyState title="Sin acciones registradas" />}
      {data && (
        <Pagination
          page={data.page}
          totalPages={data.totalPages}
          total={data.total}
          pageSize={data.pageSize}
          onPageChange={setPage}
        />
      )}
    </Card>
  );
}

export function AuditPage() {
  const actor = useCurrentUser();
  const isAdmin = actor.role === 'ADMIN';
  const [filters, setFilters] = useState<Filters>({ search: '', locationId: ALL, from: '', to: '' });
  const set = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }));
  const hasFilters = !!(filters.search || filters.from || filters.to || filters.locationId !== ALL);

  const { data: locations = [] } = useQuery({
    queryKey: ['locations', 'options'],
    queryFn: async () => (await api.get<LocationSummary[]>('/locations/options')).data,
    enabled: isAdmin,
  });

  return (
    <>
      <PageHeader
        title="Auditoría"
        description={
          isAdmin
            ? 'Historial de accesos y acciones de todos los usuarios. Estos registros no se pueden modificar ni borrar.'
            : `Historial de accesos y acciones de ${actor.location.name}.`
        }
      />

      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:flex lg:flex-wrap">
        <div className="relative flex-1 sm:col-span-2 lg:min-w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={filters.search}
            onChange={(e) => set({ search: e.target.value })}
            placeholder="Buscar por nombre o usuario…"
            className="bg-card pl-9"
          />
        </div>
        {isAdmin && (
          <Select value={filters.locationId} onValueChange={(v) => set({ locationId: v })}>
            <SelectTrigger className="w-full bg-card lg:w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todas las sedes</SelectItem>
              {locations.map((l) => (
                <SelectItem key={l.id} value={l.id}>
                  {l.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Desde</span>
          <Input
            type="date"
            value={filters.from}
            onChange={(e) => set({ from: e.target.value })}
            className="bg-card lg:w-40"
          />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Hasta</span>
          <Input
            type="date"
            value={filters.to}
            onChange={(e) => set({ to: e.target.value })}
            className="bg-card lg:w-40"
          />
        </div>
        {hasFilters && (
          <Button
            variant="ghost"
            onClick={() => setFilters({ search: '', locationId: ALL, from: '', to: '' })}
          >
            <X /> Limpiar
          </Button>
        )}
      </div>

      <Tabs defaultValue="sessions">
        <TabsList className="mb-2">
          <TabsTrigger value="sessions">Entradas y salidas</TabsTrigger>
          <TabsTrigger value="logs">Acciones</TabsTrigger>
        </TabsList>
        <TabsContent value="sessions">
          <SessionsTab filters={filters} />
        </TabsContent>
        <TabsContent value="logs">
          <LogsTab filters={filters} />
        </TabsContent>
      </Tabs>
    </>
  );
}
