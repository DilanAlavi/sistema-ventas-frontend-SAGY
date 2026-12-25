import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Copy, ShoppingCart } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ErrorAlert, Tag } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { api, getErrorMessage } from '@/lib/api';
import { formatDateTime, formatDay, fullName } from '@/lib/format';
import { formatBs } from '@/lib/pricing';
import { QUOTE_STATE_META, quoteNumber } from '@/lib/quotes';
import type { Quote } from '@/types';
import { ReasonDialog } from '../purchases/reason-dialog';
import { QuoteShare } from './quote-share';

export function QuoteDialog({ quoteId, onClose }: { quoteId: string | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [cancelling, setCancelling] = useState(false);
  const { data: quote, error } = useQuery({
    queryKey: ['quotes', 'detail', quoteId],
    queryFn: async () => (await api.get<Quote>(`/quotes/${quoteId}`)).data,
    enabled: !!quoteId,
  });
  return (
    <>
      <Dialog open={!!quoteId} onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-2xl">
          {!quote ? (
            <>
              <DialogTitle className="sr-only">Cotización</DialogTitle>
              <DialogDescription className="sr-only">Detalle de la cotización</DialogDescription>
              {error ? <ErrorAlert message={getErrorMessage(error)} /> : <Skeleton className="h-64" />}
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle className="flex flex-wrap items-center gap-2">
                  {quoteNumber(quote.number)}
                  <Tag className={QUOTE_STATE_META[quote.state].className}>{QUOTE_STATE_META[quote.state].label}</Tag>
                </DialogTitle>
                <DialogDescription>
                  {formatDateTime(quote.createdAt)} · {quote.location.name} · la hizo {fullName(quote.user)}
                </DialogDescription>
              </DialogHeader>
              <div className="flex flex-wrap gap-2">
                {quote.canConvert && (
                  <Button asChild>
                    <Link to={`/ventas/nueva?cotizacion=${quote.id}`}>
                      <ShoppingCart /> Convertir en venta
                    </Link>
                  </Button>
                )}
                <Button asChild variant="outline">
                  <Link to={`/ventas/cotizaciones/nueva?copiar=${quote.id}`}>
                    <Copy /> Copiar
                  </Link>
                </Button>
                {quote.canCancel && (
                  <Button variant="outline" className="text-destructive" onClick={() => setCancelling(true)}>
                    <Ban /> Anular
                  </Button>
                )}
              </div>
              {quote.sale && (
                <p className="rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-800">
                  Se convirtió en la venta <b>VTA-{String(quote.sale.number).padStart(6, '0')}</b> el {formatDateTime(quote.sale.createdAt)}
                </p>
              )}
              {quote.state === 'CANCELLED' && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-sm break-words text-red-700">
                  Anulada {formatDateTime(quote.cancelledAt)}
                  {quote.cancelledBy && ` por ${fullName(quote.cancelledBy)}`} · Motivo: {quote.cancelReason}
                </p>
              )}
              <div className="grid grid-cols-2 gap-3 rounded-lg border p-3 text-sm sm:grid-cols-4">
                {[
                  ['Cliente', quote.customerName],
                  ['Celular', quote.phone ?? '—'],
                  ['Precio', quote.priceListName],
                  [quote.state === 'EXPIRED' ? 'Venció el' : 'Válida hasta', formatDay(quote.validUntil)],
                ].map(([label, value]) => (
                  <p key={label} className="min-w-0 break-words">
                    <span className="block text-xs text-muted-foreground">{label}</span>
                    <b>{value}</b>
                  </p>
                ))}
              </div>
              <ul className="divide-y rounded-lg border text-sm">
                {quote.items?.map((i) => (
                  <li key={i.id} className="flex items-start justify-between gap-3 px-3 py-2">
                    <div className="min-w-0">
                      <p className="font-medium break-words">{i.productName}</p>
                      <p className="text-xs text-muted-foreground">
                        <span className="font-mono">{i.productCode}</span> · {i.quantity} {i.presentationName}
                        {i.units > 1 && ` (${i.units})`} × {Number(i.unitPrice).toFixed(2)}
                      </p>
                    </div>
                    <b className="shrink-0 tabular-nums">{formatBs(i.subtotal)}</b>
                  </li>
                ))}
              </ul>
              <p className="flex justify-between text-lg font-bold">
                <span>TOTAL</span> <span className="tabular-nums">{formatBs(quote.total)}</span>
              </p>
              {quote.note && <p className="text-sm break-words text-muted-foreground">Nota: {quote.note}</p>}
              {quote.state !== 'CANCELLED' && <QuoteShare quote={quote} />}
            </>
          )}
        </DialogContent>
      </Dialog>
      {quote && (
        <ReasonDialog
          open={cancelling}
          onClose={() => setCancelling(false)}
          title={`Anular ${quoteNumber(quote.number)}`}
          description="Ya no se podrá convertir en venta. Queda en el historial."
          url={`/quotes/${quote.id}/cancel`}
          onSaved={() => queryClient.invalidateQueries({ queryKey: ['quotes'] })}
        />
      )}
    </>
  );
}
