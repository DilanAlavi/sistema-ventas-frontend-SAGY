import { useMutation, useQuery } from '@tanstack/react-query';
import { Ban, FileDown, HandCoins, Loader2, PackageCheck, Pencil } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useCurrentUser } from '@/auth/auth-context';
import { ErrorAlert, Field, Tag } from '@/components/common';
import { FileGallery } from '@/components/files/file-gallery';
import { ProductThumb } from '@/components/files/product-thumb';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { api, getErrorMessage } from '@/lib/api';
import { cleanAmount, parseAmount } from '@/lib/cash';
import { downloadFromApi } from '@/lib/download';
import { formatDateTime, formatDay, fullName, todayBolivia } from '@/lib/format';
import { formatBs } from '@/lib/pricing';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATE_META,
  PURCHASE_STATUS_META,
  itemQuantity,
  purchaseNumber,
  supplierPaymentNumber,
} from '@/lib/purchases';
import { qtyLabel } from '@/lib/stock';
import { cn } from '@/lib/utils';
import type { PurchaseDetail } from '@/types';
import { PaymentDialog, type PaymentTarget } from './payment-dialog';
import { ProductCosts } from './product-costs';
import { ReasonDialog } from './reason-dialog';
import { ReceivePurchaseDialog } from './receive-purchase-dialog';
import { useRefreshPurchases } from './use-refresh-purchases';

function Data({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="text-sm font-medium">{children}</div>
    </div>
  );
}

