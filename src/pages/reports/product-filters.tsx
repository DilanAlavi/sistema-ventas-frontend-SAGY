import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { useCurrentUser } from '@/auth/auth-context';
import { Card } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useBrands, useCategories } from '@/hooks/use-catalogs';
import { api } from '@/lib/api';
import { PeriodFilter } from './period-filter';
import type { useReportUrl } from './use-report-url';

const ALL = 'all';

function Choice({ label, all, value, options, onChange }: {
  label: string;
  all: string;
  value: string | null;
  options: { id: string; name: string }[] | undefined;
  onChange: (v: string | null) => void;
}) {
  return (
    <Select value={value ?? ALL} onValueChange={(v) => onChange(v === ALL ? null : v)}>
      <SelectTrigger className="w-full" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{all}</SelectItem>
        {options?.map((o) => (
          <SelectItem key={o.id} value={o.id}>
            {o.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Fecha, sucursal y tipo de cliente; categoría y marca solo donde hay varios productos */
export function ProductFilters({ report, catalogs }: { report: ReturnType<typeof useReportUrl>; catalogs?: boolean }) {
  const isAdmin = useCurrentUser().role === 'ADMIN';
  const [url] = useSearchParams();
  const { data: filters } = useQuery({
    queryKey: ['reports', 'filters'],
    queryFn: async () => (await api.get<{ locations: { id: string; name: string }[]; types: string[] }>('/reports/filters')).data,
  });
  const { data: categories } = useCategories(catalogs);
  const { data: brands } = useBrands(catalogs);
  const pick = (key: string) => ({ value: url.get(key), onChange: (v: string | null) => report.set({ [key]: v }) });
  return (
    <Card className="mb-5 gap-3 p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center">
        <PeriodFilter value={report.period} onChange={report.setPeriod} />
      </div>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {isAdmin && <Choice label="Sucursal" all="Todas las sucursales" options={filters?.locations} {...pick('sede')} />}
        {catalogs && <Choice label="Categoría" all="Todas las categorías" options={categories} {...pick('categoria')} />}
        {catalogs && <Choice label="Marca" all="Todas las marcas" options={brands} {...pick('marca')} />}
        <Choice label="Tipo de cliente" all="Todos los clientes" options={filters?.types.map((name) => ({ id: name, name }))} {...pick('tipo')} />
      </div>
    </Card>
  );
}
