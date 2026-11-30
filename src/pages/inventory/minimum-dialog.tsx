import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ErrorAlert, Field } from '@/components/common';
import { useSuccessDialog } from '@/components/feedback/success-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { api, getErrorMessage } from '@/lib/api';
import { fmt, minLabel, qtyLabel } from '@/lib/stock';
import { cn } from '@/lib/utils';
import type { InventoryProduct, LocationSummary, StockUnit } from '@/types';

export interface MinimumTarget {
  product: InventoryProduct;
  location: LocationSummary;
  minQty: number | null;
  minUnit: StockUnit | null;
}

/** Stock mínimo por sede, en piezas/unidades, paquetes o cajas */
export function MinimumDialog({ target, onClose }: { target: MinimumTarget | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const showSuccess = useSuccessDialog();
  const [qty, setQty] = useState('');
  const [unit, setUnit] = useState<StockUnit>('PIEZA');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!target) return;
    setQty(target.minQty ? String(target.minQty) : '');
    setUnit(
      target.minUnit ??
        (target.product.unitsPerBox && target.product.unitsPerBox > 1
          ? 'CAJA'
          : target.product.unitsPerPackage
            ? 'PAQUETE'
            : 'PIEZA'),
    );
    setError(null);
  }, [target]);

  const p = target?.product;
  const units: { value: StockUnit; label: string; factor: number }[] = p
    ? [
        { value: 'PIEZA', label: p.baseUnit === 'PIEZA' ? 'Piezas' : 'Unidades', factor: 1 },
        ...(p.unitsPerPackage ? [{ value: 'PAQUETE' as const, label: 'Paquetes', factor: p.unitsPerPackage }] : []),
        ...(p.unitsPerBox ? [{ value: 'CAJA' as const, label: 'Cajas', factor: p.unitsPerBox }] : []),
      ]
    : [];
  const n = /^\d+$/.test(qty) ? Number(qty) : 0;
  const factor = units.find((u) => u.value === unit)?.factor ?? 1;

  const mutation = useMutation({
    mutationFn: async (remove: boolean) =>
      (
        await api.put('/inventory/minimum', {
          productId: target!.product.id,
          locationId: target!.location.id,
          minQty: remove ? null : n,
          minUnit: remove ? undefined : unit,
        })
      ).data,
    onSuccess: async (_data, remove) => {
      await queryClient.invalidateQueries({ queryKey: ['inventory'] });
      const t = target!;
      onClose();
      showSuccess({
        title: remove ? 'Mínimo quitado' : 'Stock mínimo guardado',
        description: remove
          ? `${t.product.code} en ${t.location.name} ya no tiene mínimo.`
          : `${t.product.code} en ${t.location.name}: avisará cuando haya menos de ${minLabel(n, unit, n * factor, t.product.baseUnit)}.`,
      });
    },
    onError: (e) => setError(getErrorMessage(e)),
  });

  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && !mutation.isPending && onClose()}>
      <DialogContent className="sm:max-w-md">
        {target && p && (
          <>
            <DialogHeader>
              <DialogTitle>Stock mínimo</DialogTitle>
              <DialogDescription>
                <span className="font-mono">{p.code}</span> · {p.name} — {target.location.name}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4">
              <ErrorAlert message={error} />
              <p className="text-sm text-muted-foreground">
                Si el stock baja de esta cantidad, aparece en <b>Bajo stock</b> y en la campanita 🔔.
              </p>
              <Field label="Unidad">
                <div className={cn('grid gap-2', units.length === 3 ? 'grid-cols-3' : units.length === 2 ? 'grid-cols-2' : 'grid-cols-1')}>
                  {units.map((u) => (
                    <button
                      key={u.value}
                      type="button"
                      onClick={() => setUnit(u.value)}
                      className={cn(
                        'rounded-lg border px-3 py-2 text-sm font-medium transition',
                        unit === u.value ? 'border-primary bg-primary/5 text-primary ring-1 ring-primary' : 'hover:bg-muted',
                      )}
                    >
                      {u.label}
                      {u.factor > 1 && <span className="block text-[11px] font-normal text-muted-foreground">de {fmt(u.factor)}</span>}
                    </button>
                  ))}
                </div>
              </Field>
              <Field label="Cantidad mínima" required>
                <Input
                  inputMode="numeric"
                  value={qty}
                  autoFocus
                  onChange={(e) => setQty(e.target.value.replace(/\D/g, ''))}
                  className="text-lg font-semibold tabular-nums"
                  placeholder="1"
                />
              </Field>
              {n > 0 && factor > 1 && (
                <p className="rounded-lg bg-muted/50 px-3 py-2 text-sm">
                  = <b>{qtyLabel(n * factor, p.baseUnit)}</b>
                </p>
              )}
            </div>
            <DialogFooter className="sm:justify-between">
              {target.minQty ? (
                <Button
                  variant="ghost"
                  className="text-destructive"
                  onClick={() => mutation.mutate(true)}
                  disabled={mutation.isPending}
                >
                  Quitar mínimo
                </Button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>
                  Cancelar
                </Button>
                <Button
                  onClick={() => (n > 0 ? mutation.mutate(false) : setError('Indica una cantidad mayor a 0'))}
                  disabled={mutation.isPending}
                >
                  {mutation.isPending && <Loader2 className="animate-spin" />}
                  Guardar
                </Button>
              </div>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
