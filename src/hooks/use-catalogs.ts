import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { CatalogItem } from '@/types';

export function useCategories(enabled = true) {
  return useQuery({
    queryKey: ['catalogs', 'categories'],
    queryFn: async () => (await api.get<CatalogItem[]>('/categories')).data,
    staleTime: 60_000,
    enabled,
  });
}

export function useBrands(enabled = true) {
  return useQuery({
    queryKey: ['catalogs', 'brands'],
    queryFn: async () => (await api.get<CatalogItem[]>('/brands')).data,
    staleTime: 60_000,
    enabled,
  });
}
