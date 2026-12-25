import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileDown, Loader2, Minus, Plus, Undo2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ErrorAlert, Field } from '@/components/common';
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
import { Skeleton } from '@/components/ui/skeleton';
import { api, getErrorMessage } from '@/lib/api';
import { cashNumber } from '@/lib/cash';
import { downloadFromApi } from '@/lib/download';
import { formatDateTime, fullName } from '@/lib/format';
import { formatBs } from '@/lib/pricing';
import { cn } from '@/lib/utils';
import type { Sale } from '@/types';

const saleNumber = (n: number) => `VTA-${String(n).padStart(6, '0')}`;
const returnNumber = (n: number) => `DEV-${String(n).padStart(6, '0')}`;

const downloadReturnPdf = (saleId: string, r: { id: string; number: number }) =>
  downloadFromApi(`/sales/${saleId}/returns/${r.id}/pdf`, `devolucion-${returnNumber(r.number)}.pdf`);

/** Devoluciones hechas sobre una venta */
export function SaleReturnsList({ sale }: { sale: Sale }) {
  if (!sale.returns?.length) return null;
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">Devoluciones</p>
      {sale.returns.map((r) => (
        <div key={r.id} className="flex items-start justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm">
          <div className="min-w-0">
            <p className="font-medium">
              {returnNumber(r.number)} · {formatBs(r.total)}
            </p>
            <p className="break-words">
              {r.items.map((i) => `${i.quantity} ${i.saleItem.presentationName} ${i.saleItem.productName}`).join(', ')}
            </p>
            <p className="text-xs break-words text-muted-foreground">
              {formatDateTime(r.createdAt)} · {fullName(r.user)}
              {r.cashSession && ` · ${cashNumber(r.cashSession.number)}`}
              {Number(r.creditAmount) > 0 && ` · bajó la deuda ${formatBs(r.creditAmount)}`} · Motivo: {r.reason}
            </p>
          </div>
          <Button variant="ghost" size="icon-sm" onClick={() => void downloadReturnPdf(sale.id, r)} aria-label="Comprobante de devolución" title="Comprobante (PDF)">
            <FileDown />
          </Button>
        </div>
      ))}
    </div>
  );
}

