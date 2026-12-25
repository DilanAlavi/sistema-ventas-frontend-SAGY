import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { Ban, FileDown, FileSpreadsheet, HandCoins, Loader2, Receipt, TicketPercent, TrendingUp, Undo2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useCurrentUser } from '@/auth/auth-context';
import { EmptyState, ErrorAlert, PageHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api, getErrorMessage } from '@/lib/api';
import { downloadFromApi } from '@/lib/download';
import { formatDay, fullName } from '@/lib/format';
import { formatAmount, formatBs } from '@/lib/pricing';
import { cn } from '@/lib/utils';
import type { ReportItemRow, ReportRow, SalesReport, UserSummary } from '@/types';
import { DaysChart } from './days-chart';
import { Kpi, Share } from './report-parts';
import { TD, TH, percent, showPercent } from './report-table';
import { periodRange, readPeriod } from './period';
import { PeriodFilter } from './period-filter';

const ALL = 'all';
const SECTIONS = [
  { value: 'summary', label: 'Resumen' },
  { value: 'days', label: 'Por día' },
  { value: 'locations', label: 'Por sucursal' },
  { value: 'sellers', label: 'Por vendedor' },
  { value: 'products', label: 'Categoría y marca' },
  { value: 'types', label: 'Tipo de cliente' },
];

const weekday = new Intl.DateTimeFormat('es-BO', { weekday: 'short', timeZone: 'UTC' });
const dayName = (day: string) => `${weekday.format(new Date(`${day}T00:00:00Z`))} ${formatDay(day)}`;

// ───────────── Piezas ─────────────


