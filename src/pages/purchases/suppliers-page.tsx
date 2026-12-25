import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { Pencil, Plus, Power, Search } from 'lucide-react';
import { useState } from 'react';
import { useCurrentUser } from '@/auth/auth-context';
import { EmptyState, ErrorAlert, PageHeader, Pagination, StatusBadge } from '@/components/common';
import { ConfirmDialog } from '@/components/feedback/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useDebounce } from '@/hooks/use-debounce';
import { api, getErrorMessage } from '@/lib/api';
import { formatBs } from '@/lib/pricing';
import { cn } from '@/lib/utils';
import type { Paginated, Supplier } from '@/types';
import { SupplierAccountDialog } from './supplier-account-dialog';
import { SupplierFormDialog } from './supplier-form-dialog';
import { useRefreshPurchases } from './use-refresh-purchases';

export function SuppliersPage() {
  const isAdmin = useCurrentUser().role === 'ADMIN';
  const refresh = useRefreshPurchases();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('active');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<{ supplier: Supplier | null } | null>(null);
  const [toggling, setToggling] = useState<Supplier | null>(null);
  const [account, setAccount] = useState<string | null>(null);
  const debounced = useDebounce(search);
  const params = { search: debounced || undefined, status: status === 'all' ? undefined : status, page, pageSize: 20 };
  const { data, isLoading, error } = useQuery({
    queryKey: ['suppliers', 'list', params],
    queryFn: async () => (await api.get<Paginated<Supplier>>('/suppliers', { params })).data,
    placeholderData: keepPreviousData,
  });
  const toggle = useMutation({
    mutationFn: async (s: Supplier) => api.patch(`/suppliers/${s.id}/status`, { isActive: !s.isActive }),
    onSuccess: refresh,
    onSettled: () => setToggling(null),
  });
  return (
    <>
      <PageHeader
        title="Proveedores"
        description={isAdmin ? 'A quién se le compra, cuánto y cuánto se le debe.' : 'A quién se le compra.'}
        actions={
          <Button onClick={() => setForm({ supplier: null })}>
            <Plus /> Nuevo proveedor
          </Button>
        }
      />
      <ErrorAlert message={error || toggle.error ? getErrorMessage(error ?? toggle.error) : null} />
      <Card className="gap-0 overflow-hidden py-0">
        <div className="flex flex-col gap-2 border-b p-4 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar por nombre, NIT/CI, celular o ciudad…"
              className="pl-9"
            />
          </div>
          <Select
            value={status}
            onValueChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-full sm:w-40" aria-label="Estado">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="active">Activos</SelectItem>
              <SelectItem value="inactive">Inactivos</SelectItem>
              <SelectItem value="all">Todos</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {isLoading && <Skeleton className="m-4 h-24" />}
        <ul className="divide-y">
          {data?.data.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
              <div className="min-w-48 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  {s.name} {!s.isActive && <StatusBadge active={false} />}
                </p>
                <p className="text-xs text-muted-foreground">
                  {[s.documentNumber && `NIT/CI ${s.documentNumber}`, s.phone && `Cel. ${s.phone}`, s.city, s.contact].filter(Boolean).join(' · ') || 'Sin más datos'}
                </p>
              </div>
              {isAdmin && (
                <div className="flex gap-6 text-right text-sm tabular-nums">
                  <div>
                    <p className="text-xs text-muted-foreground">Comprado</p>
                    <p className="font-medium">{formatBs(s.purchased)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Le debemos</p>
                    <p className={cn('font-semibold', Number(s.due) > 0 && 'text-red-700')}>{formatBs(s.due)}</p>
                  </div>
                </div>
              )}
              <div className="flex gap-1">
                {isAdmin && (
                  <Button size="sm" variant="outline" onClick={() => setAccount(s.id)}>
                    Ver ficha
                  </Button>
                )}
                <Button size="icon-sm" variant="ghost" title="Editar" aria-label={`Editar ${s.name}`} onClick={() => setForm({ supplier: s })}>
                  <Pencil />
                </Button>
                {isAdmin && (
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    title={s.isActive ? 'Desactivar' : 'Activar'}
                    aria-label={`${s.isActive ? 'Desactivar' : 'Activar'} ${s.name}`}
                    onClick={() => setToggling(s)}
                  >
                    <Power className={s.isActive ? 'text-destructive' : 'text-emerald-600'} />
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
        {data?.total === 0 && <EmptyState title="No hay proveedores con estos filtros" />}
        {data && data.total > 0 && (
          <Pagination page={data.page} totalPages={data.totalPages} total={data.total} pageSize={data.pageSize} onPageChange={setPage} />
        )}
      </Card>
      <SupplierFormDialog open={!!form} onOpenChange={(o) => !o && setForm(null)} supplier={form?.supplier} />
      <SupplierAccountDialog supplierId={account} onClose={() => setAccount(null)} />
      <ConfirmDialog
        open={!!toggling}
        onOpenChange={(o) => !o && setToggling(null)}
        title={toggling?.isActive ? '¿Desactivar proveedor?' : '¿Activar proveedor?'}
        description={
          toggling?.isActive
            ? `${toggling.name} ya no aparecerá al registrar compras. Su historial y su saldo se conservan.`
            : `${toggling?.name ?? ''} volverá a aparecer al registrar compras.`
        }
        confirmLabel={toggling?.isActive ? 'Desactivar' : 'Activar'}
        destructive={toggling?.isActive}
        loading={toggle.isPending}
        onConfirm={() => toggle.mutate(toggling!)}
      />
    </>
  );
}
