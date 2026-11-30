import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AlertTriangle, FileDown, Loader2, PackagePlus, PackageX, Search, X } from 'lucide-react';
import { useState } from 'react';
import { useCurrentUser } from '@/auth/auth-context';
import { EmptyState, PageHeader, Pagination } from '@/components/common';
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
import { useCategories } from '@/hooks/use-catalogs';
import { useDebounce } from '@/hooks/use-debounce';
import { api, getErrorMessage } from '@/lib/api';
import { downloadFromApi } from '@/lib/download';
import { canManageStock, minLabel, qtyLabel } from '@/lib/stock';
import { cn } from '@/lib/utils';
import type { LowStockResponse } from '@/types';
import { MovementDialog, type MovementTarget } from './movement-dialog';
import { StockBreakdown, StockStatusBadge } from './stock-components';
import { StockDetailSheet } from './stock-detail-sheet';
import { useInventoryLocations } from './stock-page';

const ALL = 'all';
const PAGE_SIZE = 20;

export function LowStockPage() {
  const user = useCurrentUser();
  const isAdmin = user.role === 'ADMIN';
  const [search, setSearch] = useState('');
  const [locationId, setLocationId] = useState(ALL);
  const [categoryId, setCategoryId] = useState(ALL);
  const [status, setStatus] = useState(ALL);
  const [page, setPage] = useState(1);
  const [movement, setMovement] = useState<MovementTarget | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debouncedSearch = useDebounce(search);

  const { data: locations = [] } = useInventoryLocations();
  const { data: categories = [] } = useCategories();

  const filters = {
    search: debouncedSearch || undefined,
    locationId: locationId === ALL ? undefined : locationId,
    categoryId: categoryId === ALL ? undefined : categoryId,
    status: status === ALL ? undefined : status,
  };
  const params = { ...filters, page, pageSize: PAGE_SIZE };
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['inventory', 'low-stock', params],
    queryFn: async () => (await api.get<LowStockResponse>('/inventory/low-stock', { params })).data,
    placeholderData: keepPreviousData,
  });

  const withReset =
    (set: (v: string) => void) =>
    (v: string) => {
      set(v);
      setPage(1);
    };
  const hasFilters = !!search || locationId !== ALL || categoryId !== ALL || status !== ALL;

  const exportExcel = async () => {
    setExporting(true);
    setError(null);
    try {
      await downloadFromApi('/inventory/export', 'bajo-stock.xlsx', { view: 'low', ...filters });
    } catch (e) {
      setError(getErrorMessage(e, 'No se pudo exportar'));
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Bajo stock"
        description={`Productos por debajo de su stock mínimo${isAdmin ? ' en todas las sedes' : ` en ${user.location.name}`}, del más urgente al menos urgente.`}
        actions={
          <Button variant="outline" onClick={() => void exportExcel()} disabled={exporting}>
            {exporting ? <Loader2 className="animate-spin" /> : <FileDown />}
            Exportar Excel
          </Button>
        }
      />
      {error && <p className="mb-4 text-sm text-destructive">{error}</p>}

      <div className="mb-6 grid grid-cols-2 gap-3 sm:max-w-xl">
        <button
          type="button"
          onClick={() => withReset(setStatus)(status === 'OUT' ? ALL : 'OUT')}
          className={cn(
            'flex items-center gap-3 rounded-xl border bg-card p-4 text-left transition hover:shadow-sm',
            status === 'OUT' && 'border-red-400 ring-1 ring-red-400',
          )}
        >
          <div className="flex size-10 items-center justify-center rounded-lg bg-red-100 text-red-700">
            <PackageX className="size-5" />
          </div>
          <div>
            <p className="text-2xl font-semibold tabular-nums">{data?.outCount ?? '—'}</p>
            <p className="text-sm text-muted-foreground">Sin stock</p>
          </div>
        </button>
        <button
          type="button"
          onClick={() => withReset(setStatus)(status === 'LOW' ? ALL : 'LOW')}
          className={cn(
            'flex items-center gap-3 rounded-xl border bg-card p-4 text-left transition hover:shadow-sm',
            status === 'LOW' && 'border-amber-400 ring-1 ring-amber-400',
          )}
        >
          <div className="flex size-10 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
            <AlertTriangle className="size-5" />
          </div>
          <div>
            <p className="text-2xl font-semibold tabular-nums">{data?.lowCount ?? '—'}</p>
            <p className="text-sm text-muted-foreground">Bajo el mínimo</p>
          </div>
        </button>
      </div>

      <Card className="gap-0 overflow-hidden py-0">
        <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => withReset(setSearch)(e.target.value)}
              placeholder="Buscar producto…"
              className="pl-9"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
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
            <Select value={categoryId} onValueChange={withReset(setCategoryId)}>
              <SelectTrigger className="w-full sm:w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todas las categorías</SelectItem>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {hasFilters && (
              <Button
                variant="ghost"
                onClick={() => {
                  setSearch('');
                  setLocationId(ALL);
                  setCategoryId(ALL);
                  setStatus(ALL);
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
                <TableHead className="pl-4">Producto</TableHead>
                {isAdmin && <TableHead className="hidden sm:table-cell">Sede</TableHead>}
                <TableHead>Hay</TableHead>
                <TableHead className="hidden md:table-cell">Mínimo</TableHead>
                <TableHead className="hidden lg:table-cell">Faltan</TableHead>
                <TableHead className="hidden sm:table-cell">Estado</TableHead>
                <TableHead className="pr-4 text-right">
                  <span className="sr-only">Acciones</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading &&
                Array.from({ length: 6 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={7} className="px-4">
                      <Skeleton className="h-10 w-full" />
                    </TableCell>
                  </TableRow>
                ))}
              {data?.data.map((r) => (
                <TableRow
                  key={r.id}
                  className={cn('cursor-pointer', r.status === 'OUT' && 'bg-red-50/40')}
                  onClick={() => setSelected(r.productId)}
                >
                  <TableCell className="max-w-64 pl-4 whitespace-normal">
                    <p className="font-mono text-xs text-muted-foreground">{r.product.code}</p>
                    <p className="font-medium">{r.product.name}</p>
                    {isAdmin && <p className="text-xs text-muted-foreground sm:hidden">{r.location.name}</p>}
                  </TableCell>
                  {isAdmin && <TableCell className="hidden sm:table-cell">{r.location.name}</TableCell>}
                  <TableCell>
                    <StockBreakdown quantity={r.quantity} product={r.product} />
                  </TableCell>
                  <TableCell className="hidden text-sm md:table-cell">
                    {minLabel(r.minQty, r.minUnit, r.minBase, r.product.baseUnit)}
                  </TableCell>
                  <TableCell className="hidden font-medium text-red-600 lg:table-cell">
                    {qtyLabel(r.missing, r.product.baseUnit)}
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <StockStatusBadge status={r.status} />
                  </TableCell>
                  <TableCell className="pr-4 text-right">
                    {canManageStock(user, r.location) && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={(e) => {
                          e.stopPropagation();
                          setMovement({ type: 'ENTRY', product: r.product, location: r.location, current: r.quantity });
                        }}
                      >
                        <PackagePlus /> <span className="hidden xl:inline">Ingresar</span>
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {!isLoading && data?.data.length === 0 && (
            <EmptyState
              title={hasFilters ? 'Sin resultados' : '¡Todo en orden!'}
              description={hasFilters ? 'Prueba con otros filtros.' : 'Ningún producto está por debajo de su mínimo.'}
            />
          )}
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

      <MovementDialog target={movement} onClose={() => setMovement(null)} />
      <StockDetailSheet productId={selected} onClose={() => setSelected(null)} />
    </>
  );
}
