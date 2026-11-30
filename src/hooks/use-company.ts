import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { Company } from '@/types';

export function useCompany() {
  return useQuery({
    queryKey: ['company'],
    queryFn: async () => (await api.get<Company>('/company')).data,
    staleTime: 5 * 60_000,
  });
}
