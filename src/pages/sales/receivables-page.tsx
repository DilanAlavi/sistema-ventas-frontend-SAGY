import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AlertTriangle, HandCoins, Search, Users } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { EmptyState, ErrorAlert, PageHeader, Pagination, Tag } from '@/components/common';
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
import { api, getErrorMessage } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { formatBs } from '@/lib/pricing';
import { cn } from '@/lib/utils';
import type { ReceivablesResponse } from '@/types';
import { AccountDialog } from './credit-components';

const ALL = 'all';

/** Clientes que deben: saldo, vencido, atraso y último pago */
export function ReceivablesPage() {
  // Filtros iniciales desde la dirección (enlaces del Inicio)
  const [url] = useSearchParams();
  const [search, setSearch] = useState('');
  const [locationId, setLocationId] = useState(url.get('sede') ?? ALL);
  const [overdue, setOverdue] = useState(url.get('vencidas') === '1');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const debounced = useDebounce(search);

  const params = {
    search: debounced || undefined,
    locationId: locationId === ALL ? undefined : locationId,
    overdue: overdue || undefined,
    page,
    pageSize: 20,
  };
  const { data, isLoading, error } = useQuery({
    queryKey: ['receivables', 'list', params],
    queryFn: async () => (await api.get<ReceivablesResponse>('/receivables', { params })).data,
    placeholderData: keepPreviousData,
  });
  const { data: locations = [] } = useQuery({
    queryKey: ['receivables', 'locations'],
    queryFn: async () => (await api.get<{ id: string; name: string }[]>('/receivables/locations')).data,
  });
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };
  const cards = [
    { icon: Users, tone: 'bg-sky-100 text-sky-700', value: data?.summary.customers, label: 'Clientes con deuda' },
    { icon: HandCoins, tone: 'bg-violet-100 text-violet-700', value: data && formatBs(data.summary.balance), label: 'Por cobrar' },
    { icon: AlertTriangle, tone: 'bg-red-100 text-red-700', value: data && formatBs(data.summary.overdue), label: 'Vencido' },
  ];

  return (
    <>
      <PageHeader title="Cuentas por cobrar" description="Clientes que compraron a crédito y todavía deben. Primero los más atrasados." />
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        {cards.map((c) => (
          <Card key={c.label} className="flex-row items-center gap-4 p-4">
            <div className={cn('flex size-11 shrink-0 items-center justify-center rounded-xl', c.tone)}>
              <c.icon className="size-5" />
            </div>
            <div>
              <p className="text-2xl font-semibold tabular-nums">{c.value ?? '—'}</p>
              <p className="text-sm text-muted-foreground">{c.label}</p>
            </div>
          </Card>
        ))}
      </div>
      <ErrorAlert message={error ? getErrorMessage(error) : null} />
      <Card className="gap-0 overflow-hidden py-0">
        <div className="flex flex-col gap-2 border-b p-4 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => reset(setSearch)(e.target.value)} placeholder="Buscar por nombre, CI/NIT o celular…" className="pl-9" />
          </div>
          <Select value={locationId} onValueChange={reset(setLocationId)}>
            <SelectTrigger className="w-full sm:w-48" aria-label="Sede">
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
          <Button variant={overdue ? 'default' : 'outline'} aria-pressed={overdue} onClick={() => reset(setOverdue)(!overdue)}>
            <AlertTriangle /> Solo vencidos
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Cliente</th>
                <th className="px-3 py-2.5 text-right font-medium">Debe</th>
                <th className="hidden px-3 py-2.5 text-right font-medium sm:table-cell">Vencido</th>
                <th className="hidden px-3 py-2.5 font-medium md:table-cell">Atraso</th>
                <th className="hidden px-3 py-2.5 font-medium lg:table-cell">Último pago</th>
                <th className="w-10 px-3" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {isLoading &&
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={6} className="px-4 py-2">
                      <Skeleton className="h-8 w-full" />
                    </td>
                  </tr>
                ))}
              {data?.data.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-2.5">
                    <p className="font-medium">{c.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {c.sales} venta(s){c.phone && ` · Cel. ${c.phone}`}
                    </p>
                    {c.daysLate > 0 && <p className="text-xs font-medium text-red-700 sm:hidden">Vencido {formatBs(c.overdue)}</p>}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold whitespace-nowrap tabular-nums">{formatBs(c.balance)}</td>
                  <td className={cn('hidden px-3 py-2.5 text-right whitespace-nowrap tabular-nums sm:table-cell', Number(c.overdue) > 0 && 'font-semibold text-red-700')}>
                    {formatBs(c.overdue)}
                  </td>
                  <td className="hidden px-3 py-2.5 md:table-cell">
                    {c.daysLate > 0 ? (
                      <Tag className="border-red-200 bg-red-50 text-red-700">{c.daysLate} día(s)</Tag>
                    ) : (
                      <Tag className="border-emerald-200 bg-emerald-50 text-emerald-700">Al día</Tag>
                    )}
                  </td>
                  <td className="hidden px-3 py-2.5 lg:table-cell">
                    {c.lastPayment ? `${formatDate(c.lastPayment.createdAt)} · ${formatBs(c.lastPayment.amount)}` : 'Nunca'}
                  </td>
                  <td className="px-3 py-2.5">
                    <Button size="sm" variant="outline" onClick={() => setSelected(c.id)}>
                      Ver cuenta
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!isLoading && data?.data.length === 0 && <EmptyState title="Nadie debe con estos filtros" />}
        {data && data.total > 0 && (
          <Pagination page={data.page} totalPages={data.totalPages} total={data.total} pageSize={data.pageSize} onPageChange={setPage} />
        )}
      </Card>
      <AccountDialog customerId={selected} onClose={() => setSelected(null)} />
    </>
  );
}
