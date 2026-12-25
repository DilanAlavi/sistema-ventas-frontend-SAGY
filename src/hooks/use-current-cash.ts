import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { CashSession } from '@/types';

/** Caja abierta del usuario (null si no tiene) */
export function useCurrentCash() {
  return useQuery({
    queryKey: ['cash', 'current'],
    queryFn: async () => (await api.get<{ session: CashSession | null }>('/cash/current')).data.session,
  });
}
