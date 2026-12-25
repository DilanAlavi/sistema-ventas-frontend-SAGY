import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { EmptyState, ErrorAlert, Tag } from '@/components/common';
import { api, getErrorMessage } from '@/lib/api';
import { formatDay } from '@/lib/format';
import { formatBs } from '@/lib/pricing';
import { PURCHASE_STATUS_META, itemQuantity, purchaseNumber } from '@/lib/purchases';
import { cn } from '@/lib/utils';
import type { ProductPurchase, PurchaseItem } from '@/types';
import { CostChart, formatPieceCost } from './cost-chart';
import { PurchaseDialog } from './purchase-dialog';

/** Ficha del producto: a quién se le compró, cuándo y a qué costo. Solo Admin */
export function ProductPurchases({ productId }: { productId: string }) {
  const [purchaseId, setPurchaseId] = useState<string | null>(null);
  const { data, error } = useQuery({
    queryKey: ['purchases', 'by-product', productId],
    queryFn: async () =>
      (await api.get<{ product: PurchaseItem['product']; items: ProductPurchase[] }>(`/purchases/by-product/${productId}`)).data,
  });
  if (error) return <ErrorAlert message={getErrorMessage(error)} />;
  if (!data) return <Loader2 className="mx-auto my-10 size-6 animate-spin text-muted-foreground" />;
  if (!data.items.length) return <EmptyState title="Todavía no se compró" description="Aquí verás a quién se compró, cuándo y a qué costo." />;

  const unit = data.product.baseUnit === 'PIEZA' ? 'pieza' : 'unidad';
  const priced = data.items.filter((i) => i.pieceCost !== null);
  const [last, previous] = priced;
  const change = last && previous && Number(previous.pieceCost) > 0 ? (Number(last.pieceCost) / Number(previous.pieceCost) - 1) * 100 : null;
  return (
    <div className="space-y-5">
      {last && (
        <div>
          <p className="text-xs text-muted-foreground">Último costo por {unit}</p>
          <p className="text-2xl font-semibold">{formatPieceCost(last.pieceCost!)}</p>
          {change !== null && (
            <p className={cn('text-sm', change > 0 ? 'text-red-700' : change < 0 ? 'text-emerald-700' : 'text-muted-foreground')}>
              {change === 0 ? 'Igual que' : `${change > 0 ? 'Subió' : 'Bajó'} ${Math.abs(change).toFixed(1).replace('.', ',')} % frente a`} la compra anterior
            </p>
          )}
        </div>
      )}
      {priced.length > 1 && (
        <div className="space-y-6">
          <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">Evolución del costo por {unit} (Bs)</p>
          <CostChart items={priced} />
        </div>
      )}
      <ul className="divide-y rounded-lg border">
        {data.items.map((i) => (
          <li key={i.id}>
            <button type="button" onClick={() => setPurchaseId(i.purchaseId)} className="flex w-full items-start justify-between gap-3 px-3 py-2.5 text-left text-sm hover:bg-muted/50">
              <span className="min-w-0">
                <span className="block font-medium">{i.supplier.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {formatDay(i.date)} · {purchaseNumber(i.number)} · {i.location}
                </span>
                <span className="block text-xs text-muted-foreground">{itemQuantity({ ...i, product: data.product })}</span>
                {i.status === 'ORDERED' && <Tag className={PURCHASE_STATUS_META.ORDERED.className}>Pedida, no llegó</Tag>}
              </span>
              <span className="shrink-0 text-right tabular-nums">
                <span className="block font-semibold">{i.unitCost ? formatBs(i.unitCost) : 'Falta costo'}</span>
                {i.pieceCost && i.unitsPer > 1 && (
                  <span className="block text-xs text-muted-foreground">
                    {formatPieceCost(i.pieceCost)} por {unit}
                  </span>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <PurchaseDialog purchaseId={purchaseId} onClose={() => setPurchaseId(null)} />
    </div>
  );
}
