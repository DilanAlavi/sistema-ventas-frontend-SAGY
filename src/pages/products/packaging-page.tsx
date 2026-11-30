import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Box, Eye, Package, Pencil, Puzzle, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { useCurrentUser } from '@/auth/auth-context';
import { EmptyState, PageHeader, Pagination } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { api } from '@/lib/api';
import { PACKAGING_TYPE_HINTS, PACKAGING_TYPE_LABELS } from '@/lib/packaging';
import { canManageProducts } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import type { PackagingSummary, PackagingType, Paginated, Product } from '@/types';
import { PackagingChain } from './packaging-chain';
import { ProductFiltersBar } from './product-filters-bar';
import { ProductFormSheet } from './product-form-sheet';
import { ALL, useProductFilters } from './use-product-filters';

const PAGE_SIZE = 25;

const CARDS: { type: PackagingType; icon: LucideIcon; tone: string }[] = [
  { type: 'BOX_PACKAGE', icon: Box, tone: 'bg-amber-100 text-amber-700' },
  { type: 'BOX', icon: Box, tone: 'bg-orange-100 text-orange-700' },
  { type: 'PACKAGE', icon: Package, tone: 'bg-sky-100 text-sky-700' },
  { type: 'NONE', icon: Puzzle, tone: 'bg-slate-100 text-slate-600' },
];

function Num({ value }: { value: number | null }) {
  return value ? (
    <span className="font-semibold tabular-nums">{value}</span>
  ) : (
    <span className="text-muted-foreground">—</span>
  );
}

export function PackagingPage() {
  const user = useCurrentUser();
  const canManage = canManageProducts(user.role);
  const filters = useProductFilters('active');
  const [selected, setSelected] = useState<Product | null>(null);

  const { data: summary } = useQuery({
    queryKey: ['products', 'packaging-summary'],
    queryFn: async () => (await api.get<PackagingSummary>('/products/packaging-summary')).data,
  });

  const params = { ...filters.params, page: filters.values.page, pageSize: PAGE_SIZE };
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['products', 'packaging', params],
    queryFn: async () => (await api.get<Paginated<Product>>('/products', { params })).data,
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader
        title="Empaques"
        description="Cómo viene cada producto: caja → paquete → pieza/unidad."
      />

      {/* Resumen por tipo de empaque (clic para filtrar) */}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {CARDS.map(({ type, icon: Icon, tone }) => {
          const active = filters.values.packaging === type;
          return (
            <button
              key={type}
              type="button"
              onClick={() => filters.set.packaging(active ? ALL : type)}
              className={cn(
                'flex items-center gap-3 rounded-xl border bg-card p-4 text-left transition hover:shadow-sm',
                active && 'border-primary ring-1 ring-primary',
              )}
            >
              <div className={cn('flex size-10 shrink-0 items-center justify-center rounded-lg', tone)}>
                <Icon className="size-5" />
              </div>
              <div className="min-w-0">
                <p className="text-2xl font-semibold tabular-nums">{summary ? summary[type] : '—'}</p>
                <p className="truncate text-sm font-medium">{PACKAGING_TYPE_LABELS[type]}</p>
                <p className="hidden truncate text-xs text-muted-foreground sm:block">
                  {PACKAGING_TYPE_HINTS[type]}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      <Card className="gap-0 overflow-hidden py-0">
        <ProductFiltersBar filters={filters} showBrand={false} />
        <div className={isFetching && !isLoading ? 'opacity-60 transition-opacity' : ''}>
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead className="pl-4">Producto</TableHead>
                <TableHead className="hidden sm:table-cell">Unidad</TableHead>
                <TableHead className="hidden text-center md:table-cell">Unid. por paquete</TableHead>
                <TableHead className="hidden text-center md:table-cell">Paquetes por caja</TableHead>
                <TableHead className="hidden text-center md:table-cell">Unid. por caja</TableHead>
                <TableHead>Cómo viene</TableHead>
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
                      <Skeleton className="h-9 w-full" />
                    </TableCell>
                  </TableRow>
                ))}
              {data?.data.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="max-w-64 pl-4 whitespace-normal">
                    <p className="font-mono text-xs text-muted-foreground">{p.code}</p>
                    <p className="font-medium">{p.name}</p>
                  </TableCell>
                  <TableCell className="hidden text-xs sm:table-cell">{p.baseUnit}</TableCell>
                  <TableCell className="hidden text-center md:table-cell">
                    <Num value={p.unitsPerPackage} />
                  </TableCell>
                  <TableCell className="hidden text-center md:table-cell">
                    <Num value={p.packagesPerBox} />
                  </TableCell>
                  <TableCell className="hidden text-center md:table-cell">
                    <Num value={p.unitsPerBox} />
                  </TableCell>
                  <TableCell>
                    <PackagingChain product={p} />
                  </TableCell>
                  <TableCell className="pr-4 text-right">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setSelected(p)}
                      aria-label={canManage ? 'Editar empaque' : 'Ver detalle'}
                    >
                      {canManage ? <Pencil /> : <Eye />}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {!isLoading && data?.data.length === 0 && <EmptyState title="No se encontraron productos" />}
        </div>
        {data && (
          <Pagination
            page={data.page}
            totalPages={data.totalPages}
            total={data.total}
            pageSize={data.pageSize}
            onPageChange={filters.set.page}
          />
        )}
      </Card>

      <ProductFormSheet
        open={!!selected}
        onOpenChange={(o) => !o && setSelected(null)}
        product={selected}
        readOnly={!canManage}
      />
    </>
  );
}
