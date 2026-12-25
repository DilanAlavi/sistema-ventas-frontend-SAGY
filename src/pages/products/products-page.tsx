import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, FileDown, FileUp, Loader2, Pencil, Plus, Power } from 'lucide-react';
import { useState } from 'react';
import { useCurrentUser } from '@/auth/auth-context';
import { EmptyState, PageHeader, Pagination, StatusBadge, Tag } from '@/components/common';
import { ProductThumb } from '@/components/files/product-thumb';
import { ConfirmDialog } from '@/components/feedback/confirm-dialog';
import { useSuccessDialog } from '@/components/feedback/success-dialog';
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
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { api, getErrorMessage } from '@/lib/api';
import { downloadFromApi } from '@/lib/download';
import { canManageProducts } from '@/lib/permissions';
import type { Paginated, Product } from '@/types';
import { ImportDialog } from './import-dialog';
import { PackagingChain } from './packaging-chain';
import { ProductFiltersBar } from './product-filters-bar';
import { ProductFormSheet } from './product-form-sheet';
import { useProductFilters } from './use-product-filters';

const PAGE_SIZE = 20;

function IconAction({
  label,
  onClick,
  className,
  children,
}: {
  label: string;
  onClick: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-sm" onClick={onClick} aria-label={label} className={className}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export function ProductsPage() {
  const user = useCurrentUser();
  const canManage = canManageProducts(user.role);
  const queryClient = useQueryClient();
  const showSuccess = useSuccessDialog();
  const filters = useProductFilters();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [toggling, setToggling] = useState<Product | null>(null);
  const [exporting, setExporting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const params = { ...filters.params, page: filters.values.page, pageSize: PAGE_SIZE };
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['products', 'list', params],
    queryFn: async () => (await api.get<Paginated<Product>>('/products', { params })).data,
    placeholderData: keepPreviousData,
  });

  const toggleMutation = useMutation({
    mutationFn: async (p: Product) =>
      (await api.patch<Product>(`/products/${p.id}/status`, { isActive: !p.isActive })).data,
    onSuccess: async (p) => {
      await queryClient.invalidateQueries({ queryKey: ['products'] });
      setToggling(null);
      showSuccess({
        title: p.isActive ? 'Producto activado' : 'Producto desactivado',
        description: `${p.code} · ${p.name}`,
      });
    },
    onError: (e) => {
      setToggling(null);
      setActionError(getErrorMessage(e));
    },
  });

  const exportExcel = async () => {
    setExporting(true);
    setActionError(null);
    try {
      await downloadFromApi('/products/export', 'productos.xlsx', filters.params);
    } catch (e) {
      setActionError(getErrorMessage(e, 'No se pudo exportar'));
    } finally {
      setExporting(false);
    }
  };

  const open = (p: Product | null) => {
    setEditing(p);
    setFormOpen(true);
  };

  return (
    <>
      <PageHeader
        title="Productos"
        description={
          data ? `${data.total} producto(s) encontrados.` : 'Catálogo de productos de la empresa.'
        }
        actions={
          <>
            <Button variant="outline" onClick={() => void exportExcel()} disabled={exporting}>
              {exporting ? <Loader2 className="animate-spin" /> : <FileDown />}
              Exportar Excel
            </Button>
            {canManage && (
              <>
                <Button variant="outline" onClick={() => setImportOpen(true)}>
                  <FileUp /> Importar Excel
                </Button>
                <Button onClick={() => open(null)}>
                  <Plus /> Nuevo producto
                </Button>
              </>
            )}
          </>
        }
      />

      {actionError && (
        <p className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {actionError}
        </p>
      )}

      <Card className="gap-0 overflow-hidden py-0">
        <ProductFiltersBar filters={filters} />

        <div className={isFetching && !isLoading ? 'opacity-60 transition-opacity' : ''}>
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead className="pl-4">Código</TableHead>
                <TableHead>Producto</TableHead>
                <TableHead className="hidden md:table-cell">Marca</TableHead>
                <TableHead className="hidden xl:table-cell">Categoría</TableHead>
                <TableHead className="hidden lg:table-cell">Empaque</TableHead>
                <TableHead className="hidden 2xl:table-cell">Código de barras</TableHead>
                <TableHead className="hidden sm:table-cell">Estado</TableHead>
                <TableHead className="pr-4 text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading &&
                Array.from({ length: 6 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={8} className="px-4">
                      <Skeleton className="h-9 w-full" />
                    </TableCell>
                  </TableRow>
                ))}
              {data?.data.map((p) => (
                <TableRow key={p.id} className={!p.isActive ? 'text-muted-foreground' : undefined}>
                  <TableCell className="pl-4 font-mono text-xs font-medium">{p.code}</TableCell>
                  <TableCell className="max-w-72 whitespace-normal">
                    <div className="flex items-center gap-3">
                      <ProductThumb url={p.imageUrl} />
                      <div className="min-w-0">
                        <p className="font-medium text-foreground">{p.name}</p>
                        {p.alternativeNames.length > 0 && (
                          <p className="truncate text-xs text-muted-foreground">
                            También: {p.alternativeNames.join(', ')}
                          </p>
                        )}
                        <p className="text-xs text-muted-foreground md:hidden">{p.brand.name}</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{p.brand.name}</TableCell>
                  <TableCell className="hidden xl:table-cell">
                    <Tag className="border-slate-200 bg-slate-50 text-slate-700">{p.category.name}</Tag>
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    <PackagingChain product={p} showTotal={false} />
                  </TableCell>
                  <TableCell className="hidden font-mono text-xs 2xl:table-cell">{p.barcode}</TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <StatusBadge active={p.isActive} />
                  </TableCell>
                  <TableCell className="pr-4">
                    <div className="flex justify-end gap-0.5">
                      {canManage ? (
                        <>
                          <IconAction label="Editar" onClick={() => open(p)}>
                            <Pencil />
                          </IconAction>
                          <IconAction
                            label={p.isActive ? 'Desactivar' : 'Activar'}
                            onClick={() => setToggling(p)}
                            className={
                              p.isActive
                                ? 'text-red-600 hover:bg-red-50 hover:text-red-700'
                                : 'text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700'
                            }
                          >
                            <Power />
                          </IconAction>
                        </>
                      ) : (
                        <IconAction label="Ver detalle" onClick={() => open(p)}>
                          <Eye />
                        </IconAction>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {!isLoading && data?.data.length === 0 && (
            <EmptyState
              title="No se encontraron productos"
              description={
                filters.hasFilters
                  ? 'Prueba con otros filtros.'
                  : canManage
                    ? 'Crea uno nuevo o impórtalos desde Excel.'
                    : undefined
              }
            />
          )}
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

      <ProductFormSheet open={formOpen} onOpenChange={setFormOpen} product={editing} readOnly={!canManage} />
      {canManage && <ImportDialog open={importOpen} onOpenChange={setImportOpen} />}

      <ConfirmDialog
        open={!!toggling}
        onOpenChange={(o) => !o && setToggling(null)}
        title={toggling?.isActive ? '¿Desactivar producto?' : '¿Activar producto?'}
        description={
          toggling
            ? toggling.isActive
              ? `${toggling.code} · ${toggling.name} dejará de aparecer como activo. Su historial se conserva.`
              : `${toggling.code} · ${toggling.name} volverá a estar disponible.`
            : ''
        }
        confirmLabel={toggling?.isActive ? 'Desactivar' : 'Activar'}
        destructive={toggling?.isActive}
        loading={toggleMutation.isPending}
        onConfirm={() => toggling && toggleMutation.mutate(toggling)}
      />
    </>
  );
}
