import { useQueryClient } from '@tanstack/react-query';

/** Compras, pagos, saldos, stock y costos dependen unos de otros: se refrescan juntos */
export function useRefreshPurchases() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      ['purchases', 'suppliers', 'supplier-payments', 'inventory', 'prices'].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
      ),
    );
}
