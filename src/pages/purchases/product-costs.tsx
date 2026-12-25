import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowRight, BadgeDollarSign, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { ErrorAlert } from '@/components/common';
import { Button } from '@/components/ui/button';
import { api, getErrorMessage } from '@/lib/api';
import { formatBs } from '@/lib/pricing';
import type { CostChange } from '@/types';
import { useRefreshPurchases } from './use-refresh-purchases';

/** Compra recibida: costo guardado del producto y el que quedaría con esta compra */
export function ProductCosts({ purchaseId }: { purchaseId: string }) {
  const refresh = useRefreshPurchases();
  const [skipped, setSkipped] = useState<string[]>([]);
  const { data } = useQuery({
    queryKey: ['purchases', 'product-costs', purchaseId],
    queryFn: async () => (await api.get<CostChange[]>(`/purchases/${purchaseId}/product-costs`)).data,
  });
  const changed = data?.filter((c) => c.presentations.some((p) => p.changes)) ?? [];
  const chosen = changed.filter((c) => !skipped.includes(c.product.id));
  const mutation = useMutation({
    mutationFn: async () => api.post(`/purchases/${purchaseId}/product-costs`, { productIds: chosen.map((c) => c.product.id) }),
    onSuccess: refresh,
  });
  if (!changed.length) return null;
  return (
    <section className="space-y-3 rounded-lg border border-sky-200 bg-sky-50/50 p-3">
      <div>
        <p className="font-medium">El costo cambia con esta compra</p>
        <p className="text-xs text-muted-foreground">Actualiza el costo guardado de los productos que elijas. Los precios de venta no cambian.</p>
      </div>
      <ErrorAlert message={mutation.error ? getErrorMessage(mutation.error) : null} />
      <ul className="divide-y rounded-lg border bg-background">
        {changed.map((c) => (
          <li key={c.product.id} className="p-3">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                className="size-4 accent-sky-500"
                checked={!skipped.includes(c.product.id)}
                onChange={(e) => setSkipped(e.target.checked ? skipped.filter((x) => x !== c.product.id) : [...skipped, c.product.id])}
              />
              {c.product.code} · {c.product.name}
            </label>
            <ul className="mt-1 ml-6 space-y-0.5 text-sm">
              {c.presentations
                .filter((p) => p.changes)
                .map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-2 tabular-nums">
                    <span className="min-w-28 text-xs text-muted-foreground">{p.name}</span>
                    <span className="text-muted-foreground">{p.before ? formatBs(p.before) : 'Sin costo'}</span>
                    <ArrowRight className="size-3 text-muted-foreground" />
                    <span className="font-semibold">{formatBs(p.after)}</span>
                  </li>
                ))}
            </ul>
          </li>
        ))}
      </ul>
      <Button size="sm" onClick={() => mutation.mutate()} disabled={mutation.isPending || !chosen.length}>
        {mutation.isPending ? <Loader2 className="animate-spin" /> : <BadgeDollarSign />} Actualizar costo de {chosen.length} producto(s)
      </Button>
    </section>
  );
}
