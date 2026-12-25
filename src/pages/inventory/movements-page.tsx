import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Search, X } from 'lucide-react';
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
import { useDebounce } from '@/hooks/use-debounce';
import { api } from '@/lib/api';
import { dayEndIso, dayStartIso, formatDateTime, fullName } from '@/lib/format';
import { MOVEMENT_LABELS, fmt } from '@/lib/stock';
import { cn } from '@/lib/utils';
import type { Paginated, StockMovement } from '@/types';
import { useInventoryLocations } from './stock-page';

const ALL = 'all';
const PAGE_SIZE = 25;

const TYPE_TONE: Record<string, string> = {
  INITIAL: 'border-slate-200 bg-slate-50 text-slate-700',
  ENTRY: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  ADJUSTMENT: 'border-violet-200 bg-violet-50 text-violet-700',
  TRANSFER_OUT: 'border-orange-200 bg-orange-50 text-orange-700',
  TRANSFER_IN: 'border-sky-200 bg-sky-50 text-sky-700',
  TRANSFER_RETURN: 'border-slate-200 bg-slate-100 text-slate-700',
  RETURN: 'border-amber-200 bg-amber-50 text-amber-700',
};

/** Kardex: historial de todos los movimientos de stock */
export function MovementsPage() {
  const user = useCurrentUser();
  const isAdmin = user.role === 'ADMIN';
  const [search, setSearch] = useState('');
  const [locationId, setLocationId] = useState(ALL);
  const [type, setType] = useState(ALL);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounce(search);
  const { data: locations = [] } = useInventoryLocations();

  const params = {
    search: debouncedSearch || undefined,
    locationId: locationId === ALL ? undefined : locationId,
    type: type === ALL ? undefined : type,
    from: from ? dayStartIso(from) : undefined,
    to: to ? dayEndIso(to) : undefined,
    page,
    pageSize: PAGE_SIZE,
  };
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['inventory', 'movements', params],
    queryFn: async () => (await api.get<Paginated<StockMovement>>('/inventory/movements', { params })).data,
    placeholderData: keepPreviousData,
  });

  const withReset =
    (set: (v: string) => void) =>
    (v: string) => {
      set(v);
      setPage(1);
    };
  const hasFilters = !!search || locationId !== ALL || type !== ALL || !!from || !!to;

  return (
    <>
      <PageHeader
        title="Movimientos"
        description="Historial de cada entrada y salida de stock: quién, cuándo, cuánto y por qué. No se puede modificar."
      />
      <Card className="gap-0 overflow-hidden py-0">
        <div className="flex flex-col gap-3 border-b p-4 xl:flex-row xl:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => withReset(setSearch)(e.target.value)}
              placeholder="Buscar producto…"
              className="pl-9"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            {isAdmin && (
              <Select value={locationId} onValueChange={withReset(setLocationId)}>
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
            <Select value={type} onValueChange={withReset(setType)}>
              <SelectTrigger className="w-full sm:w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todo tipo</SelectItem>
                {Object.entries(MOVEMENT_LABELS).map(([v, l]) => (
                  <SelectItem key={v} value={v}>
                    {l}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input type="date" value={from} onChange={(e) => withReset(setFrom)(e.target.value)} className="sm:w-38" aria-label="Desde" />
            <Input type="date" value={to} onChange={(e) => withReset(setTo)(e.target.value)} className="sm:w-38" aria-label="Hasta" />
            {hasFilters && (
              <Button
                variant="ghost"
                onClick={() => {
                  setSearch('');
                  setLocationId(ALL);
                  setType(ALL);
                  setFrom('');
                  setTo('');
                  setPage(1);
                }}
              >
                <X /> Limpiar
              </Button>
            )}
          </div>
        </div>

        <div className={isFetching && !isLoading ? 'opacity-60 transition-opacity' : ''}>
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead className="pl-4">Fecha</TableHead>
                <TableHead>Producto</TableHead>
                {isAdmin && <TableHead className="hidden md:table-cell">Sede</TableHead>}
                <TableHead>Tipo</TableHead>
                <TableHead className="text-right">Cantidad</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Saldo</TableHead>
                <TableHead className="hidden lg:table-cell">Motivo / nota</TableHead>
                <TableHead className="hidden pr-4 xl:table-cell">Usuario</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading &&
                Array.from({ length: 8 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={8} className="px-4">
                      <Skeleton className="h-8 w-full" />
                    </TableCell>
                  </TableRow>
                ))}
              {data?.data.map((m) => {
                const parts = [
                  m.boxes ? `${m.boxes} caja(s)` : null,
                  m.packages ? `${m.packages} paq.` : null,
                  m.pieces && (m.boxes || m.packages) ? `${m.pieces} sueltas` : null,
                ].filter(Boolean);
                return (
                  <TableRow key={m.id}>
                    <TableCell className="pl-4 text-xs whitespace-nowrap">{formatDateTime(m.createdAt)}</TableCell>
                    <TableCell className="max-w-60 whitespace-normal">
                      <p className="font-mono text-xs text-muted-foreground">{m.product?.code}</p>
                      <p className="text-sm font-medium">{m.product?.name}</p>
                    </TableCell>
                    {isAdmin && <TableCell className="hidden md:table-cell">{m.location.name}</TableCell>}
                    <TableCell>
                      <Tag className={TYPE_TONE[m.type]}>{MOVEMENT_LABELS[m.type]}</Tag>
                    </TableCell>
                    <TableCell className="text-right">
                      <span
                        className={cn('font-semibold tabular-nums', m.quantity > 0 ? 'text-emerald-600' : 'text-red-600')}
                      >
                        {m.quantity > 0 ? '+' : ''}
                        {fmt(m.quantity)}
                      </span>
                      {parts.length > 0 && <p className="text-[11px] text-muted-foreground">{parts.join(' + ')}</p>}
                    </TableCell>
                    <TableCell className="hidden text-right tabular-nums sm:table-cell">{fmt(m.balanceAfter)}</TableCell>
                    <TableCell className="hidden max-w-56 text-xs whitespace-normal lg:table-cell">
                      {m.reason && <p className="font-medium">{m.reason}</p>}
                      {m.note && <p className="text-muted-foreground">{m.note}</p>}
                    </TableCell>
                    <TableCell className="hidden pr-4 text-xs xl:table-cell">
                      {m.user ? fullName(m.user) : '—'}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          {!isLoading && data?.data.length === 0 && <EmptyState title="Sin movimientos" />}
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
    </>
  );
}
