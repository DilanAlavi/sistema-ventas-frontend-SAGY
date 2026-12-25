import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Eye, FileDown, Receipt, Search, Settings2, TrendingUp, Undo2, X } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useCurrentUser } from '@/auth/auth-context';
import { EmptyState, PageHeader, Pagination } from '@/components/common';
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
import { useDebounce } from '@/hooks/use-debounce';
import { api } from '@/lib/api';
import { formatTime, fullName, todayBolivia } from '@/lib/format';
import { isManager } from '@/lib/permissions';
import { formatBs } from '@/lib/pricing';
import { downloadSalePdf, saleNumber } from '@/lib/sales';
import { cn } from '@/lib/utils';
import type { SalesListResponse, SellingLocation } from '@/types';
import { ReturnDialog } from './return-components';
import { SaleDetailDialog, SaleStatusTag } from './sale-detail';

const ALL = 'all';
const PAGE_SIZE = 20;

/** Interruptor (solo Admin): las ventas descuentan stock o no */
function StockSetting() {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: ['settings'],
    queryFn: async () => (await api.get<{ deductStockOnSale: boolean }>('/settings')).data,
  });
  const mutation = useMutation({
    mutationFn: async (value: boolean) => (await api.put('/settings/deduct-stock-on-sale', { value })).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['settings'] }),
  });
  const on = !!data?.deductStockOnSale;
  return (
    <button
      type="button"
      disabled={!data || mutation.isPending}
      onClick={() => {
        const msg = on
          ? '¿Dejar de descontar stock en las ventas?'
          : '¿Empezar a descontar stock en cada venta? Hazlo solo cuando el inventario real esté confirmado.';
        if (window.confirm(msg)) mutation.mutate(!on);
      }}
      className={cn('flex items-center gap-3 rounded-lg border px-3 py-2 text-left text-sm', on ? 'border-sky-500 bg-sky-50' : 'bg-card')}
    >
      <Settings2 className="size-4 text-muted-foreground" />
      <span>
        <span className="block font-medium">Descontar stock al vender</span>
        <span className="block text-xs text-muted-foreground">{on ? 'Activado' : 'Desactivado (inventario sin confirmar)'}</span>
      </span>
      <span className={cn('ml-2 flex h-5 w-9 shrink-0 items-center rounded-full p-0.5', on ? 'justify-end bg-sky-500' : 'justify-start bg-muted-foreground/30')}>
        <span className="size-4 rounded-full bg-white shadow" />
      </span>
    </button>
  );
}

