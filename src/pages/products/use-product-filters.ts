import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useDebounce } from '@/hooks/use-debounce';

export const ALL = 'all';

/** Filtros compartidos por Productos y Empaques */
export function useProductFilters(defaultStatus = ALL) {
  // ?buscar=… viene de los productos más vendidos del Inicio
  const [url] = useSearchParams();
  const [search, setSearch] = useState(url.get('buscar') ?? '');
  const [brandId, setBrandId] = useState(ALL);
  const [categoryId, setCategoryId] = useState(ALL);
  const [packaging, setPackaging] = useState(ALL);
  const [status, setStatus] = useState(defaultStatus);
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounce(search);

  const withReset =
    <T,>(setter: (v: T) => void) =>
    (v: T) => {
      setter(v);
      setPage(1);
    };

  const params = {
    search: debouncedSearch || undefined,
    brandId: brandId === ALL ? undefined : brandId,
    categoryId: categoryId === ALL ? undefined : categoryId,
    packaging: packaging === ALL ? undefined : packaging,
    status: status === ALL ? undefined : status,
  };

  const hasFilters =
    !!search || brandId !== ALL || categoryId !== ALL || packaging !== ALL || status !== defaultStatus;

  return {
    values: { search, brandId, categoryId, packaging, status, page },
    set: {
      search: withReset(setSearch),
      brandId: withReset(setBrandId),
      categoryId: withReset(setCategoryId),
      packaging: withReset(setPackaging),
      status: withReset(setStatus),
      page: setPage,
    },
    params,
    hasFilters,
    reset: () => {
      setSearch('');
      setBrandId(ALL);
      setCategoryId(ALL);
      setPackaging(ALL);
      setStatus(defaultStatus);
      setPage(1);
    },
  };
}