/** Elegir cuánto devolver de cada producto de la venta */
export function ReturnDialog({ saleId, onClose }: { saleId: string | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ saleId: string; id: string; number: number; cash: number; credit: number } | null>(null);

  const { data: sale, error: loadError } = useQuery({
    queryKey: ['sales', 'detail', saleId],
    queryFn: async () => (await api.get<Sale>(`/sales/${saleId}`)).data,
    enabled: !!saleId,
  });
  useEffect(() => {
    if (!saleId) return;
    setQuantities({});
    setReason('');
    setError(null);
  }, [saleId]);

  const items = sale?.items ?? [];
  const totalCents = items.reduce((s, i) => s + Math.round(Number(i.unitPrice) * 100) * (quantities[i.id] ?? 0), 0);
  // En una venta a crédito baja primero la deuda; el resto sale en efectivo
  const debtCents = Math.min(totalCents, Math.round(Number(sale?.creditBalance ?? 0) * 100));
  const chosen = items.filter((i) => (quantities[i.id] ?? 0) > 0);

  const mutation = useMutation({
    mutationFn: async () =>
      (
        await api.post<{ returnId: string; returnNumber: number; cashAmount: string; creditAmount: string }>(`/sales/${saleId}/returns`, {
          reason: reason.trim(),
          items: chosen.map((i) => ({ saleItemId: i.id, quantity: quantities[i.id] })),
        })
      ).data,
    onSuccess: async (r) => {
      setDone({ saleId: saleId!, id: r.returnId, number: r.returnNumber, cash: Number(r.cashAmount), credit: Number(r.creditAmount) });
      onClose();
      await Promise.all(['sales', 'cash', 'inventory', 'receivables'].map((k) => queryClient.invalidateQueries({ queryKey: [k] })));
    },
    onError: (e) => {
      setError(getErrorMessage(e, 'No se pudo registrar la devolución'));
      // Puede que otra persona ya haya devuelto parte
      void queryClient.invalidateQueries({ queryKey: ['sales', 'detail', saleId] });
    },
  });
  const submit = () => {
    setError(null);
    if (!chosen.length) return setError('Elige al menos un producto para devolver');
    if (!reason.trim()) return setError('Indica el motivo de la devolución');
    mutation.mutate();
  };

  return (
    <>
      <Dialog open={!!saleId} onOpenChange={(o) => !o && !mutation.isPending && onClose()}>
        <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-xl">
          {!sale ? (
            <>
              <DialogTitle className="sr-only">Devolver productos</DialogTitle>
              {loadError ? <ErrorAlert message={getErrorMessage(loadError)} /> : <Skeleton className="h-64" />}
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>Devolver de {saleNumber(sale.number)}</DialogTitle>
                <DialogDescription>Se devuelve al precio al que se vendió. La venta original no cambia.</DialogDescription>
              </DialogHeader>
              {!sale.canReturn ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  {sale.status === 'CANCELLED' ? 'La venta está anulada.' : 'Ya se devolvió todo lo de esta venta.'}
                </p>
              ) : (
                <form
                  className="grid gap-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    submit();
                  }}
                >
                  <ul className="divide-y rounded-lg border">
                    {items.map((i) => {
                      const left = i.quantity - i.returnedQuantity;
                      const q = quantities[i.id] ?? 0;
                      const set = (v: number) => setQuantities((p) => ({ ...p, [i.id]: Math.min(left, Math.max(0, v)) }));
                      return (
                        <li key={i.id} className={cn('flex flex-wrap items-center justify-between gap-3 p-3', left === 0 && 'opacity-50')}>
                          <div className="min-w-0 flex-1 basis-48">
                            <p className="text-sm font-medium">{i.productName}</p>
                            <p className="text-xs text-muted-foreground">
                              {i.presentationName}
                              {i.units > 1 && ` (${i.units})`} · {formatBs(i.unitPrice)} · vendido {i.quantity}
                              {i.returnedQuantity > 0 && ` · devuelto ${i.returnedQuantity}`}
                            </p>
                          </div>
                          <div className="flex items-center gap-1">
                            <Button type="button" size="icon-sm" variant="outline" disabled={q <= 0} onClick={() => set(q - 1)} aria-label={`Menos ${i.productName}`}>
                              <Minus />
                            </Button>
                            <Input
                              inputMode="numeric"
                              value={String(q)}
                              disabled={left === 0}
                              onChange={(e) => set(Number(e.target.value.replace(/\D/g, '')))}
                              className="h-8 w-14 text-center font-semibold tabular-nums"
                              aria-label={`Cantidad a devolver de ${i.productName}`}
                            />
                            <Button type="button" size="icon-sm" variant="outline" disabled={q >= left} onClick={() => set(q + 1)} aria-label={`Más ${i.productName}`}>
                              <Plus />
                            </Button>
                            <span className="w-12 text-right text-xs text-muted-foreground">de {left}</span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  <Field label="Motivo de la devolución" htmlFor="return-reason" required>
                    <Input id="return-reason" value={reason} onChange={(e) => setReason(e.target.value)} className="uppercase" maxLength={250} />
                  </Field>
                  {debtCents > 0 && (
                    <p className="flex justify-between text-sm font-medium text-violet-700">
                      <span>Baja su deuda</span> <span className="tabular-nums">{formatBs(debtCents / 100)}</span>
                    </p>
                  )}
                  <p className="flex justify-between text-base font-bold">
                    <span>Efectivo a devolver</span> <span className="tabular-nums">{formatBs((totalCents - debtCents) / 100)}</span>
                  </p>
                  <ErrorAlert message={error} />
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>
                      Cancelar
                    </Button>
                    <Button type="submit" disabled={mutation.isPending || !chosen.length}>
                      {mutation.isPending ? <Loader2 className="animate-spin" /> : <Undo2 />} Registrar devolución
                    </Button>
                  </DialogFooter>
                </form>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!done} onOpenChange={(o) => !o && setDone(null)}>
        <DialogContent className="sm:max-w-sm">
          {done && (
            <>
              <DialogHeader>
                <DialogTitle>Devolución registrada</DialogTitle>
                <DialogDescription>
                  {returnNumber(done.number)}
                  {done.credit > 0 && ` · su deuda baja ${formatBs(done.credit)}`}
                  {done.cash > 0 && ` · entrega ${formatBs(done.cash)} al cliente`}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={() => void downloadReturnPdf(done.saleId, done)}>
                  <FileDown /> Comprobante (PDF)
                </Button>
                <Button onClick={() => setDone(null)}>Listo</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
