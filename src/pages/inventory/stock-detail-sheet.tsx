import { useQuery } from '@tanstack/react-query';
import { Bell, PackagePlus, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { Tag } from '@/components/common';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';
import { LOCATION_TYPE_LABELS, formatDateTime } from '@/lib/format';
import { MOVEMENT_LABELS, fmt, minLabel } from '@/lib/stock';
import { cn } from '@/lib/utils';
import { PackagingChain } from '@/pages/products/packaging-chain';
import type { ProductStockDetail } from '@/types';
import { MinimumDialog, type MinimumTarget } from './minimum-dialog';
import { MovementDialog, type MovementTarget } from './movement-dialog';
import { StockBreakdown, StockStatusBadge } from './stock-components';

/** Detalle de un producto: stock en cada sede + últimos movimientos */
export function StockDetailSheet({
  productId,
  onClose,
}: {
  productId: string | null;
  onClose: () => void;
}) {
  const [movement, setMovement] = useState<MovementTarget | null>(null);
  const [minimum, setMinimum] = useState<MinimumTarget | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['inventory', 'product', productId],
    queryFn: async () => (await api.get<ProductStockDetail>(`/inventory/products/${productId}`)).data,
    enabled: !!productId,
  });

  const p = data?.product;

  return (
    <>
      <Sheet open={!!productId} onOpenChange={(o) => !o && onClose()}>
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl">
          <SheetHeader className="border-b px-6 py-5">
            <SheetTitle className="text-lg">{p ? p.name : 'Cargando…'}</SheetTitle>
            <SheetDescription>
              {p && (
                <>
                  <span className="font-mono">{p.code}</span> · {p.brand.name} · {p.category.name}
                </>
              )}
            </SheetDescription>
            {p && (
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <PackagingChain product={p} />
              </div>
            )}
          </SheetHeader>

          <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
            {isLoading || !data || !p ? (
              <div className="space-y-3">
                <Skeleton className="h-24" />
                <Skeleton className="h-24" />
                <Skeleton className="h-24" />
              </div>
            ) : (
              <>
                {data.stocks.length > 1 && (
                  <div className="rounded-xl border bg-primary/5 p-4">
                    <p className="mb-1 text-xs font-semibold tracking-wider text-primary uppercase">
                      Total en todas las sedes
                    </p>
                    <StockBreakdown quantity={data.total} product={p} size="lg" />
                  </div>
                )}

                <div className="space-y-3">
                  {data.stocks.map((s) => (
                    <div
                      key={s.location.id}
                      className={cn(
                        'rounded-xl border p-4',
                        s.status === 'OUT' && 'border-red-200',
                        s.status === 'LOW' && 'border-amber-200',
                      )}
                    >
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-semibold">{s.location.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {LOCATION_TYPE_LABELS[s.location.type]}
                          </p>
                        </div>
                        <StockStatusBadge status={s.status} />
                      </div>
                      <StockBreakdown quantity={s.quantity} product={p} size="lg" />
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                          <Bell className="size-3.5" />
                          Mínimo:{' '}
                          <span className="font-medium text-foreground">
                            {minLabel(s.minQty, s.minUnit, s.minBase, p.baseUnit) ?? 'sin definir'}
                          </span>
                        </p>
                        {s.canManage && (
                          <div className="flex flex-wrap gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setMinimum({ product: p, location: s.location, minQty: s.minQty, minUnit: s.minUnit })
                              }
                            >
                              <Bell /> Mínimo
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setMovement({ type: 'ADJUSTMENT', product: p, location: s.location, current: s.quantity })
                              }
                            >
                              <SlidersHorizontal /> Ajustar
                            </Button>
                            <Button
                              size="sm"
                              onClick={() =>
                                setMovement({ type: 'ENTRY', product: p, location: s.location, current: s.quantity })
                              }
                            >
                              <PackagePlus /> Ingresar
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div>
                  <h3 className="mb-2 text-sm font-semibold">Últimos movimientos</h3>
                  {data.movements.length === 0 ? (
                    <p className="rounded-lg border p-4 text-center text-sm text-muted-foreground">
                      Sin movimientos registrados.
                    </p>
                  ) : (
                    <ul className="divide-y rounded-lg border text-sm">
                      {data.movements.map((m) => (
                        <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 p-3">
                          <Tag className="border-slate-200 bg-slate-50 text-slate-700">
                            {MOVEMENT_LABELS[m.type]}
                          </Tag>
                          <span
                            className={cn(
                              'font-semibold tabular-nums',
                              m.quantity > 0 ? 'text-emerald-600' : 'text-red-600',
                            )}
                          >
                            {m.quantity > 0 ? '+' : ''}
                            {fmt(m.quantity)}
                          </span>
                          <span className="text-muted-foreground">→ saldo {fmt(m.balanceAfter)}</span>
                          <span className="text-muted-foreground">· {m.location.name}</span>
                          {m.reason && <span className="text-xs text-muted-foreground">· {m.reason}</span>}
                          <span className="ml-auto text-xs text-muted-foreground">
                            {formatDateTime(m.createdAt)}
                            {m.user ? ` · @${m.user.username}` : ''}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <MovementDialog target={movement} onClose={() => setMovement(null)} />
      <MinimumDialog target={minimum} onClose={() => setMinimum(null)} />
    </>
  );
}
