import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeftRight, Search, UserRound } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useCurrentUser } from '@/auth/auth-context';
import { EmptyState, ErrorAlert, PageHeader, Pagination } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api, getErrorMessage } from '@/lib/api';
import { downloadFromApi } from '@/lib/download';
import { formatDay } from '@/lib/format';
import { formatAmount } from '@/lib/pricing';
import { MEASURES, byMeasure, matcher, ranking, unsoldProducts, type Measure, type Ranked } from '@/lib/product-report';
import { cn } from '@/lib/utils';
import type { ProductsReport, ReportedProduct, SoldFigures } from '@/types';
import { ExportButtons, type FileFormat } from './export-buttons';
import { ProductFilters } from './product-filters';
import { Share } from './report-parts';
import { TD, TH, percent } from './report-table';
import { useReportUrl } from './use-report-url';

const PAGE_SIZE = 25;
const TOP = 10;
const VIEWS = [
  { value: 'general', label: 'General', api: 'general' },
  { value: 'sucursal', label: 'Por sucursal', api: 'locations', compares: true },
  { value: 'cliente', label: 'Por cliente', api: 'customer', customer: true },
  { value: 'cliente-sucursal', label: 'Cliente por sucursal', api: 'customer-locations', customer: true, compares: true },
  { value: 'sin-ventas', label: 'Sin ventas', api: 'unsold' },
] as const;

type Row = Ranked<ReportedProduct>;
const count = (n: number) => n.toLocaleString('es-BO');
const show = (f: SoldFigures | undefined, m: Measure) => (m === 'net' ? formatAmount(f?.net ?? 0) : count(f?.[m] ?? 0));

/** Páginas en pantalla: los productos ya llegaron todos */
function Paged<T>({ rows, children }: { rows: T[]; children: (visible: T[]) => ReactNode }) {
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  return (
    <Card className="gap-0 overflow-hidden py-0">
      {children(rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE))}
      <Pagination page={current} totalPages={pages} total={rows.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
    </Card>
  );
}

function ProductCell({ p, query }: { p: ReportedProduct; query: string }) {
  return (
    <td className="px-3 py-2">
      <Link to={`/reportes/productos/${p.id}?${query}`} className="font-medium hover:underline">
        {p.name}
      </Link>
      <p className="text-xs text-muted-foreground">
        <span className="font-mono">{p.code}</span> · {p.brand}
        {!p.active && ' · desactivado'}
      </p>
    </td>
  );
}

const Rank = ({ value }: { value: number | null }) => <td className="py-2 pl-4 text-muted-foreground tabular-nums">{value ?? '—'}</td>;

