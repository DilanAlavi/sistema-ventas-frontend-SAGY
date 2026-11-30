import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, Lock, Pencil, Plus, Power, Search, X } from 'lucide-react';
import { useState } from 'react';
import { useCurrentUser } from '@/auth/auth-context';
import { EmptyState, PageHeader, Pagination, StatusBadge, Tag } from '@/components/common';
import { ConfirmDialog } from '@/components/feedback/confirm-dialog';
import { useSuccessDialog } from '@/components/feedback/success-dialog';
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
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useDebounce } from '@/hooks/use-debounce';
import { api, getErrorMessage } from '@/lib/api';
import {
  ROLE_BADGE_CLASS,
  ROLE_LABELS,
  formatCi,
  fullName,
  initials,
  timeAgo,
} from '@/lib/format';
import { canEditUser, canToggleUser } from '@/lib/permissions';
import type { LocationSummary, Paginated, Role, User } from '@/types';
import { UserDetailSheet } from './user-detail-sheet';
import { UserFormSheet } from './user-form-sheet';

const ALL = 'all';
const PAGE_SIZE = 10;

function IconAction({
  label,
  onClick,
  children,
  className,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-sm" onClick={onClick} aria-label={label} className={className}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export function UsersPage() {
  const actor = useCurrentUser();
  const queryClient = useQueryClient();
  const showSuccess = useSuccessDialog();

  const [search, setSearch] = useState('');
  const [role, setRole] = useState<string>(ALL);
  const [locationId, setLocationId] = useState<string>(ALL);
  const [status, setStatus] = useState<string>(ALL);
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounce(search);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [viewing, setViewing] = useState<User | null>(null);
  const [toggling, setToggling] = useState<User | null>(null);

  const isAdmin = actor.role === 'ADMIN';

  const params = {
    page,
    pageSize: PAGE_SIZE,
    search: debouncedSearch || undefined,
    role: role === ALL ? undefined : role,
    locationId: locationId === ALL ? undefined : locationId,
    status: status === ALL ? undefined : status,
  };

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['users', params],
    queryFn: async () => (await api.get<Paginated<User>>('/users', { params })).data,
    placeholderData: keepPreviousData,
  });

  const { data: locations = [] } = useQuery({
    queryKey: ['locations', 'options'],
    queryFn: async () => (await api.get<LocationSummary[]>('/locations/options')).data,
    enabled: isAdmin,
  });

  const toggleMutation = useMutation({
    mutationFn: async (u: User) =>
      (await api.patch<User>(`/users/${u.id}/status`, { isActive: !u.isActive })).data,
    onSuccess: async (u) => {
      await queryClient.invalidateQueries({ queryKey: ['users'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setToggling(null);
      showSuccess({
        title: u.isActive ? 'Usuario activado' : 'Usuario desactivado',
        description: u.isActive
          ? `${fullName(u)} ya puede ingresar al sistema.`
          : `${fullName(u)} ya no podrá ingresar y sus sesiones abiertas fueron cerradas.`,
      });
    },
    onError: (e) => {
      setToggling(null);
      alert(getErrorMessage(e));
    },
  });

  const hasFilters = !!search || role !== ALL || locationId !== ALL || status !== ALL;
  const resetFilters = () => {
    setSearch('');
    setRole(ALL);
    setLocationId(ALL);
    setStatus(ALL);
    setPage(1);
  };

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (u: User) => {
    setViewing(null);
    setEditing(u);
    setFormOpen(true);
  };

  const roleFilterOptions: Role[] = isAdmin
    ? ['ADMIN', 'BRANCH_ADMIN', 'SELLER', 'INVENTORY']
    : ['BRANCH_ADMIN', 'SELLER', 'INVENTORY'];

  return (
    <>
      <PageHeader
        title="Usuarios"
        description={
          isAdmin
            ? 'Todos los usuarios de la empresa.'
            : `Usuarios de ${actor.location.name}.`
        }
        actions={
          <Button onClick={openCreate}>
            <Plus /> Nuevo usuario
          </Button>
        }
      />

      <Card className="gap-0 overflow-hidden py-0">
        {/* Filtros */}
        <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar por nombre, usuario, correo o CI…"
              className="pl-9"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Select
              value={role}
              onValueChange={(v) => {
                setRole(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full sm:w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todos los roles</SelectItem>
                {roleFilterOptions.map((r) => (
                  <SelectItem key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {isAdmin && (
              <Select
                value={locationId}
                onValueChange={(v) => {
                  setLocationId(v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full sm:w-40">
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
            <Select
              value={status}
              onValueChange={(v) => {
                setStatus(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full sm:w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todos</SelectItem>
                <SelectItem value="active">Activos</SelectItem>
                <SelectItem value="inactive">Inactivos</SelectItem>
              </SelectContent>
            </Select>
            {hasFilters && (
              <Button variant="ghost" onClick={resetFilters} className="col-span-2 sm:col-span-1">
                <X /> Limpiar
              </Button>
            )}
          </div>
        </div>

        {/* Tabla */}
        <div className={isFetching && !isLoading ? 'opacity-60 transition-opacity' : ''}>
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead className="pl-4">Usuario</TableHead>
                <TableHead className="hidden xl:table-cell">CI</TableHead>
                <TableHead className="hidden sm:table-cell">Rol</TableHead>
                <TableHead className="hidden lg:table-cell">Sede</TableHead>
                <TableHead className="hidden 2xl:table-cell">Celular</TableHead>
                <TableHead className="hidden md:table-cell">Estado</TableHead>
                <TableHead className="hidden 2xl:table-cell">Último ingreso</TableHead>
                <TableHead className="pr-4 text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading &&
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={8} className="px-4">
                      <Skeleton className="h-9 w-full" />
                    </TableCell>
                  </TableRow>
                ))}

              {data?.data.map((u) => {
                const locked = u.lockedUntil && new Date(u.lockedUntil) > new Date();
                return (
                  <TableRow key={u.id} className={!u.isActive ? 'text-muted-foreground' : undefined}>
                    <TableCell className="pl-4">
                      <div className="flex items-center gap-3">
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                          {initials(u)}
                        </div>
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 truncate font-medium text-foreground">
                            {fullName(u)}
                            {u.id === actor.id && (
                              <span className="text-xs font-normal text-muted-foreground">(tú)</span>
                            )}
                            {locked && <Lock className="size-3.5 text-red-500" aria-label="Bloqueado" />}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            @{u.username}
                          </p>
                          <Tag className={`mt-1 sm:hidden ${ROLE_BADGE_CLASS[u.role]}`}>
                            {ROLE_LABELS[u.role]}
                          </Tag>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="hidden xl:table-cell">{formatCi(u)}</TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <Tag className={ROLE_BADGE_CLASS[u.role]}>{ROLE_LABELS[u.role]}</Tag>
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">{u.location.name}</TableCell>
                    <TableCell className="hidden 2xl:table-cell">{u.phone}</TableCell>
                    <TableCell className="hidden md:table-cell">
                      <StatusBadge active={u.isActive} />
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground 2xl:table-cell">
                      {timeAgo(u.lastLoginAt)}
                    </TableCell>
                    <TableCell className="pr-4">
                      <div className="flex justify-end gap-0.5">
                        <IconAction label="Ver detalle" onClick={() => setViewing(u)}>
                          <Eye />
                        </IconAction>
                        {canEditUser(actor, u) && (
                          <IconAction label="Editar" onClick={() => openEdit(u)}>
                            <Pencil />
                          </IconAction>
                        )}
                        {canToggleUser(actor, u) && (
                          <IconAction
                            label={u.isActive ? 'Desactivar' : 'Activar'}
                            onClick={() => setToggling(u)}
                            className={
                              u.isActive
                                ? 'text-red-600 hover:bg-red-50 hover:text-red-700'
                                : 'text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700'
                            }
                          >
                            <Power />
                          </IconAction>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>

          {!isLoading && data?.data.length === 0 && (
            <EmptyState
              title="No se encontraron usuarios"
              description={hasFilters ? 'Prueba con otros filtros de búsqueda.' : undefined}
            />
          )}
        </div>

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

      <UserFormSheet open={formOpen} onOpenChange={setFormOpen} user={editing} />

      <UserDetailSheet
        user={viewing}
        onOpenChange={(o) => !o && setViewing(null)}
        onEdit={viewing && canEditUser(actor, viewing) ? openEdit : undefined}
      />

      <ConfirmDialog
        open={!!toggling}
        onOpenChange={(o) => !o && setToggling(null)}
        title={toggling?.isActive ? '¿Desactivar usuario?' : '¿Activar usuario?'}
        description={
          toggling
            ? toggling.isActive
              ? `${fullName(toggling)} no podrá ingresar al sistema y se cerrarán sus sesiones abiertas. Su historial se conserva.`
              : `${fullName(toggling)} podrá volver a ingresar al sistema.`
            : ''
        }
        confirmLabel={toggling?.isActive ? 'Desactivar' : 'Activar'}
        destructive={toggling?.isActive}
        loading={toggleMutation.isPending}
        onConfirm={() => toggling && toggleMutation.mutate(toggling)}
      />
    </>
  );
}
