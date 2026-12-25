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
import { formatDate, formatDay, fullName } from '@/lib/format';
import { formatBs } from '@/lib/pricing';
import { QUOTE_STATE_META, quoteNumber } from '@/lib/quotes';
import { cn } from '@/lib/utils';
import type { Paginated, Quote, QuoteState, SellingLocation, UserSummary } from '@/types';
import { QuoteDialog } from './quote-dialog';

const ALL = 'all';

export function QuotesPage() {
  const user = useCurrentUser();
  const isAdmin = user.role === 'ADMIN';
  const [url, setUrl] = useSearchParams();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(url.get('estado') ?? ALL);
  const [locationId, setLocationId] = useState(url.get('sede') ?? ALL);
  const [userId, setUserId] = useState(url.get('vendedor') ?? ALL);
  const [from, setFrom] = useState(url.get('desde') ?? '');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const debounced = useDebounce(search);
  const { data: locations = [] } = useQuery({
    queryKey: ['sales', 'locations'],
    queryFn: async () => (await api.get<SellingLocation[]>('/sales/locations')).data,
    enabled: isAdmin,
  });

  const optional = (v: string) => (v === ALL || !v ? undefined : v);
  const params = {
    search: debounced || undefined,
    status: optional(status),
    locationId: optional(locationId),
    userId: optional(userId),
    from: optional(from),
    to: optional(to),
    page,
    pageSize: 20,
  };
  const { data, isLoading, error } = useQuery({
    queryKey: ['quotes', 'list', params],
    queryFn: async () => (await api.get<Paginated<Quote> & { sellers: UserSummary[] }>('/quotes', { params })).data,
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
        title="Cotizaciones"
        description={isAdmin ? 'Precios ofrecidos a clientes en todas las sedes.' : `Precios ofrecidos a clientes en ${user.location.name}.`}
        actions={
          <Button asChild>
            <Link to="/ventas/cotizaciones/nueva">
              <CirclePlus /> Nueva cotización
            </Link>
          </Button>
        }
      />
      <ErrorAlert message={error ? getErrorMessage(error) : null} />
      <Card className="gap-0 overflow-hidden py-0">
        <div
          className={cn(
            'grid grid-cols-2 gap-2 border-b p-4',
            isAdmin ? 'lg:grid-cols-[1fr_1fr_1fr_145px_145px]' : 'lg:grid-cols-[1fr_1fr_145px_145px]',
          )}
        >
          <div className="relative col-span-full">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => reset(setSearch)(e.target.value)} placeholder="Buscar por COT-…, cliente, CI/NIT o celular" className="pl-9" />
          </div>
          <Select value={status} onValueChange={reset(setStatus)}>
            <SelectTrigger className="w-full" aria-label="Estado">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todos los estados</SelectItem>
              {(Object.keys(QUOTE_STATE_META) as QuoteState[]).map((s) => (
                <SelectItem key={s} value={s}>
                  {QUOTE_STATE_META[s].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={userId} onValueChange={reset(setUserId)}>
            <SelectTrigger className="w-full" aria-label="Vendedor">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todos los vendedores</SelectItem>
              {data?.sellers.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {fullName(s)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {isAdmin && (
            <Select
              value={locationId}
              onValueChange={(v) => {
                reset(setLocationId)(v);
                setUserId(ALL);
              }}
            >
              <SelectTrigger className="col-span-full w-full lg:col-span-1" aria-label="Sede">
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
          <Input type="date" value={from} max={to || undefined} onChange={(e) => reset(setFrom)(e.target.value)} aria-label="Desde" title="Desde" />
          <Input type="date" value={to} min={from || undefined} onChange={(e) => reset(setTo)(e.target.value)} aria-label="Hasta" title="Hasta" />
        </div>
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5 font-medium">Cotización</th>
              {isAdmin && <th className="hidden px-3 py-2.5 font-medium lg:table-cell">Sede</th>}
              <th className="hidden px-3 py-2.5 font-medium md:table-cell">Vendedor</th>
              <th className="hidden px-3 py-2.5 font-medium sm:table-cell">Estado</th>
              <th className="px-3 py-2.5 text-right font-medium">Total</th>
              <th className="w-10 px-3" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {isLoading &&
              Array.from({ length: 4 }).map((_, i) => (
                <tr key={i}>
                  <td colSpan={6} className="px-4 py-2">
                    <Skeleton className="h-10 w-full" />
                  </td>
                </tr>
              ))}
            {data?.data.map((q) => {
              const state = QUOTE_STATE_META[q.state];
              const until =
                q.state === 'CONVERTED' && q.sale
                  ? `VTA-${String(q.sale.number).padStart(6, '0')}`
                  : q.state === 'CANCELLED'
                    ? null
                    : `${q.state === 'EXPIRED' ? 'venció' : 'hasta'} ${formatDay(q.validUntil)}`;
              return (
                <tr key={q.id} className={q.state === 'CANCELLED' ? 'text-muted-foreground' : undefined}>
                  <td className="px-4 py-2.5">
                    <p className="font-medium break-words">{q.customerName}</p>
                    <p className="text-xs text-muted-foreground">
                      {quoteNumber(q.number)} · {formatDate(q.createdAt)} · {q._count?.items ?? 0} producto(s)
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground sm:hidden">
                      <Tag className={state.className}>{state.label}</Tag> {until}
                    </p>
                  </td>
                  {isAdmin && <td className="hidden px-3 py-2.5 lg:table-cell">{q.location.name}</td>}
                  <td className="hidden px-3 py-2.5 md:table-cell">{fullName(q.user)}</td>
                  <td className="hidden px-3 py-2.5 sm:table-cell">
                    <Tag className={state.className}>{state.label}</Tag>
                    {until && <p className="mt-0.5 text-xs text-muted-foreground">{until}</p>}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold whitespace-nowrap tabular-nums">{formatBs(q.total)}</td>
                  <td className="px-3 py-2.5">
                    <Button size="sm" variant="outline" onClick={() => open(q.id)}>
                      Ver
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!isLoading && data?.data.length === 0 && <EmptyState title="No hay cotizaciones con estos filtros" />}
        {data && data.total > 0 && (
          <Pagination page={data.page} totalPages={data.totalPages} total={data.total} pageSize={data.pageSize} onPageChange={setPage} />
        )}
      </Card>
      <QuoteDialog quoteId={url.get('ver')} onClose={() => open(null)} />
    </>
  );
}
