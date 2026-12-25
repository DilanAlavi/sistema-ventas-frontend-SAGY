import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { EmptyState, ErrorAlert, PageHeader, Pagination } from '@/components/common';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { api, getErrorMessage } from '@/lib/api';
import { formatBs } from '@/lib/pricing';
import { PAYMENT_METHOD_LABELS } from '@/lib/purchases';
import type { Paginated, SupplierPayment, SupplierPaymentMethod } from '@/types';
import { PaymentList } from './payment-list';

const ALL = 'all';

/** Historial completo de pagos a proveedores */
export function SupplierPaymentsPage() {
  const [supplierId, setSupplierId] = useState(ALL);
  const [method, setMethod] = useState(ALL);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [cancelled, setCancelled] = useState(false);
  const [page, setPage] = useState(1);
  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers', 'all'],
    queryFn: async () =>
      (await api.get<Paginated<{ id: string; name: string }>>('/suppliers', { params: { pageSize: 100 } })).data.data,
  });
  const params = {
    supplierId: supplierId === ALL ? undefined : supplierId,
    method: method === ALL ? undefined : method,
    from: from || undefined,
    to: to || undefined,
    cancelled: cancelled || undefined,
    page,
    pageSize: 20,
  };
  const { data, isLoading, error } = useQuery({
    queryKey: ['supplier-payments', 'list', params],
    queryFn: async () => (await api.get<Paginated<SupplierPayment> & { totalPaid: string }>('/supplier-payments', { params })).data,
    placeholderData: keepPreviousData,
  });
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };
  return (
    <>
      <PageHeader title="Pagos a proveedores" description="Todos los pagos hechos, con su comprobante." />
      <ErrorAlert message={error ? getErrorMessage(error) : null} />
      <Card className="gap-0 overflow-hidden py-0">
        <div className="grid gap-2 border-b p-4 sm:grid-cols-2 lg:grid-cols-[1fr_180px_160px_160px_auto] lg:items-center">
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
          <Select value={method} onValueChange={reset(setMethod)}>
            <SelectTrigger className="w-full" aria-label="Método">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todos los métodos</SelectItem>
              {(Object.keys(PAYMENT_METHOD_LABELS) as SupplierPaymentMethod[]).map((m) => (
                <SelectItem key={m} value={m}>
                  {PAYMENT_METHOD_LABELS[m]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input type="date" value={from} max={to || undefined} onChange={(e) => reset(setFrom)(e.target.value)} aria-label="Desde" title="Desde" />
          <Input type="date" value={to} min={from || undefined} onChange={(e) => reset(setTo)(e.target.value)} aria-label="Hasta" title="Hasta" />
          <label className="flex items-center gap-2 text-sm whitespace-nowrap">
            <input type="checkbox" checked={cancelled} onChange={(e) => reset(setCancelled)(e.target.checked)} className="size-4 accent-sky-500" /> Ver anulados
          </label>
        </div>
        {data && data.total > 0 && (
          <p className="flex justify-between border-b bg-muted/40 px-4 py-2 text-sm">
            <span className="text-muted-foreground">Total pagado con estos filtros</span>
            <b className="tabular-nums">{formatBs(data.totalPaid)}</b>
          </p>
        )}
        {isLoading && <Skeleton className="m-4 h-24" />}
        {data && <PaymentList payments={data.data} showSupplier />}
        {data?.total === 0 && <EmptyState title="No hay pagos con estos filtros" />}
        {data && data.total > 0 && (
          <Pagination page={data.page} totalPages={data.totalPages} total={data.total} pageSize={data.pageSize} onPageChange={setPage} />
        )}
      </Card>
    </>
  );
}
