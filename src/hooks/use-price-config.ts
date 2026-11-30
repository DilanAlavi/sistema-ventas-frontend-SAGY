import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { PriceConfig } from '@/types';

export function usePriceConfig() {
  return useQuery({
    queryKey: ['prices', 'config'],
    queryFn: async () => (await api.get<PriceConfig>('/prices/config')).data,
    staleTime: 60_000,
  });
}