/** Ranking con piezas, monto y número de ventas */
function RankingTable({ rows, totals, measure, query }: { rows: Row[]; totals: SoldFigures | null; measure: Measure; query: string }) {
  const share = MEASURES.find((m) => m.value === measure)!.share;
  const cell = (m: Measure) => cn(TD, m === measure && 'font-semibold', m === 'sales' && measure !== 'sales' && 'hidden sm:table-cell');
  const head = (m: Measure) => cn(TH, m === measure && 'text-foreground', m === 'sales' && measure !== 'sales' && 'hidden sm:table-cell');
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr>
            <th className="w-10 py-2.5 pl-4 text-left font-medium">#</th>
            <th className="px-3 py-2.5 text-left font-medium">Producto</th>
            {MEASURES.map((m) => (
              <th key={m.value} className={head(m.value)}>
                {m.column}
              </th>
            ))}
            {totals && <th className={cn(TH, 'hidden pr-4 md:table-cell')}>{share}</th>}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((p) => (
            <tr key={p.id} className={cn('hover:bg-muted/40', p.rank === null && 'text-muted-foreground')}>
              <Rank value={p.rank} />
              <ProductCell p={p} query={query} />
              {MEASURES.map((m) => (
                <td key={m.value} className={cell(m.value)}>
                  {show(p, m.value)}
                </td>
              ))}
              {totals && (
                <td className={cn(TD, 'hidden pr-4 md:table-cell')}>
                  <Share value={percent(p[measure], totals[measure])} />
                </td>
              )}
            </tr>
          ))}
        </tbody>
        {totals && (
          <tfoot className="border-t-2 font-semibold">
            <tr>
              <td className="py-2.5 pl-4" colSpan={2}>
                Total
              </td>
              {MEASURES.map((m) => (
                <td key={m.value} className={cell(m.value)}>
                  {show(totals, m.value)}
                </td>
              ))}
              <td className="hidden md:table-cell" />
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

/** Una columna por sucursal y el total */
function CompareTable({ rows, report, withTotals, measure, query }: { rows: Row[]; report: ProductsReport; withTotals: boolean; measure: Measure; query: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr>
            <th className="w-10 py-2.5 pl-4 text-left font-medium">#</th>
            <th className="px-3 py-2.5 text-left font-medium">Producto</th>
            {report.locations.map((l) => (
              <th key={l.id} className={TH}>
                {l.name}
              </th>
            ))}
            <th className={cn(TH, 'pr-4 text-foreground')}>Total</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((p) => (
            <tr key={p.id} className={cn('hover:bg-muted/40', p.rank === null && 'text-muted-foreground')}>
              <Rank value={p.rank} />
              <ProductCell p={p} query={query} />
              {report.locations.map((l) => (
                <td key={l.id} className={cn(TD, !p.byLocation[l.id] && 'text-muted-foreground')}>
                  {show(p.byLocation[l.id], measure)}
                </td>
              ))}
              <td className={cn(TD, 'pr-4 font-semibold')}>{show(p, measure)}</td>
            </tr>
          ))}
        </tbody>
        {withTotals && (
          <tfoot className="border-t-2 font-semibold">
            <tr>
              <td className="py-2.5 pl-4" colSpan={2}>
                Total
              </td>
              {report.locations.map((l) => (
                <td key={l.id} className={TD}>
                  {show(l, measure)}
                </td>
              ))}
              <td className={cn(TD, 'pr-4')}>{show(report.totals, measure)}</td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

/** El ranking propio de una sucursal */
function LocationRanking({ location, report, measure, search, query }: { location: ProductsReport['locations'][number]; report: ProductsReport; measure: Measure; search: string; query: string }) {
  const [expanded, setExpanded] = useState(false);
  const rows = ranking(report.products, measure, search, location.id);
  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
        <h2 className="font-semibold">{location.name}</h2>
        <p className="text-sm text-muted-foreground">{rows.length} producto(s)</p>
      </div>
      {rows.length ? (
        <RankingTable rows={expanded ? rows : rows.slice(0, TOP)} totals={search.trim() ? null : location} measure={measure} query={query} />
      ) : (
        <EmptyState title="No hay ventas con estos filtros" />
      )}
      {rows.length > TOP && (
        <Button variant="ghost" className="w-full rounded-none border-t" onClick={() => setExpanded(!expanded)}>
          {expanded ? `Ver solo los ${TOP} primeros` : `Ver los ${rows.length} productos`}
        </Button>
      )}
    </Card>
  );
}

function UnsoldTable({ rows, query }: { rows: ReportedProduct[]; query: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr>
            <th className="px-3 py-2.5 text-left font-medium">Producto</th>
            <th className="hidden px-3 py-2.5 text-left font-medium md:table-cell">Categoría</th>
            <th className={TH}>Stock (piezas)</th>
            <th className={cn(TH, 'pr-4')}>Última venta</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((p) => (
            <tr key={p.id} className="hover:bg-muted/40">
              <ProductCell p={p} query={query} />
              <td className="hidden px-3 py-2 md:table-cell">{p.category}</td>
              <td className={cn(TD, p.stock > 0 ? 'font-semibold' : 'text-muted-foreground')}>{count(p.stock)}</td>
              <td className={cn(TD, 'pr-4')}>
                {p.lastSale ? formatDay(p.lastSale) : 'Nunca'}
                {p.daysSince !== null && (
                  <span className="block text-xs text-muted-foreground">{p.daysSince === 0 ? 'hoy' : `hace ${p.daysSince} ${p.daysSince === 1 ? 'día' : 'días'}`}</span>
                )}
                {p.sales > 0 && <span className="block text-xs text-amber-700">se devolvió</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type BuyerRow = SoldFigures & { id: string; name: string; products: number };

/** Clientes que compraron en el periodo: se elige uno para ver qué lleva */
function CustomersTable({ rows, measure, onPick }: { rows: BuyerRow[]; measure: Measure; onPick: (id: string) => void }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr>
            <th className="px-4 py-2.5 text-left font-medium">Cliente</th>
            <th className={cn(TH, 'hidden sm:table-cell')}>Productos distintos</th>
            {MEASURES.map((m) => (
              <th key={m.value} className={cn(TH, m.value === measure && 'text-foreground', m.value !== measure && 'hidden sm:table-cell')}>
                {m.column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((c) => (
            <tr key={c.id} onClick={() => onPick(c.id)} className="cursor-pointer hover:bg-muted/40">
              <td className="px-4 py-2.5">
                <button type="button" className="text-left font-medium hover:underline">
                  {c.name}
                </button>
              </td>
              <td className={cn(TD, 'hidden sm:table-cell')}>{c.products}</td>
              {MEASURES.map((m) => (
                <td key={m.value} className={cn(TD, m.value === measure ? 'font-semibold' : 'hidden sm:table-cell')}>
                  {show(c, m.value)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Segmented<T extends string>({ label, options, value, onChange }: { label: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex gap-1 rounded-lg bg-muted p-1" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn('flex-1 rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap text-muted-foreground', value === o.value && 'bg-background text-foreground shadow-sm')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Qué se vende más, dónde y a quién */
export function ProductsReportPage() {
  const user = useCurrentUser();
  const isAdmin = user.role === 'ADMIN';
  const report = useReportUrl();
  const { url, set } = report;
  // Con una sola sucursal no hay nada que comparar
  const views = VIEWS.filter((v) => isAdmin || !('compares' in v));
  const view = views.find((v) => v.value === url.get('vista')) ?? views[0];
  const compares = 'compares' in view;
  const byCustomer = 'customer' in view;
  const unsoldView = view.value === 'sin-ventas';
  const customerId = byCustomer ? url.get('cliente') : null;
  const picking = byCustomer && !customerId;
  const measure = MEASURES.find((m) => m.value === url.get('orden'))?.value ?? 'units';
  const separate = compares && url.get('ver') === 'separado';
  const [search, setSearch] = useState('');

  const params = { ...report.params, categoryId: url.get('categoria') ?? undefined, brandId: url.get('marca') ?? undefined };
  const productParams = { ...params, customerId: customerId ?? undefined };
  const products = useQuery({
    queryKey: ['reports', 'products', productParams],
    queryFn: async () => (await api.get<ProductsReport>('/reports/products', { params: productParams })).data,
    enabled: report.ready && !picking,
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
  const customers = useQuery({
    queryKey: ['reports', 'products', 'customers', params],
    queryFn: async () => (await api.get<BuyerRow[]>('/reports/products/customers', { params })).data,
    enabled: report.ready && picking,
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
  const exporting = useMutation({
    mutationFn: (format: FileFormat) =>
      downloadFromApi('/reports/products/export', `productos.${format}`, { ...productParams, format, view: view.api, sort: measure, search: search.trim() || undefined }),
  });

  const active = picking ? customers : products;
  const data = products.data;
  const error = active.error ?? exporting.error;
  const searching = search.trim() !== '';
  const changeSearch = (keep: Record<string, string | null>) => {
    setSearch('');
    set(keep);
  };

  const body = () => {
    if (picking) {
      const found = matcher(search);
      const rows = [...(customers.data ?? [])].filter((c) => found(c.name)).sort((a, b) => byMeasure(measure)(a, b) || a.name.localeCompare(b.name));
      return rows.length ? (
        <Paged rows={rows}>{(visible) => <CustomersTable rows={visible} measure={measure} onPick={(id) => changeSearch({ cliente: id })} />}</Paged>
      ) : (
        <EmptyState title={searching ? 'Ese cliente no compró en estas fechas' : 'Nadie compró con estos filtros'} />
      );
    }
    if (!data) return null;
    if (unsoldView) {
      const rows = unsoldProducts(data.products, search);
      const stock = rows.reduce((s, p) => s + p.stock, 0);
      return rows.length ? (
        <>
          <p className="mb-3 text-sm text-muted-foreground">
            {count(rows.length)} producto(s) sin ventas en estas fechas, con {count(stock)} piezas en stock. Primero, los que más stock tienen.
          </p>
          <Paged rows={rows}>{(visible) => <UnsoldTable rows={visible} query={report.query} />}</Paged>
        </>
      ) : (
        <EmptyState title={searching ? 'Ningún producto sin ventas coincide' : 'Todos los productos se vendieron en estas fechas'} />
      );
    }
    if (separate)
      return (
        <div className="grid items-start gap-4 2xl:grid-cols-2">
          {data.locations.map((l) => (
            <LocationRanking key={l.id} location={l} report={data} measure={measure} search={search} query={report.query} />
          ))}
        </div>
      );
    const rows = ranking(data.products, measure, search);
    if (!rows.length) return <EmptyState title={searching ? 'Ningún producto coincide' : 'No hay ventas con estos filtros'} />;
    return (
      <Paged key={`${view.value}${measure}${search}`} rows={rows}>
        {(visible) =>
          compares ? (
            <CompareTable rows={visible} report={data} withTotals={!searching} measure={measure} query={report.query} />
          ) : (
            <RankingTable rows={visible} totals={searching ? null : data.totals} measure={measure} query={report.query} />
          )
        }
      </Paged>
    );
  };

  return (
    <>
      <PageHeader
        title="Productos más vendidos"
        description={isAdmin ? 'Qué se vende más, en qué sucursal y a qué cliente.' : `Qué se vende más en ${user.location.name} y a qué cliente.`}
        actions={
          <ExportButtons disabled={picking || !data || !!products.error} pending={exporting.isPending ? exporting.variables : null} onExport={exporting.mutate} />
        }
      />
      <ProductFilters report={report} catalogs />

      {error && (
        <div className="mb-4">
          <ErrorAlert message={getErrorMessage(error)} />
        </div>
      )}

      <div className="mb-4 overflow-x-auto overflow-y-hidden">
        <Tabs value={view.value} onValueChange={(v) => changeSearch({ vista: v })}>
          <TabsList>
            {views.map((v) => (
              <TabsTrigger key={v.value} value={v.value} className="px-3">
                {v.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      {customerId && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2">
          <UserRound className="size-5 text-sky-700" />
          <p className="min-w-0 flex-1 font-semibold">{(!products.isPlaceholderData && data?.customer) || '…'}</p>
          {customerId !== 'general' && (
            <Button asChild variant="ghost" size="sm">
              <Link to={`/ventas/clientes/${customerId}`}>Ver sus compras</Link>
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => changeSearch({ cliente: null })}>
            <ArrowLeftRight /> Cambiar cliente
          </Button>
        </div>
      )}

      <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={picking ? 'Buscar cliente…' : 'Buscar cualquier producto por nombre o código…'}
            aria-label={picking ? 'Buscar cliente' : 'Buscar producto'}
            className="pl-9"
          />
        </div>
        {compares && !picking && (
          <Segmented
            label="Cómo ver las sucursales"
            options={[
              { value: 'juntas', label: 'Lado a lado' },
              { value: 'separado', label: 'Por separado' },
            ]}
            value={separate ? 'separado' : 'juntas'}
            onChange={(v) => set({ ver: v === 'separado' ? v : null })}
          />
        )}
        {!unsoldView && <Segmented label="Ordenar por" options={MEASURES} value={measure} onChange={(v) => set({ orden: v })} />}
      </div>

      <div className={cn(active.isFetching && !active.isLoading && 'opacity-60 transition-opacity')}>
        {active.isLoading ? <Skeleton className="h-64" /> : !active.error && body()}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        {unsoldView
          ? 'Sin contar los productos desactivados. Si todo lo vendido se devolvió, el producto también está aquí.'
          : 'Piezas = cantidad × piezas de cada presentación. Sin ventas anuladas; cada devolución resta el día en que se hizo.'}
      </p>
    </>
  );
}
