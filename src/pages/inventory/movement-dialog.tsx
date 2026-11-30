import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Loader2, Minus, Plus, ScanLine } from 'lucide-react';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { api, getErrorMessage } from '@/lib/api';
import { fmt, qtyLabel } from '@/lib/stock';
import { cn } from '@/lib/utils';
import type { InventoryProduct, LocationSummary } from '@/types';
import { StockBreakdown } from './stock-components';

export const ADJUSTMENT_REASONS = [
  'CONTEO FÍSICO',
  'ROTURA O DAÑO',
  'PÉRDIDA O ROBO',
  'DEVOLUCIÓN',
  'VENCIMIENTO',
  'CORRECCIÓN DE ERROR',
  'OTRO',
];

type Direction = 'IN' | 'OUT' | 'SET';

export interface MovementTarget {
  type: 'ENTRY' | 'ADJUSTMENT';
  product: InventoryProduct;
  location: LocationSummary;
  current: number;
}

const toInt = (v: string) => (/^\d+$/.test(v) ? Number(v) : 0);

export function MovementDialog({
  target,
  onClose,
}: {
  target: MovementTarget | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const showSuccess = useSuccessDialog();
  const [boxes, setBoxes] = useState('');
  const [packages, setPackages] = useState('');
  const [pieces, setPieces] = useState('');
  const [direction, setDirection] = useState<Direction>('IN');
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (target) {
      setBoxes('');
      setPackages('');
      setPieces('');
      setDirection('IN');
      setReason('');
      setNote('');
      setError(null);
    }
  }, [target]);

  const p = target?.product;
  const amount =
    toInt(boxes) * (p?.unitsPerBox ?? 0) + toInt(packages) * (p?.unitsPerPackage ?? 0) + toInt(pieces);
  const current = target?.current ?? 0;
  const isEntry = target?.type === 'ENTRY';
  const after = isEntry
    ? current + amount
    : direction === 'SET'
      ? amount
      : direction === 'OUT'
        ? current - amount
        : current + amount;
  const delta = after - current;

  const mutation = useMutation({
    mutationFn: async () =>
      (
        await api.post('/inventory/movements', {
          productId: target!.product.id,
          locationId: target!.location.id,
          type: target!.type,
          direction: isEntry ? undefined : direction,
          boxes: toInt(boxes),
          packages: toInt(packages),
          pieces: toInt(pieces),
          reason: isEntry ? undefined : reason,
          note: note.trim() || null,
        })
      ).data,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['inventory'] });
      const t = target!;
      onClose();
      showSuccess({
        title: isEntry ? 'Ingreso registrado' : 'Ajuste registrado',
        description: `${t.product.code} · ${t.product.name} en ${t.location.name}: ${qtyLabel(current, t.product.baseUnit)} → ${qtyLabel(after, t.product.baseUnit)}`,
      });
    },
    onError: (e) => setError(getErrorMessage(e, 'No se pudo registrar')),
  });

  const submit = () => {
    setError(null);
    if (!isEntry && !reason) return setError('Selecciona el motivo del ajuste');
    if (isEntry && amount <= 0) return setError('Indica la cantidad que ingresa');
    if (!isEntry && direction !== 'SET' && amount <= 0) return setError('Indica la cantidad a ajustar');
    if (after < 0) return setError(`No puedes quitar más de lo que hay (${fmt(current)})`);
    if (delta === 0) return setError('No hay ningún cambio en el stock');
    mutation.mutate();
  };

  const qtyField = (
    label: string,
    value: string,
    set: (v: string) => void,
    hint?: string,
  ) => (
    <Field label={label} hint={hint}>
      <Input
        inputMode="numeric"
        value={value}
        onChange={(e) => set(e.target.value.replace(/\D/g, ''))}
        placeholder="0"
        className="text-lg font-semibold tabular-nums"
      />
    </Field>
  );

  const unit = p?.baseUnit === 'PIEZA' ? 'Piezas' : 'Unidades';

  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && !mutation.isPending && onClose()}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-lg">
        {target && p && (
          <>
            <DialogHeader>
              <DialogTitle>{isEntry ? 'Ingreso de mercadería' : 'Ajuste de inventario'}</DialogTitle>
              <DialogDescription>
                <span className="font-mono">{p.code}</span> · {p.name} — {target.location.name}
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-4">
              <ErrorAlert message={error} />

              {!isEntry && (
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['IN', 'Sumar', Plus],
                      ['OUT', 'Restar', Minus],
                      ['SET', 'Conteo físico', ScanLine],
                    ] as const
                  ).map(([value, label, Icon]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setDirection(value)}
                      className={cn(
                        'flex flex-col items-center gap-1 rounded-lg border p-2.5 text-sm font-medium transition',
                        direction === value ? 'border-primary bg-primary/5 text-primary ring-1 ring-primary' : 'hover:bg-muted',
                      )}
                    >
                      <Icon className="size-4" />
                      {label}
                    </button>
                  ))}
                </div>
              )}

              <p className="text-sm text-muted-foreground">
                {isEntry
                  ? '¿Cuánto llegó? Puedes combinar cajas, paquetes y piezas sueltas.'
                  : direction === 'SET'
                    ? 'Escribe la cantidad que contaste físicamente. El sistema calcula la diferencia.'
                    : direction === 'OUT'
                      ? '¿Cuánto hay que quitar?'
                      : '¿Cuánto hay que sumar?'}
              </p>

              <div className="grid grid-cols-3 gap-3">
                {p.unitsPerBox &&
                  qtyField('Cajas', boxes, setBoxes, `× ${fmt(p.unitsPerBox)}`)}
                {p.unitsPerPackage &&
                  qtyField('Paquetes', packages, setPackages, `× ${fmt(p.unitsPerPackage)}`)}
                {qtyField(p.unitsPerBox || p.unitsPerPackage ? `${unit} sueltas` : unit, pieces, setPieces)}
              </div>

              {!isEntry && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Motivo" required>
                    <Select value={reason || undefined} onValueChange={setReason}>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Seleccionar" />
                      </SelectTrigger>
                      <SelectContent>
                        {ADJUSTMENT_REASONS.map((r) => (
                          <SelectItem key={r} value={r}>
                            {r}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field label="Nota" hint="Opcional">
                    <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={250} className="uppercase" />
                  </Field>
                </div>
              )}
              {isEntry && (
                <Field label="Nota" hint="Opcional: proveedor, factura, observación">
                  <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={250} className="uppercase" />
                </Field>
              )}

              {/* Antes → después */}
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-lg border bg-muted/30 p-4">
                <div>
                  <p className="mb-1 text-xs font-medium text-muted-foreground uppercase">Ahora</p>
                  <StockBreakdown quantity={current} product={p} />
                </div>
                <div className="flex flex-col items-center">
                  <ArrowRight className="size-5 text-muted-foreground" />
                  {delta !== 0 && (
                    <span
                      className={cn(
                        'mt-1 text-xs font-semibold tabular-nums',
                        delta > 0 ? 'text-emerald-600' : 'text-red-600',
                      )}
                    >
                      {delta > 0 ? '+' : ''}
                      {fmt(delta)}
                    </span>
                  )}
                </div>
                <div>
                  <p className="mb-1 text-xs font-medium text-muted-foreground uppercase">Quedará</p>
                  {after < 0 ? (
                    <p className="text-sm font-medium text-destructive">No alcanza</p>
                  ) : (
                    <StockBreakdown quantity={after} product={p} />
                  )}
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>
                Cancelar
              </Button>
              <Button onClick={submit} disabled={mutation.isPending}>
                {mutation.isPending && <Loader2 className="animate-spin" />}
                {isEntry ? 'Registrar ingreso' : 'Registrar ajuste'}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
