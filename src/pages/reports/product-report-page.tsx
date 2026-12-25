import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { ChevronLeft, Coins, Package, Receipt, TrendingUp } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { EmptyState, ErrorAlert, PageHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { api, getErrorMessage } from '@/lib/api';
import { downloadFromApi } from '@/lib/download';
import { formatAmount, formatBs } from '@/lib/pricing';
import { cn } from '@/lib/utils';
import type { ProductDetailReport, SoldFigures } from '@/types';
import { BarsChart } from './bars-chart';
import { ExportButtons, type FileFormat } from './export-buttons';
import { ProductFilters } from './product-filters';
import { Kpi } from './report-parts';
import { TD, TH } from './report-table';
import { useReportUrl } from './use-report-url';

const TOP = 10;
const count = (n: number) => n.toLocaleString('es-BO');
const monthName = new Intl.DateTimeFormat('es-BO', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const monthShort = new Intl.DateTimeFormat('es-BO', { month: 'short', timeZone: 'UTC' });
const monthDate = (month: string) => new Date(`${month}-01T00:00:00Z`);

interface Row extends SoldFigures {
  key: string;
  name: ReactNode;
  /** Unidades de la presentación (cajas, juegos…) */
  quantity?: number;
}

function FiguresTable({ title, first, rows, note }: { title: string; first: string; rows: Row[]; note?: string }) {
  const [expanded, setExpanded] = useState(false);
  const withQuantity = rows.some((r) => r.quantity !== undefined);
  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className="border-b px-4 py-3">
        <h2 className="font-semibold">{title}</h2>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
      </div>
      {rows.length === 0 ? (
        <EmptyState title="No se vendió con estos filtros" />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm" aria-label={title}>
            <thead className="bg-muted/40 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 text-left font-medium">{first}</th>
                {withQuantity && <th className={TH}>Cantidad</th>}
                <th className={TH}>Piezas</th>
                <th className={TH}>Monto (Bs)</th>
                <th className={cn(TH, 'pr-4')}>Ventas</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(expanded ? rows : rows.slice(0, TOP + 2)).map((r) => (
                <tr key={r.key} className={cn(r.sales === 0 && r.units === 0 && 'text-muted-foreground')}>
                  <td className="px-4 py-2 font-medium">{r.name}</td>
                  {withQuantity && <td className={TD}>{count(r.quantity ?? 0)}</td>}
                  <td className={cn(TD, 'font-semibold')}>{count(r.units)}</td>
                  <td className={TD}>{formatAmount(r.net)}</td>
                  <td className={cn(TD, 'pr-4')}>{r.sales}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length > TOP + 2 && (
        <Button variant="ghost" className="w-full rounded-none border-t" onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Ver menos' : `Ver los ${rows.length}`}
        </Button>
      )}
    </Card>
  );
}

/** Cómo se vende un producto: por mes, sucursal, presentación y cliente */
export function ProductReportPage() {
  const { id = '' } = useParams();
  const report = useReportUrl();
  const { data, error, isLoading, isFetching } = useQuery({
    queryKey: ['reports', 'products', 'detail', id, report.params],
    queryFn: async () => (await api.get<ProductDetailReport>(`/reports/products/${id}`, { params: report.params })).data,
    enabled: report.ready,
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
  const exporting = useMutation({
    mutationFn: (format: FileFormat) => downloadFromApi(`/reports/products/${id}/export`, `producto.${format}`, { ...report.params, format }),
  });
  const p = data?.product;
  const failure = error ?? exporting.error;
  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2 text-muted-foreground">
        <Link to={`/reportes/productos?${report.query}`}>
          <ChevronLeft /> Productos más vendidos
        </Link>
      </Button>
      <PageHeader
        title={p?.name ?? 'Producto'}
        description={p && [p.code, p.category, p.brand, `Stock: ${count(p.stock)} piezas`, !p.active && 'Desactivado'].filter(Boolean).join(' · ')}
        actions={<ExportButtons disabled={!data || !!error} pending={exporting.isPending ? exporting.variables : null} onExport={exporting.mutate} />}
      />
      <ProductFilters report={report} />
      {failure && (
        <div className="mb-4">
          <ErrorAlert message={getErrorMessage(failure)} />
        </div>
      )}
      {isLoading && <Skeleton className="h-64" />}
      {data && !error && (
        <div className={cn('grid gap-4', isFetching && 'opacity-60 transition-opacity')}>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi icon={Package} color="bg-sky-100 text-sky-700" label="Piezas vendidas" value={count(data.totals.units)} />
            <Kpi icon={TrendingUp} color="bg-emerald-100 text-emerald-700" label="Monto" value={formatBs(data.totals.net)} />
            <Kpi icon={Receipt} color="bg-indigo-100 text-indigo-700" label="Ventas en que se llevó" value={count(data.totals.sales)} />
            <Kpi
              icon={Coins}
              color="bg-amber-100 text-amber-700"
              label="Precio promedio por pieza"
              value={data.totals.units > 0 ? formatBs(Number(data.totals.net) / data.totals.units) : '—'}
            />
          </div>
          <Card className="gap-4 p-4">
            <div>
              <h2 className="font-semibold">Piezas vendidas por mes</h2>
              <p className="text-xs text-muted-foreground">Los 12 meses que terminan en la última fecha elegida.</p>
            </div>
            {data.months.some((m) => m.units > 0) ? (
              <BarsChart
                label="Piezas vendidas por mes. El detalle está en la tabla."
                bars={data.months.map((m) => ({
                  key: m.month,
                  value: m.units,
                  axis: monthShort.format(monthDate(m.month)).replace('.', ''),
                  title: monthName.format(monthDate(m.month)),
                  main: `${count(m.units)} piezas`,
                  detail: `${formatBs(m.net)} · ${m.sales} venta(s)`,
                }))}
              />
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">No se vendió en esos 12 meses.</p>
            )}
          </Card>
          <div className="grid items-start gap-4 xl:grid-cols-2">
            <FiguresTable
              title="Presentaciones que más se venden"
              first="Presentación"
              rows={data.presentations.map((x) => ({ ...x, key: `${x.name}${x.pieces}`, name: `${x.name}${x.pieces > 1 ? ` (${count(x.pieces)} piezas)` : ''}` }))}
            />
            <FiguresTable title="Por sucursal" first="Sucursal" rows={data.locations.map((l) => ({ ...l, key: l.id }))} />
            <FiguresTable
              title="Clientes que más lo compran"
              first="Cliente"
              rows={data.customers.map((c) => ({
                ...c,
                key: c.id,
                name:
                  c.id === 'general' ? (
                    c.name
                  ) : (
                    <Link to={`/ventas/clientes/${c.id}`} className="hover:underline">
                      {c.name}
                    </Link>
                  ),
              }))}
            />
            <FiguresTable title="Mes a mes" first="Mes" note="Lo mismo que el gráfico." rows={[...data.months].reverse().map((m) => ({ ...m, key: m.month, name: monthName.format(monthDate(m.month)) }))} />
          </div>
        </div>
      )}
    </>
  );
}
