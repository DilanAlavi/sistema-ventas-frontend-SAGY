import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { CirclePlus, Search } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useCurrentUser } from '@/auth/auth-context';
import { EmptyState, ErrorAlert, PageHeader, Pagination, Tag } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useDebounce } from '@/hooks/use-debounce';
import { api, getErrorMessage } from '@/lib/api';
import { formatDay } from '@/lib/format';
import { formatBs } from '@/lib/pricing';
import { PAYMENT_STATE_META, PURCHASE_STATUS_META, purchaseNumber } from '@/lib/purchases';
import { cn } from '@/lib/utils';
import type { Paginated, Purchase, PurchaseStatus } from '@/types';
import { useAllLocations } from '../inventory/transfer-dialogs';
import { PurchaseDialog } from './purchase-dialog';

const ALL = 'all';

/** Historial de compras. Inventario ve las de su sede, sin montos */
export function PurchasesPage() {
  const isAdmin = useCurrentUser().role === 'ADMIN';
  const [url, setUrl] = useSearchParams();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(ALL);
  const [locationId, setLocationId] = useState(ALL);
  const [supplierId, setSupplierId] = useState(ALL);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const debounced = useDebounce(search);
  const { data: locations = [] } = useAllLocations();
  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers', 'all'],
    queryFn: async () =>
      (await api.get<Paginated<{ id: string; name: string }>>('/suppliers', { params: { pageSize: 100 } })).data.data,
  });

  const optional = (v: string) => (v === ALL || !v ? undefined : v);
  const params = {
    search: debounced || undefined,
    status: optional(status),
    locationId: optional(locationId),
    supplierId: optional(supplierId),
    from: optional(from),
    to: optional(to),
    page,
    pageSize: 20,
  };
  const { data, isLoading, error } = useQuery({
    queryKey: ['purchases', 'list', params],
    queryFn: async () => (await api.get<Paginated<Purchase>>('/purchases', { params })).data,
    placeholderData: keepPreviousData,
  });
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };
  const open = (id: string | null) => setUrl(id ? { ver: id } : {}, { replace: true });

  return (
    <>
      <PageHeader
        title="Historial de compras"
        description={isAdmin ? 'Todo lo que se compró: a quién, qué, cuándo llegó y cuánto falta pagar.' : 'Compras de tu sede.'}
        actions={
          <Button asChild>
            <Link to="/compras/nueva">
              <CirclePlus /> Nueva compra
            </Link>
          </Button>
        }
      />
      <ErrorAlert message={error ? getErrorMessage(error) : null} />
      <Card className="gap-0 overflow-hidden py-0">
        <div
          className={cn(
            'grid gap-2 border-b p-4 sm:grid-cols-2',
            isAdmin ? 'lg:grid-cols-[1.3fr_1fr_1fr_145px_145px]' : 'lg:grid-cols-[1.3fr_1fr_145px_145px]',
          )}
        >
          <div className="relative sm:col-span-full">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => reset(setSearch)(e.target.value)} placeholder="Buscar por COM-…, factura, proveedor o producto" className="pl-9" />
          </div>
          <Select value={supplierId} onValueChange={reset(setSupplierId)}>
            <SelectTrigger className="w-full" aria-label="Proveedor">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todos los proveedores</SelectItem>
              {suppliers.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {isAdmin && (
            <Select value={locationId} onValueChange={reset(setLocationId)}>
              <SelectTrigger className="w-full" aria-label="Sede">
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
            <SelectTrigger className="w-full" aria-label="Estado">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todos los estados</SelectItem>
              {(Object.keys(PURCHASE_STATUS_META) as PurchaseStatus[]).map((s) => (
                <SelectItem key={s} value={s}>
                  {PURCHASE_STATUS_META[s].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input type="date" value={from} max={to || undefined} onChange={(e) => reset(setFrom)(e.target.value)} aria-label="Desde" title="Desde" />
          <Input type="date" value={to} min={from || undefined} onChange={(e) => reset(setTo)(e.target.value)} aria-label="Hasta" title="Hasta" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Compra</th>
                <th className="hidden px-3 py-2.5 font-medium md:table-cell">Productos</th>
                <th className="hidden px-3 py-2.5 font-medium lg:table-cell">Destino</th>
                <th className="hidden px-3 py-2.5 font-medium sm:table-cell">Estado</th>
                {isAdmin && <th className="px-3 py-2.5 text-right font-medium">Total</th>}
                {isAdmin && <th className="hidden px-3 py-2.5 text-right font-medium sm:table-cell">Por pagar</th>}
                <th className="w-10 px-3" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {isLoading &&
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={7} className="px-4 py-2">
                      <Skeleton className="h-10 w-full" />
                    </td>
                  </tr>
                ))}
              {data?.data.map((p) => {
                const status = PURCHASE_STATUS_META[p.status];
                const names = p.items.map((i) => i.product.name);
                return (
                  <tr key={p.id} className={p.status === 'CANCELLED' ? 'text-muted-foreground' : undefined}>
                    <td className="px-4 py-2.5">
                      <p className="font-medium">{p.supplier.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {purchaseNumber(p.number)} · {formatDay(p.date)}
                        {p.invoiceNumber && ` · Fact. ${p.invoiceNumber}`}
                      </p>
                      <Tag className={`mt-1 sm:hidden ${status.className}`}>{status.label}</Tag>
                    </td>
                    <td className="hidden max-w-64 px-3 py-2.5 md:table-cell">
                      <p className="truncate">{names[0]}</p>
                      {names.length > 1 && <p className="text-xs text-muted-foreground">y {names.length - 1} más</p>}
                    </td>
                    <td className="hidden px-3 py-2.5 lg:table-cell">{p.location.name}</td>
                    <td className="hidden px-3 py-2.5 sm:table-cell">
                      <Tag className={status.className}>{status.label}</Tag>
                      {p.hasDifferences && <p className="mt-0.5 text-xs text-amber-700">Con diferencias</p>}
                    </td>
                    {isAdmin && (
                      <td className="px-3 py-2.5 text-right font-semibold whitespace-nowrap tabular-nums">
                        {p.total ? formatBs(p.total) : p.status === 'CANCELLED' ? '—' : <span className="text-xs text-amber-700">Faltan costos</span>}
                      </td>
                    )}
                    {isAdmin && (
                      <td className="hidden px-3 py-2.5 text-right whitespace-nowrap tabular-nums sm:table-cell">
                        {p.paymentState ? (
                          <>
                            {p.paymentState !== 'PAID' && <p>{formatBs(p.due)}</p>}
                            <Tag className={PAYMENT_STATE_META[p.paymentState].className}>{PAYMENT_STATE_META[p.paymentState].label}</Tag>
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                    )}
                    <td className="px-3 py-2.5">
                      <Button size="sm" variant="outline" onClick={() => open(p.id)}>
                        Ver
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!isLoading && data?.data.length === 0 && <EmptyState title="No hay compras con estos filtros" />}
        {data && data.total > 0 && (
          <Pagination page={data.page} totalPages={data.totalPages} total={data.total} pageSize={data.pageSize} onPageChange={setPage} />
        )}
      </Card>
      <PurchaseDialog purchaseId={url.get('ver')} onClose={() => open(null)} />
    </>
  );
}
