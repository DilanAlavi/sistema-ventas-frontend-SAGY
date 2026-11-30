import { Search, X } from 'lucide-react';
import { CameraScanButton } from '@/components/barcode/camera-scanner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useBrands, useCategories } from '@/hooks/use-catalogs';
import { PACKAGING_TYPE_LABELS } from '@/lib/packaging';
import type { PackagingType } from '@/types';
import { ALL, type useProductFilters } from './use-product-filters';

type Filters = ReturnType<typeof useProductFilters>;

export function ProductFiltersBar({
  filters,
  showBrand = true,
  showStatus = true,
}: {
  filters: Filters;
  showBrand?: boolean;
  showStatus?: boolean;
}) {
  const { data: categories = [] } = useCategories();
  const { data: brands = [] } = useBrands(showBrand);
  const { values, set, hasFilters, reset } = filters;

  return (
    <div className="flex flex-col gap-3 border-b p-4 xl:flex-row xl:items-center">
      <div className="flex flex-1 gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={values.search}
            onChange={(e) => set.search(e.target.value)}
            placeholder="Buscar por código, nombre, nombre alternativo, marca o código de barras…"
            className="pl-9"
          />
        </div>
        <CameraScanButton onDetected={set.search} />
      </div>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Select value={values.categoryId} onValueChange={set.categoryId}>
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
        {showBrand && (
          <Select value={values.brandId} onValueChange={set.brandId}>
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
        )}
        <Select value={values.packaging} onValueChange={set.packaging}>
          <SelectTrigger className="w-full sm:w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todo empaque</SelectItem>
            {(Object.keys(PACKAGING_TYPE_LABELS) as PackagingType[]).map((t) => (
              <SelectItem key={t} value={t}>
                {PACKAGING_TYPE_LABELS[t]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {showStatus && (
          <Select value={values.status} onValueChange={set.status}>
            <SelectTrigger className="w-full sm:w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todos</SelectItem>
              <SelectItem value="active">Activos</SelectItem>
              <SelectItem value="inactive">Inactivos</SelectItem>
            </SelectContent>
          </Select>
        )}
        {hasFilters && (
          <Button variant="ghost" onClick={reset}>
            <X /> Limpiar
          </Button>
        )}
      </div>
    </div>
  );
}
