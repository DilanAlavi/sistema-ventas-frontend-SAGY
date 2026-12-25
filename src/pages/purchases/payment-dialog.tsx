import { useMutation } from '@tanstack/react-query';
import { HandCoins, Loader2, Paperclip, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ErrorAlert, Field } from '@/components/common';
import { uploadFile } from '@/components/files/file-gallery';
import { useSuccessDialog } from '@/components/feedback/success-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { api, getErrorMessage } from '@/lib/api';
import { parseAmount } from '@/lib/cash';
import { todayBolivia } from '@/lib/format';
import { formatBs } from '@/lib/pricing';
import { PAYMENT_METHOD_LABELS, supplierPaymentNumber } from '@/lib/purchases';
import { cn } from '@/lib/utils';
import type { SupplierPayment, SupplierPaymentMethod } from '@/types';
import { AmountInput } from '../sales/cash-components';
import { useRefreshPurchases } from './use-refresh-purchases';

export interface PaymentTarget {
  supplier: { id: string; name: string };
  /** Sin compra: se paga desde la deuda más antigua */
  purchase?: { id: string; label: string };
  due: string;
}

/** Registrar un pago a un proveedor, con la foto del comprobante */
export function PaymentDialog({ target, onClose }: { target: PaymentTarget | null; onClose: () => void }) {
  const refresh = useRefreshPurchases();
  const showSuccess = useSuccessDialog();
  const fileInput = useRef<HTMLInputElement>(null);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState('');
  const [method, setMethod] = useState<SupplierPaymentMethod | null>(null);
  const [reference, setReference] = useState('');
  const [receipt, setReceipt] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!target) return;
    setAmount('');
    setDate(todayBolivia());
    setMethod(null);
    setReference('');
    setReceipt(null);
    setError(null);
  }, [target]);

  const mutation = useMutation({
    mutationFn: async () => {
      const { data } = await api.post<SupplierPayment>('/supplier-payments', {
        supplierId: target!.supplier.id,
        purchaseId: target!.purchase?.id ?? null,
        amount: parseAmount(amount),
        date,
        method,
        reference: reference.trim() || null,
      });
      // El pago ya quedó guardado: si la foto falla, se avisa y se sube después
      let receiptError: string | null = null;
      if (receipt)
        try {
          await uploadFile('PAYMENT_RECEIPT', data.id, receipt);
        } catch (e) {
          receiptError = getErrorMessage(e, e instanceof Error ? e.message : 'No se pudo subir');
        }
      return { payment: data, receiptError };
    },
    onSuccess: async ({ payment, receiptError }) => {
      await refresh();
      onClose();
      showSuccess({
        title: `Pago ${supplierPaymentNumber(payment.number)} guardado`,
        description: `${formatBs(payment.amount)} · ${payment.supplier.name}${
          receiptError ? ` · El comprobante no se subió (${receiptError}). Puedes subirlo desde Compras → Pagos.` : ''
        }`,
      });
    },
    onError: (e) => setError(getErrorMessage(e, 'No se pudo guardar el pago')),
  });

  const submit = () => {
    setError(null);
    const value = parseAmount(amount);
    if (!value) return setError('Escribe cuánto pagaste');
    if (value > Number(target!.due)) return setError(`No puede superar lo que se debe: ${formatBs(target!.due)}`);
    if (!date || date > todayBolivia()) return setError('La fecha no puede ser futura');
    if (!method) return setError('Elige cómo se pagó');
    mutation.mutate();
  };

  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && !mutation.isPending && onClose()}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-md">
        {target && (
          <>
            <DialogHeader>
              <DialogTitle>Pagar a {target.supplier.name}</DialogTitle>
              <DialogDescription>
                {target.purchase ? `Pago de ${target.purchase.label}.` : 'Se paga primero la compra más antigua.'} Se debe{' '}
                <b className="text-foreground">{formatBs(target.due)}</b>.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4">
              <ErrorAlert message={error} />
              <Field label="Monto (Bs)" htmlFor="payment-amount" required>
                <AmountInput id="payment-amount" value={amount} onChange={setAmount} autoFocus />
                <Button type="button" variant="link" size="sm" className="h-auto justify-self-end p-0" onClick={() => setAmount(target.due)}>
                  Pagar todo
                </Button>
              </Field>
              <Field label="¿Cómo se pagó?" required>
                <div role="radiogroup" className="grid grid-cols-2 gap-2">
                  {(Object.keys(PAYMENT_METHOD_LABELS) as SupplierPaymentMethod[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      role="radio"
                      aria-checked={method === m}
                      onClick={() => setMethod(m)}
                      className={cn(
                        'rounded-lg border px-2 py-2 text-sm font-medium transition',
                        method === m ? 'border-sky-500 bg-sky-500 text-white' : 'hover:bg-sky-50',
                      )}
                    >
                      {PAYMENT_METHOD_LABELS[m]}
                    </button>
                  ))}
                </div>
              </Field>
              {method === 'CASH' && (
                <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  Este pago no descuenta la caja de ventas. Si el dinero salió de una caja, registra también el retiro ahí.
                </p>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Fecha" htmlFor="payment-date" required>
                  <Input id="payment-date" type="date" value={date} max={todayBolivia()} onChange={(e) => setDate(e.target.value)} />
                </Field>
                <Field label="Referencia" htmlFor="payment-reference" hint="N° de operación o cheque">
                  <Input id="payment-reference" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={80} className="uppercase" />
                </Field>
              </div>
              <input
                ref={fileInput}
                type="file"
                hidden
                aria-label="Comprobante"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={(e) => {
                  setReceipt(e.target.files?.[0] ?? null);
                  e.target.value = '';
                }}
              />
              {receipt ? (
                <div className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
                  <Paperclip className="size-4 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{receipt.name}</span>
                  <Button variant="ghost" size="icon-sm" onClick={() => setReceipt(null)} aria-label="Quitar comprobante">
                    <X />
                  </Button>
                </div>
              ) : (
                <Button type="button" variant="outline" onClick={() => fileInput.current?.click()}>
                  <Paperclip /> Adjuntar comprobante (foto o PDF)
                </Button>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>
                Volver
              </Button>
              <Button onClick={submit} disabled={mutation.isPending}>
                {mutation.isPending ? <Loader2 className="animate-spin" /> : <HandCoins />} Guardar pago
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
