import { useQuery } from '@tanstack/react-query';
import { FileDown, HandCoins, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { ErrorAlert, Tag } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { api, getErrorMessage } from '@/lib/api';
import { downloadFromApi } from '@/lib/download';
import { formatDay } from '@/lib/format';
import { formatBs } from '@/lib/pricing';
import { PAYMENT_STATE_META, PURCHASE_STATUS_META, purchaseNumber } from '@/lib/purchases';
import { cn } from '@/lib/utils';
import type { SupplierAccount } from '@/types';
import { PaymentDialog, type PaymentTarget } from './payment-dialog';
import { PaymentList } from './payment-list';
import { PurchaseDialog } from './purchase-dialog';

/** Ficha del proveedor: compras, total comprado, saldo y pagos */
export function SupplierAccountDialog({ supplierId, onClose }: { supplierId: string | null; onClose: () => void }) {
  const [paying, setPaying] = useState<PaymentTarget | null>(null);
  const [purchaseId, setPurchaseId] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [pdfError, setPdfError] = useState(false);
  const { data: a, error } = useQuery({
    queryKey: ['suppliers', 'account', supplierId],
    queryFn: async () => (await api.get<SupplierAccount>(`/suppliers/${supplierId}/account`)).data,
    enabled: !!supplierId,
  });
  const pdf = async () => {
    setDownloading(true);
    setPdfError(false);
    try {
      await downloadFromApi(`/suppliers/${supplierId}/pdf`, 'cuenta-de-proveedor.pdf');
    } catch {
      setPdfError(true);
    } finally {
      setDownloading(false);
    }
  };
  const s = a?.supplier;
  return (
    <>
      <Dialog open={!!supplierId} onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="pr-6">{s?.name ?? 'Proveedor'}</DialogTitle>
            <DialogDescription>
              {s &&
                ([s.documentNumber && `NIT/CI ${s.documentNumber}`, s.phone && `Cel. ${s.phone}`, s.city, s.address, s.contact && `Contacto: ${s.contact}`]
                  .filter(Boolean)
                  .join(' · ') ||
                  'Sin más datos')}
            </DialogDescription>
          </DialogHeader>
          <ErrorAlert message={error ? getErrorMessage(error) : pdfError ? 'No se pudo descargar el PDF' : null} />
          {!a && !error && <Loader2 className="mx-auto my-10 size-6 animate-spin text-muted-foreground" />}
          {a && (
            <>
              {s?.notes && <p className="text-sm text-muted-foreground">Notas: {s.notes}</p>}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {[
                  { label: 'Total comprado', value: a.purchased },
                  { label: 'Pagado', value: a.paid },
                  { label: 'Le debemos', value: a.due, red: Number(a.due) > 0 },
                ].map((c) => (
                  <div key={c.label} className="flex items-baseline justify-between rounded-lg border px-3 py-2 sm:block">
                    <p className="text-xs text-muted-foreground">{c.label}</p>
                    <p className={cn('text-lg font-semibold tabular-nums', c.red && 'text-red-700')}>{formatBs(c.value)}</p>
                  </div>
                ))}
              </div>
              {(Number(a.advances) > 0 || Number(a.overpaid) > 0 || a.withoutCost > 0) && (
                <ul className="space-y-1 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  {Number(a.advances) > 0 && <li>Lo pagado incluye {formatBs(a.advances)} adelantados por pedidos que todavía no llegaron.</li>}
                  {Number(a.overpaid) > 0 && <li>Se pagó {formatBs(a.overpaid)} de más: llegó menos de lo pagado.</li>}
                  {a.withoutCost > 0 && <li>{a.withoutCost} compra(s) sin costos: no están en los totales.</li>}
                </ul>
              )}
              <div className="flex flex-wrap gap-2">
                {Number(a.due) > 0 && (
                  <Button size="sm" onClick={() => setPaying({ supplier: a.supplier, due: a.due })}>
                    <HandCoins /> Registrar pago
                  </Button>
                )}
                <Button size="sm" variant="outline" onClick={pdf} disabled={downloading}>
                  {downloading ? <Loader2 className="animate-spin" /> : <FileDown />} Estado de cuenta (PDF)
                </Button>
              </div>
              <section className="space-y-2">
                <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">Compras ({a.purchases.length})</p>
                {a.purchases.length === 0 ? (
                  <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">Todavía no tiene compras</p>
                ) : (
                  <ul className="divide-y rounded-lg border">
                    {a.purchases.map((p) => (
                      <li key={p.id}>
                        <button type="button" onClick={() => setPurchaseId(p.id)} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-muted/50">
                          <span>
                            <span className="font-medium">{purchaseNumber(p.number)}</span> · {formatDay(p.date)}
                            <span className="block text-xs text-muted-foreground">
                              {p.location} · {PURCHASE_STATUS_META[p.status].label}
                              {p.invoiceNumber && ` · Fact. ${p.invoiceNumber}`}
                            </span>
                          </span>
                          <span className="shrink-0 text-right">
                            <span className="block font-semibold tabular-nums">{p.total ? formatBs(p.total) : 'Faltan costos'}</span>
                            {p.paymentState && (
                              <Tag className={PAYMENT_STATE_META[p.paymentState].className}>
                                {p.paymentState === 'PARTIAL' ? `Falta ${formatBs(p.balance)}` : PAYMENT_STATE_META[p.paymentState].label}
                              </Tag>
                            )}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <section className="space-y-2">
                <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">Pagos ({a.payments.length})</p>
                {a.payments.length === 0 ? (
                  <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">Todavía no se le hizo ningún pago</p>
                ) : (
                  <div className="rounded-lg border">
                    <PaymentList payments={a.payments} />
                  </div>
                )}
              </section>
            </>
          )}
        </DialogContent>
      </Dialog>
      <PurchaseDialog purchaseId={purchaseId} onClose={() => setPurchaseId(null)} />
      <PaymentDialog target={paying} onClose={() => setPaying(null)} />
    </>
  );
}
