import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronRight, FileDown, Loader2, Search, X } from 'lucide-react';
import { useState } from 'react';
import { useCurrentUser } from '@/auth/auth-context';
import { EmptyState, PageHeader, Pagination } from '@/components/common';
import { CameraScanButton } from '@/components/barcode/camera-scanner';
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
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useBrands, useCategories } from '@/hooks/use-catalogs';
import { useDebounce } from '@/hooks/use-debounce';
import { api, getErrorMessage } from '@/lib/api';
import { downloadFromApi } from '@/lib/download';
import { STATUS_META, fmt, minLabel, stockStatus } from '@/lib/stock';
import { cn } from '@/lib/utils';
import type { LocationSummary, StockListResponse } from '@/types';
import { StockBreakdown, StockStatusBadge } from './stock-components';
import { StockDetailSheet } from './stock-detail-sheet';

const ALL = 'all';
const PAGE_SIZE = 20;

export function useInventoryLocations() {
  return useQuery({
    queryKey: ['inventory', 'locations'],
    queryFn: async () => (await api.get<LocationSummary[]>('/inventory/locations')).data,
    staleTime: 5 * 60_000,
  });
}

export function StockPage() {
  const user = useCurrentUser();
  const isAdmin = user.role === 'ADMIN';
  const [search, setSearch] = useState('');
  const [locationId, setLocationId] = useState(ALL);
  const [categoryId, setCategoryId] = useState(ALL);
  const [brandId, setBrandId] = useState(ALL);
  const [stock, setStock] = useState(ALL);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debouncedSearch = useDebounce(search);

  const { data: locations = [] } = useInventoryLocations();
  const { data: categories = [] } = useCategories();
  const { data: brands = [] } = useBrands();

  const filters = {
    search: debouncedSearch || undefined,
    locationId: locationId === ALL ? undefined : locationId,
    categoryId: categoryId === ALL ? undefined : categoryId,
    brandId: brandId === ALL ? undefined : brandId,
    stock: stock === ALL ? undefined : stock,
  };
  const params = { ...filters, page, pageSize: PAGE_SIZE };
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['inventory', 'stock', params],
    queryFn: async () => (await api.get<StockListResponse>('/inventory/stock', { params })).data,
    placeholderData: keepPreviousData,
  });

  const withReset =
    (set: (v: string) => void) =>
    (v: string) => {
      set(v);
      setPage(1);
    };
  const hasFilters = !!search || locationId !== ALL || categoryId !== ALL || brandId !== ALL || stock !== ALL;

  const singleLocation = data?.locations.length === 1 ? data.locations[0] : null;

  const exportExcel = async () => {
    setExporting(true);
    setError(null);
    try {
      await downloadFromApi('/inventory/export', 'existencias.xlsx', { view: 'stock', ...filters });
    } catch (e) {
      setError(getErrorMessage(e, 'No se pudo exportar'));
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Existencias"
        description={
          isAdmin
            ? 'Stock de cada producto en todas las sedes. Toca un producto para ver el detalle o cargar stock.'
            : `Stock de ${user.location.name}. Toca un producto para ver el detalle.`
        }
        actions={
          <Button variant="outline" onClick={() => void exportExcel()} disabled={exporting}>
            {exporting ? <Loader2 className="animate-spin" /> : <FileDown />}
            Exportar Excel
          </Button>
        }
      />
      {error && <p className="mb-4 text-sm text-destructive">{error}</p>}

      <Card className="gap-0 overflow-hidden py-0">
        <div className="flex flex-col gap-3 border-b p-4 xl:flex-row xl:items-center">
          <div className="flex flex-1 gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => withReset(setSearch)(e.target.value)}
                placeholder="Buscar por código, nombre, nombre alternativo, marca o código de barras…"
                className="pl-9"
              />
            </div>
            <CameraScanButton onDetected={withReset(setSearch)} />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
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
            <Select value={brandId} onValueChange={withReset(setBrandId)}>
              <SelectTrigger className="w-full sm:w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todas las marcas</SelectItem>
                {brands.map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {b.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={stock} onValueChange={withReset(setStock)}>
              <SelectTrigger className="w-full sm:w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todo el stock</SelectItem>
                <SelectItem value="with">Con stock</SelectItem>
                <SelectItem value="without">Sin stock</SelectItem>
                <SelectItem value="low">Bajo stock</SelectItem>
              </SelectContent>
            </Select>
            {hasFilters && (
              <Button
                variant="ghost"
                onClick={() => {
                  setSearch('');
                  setLocationId(ALL);
                  setCategoryId(ALL);
                  setBrandId(ALL);
                  setStock(ALL);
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
                <TableHead>{singleLocation ? 'Stock' : 'Total empresa'}</TableHead>
                {singleLocation ? (
                  <>
                    <TableHead className="hidden md:table-cell">Mínimo</TableHead>
                    <TableHead className="hidden sm:table-cell">Estado</TableHead>
                  </>
                ) : (
                  <TableHead className="hidden lg:table-cell">Por sede</TableHead>
                )}
                <TableHead className="w-8 pr-4" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading &&
                Array.from({ length: 6 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={5} className="px-4">
                      <Skeleton className="h-10 w-full" />
                    </TableCell>
                  </TableRow>
                ))}
              {data?.data.map((p) => {
                const levelFor = (id: string) => p.stockLevels.find((s) => s.locationId === id);
                const total = p.stockLevels.reduce((sum, s) => sum + s.quantity, 0);
                const single = singleLocation ? levelFor(singleLocation.id) : undefined;
                return (
                  <TableRow key={p.id} className="cursor-pointer" onClick={() => setSelected(p.id)}>
                    <TableCell className="max-w-72 pl-4 whitespace-normal">
                      <p className="font-mono text-xs text-muted-foreground">{p.code}</p>
                      <p className="font-medium">{p.name}</p>
                      <p className="text-xs text-muted-foreground">{p.brand.name}</p>
                    </TableCell>
                    <TableCell>
                      <StockBreakdown quantity={singleLocation ? (single?.quantity ?? 0) : total} product={p} />
                    </TableCell>
                    {singleLocation ? (
                      <>
                        <TableCell className="hidden text-sm md:table-cell">
                          {minLabel(single?.minQty ?? null, single?.minUnit ?? null, single?.minBase ?? null, p.baseUnit) ?? (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="hidden sm:table-cell">
                          <StockStatusBadge status={stockStatus(single?.quantity ?? 0, single?.minBase ?? null)} />
                        </TableCell>
                      </>
                    ) : (
                      <TableCell className="hidden lg:table-cell">
                        <div className="flex flex-wrap gap-1.5">
                          {data.locations.map((l) => {
                            const s = levelFor(l.id);
                            const status = stockStatus(s?.quantity ?? 0, s?.minBase ?? null);
                            return (
                              <Tooltip key={l.id}>
                                <TooltipTrigger asChild>
                                  <span
                                    className={cn(
                                      'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium tabular-nums',
                                      STATUS_META[status].className,
                                    )}
                                  >
                                    <span className="text-muted-foreground">{l.code}</span>
                                    {fmt(s?.quantity ?? 0)}
                                  </span>
                                </TooltipTrigger>
                                <TooltipContent>
                                  {l.name}: {STATUS_META[status].label}
                                </TooltipContent>
                              </Tooltip>
                            );
                          })}
                        </div>
                      </TableCell>
                    )}
                    <TableCell className="pr-4 text-muted-foreground">
                      <ChevronRight className="size-4" />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          {!isLoading && data?.data.length === 0 && (
            <EmptyState title="No se encontraron productos" description={hasFilters ? 'Prueba con otros filtros.' : undefined} />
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

      <StockDetailSheet productId={selected} onClose={() => setSelected(null)} />
    </>
  );
}
