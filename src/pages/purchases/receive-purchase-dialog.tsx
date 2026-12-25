import { useMutation } from '@tanstack/react-query';
import { AlertTriangle, CheckCheck, Loader2, PackageCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ErrorAlert, Field } from '@/components/common';
import { ProductThumb } from '@/components/files/product-thumb';
import { useSuccessDialog } from '@/components/feedback/success-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { api, getErrorMessage } from '@/lib/api';
import { itemQuantity, purchaseNumber } from '@/lib/purchases';
import { fmt, qtyLabel } from '@/lib/stock';
import { cn } from '@/lib/utils';
import type { PurchaseDetail } from '@/types';
import { useRefreshPurchases } from './use-refresh-purchases';

/** Confirmar lo que llegó: recién aquí entra al stock */
export function ReceivePurchaseDialog({ purchase, open, onClose }: { purchase: PurchaseDetail; open: boolean; onClose: () => void }) {
  const refresh = useRefreshPurchases();
  const showSuccess = useSuccessDialog();
  const [received, setReceived] = useState<Record<string, string>>({});
  const [invoice, setInvoice] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setReceived(Object.fromEntries(purchase.items.map((i) => [i.id, String(i.baseQuantity)])));
    setInvoice(purchase.invoiceNumber ?? '');
    setNote('');
    setError(null);
  }, [open, purchase]);

  const different = purchase.items.filter((i) => Number(received[i.id]) !== i.baseQuantity).length;
  const mutation = useMutation({
    mutationFn: async () =>
      (
        await api.post<PurchaseDetail>(`/purchases/${purchase.id}/receive`, {
          invoiceNumber: invoice.trim() || null,
          note: note.trim() || null,
          items: purchase.items.map((i) => ({ itemId: i.id, receivedQuantity: Number(received[i.id]) })),
        })
      ).data,
    onSuccess: async (p) => {
      await refresh();
      onClose();
      showSuccess({
        title: p.hasDifferences ? 'Recibida con diferencias' : 'Compra recibida completa',
        description: `${purchaseNumber(p.number)}: el stock de ${p.location.name} ya se actualizó.`,
      });
    },
    onError: (e) => setError(getErrorMessage(e, 'No se pudo recibir la compra')),
  });
  const submit = () => {
    setError(null);
    const empty = purchase.items.find((i) => !received[i.id]);
    if (empty) return setError(`Escribe cuánto llegó de ${empty.product.code} (0 si no llegó)`);
    mutation.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !mutation.isPending && onClose()}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Recibir {purchaseNumber(purchase.number)}</DialogTitle>
          <DialogDescription>
            De {purchase.supplier.name}. Cuenta lo que llegó a {purchase.location.name} y corrige las cantidades si hace falta.
          </DialogDescription>
        </DialogHeader>
        <ErrorAlert message={error} />
        <div className="divide-y rounded-lg border">
          {purchase.items.map((i) => {
            const diff = Number(received[i.id] || 0) - i.baseQuantity;
            return (
              <div key={i.id} className="flex flex-wrap items-center gap-3 p-3">
                <ProductThumb url={i.product.imageUrl} className="size-12" />
                <div className="min-w-40 flex-1">
                  <p className="font-mono text-xs text-muted-foreground">{i.product.code}</p>
                  <p className="font-medium">{i.product.name}</p>
                  <p className="text-xs text-muted-foreground">
                    Pedido: {itemQuantity(i)}
                    {i.unit !== 'PIEZA' && ` = ${qtyLabel(i.baseQuantity, i.product.baseUnit)}`}
                  </p>
                </div>
                <label className="grid gap-1 text-xs text-muted-foreground">
                  Llegó ({i.product.baseUnit === 'PIEZA' ? 'piezas' : 'unidades'})
                  <Input
                    inputMode="numeric"
                    value={received[i.id] ?? ''}
                    onChange={(e) => setReceived({ ...received, [i.id]: e.target.value.replace(/\D/g, '').slice(0, 8) })}
                    aria-label={`Llegó de ${i.product.code}`}
                    className={cn('w-28 text-right text-base font-semibold text-foreground tabular-nums', diff !== 0 && 'border-amber-400')}
                  />
                </label>
                <p className="w-24 text-right text-sm">
                  {diff === 0 ? (
                    <span className="inline-flex items-center gap-1 font-medium text-emerald-600">
                      <CheckCheck className="size-4" /> Completo
                    </span>
                  ) : diff < 0 ? (
                    <span className="font-semibold text-red-600">Faltan {fmt(-diff)}</span>
                  ) : (
                    <span className="font-semibold text-amber-700">{fmt(diff)} de más</span>
                  )}
                </p>
              </div>
            );
          })}
        </div>
        {different > 0 && (
          <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            {different} producto(s) con diferencia. Entra al stock lo que llegó y el total de la compra se calcula con eso.
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="N° de factura o nota" htmlFor="receive-invoice">
            <Input id="receive-invoice" value={invoice} onChange={(e) => setInvoice(e.target.value)} maxLength={60} className="uppercase" />
          </Field>
          <Field label="Nota" htmlFor="receive-note" hint="Opcional: estado de la mercadería">
            <Input id="receive-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={250} className="uppercase" />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>
            Volver
          </Button>
          <Button onClick={submit} disabled={mutation.isPending}>
            {mutation.isPending ? <Loader2 className="animate-spin" /> : <PackageCheck />} Confirmar y sumar al stock
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
