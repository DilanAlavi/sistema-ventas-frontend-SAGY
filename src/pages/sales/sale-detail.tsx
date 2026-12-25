import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, FileDown, Loader2, Undo2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ErrorAlert, Field, Tag } from '@/components/common';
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
import { Skeleton } from '@/components/ui/skeleton';
import { api, getErrorMessage } from '@/lib/api';
import { formatDateTime, formatDay, fullName } from '@/lib/format';
import { formatBs } from '@/lib/pricing';
import { quoteNumber } from '@/lib/quotes';
import { downloadSalePdf, saleNumber } from '@/lib/sales';
import type { Sale } from '@/types';
import { SaleReturnsList } from './return-components';

export function SaleStatusTag({ status }: { status: Sale['status'] }) {
  return status === 'COMPLETED' ? (
    <Tag className="border-emerald-200 bg-emerald-50 text-emerald-700">Completada</Tag>
  ) : (
    <Tag className="border-red-200 bg-red-50 text-red-700">Anulada</Tag>
  );
}

/** Detalle de una venta: productos, devoluciones, nota en PDF, anular y devolver */
export function SaleDetailDialog({
  saleId,
  onClose,
  onReturn,
}: {
  saleId: string | null;
  onClose: () => void;
  onReturn: (id: string) => void;
}) {
  const queryClient = useQueryClient();
  const showSuccess = useSuccessDialog();
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const { data: sale } = useQuery({
    queryKey: ['sales', 'detail', saleId],
    queryFn: async () => (await api.get<Sale>(`/sales/${saleId}`)).data,
    enabled: !!saleId,
  });
  useEffect(() => {
    setCancelling(false);
    setReason('');
    setError(null);
  }, [saleId]);

  const mutation = useMutation({
    mutationFn: async () => (await api.post<Sale>(`/sales/${saleId}/cancel`, { reason: reason.trim() })).data,
    onSuccess: async (s) => {
      await queryClient.invalidateQueries({ queryKey: ['sales'] });
      await queryClient.invalidateQueries({ queryKey: ['cash'] });
      await queryClient.invalidateQueries({ queryKey: ['receivables'] });
      await queryClient.invalidateQueries({ queryKey: ['quotes'] });
      onClose();
      showSuccess({ title: 'Venta anulada', description: `${saleNumber(s.number)} · ${formatBs(s.total)}` });
    },
    onError: (e) => setError(getErrorMessage(e)),
  });

  return (
    <Dialog open={!!saleId} onOpenChange={(o) => !o && !mutation.isPending && onClose()}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-2xl">
        {!sale ? (
          <>
            <DialogTitle className="sr-only">Cargando</DialogTitle>
            <Skeleton className="h-64" />
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="flex flex-wrap items-center gap-2">
                {saleNumber(sale.number)} <SaleStatusTag status={sale.status} />
              </DialogTitle>
              <DialogDescription>
                {formatDateTime(sale.createdAt)} · {sale.location.name} · vendió {fullName(sale.seller)}
                {sale.quote && ` · de la cotización ${quoteNumber(sale.quote.number)}`}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-1 rounded-lg border p-3 text-sm sm:grid-cols-3">
              <p>
                <span className="block text-xs text-muted-foreground">Cliente</span>
                <b>{sale.customerName}</b>
              </p>
              <p>
                <span className="block text-xs text-muted-foreground">CI / NIT</span>
                {sale.customerDocument ?? '—'}
              </p>
              <p>
                <span className="block text-xs text-muted-foreground">Tipo de cliente</span>
                {sale.priceListName}
              </p>
            </div>
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">Cant.</th>
                    <th className="px-3 py-2">Producto</th>
                    <th className="px-3 py-2 text-right">P. unit.</th>
                    <th className="px-3 py-2 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {sale.items?.map((i) => (
                    <tr key={i.id}>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <b>{i.quantity}</b> {i.presentationName}
                        {i.units > 1 && <span className="text-xs text-muted-foreground"> ({i.units})</span>}
                        {i.returnedQuantity > 0 && <span className="block text-xs text-amber-700">Devuelto: {i.returnedQuantity}</span>}
                      </td>
                      <td className="px-3 py-2">
                        <p className="font-medium">{i.productName}</p>
                        <p className="font-mono text-xs text-muted-foreground">{i.productCode}</p>
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{Number(i.unitPrice).toFixed(2)}</td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">{Number(i.subtotal).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="ml-auto w-full max-w-xs space-y-1 text-sm">
              <p className="flex justify-between text-base font-bold">
                <span>TOTAL</span> <span>{formatBs(sale.total)}</span>
              </p>
              <p className="flex justify-between text-muted-foreground">
                <span>Recibido</span> <span>{formatBs(sale.paid)}</span>
              </p>
              <p className="flex justify-between text-muted-foreground">
                <span>Cambio</span> <span>{formatBs(sale.change)}</span>
              </p>
              {Number(sale.creditAmount) > 0 && (
                <>
                  <p className="flex justify-between font-semibold text-violet-700">
                    <span>A crédito</span> <span>{formatBs(sale.creditAmount)}</span>
                  </p>
                  {sale.status === 'COMPLETED' && (
                    <p className="flex justify-between text-violet-700">
                      <span>Falta pagar</span> <span>{formatBs(sale.creditBalance ?? 0)}</span>
                    </p>
                  )}
                  <p className="flex justify-between text-muted-foreground">
                    <span>Vence</span> <span>{formatDay(sale.dueDate)}</span>
                  </p>
                </>
              )}
              {Number(sale.returnedTotal) > 0 && (
                <p className="flex justify-between font-semibold text-amber-700">
                  <span>Devuelto</span> <span>{formatBs(sale.returnedTotal)}</span>
                </p>
              )}
            </div>
            {sale.creditAuthorizedBy && (
              <p className="rounded-lg bg-violet-50 px-3 py-2 text-sm break-words text-violet-900">
                Crédito autorizado por {fullName(sale.creditAuthorizedBy)}: {sale.creditNote}
              </p>
            )}
            <SaleReturnsList sale={sale} />
            {sale.status === 'CANCELLED' && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                Anulada {sale.cancelledAt && formatDateTime(sale.cancelledAt)}
                {sale.cancelledBy && ` por ${fullName(sale.cancelledBy)}`} · Motivo: {sale.cancelReason}
              </p>
            )}
            {cancelling && (
              <div className="grid gap-2 rounded-lg border border-red-200 p-3">
                <ErrorAlert message={error} />
                {Number(sale.creditAmount) > 0 && (
                  <p className="text-sm text-muted-foreground">
                    Se anula también su deuda. Si el cliente ya abonó, ese efectivo sale de la caja.
                  </p>
                )}
                <Field label="Motivo de la anulación" required>
                  <Input value={reason} onChange={(e) => setReason(e.target.value)} autoFocus className="uppercase" maxLength={250} />
                </Field>
              </div>
            )}
            <DialogFooter className="gap-2 sm:justify-between">
              <Button variant="outline" onClick={() => void downloadSalePdf(sale)}>
                <FileDown /> Nota en PDF
              </Button>
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                {sale.canReturn && !cancelling && (
                  <Button variant="outline" onClick={() => onReturn(sale.id)}>
                    <Undo2 /> Devolver
                  </Button>
                )}
                {sale.canCancel &&
                  (cancelling ? (
                    <Button
                      variant="destructive"
                      disabled={mutation.isPending}
                      onClick={() => (reason.trim() ? mutation.mutate() : setError('Indica el motivo'))}
                    >
                      {mutation.isPending && <Loader2 className="animate-spin" />} Confirmar anulación
                    </Button>
                  ) : (
                    <Button variant="ghost" className="text-destructive" onClick={() => setCancelling(true)}>
                      <Ban /> Anular venta
                    </Button>
                  ))}
              </div>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