function GroupTable({ title, first, rows, summary, label = (n) => n }: {
  title: string;
  first: string;
  rows: ReportRow[];
  summary: SalesReport['summary'];
  label?: (name: string) => string;
}) {
  if (!rows.length) return <EmptyState title="No hay ventas con estos filtros" />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm" aria-label={title}>
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr>
            <th className="px-4 py-2.5 text-left font-medium">{first}</th>
            <th className={TH}>Ventas</th>
            <th className={cn(TH, 'hidden md:table-cell')}>Vendido (Bs)</th>
            <th className={cn(TH, 'hidden md:table-cell')}>Devuelto (Bs)</th>
            <th className={TH}>Neto (Bs)</th>
            <th className={cn(TH, 'pr-4')}>% del neto</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r) => (
            <tr key={r.key} className={cn(r.sales === 0 && Number(r.returned) === 0 && 'text-muted-foreground')}>
              <td className="px-4 py-2 font-medium">{label(r.name)}</td>
              <td className={TD}>{r.sales}</td>
              <td className={cn(TD, 'hidden md:table-cell')}>{formatAmount(r.sold)}</td>
              <td className={cn(TD, 'hidden md:table-cell')}>{formatAmount(r.returned)}</td>
              <td className={cn(TD, 'font-semibold')}>{formatAmount(r.net)}</td>
              <td className={cn(TD, 'pr-4')}>
                <Share value={percent(r.net, summary.net)} />
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t-2 font-semibold">
          <tr>
            <td className="px-4 py-2.5">Total</td>
            <td className={TD}>{summary.sales}</td>
            <td className={cn(TD, 'hidden md:table-cell')}>{formatAmount(summary.sold)}</td>
            <td className={cn(TD, 'hidden md:table-cell')}>{formatAmount(summary.returned)}</td>
            <td className={TD}>{formatAmount(summary.net)}</td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function ItemTable({ first, rows, net }: { first: string; rows: ReportItemRow[]; net: string }) {
  if (!rows.length) return <EmptyState title="No hay ventas con estos filtros" />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm" aria-label={`Por ${first.toLowerCase()}`}>
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr>
            <th className="px-4 py-2.5 text-left font-medium">{first}</th>
            <th className={TH}>Piezas</th>
            <th className={TH}>Neto (Bs)</th>
            <th className={cn(TH, 'pr-4')}>% del neto</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r) => (
            <tr key={r.name}>
              <td className="px-4 py-2 font-medium">{r.name}</td>
              <td className={TD}>{r.units.toLocaleString('es-BO')}</td>
              <td className={cn(TD, 'font-semibold')}>{formatAmount(r.net)}</td>
              <td className={cn(TD, 'pr-4')}>
                <Share value={percent(r.net, net)} />
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t-2 font-semibold">
          <tr>
            <td className="px-4 py-2.5">Total</td>
            <td className={TD}>{rows.reduce((s, r) => s + r.units, 0).toLocaleString('es-BO')}</td>
            <td className={TD}>{formatAmount(net)}</td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function Summary({ s }: { s: SalesReport['summary'] }) {
  const cash = percent(s.cash, s.net);
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Kpi
          icon={TrendingUp}
          color="bg-emerald-100 text-emerald-700"
          label="Total vendido (neto)"
          value={formatBs(s.net)}
          detail={Number(s.returned) > 0 && `Vendido ${formatBs(s.sold)} − devuelto ${formatBs(s.returned)}`}
        />
        <Kpi icon={Receipt} color="bg-sky-100 text-sky-700" label="Ventas" value={String(s.sales)} />
        <Kpi icon={TicketPercent} color="bg-indigo-100 text-indigo-700" label="Ticket promedio" value={formatBs(s.averageTicket)} detail="Neto por cada venta" />
        <Kpi icon={Undo2} color="bg-amber-100 text-amber-700" label="Devoluciones" value={String(s.returns)} detail={`${formatBs(s.returned)}, ya restado`} />
        <Kpi icon={Ban} color="bg-red-100 text-red-700" label="Anuladas" value={String(s.cancelled)} detail={`${formatBs(s.cancelledTotal)}, no suma`} />
        <Kpi
          icon={HandCoins}
          color="bg-violet-100 text-violet-700"
          label="Crédito contra contado"
          value={`${showPercent(percent(s.credit, s.net))} a crédito`}
          detail={
            <>
              Contado {formatBs(s.cash)} ({showPercent(cash)})
              <br />
              Crédito {formatBs(s.credit)}
            </>
          }
        />
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Las anuladas no suman. Cada devolución resta el día en que se hizo, igual que en Ventas del día.
      </p>
    </>
  );
}

// ───────────── Pantalla ─────────────

export function ReportsPage() {
  const user = useCurrentUser();
  const isAdmin = user.role === 'ADMIN';
  // Filtros iniciales desde la dirección (enlaces del Inicio)
  const [url] = useSearchParams();
  const [period, setPeriod] = useState(() => readPeriod(url, 'today'));
  const [locationId, setLocationId] = useState(url.get('sede') ?? ALL);
  const [sellerId, setSellerId] = useState(ALL);
  const [section, setSection] = useState(url.get('seccion') ?? 'summary');

  const { data: filters } = useQuery({
    queryKey: ['reports', 'filters'],
    queryFn: async () =>
      (await api.get<{ locations: { id: string; name: string }[]; sellers: UserSummary[] }>('/reports/filters')).data,
  });

  const range = periodRange(period);
  const params = {
    ...range,
    locationId: isAdmin && locationId !== ALL ? locationId : undefined,
    sellerId: sellerId === ALL ? undefined : sellerId,
  };
  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['reports', 'sales', params],
    queryFn: async () => (await api.get<SalesReport>('/reports/sales', { params })).data,
    placeholderData: keepPreviousData,
    enabled: !!range.from && !!range.to,
    // Al volver a la pantalla se ven las ventas nuevas
    staleTime: 0,
  });

  const exporting = useMutation({
    mutationFn: (v: { format: 'xlsx' | 'pdf'; section: string }) =>
      downloadFromApi('/reports/sales/export', `reporte-de-ventas.${v.format}`, { ...params, ...v }),
  });
  const exportButtons = (target: string, names: [string, string]) =>
    (['xlsx', 'pdf'] as const).map((format, i) => {
      const busy = exporting.isPending && exporting.variables.format === format && exporting.variables.section === target;
      const Icon = busy ? Loader2 : format === 'xlsx' ? FileSpreadsheet : FileDown;
      return (
        <Button key={format} variant="outline" size="sm" disabled={!data || !!error || exporting.isPending} onClick={() => exporting.mutate({ format, section: target })}>
          <Icon className={cn(busy && 'animate-spin')} /> {names[i]}
        </Button>
      );
    });

  const body = (value: string, content: (r: SalesReport) => ReactNode) => (
    <TabsContent value={value}>{data && !error ? content(data) : isLoading && <Skeleton className="h-64" />}</TabsContent>
  );
  const sectionLabel = SECTIONS.find((s) => s.value === section)!.label;

  return (
    <>
      <PageHeader
        title="Reportes de ventas"
        description={isAdmin ? 'Cómo van las ventas de todas las sucursales.' : `Cómo van las ventas de ${user.location.name}.`}
        actions={exportButtons('all', ['Todo en Excel', 'Todo en PDF'])}
      />

      <Card className="mb-5 gap-3 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center">
          <PeriodFilter value={period} onChange={setPeriod} />
          <div className="grid grid-cols-2 gap-2 lg:ml-auto lg:flex">
            {isAdmin && (
              <Select value={locationId} onValueChange={setLocationId}>
                <SelectTrigger className="w-full lg:w-48" aria-label="Sucursal">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Todas las sucursales</SelectItem>
                  {filters?.locations.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Select value={sellerId} onValueChange={setSellerId}>
              <SelectTrigger className="w-full lg:w-52" aria-label="Vendedor">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todos los vendedores</SelectItem>
                {filters?.sellers.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {fullName(s)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </Card>

      {(error || exporting.error) && (
        <div className="mb-4">
          <ErrorAlert message={getErrorMessage(error ?? exporting.error)} />
        </div>
      )}

      <Tabs value={section} onValueChange={setSection} className="gap-4">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="overflow-x-auto overflow-y-hidden">
            <TabsList>
              {SECTIONS.map((s) => (
                <TabsTrigger key={s.value} value={s.value} className="px-3">
                  {s.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
          <div className="flex items-center gap-2" role="group" aria-label={`Exportar ${sectionLabel}`}>
            <span className="text-sm text-muted-foreground">{sectionLabel}:</span>
            {exportButtons(section, ['Excel', 'PDF'])}
          </div>
        </div>
        <div className={cn(isFetching && !isLoading && 'opacity-60 transition-opacity')}>
          {body('summary', (r) => (
            <Summary s={r.summary} />
          ))}
          {body('days', (r) => (
            <div className="grid gap-4">
              {r.days.length > 1 && (
                <Card className="gap-4 p-4">
                  <p className="text-sm font-semibold">Neto por día (Bs)</p>
                  <DaysChart days={r.days} />
                </Card>
              )}
              <Card className="gap-0 overflow-hidden py-0">
                <GroupTable title="Ventas por día" first="Día" rows={r.days} summary={r.summary} label={dayName} />
              </Card>
            </div>
          ))}
          {body('locations', (r) => (
            <Card className="gap-0 overflow-hidden py-0">
              <GroupTable title="Por sucursal" first="Sucursal" rows={r.locations} summary={r.summary} />
            </Card>
          ))}
          {body('sellers', (r) => (
            <Card className="gap-0 overflow-hidden py-0">
              <GroupTable title="Por vendedor" first="Vendedor" rows={r.sellers} summary={r.summary} />
            </Card>
          ))}
          {body('products', (r) => (
            <div className="grid items-start gap-4 2xl:grid-cols-2">
              <Card className="gap-0 overflow-hidden py-0">
                <ItemTable first="Categoría" rows={r.categories} net={r.summary.net} />
              </Card>
              <Card className="gap-0 overflow-hidden py-0">
                <ItemTable first="Marca" rows={r.brands} net={r.summary.net} />
              </Card>
            </div>
          ))}
          {body('types', (r) => (
            <>
              <Card className="gap-0 overflow-hidden py-0">
                <GroupTable title="Por tipo de cliente" first="Tipo de cliente" rows={r.types} summary={r.summary} />
              </Card>
              <p className="mt-3 text-xs text-muted-foreground">
                PLUS: clientes que estaban en Precios Plus al comprar. No se cuentan otra vez en su tipo mayorista.
              </p>
            </>
          ))}
        </div>
      </Tabs>
    </>
  );
}
