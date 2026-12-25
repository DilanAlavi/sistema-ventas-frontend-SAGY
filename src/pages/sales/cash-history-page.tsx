import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Eye, FileDown, X } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useCurrentUser } from '@/auth/auth-context';
import { EmptyState, ErrorAlert, PageHeader, Pagination } from '@/components/common';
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
import { api, getErrorMessage } from '@/lib/api';
import { cashNumber } from '@/lib/cash';
import { dayEndIso, dayStartIso, formatDateTime, fullName } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { CashSessionRow, Paginated, SellingLocation, UserSummary } from '@/types';
import { CashDetailDialog, CashStatusTag, Difference, downloadCashPdf } from './cash-components';

const ALL = 'all';
const PAGE_SIZE = 20;

export function CashHistoryPage() {
  const user = useCurrentUser();
  const isAdmin = user.role === 'ADMIN';
  // Filtros iniciales desde la dirección (enlaces del Inicio)
  const [url] = useSearchParams();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [locationId, setLocationId] = useState(url.get('sede') ?? ALL);
  const [status, setStatus] = useState(url.get('estado') ?? ALL);
  const [userId, setUserId] = useState(ALL);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(url.get('ver'));

  const { data: locations = [] } = useQuery({
    queryKey: ['sales', 'locations'],
    queryFn: async () => (await api.get<SellingLocation[]>('/sales/locations')).data,
    enabled: isAdmin,
  });
  const { data: users = [] } = useQuery({
    queryKey: ['cash', 'users'],
    queryFn: async () => (await api.get<UserSummary[]>('/cash/users')).data,
  });

  const params = {
    from: from ? dayStartIso(from) : undefined,
    to: to ? dayEndIso(to) : undefined,
    locationId: isAdmin && locationId !== ALL ? locationId : undefined,
    userId: userId === ALL ? undefined : userId,
    status: status === ALL ? undefined : status,
    page,
    pageSize: PAGE_SIZE,
  };
  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['cash', 'list', params],
    queryFn: async () => (await api.get<Paginated<CashSessionRow>>('/cash/sessions', { params })).data,
    placeholderData: keepPreviousData,
  });
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };
  const filtered = !!from || !!to || locationId !== ALL || userId !== ALL || status !== ALL;

  return (
    <>
      <PageHeader
        title="Historial de cajas"
        description={isAdmin ? 'Turnos de todas las sedes.' : `Turnos de ${user.location.name}.`}
      />
      <Card className="gap-0 overflow-hidden py-0">
        <div className="grid grid-cols-2 gap-2 border-b p-4 lg:flex lg:items-center">
          <Input type="date" value={from} max={to || undefined} onChange={(e) => reset(setFrom)(e.target.value)} aria-label="Desde" title="Desde" className="lg:w-40" />
          <Input type="date" value={to} min={from || undefined} onChange={(e) => reset(setTo)(e.target.value)} aria-label="Hasta" title="Hasta" className="lg:w-40" />
          {isAdmin && (
            <Select value={locationId} onValueChange={reset(setLocationId)}>
              <SelectTrigger className="w-full lg:w-48" aria-label="Sede">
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
          <Select value={userId} onValueChange={reset(setUserId)}>
            <SelectTrigger className="w-full lg:w-52" aria-label="Usuario">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todos los usuarios</SelectItem>
              {users.map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {fullName(u)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={status} onValueChange={reset(setStatus)}>
            <SelectTrigger className="w-full lg:w-40" aria-label="Estado">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todas</SelectItem>
              <SelectItem value="OPEN">Abiertas</SelectItem>
              <SelectItem value="CLOSED">Cerradas</SelectItem>
            </SelectContent>
          </Select>
          {filtered && (
            <Button
              variant="ghost"
              onClick={() => {
                setFrom('');
                setTo('');
                setLocationId(ALL);
                setUserId(ALL);
                setStatus(ALL);
                setPage(1);
              }}
            >
              <X /> Limpiar
            </Button>
          )}
        </div>
        {error && (
          <div className="p-4">
            <ErrorAlert message={getErrorMessage(error)} />
          </div>
        )}
        <div className={cn('overflow-x-auto', isFetching && !isLoading && 'opacity-60 transition-opacity')}>
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Caja</th>
                <th className="px-3 py-2.5 font-medium">Usuario</th>
                {isAdmin && <th className="hidden px-3 py-2.5 font-medium md:table-cell">Sede</th>}
                <th className="hidden px-3 py-2.5 font-medium sm:table-cell">Apertura</th>
                <th className="hidden px-3 py-2.5 font-medium 2xl:table-cell">Cierre</th>
                <th className="hidden px-3 py-2.5 text-right font-medium xl:table-cell">Esperado</th>
                <th className="hidden px-3 py-2.5 text-right font-medium xl:table-cell">Contado</th>
                <th className="px-3 py-2.5 text-right font-medium">Diferencia</th>
                <th className="px-3 py-2.5 text-right font-medium">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {isLoading &&
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={9} className="px-4 py-2">
                      <Skeleton className="h-8 w-full" />
                    </td>
                  </tr>
                ))}
              {data?.data.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-2 font-mono font-semibold whitespace-nowrap">{cashNumber(s.number)}</td>
                  <td className="px-3 py-2">{fullName(s.user)}</td>
                  {isAdmin && <td className="hidden px-3 py-2 md:table-cell">{s.location.name}</td>}
                  <td className="hidden px-3 py-2 whitespace-nowrap tabular-nums sm:table-cell">{formatDateTime(s.openedAt)}</td>
                  <td className="hidden px-3 py-2 whitespace-nowrap tabular-nums 2xl:table-cell">{formatDateTime(s.closedAt)}</td>
                  <td className="hidden px-3 py-2 text-right tabular-nums xl:table-cell">
                    {s.expectedAmount === null ? '—' : Number(s.expectedAmount).toFixed(2)}
                  </td>
                  <td className="hidden px-3 py-2 text-right tabular-nums xl:table-cell">
                    {s.countedAmount === null ? '—' : Number(s.countedAmount).toFixed(2)}
                  </td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    {s.status === 'OPEN' ? <CashStatusTag status="OPEN" /> : <Difference value={s.difference} />}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-0.5">
                      <Button variant="ghost" size="icon-sm" onClick={() => void downloadCashPdf(s)} aria-label="Descargar PDF" title="Descargar arqueo (PDF)">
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
          {!isLoading && data?.data.length === 0 && <EmptyState title="No hay cajas con estos filtros" />}
        </div>
        {data && data.total > 0 && (
          <Pagination page={data.page} totalPages={data.totalPages} total={data.total} pageSize={data.pageSize} onPageChange={setPage} />
        )}
      </Card>
      <CashDetailDialog sessionId={selected} onClose={() => setSelected(null)} />
    </>
  );
}
