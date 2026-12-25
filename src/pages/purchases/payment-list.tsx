import { Ban, Paperclip } from 'lucide-react';
import { useState } from 'react';
import { FileGallery } from '@/components/files/file-gallery';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatDateTime, formatDay, fullName } from '@/lib/format';
import { formatBs } from '@/lib/pricing';
import { PAYMENT_METHOD_LABELS, purchaseNumber, supplierPaymentNumber } from '@/lib/purchases';
import { cn } from '@/lib/utils';
import type { SupplierPayment } from '@/types';
import { ReasonDialog } from './reason-dialog';

/** Pagos con su comprobante. Un pago no se edita: se anula con motivo */
export function PaymentList({ payments, showSupplier = false }: { payments: SupplierPayment[]; showSupplier?: boolean }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<SupplierPayment | null>(null);
  const selected = payments.find((p) => p.id === selectedId);
  return (
    <>
      <ul className="divide-y">
        {payments.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
            <div className={cn('min-w-0', p.cancelledAt && 'text-muted-foreground')}>
              <p className="font-medium">
                {showSupplier ? p.supplier.name : supplierPaymentNumber(p.number)}
                {p.cancelledAt && <span className="ml-2 text-xs font-semibold text-red-600">ANULADO</span>}
              </p>
              <p className="text-xs text-muted-foreground">
                {showSupplier && `${supplierPaymentNumber(p.number)} · `}
                {formatDay(p.date)} · {PAYMENT_METHOD_LABELS[p.method]}
                {p.reference && ` · ${p.reference}`}
              </p>
              <p className="text-xs text-muted-foreground">
                {p.cancelledAt ? `Motivo: ${p.cancelReason}` : p.purchases.map((x) => `${purchaseNumber(x.number)} (${formatBs(x.amount)})`).join(', ')}
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-3">
              <span className={cn('font-semibold whitespace-nowrap tabular-nums', p.cancelledAt && 'text-muted-foreground line-through')}>{formatBs(p.amount)}</span>
              <Button size="sm" variant="outline" onClick={() => setSelectedId(p.id)}>
                {p.receipts > 0 && <Paperclip />} Ver
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelectedId(null)}>
        <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-lg">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle>
                  Pago {supplierPaymentNumber(selected.number)} · {formatBs(selected.amount)}
                </DialogTitle>
                <DialogDescription>
                  A {selected.supplier.name} · {formatDay(selected.date)} · {PAYMENT_METHOD_LABELS[selected.method]}
                  {selected.reference && ` · ${selected.reference}`}
                </DialogDescription>
              </DialogHeader>
              <p className="text-sm text-muted-foreground">
                Registrado por {fullName(selected.user)} el {formatDateTime(selected.createdAt)}
              </p>
              {selected.cancelledAt && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  Anulado{selected.cancelledBy && ` por ${fullName(selected.cancelledBy)}`} el {formatDateTime(selected.cancelledAt)}: {selected.cancelReason}
                </p>
              )}
              <FileGallery kind="PAYMENT_RECEIPT" ownerId={selected.id} title="Comprobante" canEdit={!selected.cancelledAt} />
              {!selected.cancelledAt && (
                <Button
                  variant="outline"
                  className="justify-self-start text-destructive"
                  onClick={() => {
                    setCancelling(selected);
                    setSelectedId(null);
                  }}
                >
                  <Ban /> Anular pago
                </Button>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
      <ReasonDialog
        open={!!cancelling}
        onClose={() => setCancelling(null)}
        title={cancelling ? `¿Anular ${supplierPaymentNumber(cancelling.number)}?` : ''}
        description="La deuda vuelve a subir y el pago queda en el historial como anulado."
        url={`/supplier-payments/${cancelling?.id}/cancel`}
      />
    </>
  );
}