export function SalesDayPage() {
  const user = useCurrentUser();
  const isAdmin = user.role === 'ADMIN';
  // Filtros iniciales desde la dirección (enlaces del Inicio)
  const [url] = useSearchParams();
  const [date, setDate] = useState(url.get('fecha') ?? todayBolivia());
  const [locationId, setLocationId] = useState(url.get('sede') ?? ALL);
  const [status, setStatus] = useState(ALL);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const [returning, setReturning] = useState<string | null>(null);
  const manager = isManager(user.role);
  const debounced = useDebounce(search);

  const { data: locations = [] } = useQuery({
    queryKey: ['sales', 'locations'],
    queryFn: async () => (await api.get<SellingLocation[]>('/sales/locations')).data,
    enabled: isAdmin,
  });

  const params = {
    date,
    locationId: isAdmin && locationId !== ALL ? locationId : undefined,
    status: status === ALL ? undefined : status,
    search: debounced || undefined,
    page,
    pageSize: PAGE_SIZE,
  };
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['sales', 'list', params],
    queryFn: async () => (await api.get<SalesListResponse>('/sales', { params })).data,
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };
  const isToday = date === todayBolivia();

  return (
    <>
      <PageHeader
        title={isToday ? 'Ventas del día' : 'Ventas'}
        description={isAdmin ? 'Ventas de todas las sedes.' : manager ? `Ventas de ${user.location.name}.` : 'Tus ventas de hoy.'}
        actions={isAdmin && <StockSetting />}
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <Card className="flex-row items-center gap-4 p-4">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
            <Receipt className="size-5" />
          </div>
          <div>
            <p className="text-2xl font-semibold tabular-nums">{data?.summary.completedCount ?? '—'}</p>
            <p className="text-sm text-muted-foreground">Ventas</p>
          </div>
        </Card>
        <Card className="flex-row items-center gap-4 p-4">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <TrendingUp className="size-5" />
          </div>
          <div>
            <p className="text-2xl font-semibold tabular-nums">{data ? formatBs(data.summary.netTotal) : '—'}</p>
            <p className="text-sm text-muted-foreground">
              {data && data.summary.returnsCount > 0
                ? `Vendido ${formatBs(data.summary.completedTotal)} − devuelto ${formatBs(data.summary.returnsTotal)}`
                : 'Total vendido'}
              {data && Number(data.summary.creditTotal) > 0 && (
                <span className="block text-violet-700">A crédito {formatBs(data.summary.creditTotal)}</span>
              )}
            </p>
          </div>
        </Card>
        <Card className="flex-row items-center gap-4 p-4">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-700">
            <Ban className="size-5" />
          </div>
          <div>
            <p className="text-2xl font-semibold tabular-nums">{data?.summary.cancelledCount ?? '—'}</p>
            <p className="text-sm text-muted-foreground">Anuladas</p>
          </div>
        </Card>
      </div>

      {manager && data && data.summary.bySeller.length > 0 && (
        <Card className="mb-5 gap-2 p-4">
          <p className="text-sm font-semibold">Por vendedor</p>
          <div className="flex flex-wrap gap-2">
            {data.summary.bySeller.map((s) => (
              <div key={s.seller.id} className="rounded-lg border px-3 py-1.5 text-sm">
                <b>{fullName(s.seller)}</b>
                <span className="ml-2 text-muted-foreground">
                  {s.count} venta(s) · {formatBs(s.total)}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card className="gap-0 overflow-hidden py-0">
        <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center">
          {manager && (
            <Input type="date" value={date} onChange={(e) => reset(setDate)(e.target.value || todayBolivia())} className="lg:w-44" />
          )}
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => reset(setSearch)(e.target.value)} placeholder="Buscar por N° de venta, cliente o CI/NIT…" className="pl-9" />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            {isAdmin && (
              <Select value={locationId} onValueChange={reset(setLocationId)}>
                <SelectTrigger className="w-full sm:w-44">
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
            <Select value={status} onValueChange={reset(setStatus)}>
              <SelectTrigger className="w-full sm:w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todas</SelectItem>
                <SelectItem value="COMPLETED">Completadas</SelectItem>
                <SelectItem value="CANCELLED">Anuladas</SelectItem>
              </SelectContent>
            </Select>
            {(search || status !== ALL || locationId !== ALL || !isToday) && (
              <Button
                variant="ghost"
                onClick={() => {
                  setSearch('');
                  setStatus(ALL);
                  setLocationId(ALL);
                  setDate(todayBolivia());
                  setPage(1);
                }}
              >
                <X /> Hoy
              </Button>
            )}
          </div>
        </div>

        <div className={cn('overflow-x-auto', isFetching && !isLoading && 'opacity-60 transition-opacity')}>
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Venta</th>
                <th className="px-3 py-2.5 font-medium">Hora</th>
                <th className="px-3 py-2.5 font-medium">Cliente</th>
                {isAdmin && <th className="hidden px-3 py-2.5 font-medium md:table-cell">Sede</th>}
                <th className="hidden px-3 py-2.5 font-medium lg:table-cell">Vendedor</th>
                <th className="px-3 py-2.5 text-right font-medium">Total</th>
                <th className="hidden px-3 py-2.5 font-medium sm:table-cell">Estado</th>
                <th className="px-3 py-2.5 text-right font-medium">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {isLoading &&
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={8} className="px-4 py-2">
                      <Skeleton className="h-8 w-full" />
                    </td>
                  </tr>
                ))}
              {data?.data.map((s) => (
                <tr key={s.id} className={cn(s.status === 'CANCELLED' && 'text-muted-foreground')}>
                  <td className="px-4 py-2 font-mono font-semibold">{saleNumber(s.number)}</td>
                  <td className="px-3 py-2 tabular-nums">{formatTime(s.createdAt).slice(0, 5)}</td>
                  <td className="max-w-56 px-3 py-2">
                    <p className="truncate font-medium">{s.customerName}</p>
                    <p className="text-xs text-muted-foreground">
                      {s.priceListName} · {s._count?.items ?? 0} producto(s)
                    </p>
                  </td>
                  {isAdmin && <td className="hidden px-3 py-2 md:table-cell">{s.location.name}</td>}
                  <td className="hidden px-3 py-2 lg:table-cell">{fullName(s.seller)}</td>
                  <td className={cn('px-3 py-2 text-right font-semibold tabular-nums', s.status === 'CANCELLED' && 'line-through')}>
                    {Number(s.total).toFixed(2)}
                    {Number(s.creditAmount) > 0 && (
                      <span className="block text-xs font-medium text-violet-700">A crédito: {formatBs(s.creditAmount)}</span>
                    )}
                    {Number(s.returnedTotal) > 0 && (
                      <span className="block text-xs font-medium text-amber-700">Devuelto: {formatBs(s.returnedTotal)}</span>
                    )}
                  </td>
                  <td className="hidden px-3 py-2 sm:table-cell">
                    <SaleStatusTag status={s.status} />
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-0.5">
                      {manager && s.status === 'COMPLETED' && Number(s.returnedTotal) < Number(s.total) && (
                        <Button variant="ghost" size="icon-sm" onClick={() => setReturning(s.id)} aria-label="Devolver" title="Devolver productos">
                          <Undo2 />
                        </Button>
                      )}
                      <Button variant="ghost" size="icon-sm" onClick={() => void downloadSalePdf(s)} aria-label="Descargar PDF" title="Descargar nota (PDF)">
                        <FileDown />
                      </Button>
                      <Button variant="ghost" size="icon-sm" onClick={() => setSelected(s.id)} aria-label="Ver detalle" title="Ver detalle">
                        <Eye />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!isLoading && data?.data.length === 0 && <EmptyState title="No hay ventas en esta fecha" />}
        </div>
        {data && data.total > 0 && (
          <Pagination page={data.page} totalPages={data.totalPages} total={data.total} pageSize={data.pageSize} onPageChange={setPage} />
        )}
      </Card>

      <SaleDetailDialog
        saleId={selected}
        onClose={() => setSelected(null)}
        onReturn={(id) => {
          setSelected(null);
          setReturning(id);
        }}
      />
      <ReturnDialog saleId={returning} onClose={() => setReturning(null)} />
    </>
  );
}
