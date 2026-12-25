import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import {
  CalendarClock,
  ChevronLeft,
  Eye,
  FileDown,
  FileSpreadsheet,
  Loader2,
  Receipt,
  Repeat,
  TicketPercent,
  TrendingUp,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useCurrentUser } from '@/auth/auth-context';
import { EmptyState, ErrorAlert, PageHeader, Pagination, Tag } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api, getErrorMessage } from '@/lib/api';
import { downloadFromApi } from '@/lib/download';
import { formatDateTime, formatDay, fullName, todayBolivia } from '@/lib/format';
import { isManager } from '@/lib/permissions';
import { formatAmount, formatBs } from '@/lib/pricing';
import { downloadSalePdf, saleNumber } from '@/lib/sales';
import { cn } from '@/lib/utils';
import type { Customer, CustomerLocationProducts, CustomerPurchases } from '@/types';
import { AccountPanel } from './credit-components';
import { ReturnDialog } from './return-components';
import { SaleDetailDialog, SaleStatusTag } from './sale-detail';

const ALL = 'all';
const PAGE_SIZE = 20;
const TOP = 10;
const TABS = ['compras', 'productos', 'cuenta'];
const STOPPED_OPTIONS = ['15', '30', '60', '90'];

const days = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`;
const ago = (n: number) => (n === 0 ? 'hoy' : `hace ${days(n)}`);
const pieces = (n: number) => n.toLocaleString('es-BO');

function Kpi({ icon: Icon, color, label, value, detail }: { icon: LucideIcon; color: string; label: string; value: string; detail?: ReactNode }) {
  return (
    <Card className="flex-row items-start gap-3 p-4">
      <div className={cn('hidden size-10 shrink-0 items-center justify-center rounded-xl sm:flex', color)}>
        <Icon className="size-5" />
      </div>
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="text-lg font-semibold">{value}</p>
        {detail && <p className="text-xs text-muted-foreground">{detail}</p>}
      </div>
    </Card>
  );
}

function Summary({ s }: { s: CustomerPurchases['summary'] }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-5">
      <Kpi
        icon={TrendingUp}
        color="bg-emerald-100 text-emerald-700"
        label="Total comprado"
        value={formatBs(s.net)}
        detail={Number(s.returned) > 0 && `${formatBs(s.bought)} − devuelto ${formatBs(s.returned)}`}
      />
      <Kpi
        icon={Receipt}
        color="bg-sky-100 text-sky-700"
        label="Compras"
        value={String(s.purchases)}
        detail={s.cancelled > 0 && `Más ${s.cancelled} anulada(s), que no suman`}
      />
      <Kpi
        icon={Repeat}
        color="bg-violet-100 text-violet-700"
        label="Frecuencia"
        value={s.everyDays === null ? '—' : `Cada ${s.everyDays.toLocaleString('es-BO')} ${s.everyDays === 1 ? 'día' : 'días'}`}
        detail={s.everyDays === null ? 'Hacen falta compras en dos días distintos' : 'En promedio'}
      />
      <Kpi
        icon={CalendarClock}
        color="bg-amber-100 text-amber-700"
        label="Última compra"
        value={formatDay(s.lastPurchase)}
        detail={s.daysSinceLast !== null && ago(s.daysSinceLast)}
      />
      <Kpi icon={TicketPercent} color="bg-indigo-100 text-indigo-700" label="Ticket promedio" value={formatBs(s.averageTicket)} detail="Por cada compra" />
    </div>
  );
}

/** Ventas del cliente, de la más reciente a la más antigua */
function PurchasesTable({ data, onOpen, onPageChange }: { data: CustomerPurchases; onOpen: (id: string) => void; onPageChange: (page: number) => void }) {
  return (
    <Card className="gap-0 overflow-hidden py-0">
      {data.total === 0 ? (
        <EmptyState title="No hay compras con estos filtros" />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Fecha</th>
                <th className="hidden px-3 py-2.5 font-medium md:table-cell">Sucursal</th>
                <th className="hidden px-3 py-2.5 font-medium lg:table-cell">Vendedor</th>
                <th className="px-3 py-2.5 text-right font-medium">Total (Bs)</th>
                <th className="hidden px-3 py-2.5 font-medium sm:table-cell">Estado</th>
                <th className="px-3 py-2.5 text-right font-medium">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.data.map((s) => (
                <tr
                  key={s.id}
                  onClick={() => onOpen(s.id)}
                  className={cn('cursor-pointer hover:bg-muted/40', s.status === 'CANCELLED' && 'text-muted-foreground')}
                >
                  <td className="px-4 py-2">
                    <p className="font-medium tabular-nums">{formatDateTime(s.createdAt)}</p>
                    <p className="text-xs text-muted-foreground">
                      <span className="font-mono">{saleNumber(s.number)}</span> · {s._count.items} producto(s)
                      <span className="block md:hidden">{s.location.name}</span>
                      {s.status === 'CANCELLED' && <span className="block text-red-700 sm:hidden">Anulada</span>}
                    </p>
                  </td>
                  <td className="hidden px-3 py-2 md:table-cell">{s.location.name}</td>
                  <td className="hidden px-3 py-2 lg:table-cell">{fullName(s.seller)}</td>
                  <td className="px-3 py-2 text-right font-semibold tabular-nums">
                    <span className={cn(s.status === 'CANCELLED' && 'line-through')}>{formatAmount(s.total)}</span>
                    {Number(s.creditAmount) > 0 && <span className="block text-xs font-medium text-violet-700">A crédito: {formatAmount(s.creditAmount)}</span>}
                    {Number(s.returnedTotal) > 0 && <span className="block text-xs font-medium text-amber-700">Devuelto: {formatAmount(s.returnedTotal)}</span>}
                  </td>
                  <td className="hidden px-3 py-2 sm:table-cell">
                    <SaleStatusTag status={s.status} />
                  </td>
                  <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                    <div className="flex justify-end gap-0.5">
                      <Button variant="ghost" size="icon-sm" onClick={() => void downloadSalePdf(s)} aria-label={`Nota ${saleNumber(s.number)} en PDF`} title="Descargar nota (PDF)">
                        <FileDown />
                      </Button>
                      <Button variant="ghost" size="icon-sm" className="hidden sm:inline-flex" onClick={() => onOpen(s.id)} aria-label={`Ver ${saleNumber(s.number)}`} title="Ver detalle">
                        <Eye />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination page={data.page} totalPages={data.totalPages} total={data.total} pageSize={data.pageSize} onPageChange={onPageChange} />
    </Card>
  );
}

type SortBy = 'units' | 'net';

/** Lo que lleva en una sucursal */
function LocationProducts({ branch, all, sortBy, stoppedDays, onlyStopped }: {
  branch: CustomerLocationProducts;
  all: CustomerLocationProducts[];
  sortBy: SortBy;
  stoppedDays: number;
  onlyStopped: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const other: SortBy = sortBy === 'units' ? 'net' : 'units';
  const ranked = [...branch.products]
    .sort((a, b) => Number(b[sortBy]) - Number(a[sortBy]) || Number(b[other]) - Number(a[other]))
    .map((p, i) => ({ ...p, rank: i + 1, stopped: p.daysSince >= stoppedDays }));
  const rows = onlyStopped ? ranked.filter((p) => p.stopped) : ranked;
  const visible = expanded ? rows : rows.slice(0, TOP);
  const stopped = ranked.filter((p) => p.stopped).length;
  /** Otra sucursal donde sí lo compró hace poco: no lo dejó, cambió de lugar */
  const nowAt = (id: string) =>
    all.find((l) => l.id !== branch.id && l.products.some((p) => p.id === id && p.daysSince < stoppedDays))?.name;

  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
        <h2 className="font-semibold">{branch.name}</h2>
        <p className="text-sm text-muted-foreground">
          {ranked.length} producto(s)
          {stopped > 0 && <span className="font-medium text-amber-700"> · dejó de comprar {stopped}</span>}
        </p>
      </div>
      {rows.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">Aquí no dejó de comprar ningún producto.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm" aria-label={`Productos en ${branch.name}`}>
            <thead className="bg-muted/40 text-xs text-muted-foreground">
              <tr>
                <th className="w-10 py-2.5 pl-4 text-left font-medium">#</th>
                <th className="px-3 py-2.5 text-left font-medium">Producto</th>
                <th className={cn('px-3 py-2.5 text-right font-medium', sortBy === 'units' && 'text-foreground')}>Piezas</th>
                <th className={cn('px-3 py-2.5 text-right font-medium', sortBy === 'net' && 'text-foreground')}>Monto (Bs)</th>
                <th className="hidden px-3 py-2.5 pr-4 text-right font-medium sm:table-cell">Última compra</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {visible.map((p) => {
                const moved = p.stopped ? nowAt(p.id) : undefined;
                return (
                  <tr key={p.id} className={cn(p.stopped && 'bg-amber-50')}>
                    <td className="py-2 pl-4 text-muted-foreground tabular-nums">{p.rank}</td>
                    <td className="px-3 py-2">
                      <p className="font-medium">{p.name}</p>
                      <p className="text-xs text-muted-foreground">
                        <span className="font-mono">{p.code}</span> · en {p.purchases} compra(s)
                        <span className="block sm:hidden">Última: {formatDay(p.lastPurchase)}</span>
                      </p>
                      {p.stopped && (
                        <Tag className="mt-1 rounded-md border-amber-300 bg-amber-100 whitespace-normal text-amber-900">
                          Dejó de comprar: {ago(p.daysSince)}
                          {moved && ` · ahora en ${moved}`}
                        </Tag>
                      )}
                    </td>
                    <td className={cn('px-3 py-2 text-right tabular-nums', sortBy === 'units' && 'font-semibold')}>{pieces(p.units)}</td>
                    <td className={cn('px-3 py-2 text-right tabular-nums', sortBy === 'net' && 'font-semibold')}>{formatAmount(p.net)}</td>
                    <td className="hidden px-3 py-2 pr-4 text-right whitespace-nowrap sm:table-cell">
                      <p className="tabular-nums">{formatDay(p.lastPurchase)}</p>
                      {!p.stopped && <p className="text-xs text-muted-foreground">{ago(p.daysSince)}</p>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {rows.length > TOP && (
        <Button variant="ghost" className="w-full rounded-none border-t" onClick={() => setExpanded(!expanded)}>
          {expanded ? `Ver solo los ${TOP} primeros` : `Ver los ${rows.length} productos`}
        </Button>
      )}
    </Card>
  );
}

/** Compras, productos que más lleva y cuenta de un cliente */
export function CustomerPage() {
  const { id = '' } = useParams();
  const user = useCurrentUser();
  const manager = isManager(user.role);
  const isAdmin = user.role === 'ADMIN';
  // La pestaña queda en la dirección: se puede compartir o recargar
  const [url, setUrl] = useSearchParams();
  const wanted = url.get('ver') ?? '';
  // El vendedor solo ve la cuenta: de las ventas solo le tocan las suyas de hoy
  const tab = !manager ? 'cuenta' : TABS.includes(wanted) ? wanted : 'compras';
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [locationId, setLocationId] = useState(ALL);
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState<SortBy>('units');
  const [stoppedDays, setStoppedDays] = useState('30');
  const [onlyStopped, setOnlyStopped] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [returning, setReturning] = useState<string | null>(null);

  const { data: customer, error: customerError } = useQuery({
    queryKey: ['customers', 'detail', id],
    queryFn: async () => (await api.get<Customer>(`/customers/${id}`)).data,
  });

  const filters = { from: from || undefined, to: to || undefined, locationId: locationId === ALL ? undefined : locationId };
  // La clave empieza en "sales": al anular o devolver se actualiza sola
  const purchases = useQuery({
    queryKey: ['sales', 'customer', id, 'purchases', filters, page],
    queryFn: async () => (await api.get<CustomerPurchases>(`/customers/${id}/purchases`, { params: { ...filters, page, pageSize: PAGE_SIZE } })).data,
    enabled: manager,
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
  const products = useQuery({
    queryKey: ['sales', 'customer', id, 'products', filters],
    queryFn: async () => (await api.get<CustomerLocationProducts[]>(`/customers/${id}/products`, { params: filters })).data,
    enabled: manager && tab === 'productos',
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
  const exporting = useMutation({
    mutationFn: () => downloadFromApi(`/customers/${id}/purchases/export`, 'compras.xlsx', { ...filters, stoppedDays }),
  });

  const change = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };
  const clear = () => {
    setFrom('');
    setTo('');
    setLocationId(ALL);
    setPage(1);
  };
  const back = (
    <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2 text-muted-foreground">
      <Link to="/ventas/clientes">
        <ChevronLeft /> Clientes
      </Link>
    </Button>
  );
  if (customerError)
    return (
      <>
        {back}
        <ErrorAlert message={getErrorMessage(customerError)} />
      </>
    );

  const error = purchases.error ?? products.error ?? exporting.error;
  return (
    <>
      {back}
      <PageHeader
        title={customer?.name ?? 'Cliente'}
        description={
          customer &&
          [
            customer.priceList.name,
            customer.documentNumber && `CI/NIT ${customer.documentNumber}`,
            customer.phone && `Cel. ${customer.phone}`,
            !customer.isActive && 'Inactivo',
          ]
            .filter(Boolean)
            .join(' · ')
        }
        actions={
          manager && (
            <Button variant="outline" disabled={!purchases.data?.total || exporting.isPending} onClick={() => exporting.mutate()}>
              {exporting.isPending ? <Loader2 className="animate-spin" /> : <FileSpreadsheet />} Exportar a Excel
            </Button>
          )
        }
      />

      <Tabs value={tab} onValueChange={(v) => setUrl({ ver: v }, { replace: true })} className="gap-4">
        {manager && (
          <div className="overflow-x-auto overflow-y-hidden">
            <TabsList>
              <TabsTrigger value="compras" className="px-3">
                Compras
              </TabsTrigger>
              <TabsTrigger value="productos" className="px-3">
                Productos que más lleva
              </TabsTrigger>
              <TabsTrigger value="cuenta" className="px-3">
                Cuenta
              </TabsTrigger>
            </TabsList>
          </div>
        )}

        {tab !== 'cuenta' && (
          <Card className="flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="grid grid-cols-2 gap-2">
              <Input type="date" value={from} max={to || todayBolivia()} onChange={(e) => change(setFrom)(e.target.value)} aria-label="Desde" title="Desde" />
              <Input type="date" value={to} min={from || undefined} max={todayBolivia()} onChange={(e) => change(setTo)(e.target.value)} aria-label="Hasta" title="Hasta" />
            </div>
            {isAdmin && (
              <Select value={locationId} onValueChange={change(setLocationId)}>
                <SelectTrigger className="w-full sm:w-52" aria-label="Sucursal">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Todas las sucursales</SelectItem>
                  {purchases.data?.locations.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {from || to || locationId !== ALL ? (
              <Button variant="ghost" onClick={clear}>
                <X /> Quitar filtros
              </Button>
            ) : (
              <p className="text-sm text-muted-foreground">{isAdmin ? 'Toda la historia del cliente' : `Toda su historia en ${user.location.name}`}</p>
            )}
          </Card>
        )}
        {error && <ErrorAlert message={getErrorMessage(error)} />}

        <TabsContent value="compras" className={cn('grid gap-4', purchases.isPlaceholderData && 'opacity-60 transition-opacity')}>
          {purchases.data ? (
            <>
              <Summary s={purchases.data.summary} />
              <PurchasesTable data={purchases.data} onOpen={setSelected} onPageChange={setPage} />
            </>
          ) : (
            purchases.isLoading && <Skeleton className="h-64" />
          )}
        </TabsContent>

        <TabsContent value="productos" className={cn('grid gap-4', products.isPlaceholderData && 'opacity-60 transition-opacity')}>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1" role="group" aria-label="Ordenar">
              {(
                [
                  ['units', 'Por cantidad'],
                  ['net', 'Por monto'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={sortBy === value}
                  onClick={() => setSortBy(value)}
                  className={cn('rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground', sortBy === value && 'bg-background text-foreground shadow-sm')}
                >
                  {label}
                </button>
              ))}
            </div>
            <Select value={stoppedDays} onValueChange={setStoppedDays}>
              <SelectTrigger className="w-full sm:w-72" aria-label="Días para marcar que dejó de comprar">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STOPPED_OPTIONS.map((d) => (
                  <SelectItem key={d} value={d}>
                    Dejó de comprar: {d} días o más
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-primary" checked={onlyStopped} onChange={(e) => setOnlyStopped(e.target.checked)} />
              Ver solo los que dejó de comprar
            </label>
          </div>
          {products.data ? (
            products.data.length ? (
              <div className="grid items-start gap-4 xl:grid-cols-2">
                {products.data.map((l) => (
                  <LocationProducts key={l.id} branch={l} all={products.data} sortBy={sortBy} stoppedDays={Number(stoppedDays)} onlyStopped={onlyStopped} />
                ))}
              </div>
            ) : (
              <Card className="py-0">
                <EmptyState title="No hay compras con estos filtros" />
              </Card>
            )
          ) : (
            products.isLoading && <Skeleton className="h-64" />
          )}
        </TabsContent>

        <TabsContent value="cuenta" className="grid gap-4">
          {!manager && (
            <p className="rounded-lg border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
              Aquí ves su cuenta de crédito. Las compras al contado no aparecen: el historial completo lo ven los administradores.
            </p>
          )}
          <Card className="p-4">
            <AccountPanel customerId={id} />
          </Card>
        </TabsContent>
      </Tabs>

      <SaleDetailDialog
        saleId={selected}
        onClose={() => setSelected(null)}
        onReturn={(sale) => {
          setSelected(null);
          setReturning(sale);
        }}
      />
      <ReturnDialog saleId={returning} onClose={() => setReturning(null)} />
    </>
  );
}