/** Corrige factura, fecha, notas y (Admin) costos */
function EditPurchase({ purchase, onClose }: { purchase: PurchaseDetail; onClose: () => void }) {
  const isAdmin = useCurrentUser().role === 'ADMIN';
  const refresh = useRefreshPurchases();
  const [date, setDate] = useState(purchase.date);
  const [invoice, setInvoice] = useState(purchase.invoiceNumber ?? '');
  const [notes, setNotes] = useState(purchase.notes ?? '');
  const [costs, setCosts] = useState<Record<string, string>>(
    Object.fromEntries(purchase.items.map((i) => [i.id, i.unitCost ?? ''])),
  );
  const mutation = useMutation({
    mutationFn: async () => {
      const changed = purchase.items.filter((i) => parseAmount(costs[i.id]) !== (i.unitCost ? Number(i.unitCost) : null));
      if (isAdmin && changed.length)
        await api.put(`/purchases/${purchase.id}/costs`, {
          items: changed.map((i) => ({ itemId: i.id, unitCost: parseAmount(costs[i.id]) })),
        });
      await api.patch(`/purchases/${purchase.id}`, { date, invoiceNumber: invoice.trim() || null, notes: notes.trim() || null });
    },
    onSuccess: async () => {
      await refresh();
      onClose();
    },
    // Los costos pueden haberse guardado aunque falle lo demás
    onError: () => void refresh(),
  });
  return (
    <section className="space-y-4 rounded-lg border bg-muted/30 p-3">
      <ErrorAlert message={mutation.error ? getErrorMessage(mutation.error) : null} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Fecha de compra" htmlFor="edit-date">
          <Input id="edit-date" type="date" value={date} max={todayBolivia()} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="N° de factura o nota" htmlFor="edit-invoice">
          <Input id="edit-invoice" value={invoice} onChange={(e) => setInvoice(e.target.value)} maxLength={60} className="uppercase" />
        </Field>
        <Field label="Notas" htmlFor="edit-notes">
          <Input id="edit-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} className="uppercase" />
        </Field>
      </div>
      {isAdmin && (
        <div className="space-y-2">
          <p className="text-sm font-medium">Costo por presentación (Bs)</p>
          {purchase.items.map((i) => (
            <label key={i.id} className="flex items-center justify-between gap-3 text-sm">
              <span className="min-w-0">
                {i.product.code} · {i.product.name} <span className="text-muted-foreground">({itemQuantity(i)})</span>
              </span>
              <Input
                inputMode="decimal"
                placeholder="Falta"
                value={costs[i.id]}
                onChange={(e) => setCosts({ ...costs, [i.id]: cleanAmount(e.target.value) })}
                aria-label={`Costo de ${i.product.code}`}
                className="w-28 shrink-0 text-right tabular-nums"
              />
            </label>
          ))}
        </div>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>
          Cancelar
        </Button>
        <Button onClick={() => mutation.mutate()} disabled={mutation.isPending || !date}>
          {mutation.isPending && <Loader2 className="animate-spin" />} Guardar cambios
        </Button>
      </div>
    </section>
  );
}

function PurchaseBody({ purchase: p }: { purchase: PurchaseDetail }) {
  const isAdmin = useCurrentUser().role === 'ADMIN';
  const [editing, setEditing] = useState(false);
  const [receiving, setReceiving] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [paying, setPaying] = useState<PaymentTarget | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const number = purchaseNumber(p.number);
  const active = p.status !== 'CANCELLED';
  const missingCosts = isAdmin && active && p.total === null;

  const pdf = async () => {
    setDownloading(true);
    setError(null);
    try {
      await downloadFromApi(`/purchases/${p.id}/pdf`, `${number}.pdf`);
    } catch {
      setError('No se pudo descargar el PDF');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex flex-wrap items-center gap-2 pr-6">
          {number}
          <Tag className={PURCHASE_STATUS_META[p.status].className}>{PURCHASE_STATUS_META[p.status].label}</Tag>
          {p.paymentState && <Tag className={PAYMENT_STATE_META[p.paymentState].className}>{PAYMENT_STATE_META[p.paymentState].label}</Tag>}
        </DialogTitle>
        <DialogDescription>
          Registrada por {fullName(p.createdBy)} · {formatDateTime(p.createdAt)}
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-wrap gap-2">
        {p.canReceive && (
          <Button size="sm" onClick={() => setReceiving(true)}>
            <PackageCheck /> Recibir mercadería
          </Button>
        )}
        {isAdmin && active && Number(p.due ?? 0) > 0 && (
          <Button
            size="sm"
            variant={p.canReceive ? 'outline' : 'default'}
            onClick={() => setPaying({ supplier: p.supplier, purchase: { id: p.id, label: number }, due: p.due! })}
          >
            <HandCoins /> {p.status === 'ORDERED' ? 'Pagar por adelantado' : 'Pagar'}
          </Button>
        )}
        {active && !editing && (
          <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
            <Pencil /> {missingCosts ? 'Completar costos' : 'Editar datos'}
          </Button>
        )}
        <Button size="sm" variant="outline" onClick={pdf} disabled={downloading}>
          {downloading ? <Loader2 className="animate-spin" /> : <FileDown />} PDF
        </Button>
        {p.canCancel && (
          <Button size="sm" variant="outline" className="text-destructive" onClick={() => setCancelling(true)}>
            <Ban /> Anular
          </Button>
        )}
      </div>
      <ErrorAlert message={error} />
      {!active && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          Anulada{p.cancelledBy && ` por ${fullName(p.cancelledBy)}`} el {formatDateTime(p.cancelledAt)}: {p.cancelReason}
        </p>
      )}
      {missingCosts && !editing && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Faltan costos: hasta completarlos no se sabe cuánto se debe.</p>
      )}
      {editing && <EditPurchase purchase={p} onClose={() => setEditing(false)} />}

      <div className="grid grid-cols-2 gap-3 rounded-lg border p-3 sm:grid-cols-4">
        <Data label="Proveedor">
          {p.supplier.name}
          {p.supplier.phone && <p className="text-xs font-normal text-muted-foreground">Cel. {p.supplier.phone}</p>}
        </Data>
        <Data label="Destino">{p.location.name}</Data>
        <Data label="Fecha · factura">
          {formatDay(p.date)}
          <p className="text-xs font-normal text-muted-foreground">{p.invoiceNumber ?? 'Sin factura'}</p>
        </Data>
        <Data label="Llegó">
          {p.receivedAt ? formatDateTime(p.receivedAt) : 'Todavía no'}
          {p.receivedBy && <p className="text-xs font-normal text-muted-foreground">Recibió {fullName(p.receivedBy)}</p>}
        </Data>
      </div>

      <ul className="divide-y rounded-lg border">
        {p.items.map((i) => {
          const differs = i.receivedQuantity !== null && i.receivedQuantity !== i.baseQuantity;
          return (
            <li key={i.id} className="flex items-start justify-between gap-3 p-3 text-sm">
              <ProductThumb url={i.product.imageUrl} className="size-12" />
              <div className="min-w-0 flex-1">
                <p className="font-mono text-xs text-muted-foreground">{i.product.code}</p>
                <p className="font-medium">{i.product.name}</p>
                <p className="text-xs text-muted-foreground">
                  {itemQuantity(i)}
                  {i.unit !== 'PIEZA' && ` = ${qtyLabel(i.baseQuantity, i.product.baseUnit)}`}
                  {isAdmin && i.unitCost && ` · ${formatBs(i.unitCost)} c/u`}
                </p>
                {differs && (
                  <p className="text-xs font-medium text-red-600">
                    Llegó {qtyLabel(i.receivedQuantity!, i.product.baseUnit)}
                  </p>
                )}
              </div>
              {isAdmin && (
                <span className={cn('shrink-0 font-semibold tabular-nums', !i.subtotal && 'text-xs font-medium text-amber-700')}>
                  {i.subtotal ? formatBs(i.subtotal) : 'Falta costo'}
                </span>
              )}
            </li>
          );
        })}
      </ul>

      {isAdmin && p.total && (
        <div className="grid grid-cols-3 gap-3 rounded-lg bg-muted/40 p-3 text-center">
          <Data label="Total">
            <span className="text-base tabular-nums">{formatBs(p.total)}</span>
          </Data>
          <Data label="Pagado">
            <span className="text-base tabular-nums">{formatBs(p.paid)}</span>
          </Data>
          <Data label="Por pagar">
            <span className={cn('text-base tabular-nums', active && Number(p.due) > 0 && 'text-red-700')}>{active ? formatBs(p.due) : '—'}</span>
          </Data>
          {Number(p.overpaid) > 0 && (
            <p className="col-span-3 text-sm text-amber-800">Se pagó {formatBs(p.overpaid)} de más: llegó menos de lo pagado.</p>
          )}
        </div>
      )}
      {(p.notes || p.receiveNote) && (
        <div className="space-y-1 text-sm">
          {p.notes && <p><span className="text-muted-foreground">Notas:</span> {p.notes}</p>}
          {p.receiveNote && <p><span className="text-muted-foreground">Al recibir:</span> {p.receiveNote}</p>}
        </div>
      )}
      {isAdmin && p.status === 'RECEIVED' && <ProductCosts purchaseId={p.id} />}
      {p.payments.length > 0 && (
        <section className="space-y-2">
          <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">Pagos</p>
          <ul className="divide-y rounded-lg border text-sm">
            {p.payments.map((x) => (
              <li key={x.id} className={cn('flex justify-between gap-3 px-3 py-2', x.cancelledAt && 'text-muted-foreground line-through')}>
                <span>
                  {supplierPaymentNumber(x.number)} · {formatDay(x.date)} · {PAYMENT_METHOD_LABELS[x.method]}
                  {x.reference && ` · ${x.reference}`}
                </span>
                <span className="shrink-0 font-medium tabular-nums">{formatBs(x.amount)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <FileGallery kind="PURCHASE_INVOICE" ownerId={p.id} title="Factura o nota" hint={isAdmin ? undefined : 'Solo ves las que tú subiste.'} canEdit={active} />
      <FileGallery kind="PURCHASE_GOODS" ownerId={p.id} title="Fotos de la mercadería" canEdit={active} />

      <ReceivePurchaseDialog purchase={p} open={receiving} onClose={() => setReceiving(false)} />
      <PaymentDialog target={paying} onClose={() => setPaying(null)} />
      <ReasonDialog
        open={cancelling}
        onClose={() => setCancelling(false)}
        title={`¿Anular ${number}?`}
        description={
          p.status === 'RECEIVED'
            ? `Lo que entró a ${p.location.name} saldrá del stock. La compra queda en el historial.`
            : 'El pedido queda en el historial como anulado. El stock no cambia.'
        }
        url={`/purchases/${p.id}/cancel`}
      />
    </>
  );
}

export function PurchaseDialog({ purchaseId, onClose }: { purchaseId: string | null; onClose: () => void }) {
  const { data, error } = useQuery({
    queryKey: ['purchases', 'detail', purchaseId],
    queryFn: async () => (await api.get<PurchaseDetail>(`/purchases/${purchaseId}`)).data,
    enabled: !!purchaseId,
  });
  return (
    <Dialog open={!!purchaseId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-3xl">
        {data ? (
          <PurchaseBody key={data.id} purchase={data} />
        ) : (
          <>
            <DialogTitle>Compra</DialogTitle>
            <DialogDescription className="sr-only">Detalle de la compra</DialogDescription>
            {error ? <ErrorAlert message={getErrorMessage(error)} /> : <Loader2 className="mx-auto my-10 size-6 animate-spin text-muted-foreground" />}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
