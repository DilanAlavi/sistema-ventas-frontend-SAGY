import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, HandCoins, ReceiptText, Store } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorAlert, PageHeader, Tag } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { api, getErrorMessage } from '@/lib/api';
import { formatDay } from '@/lib/format';
import { formatBs } from '@/lib/pricing';
import { PAYMENT_STATE_META, purchaseNumber } from '@/lib/purchases';
import { cn } from '@/lib/utils';
import type { PayableResponse } from '@/types';
import { PaymentDialog, type PaymentTarget } from './payment-dialog';
import { PurchaseDialog } from './purchase-dialog';
import { SupplierAccountDialog } from './supplier-account-dialog';

const age = (days: number) => (days === 0 ? 'Hoy' : days === 1 ? 'Hace 1 día' : `Hace ${days} días`);

/** Lo que se debe a proveedores, primero la deuda más antigua */
export function PayablePage() {
  const [paying, setPaying] = useState<PaymentTarget | null>(null);
  const [purchaseId, setPurchaseId] = useState<string | null>(null);
  const [supplierId, setSupplierId] = useState<string | null>(null);
  const { data, isLoading, error } = useQuery({
    queryKey: ['supplier-payments', 'payable'],
    queryFn: async () => (await api.get<PayableResponse>('/supplier-payments/payable')).data,
  });
  const cards = [
    { icon: HandCoins, tone: 'bg-red-100 text-red-700', value: data && formatBs(data.total), label: 'Por pagar' },
    { icon: Store, tone: 'bg-sky-100 text-sky-700', value: data?.suppliers.length, label: 'Proveedores' },
    { icon: ReceiptText, tone: 'bg-violet-100 text-violet-700', value: data?.purchases, label: 'Compras sin terminar de pagar' },
  ];
  return (
    <>
      <PageHeader title="Por pagar" description="Compras recibidas que todavía se deben. Primero las más antiguas." />
      <ErrorAlert message={error ? getErrorMessage(error) : null} />
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        {cards.map((c) => (
          <Card key={c.label} className="flex-row items-center gap-4 p-4">
            <div className={cn('flex size-11 shrink-0 items-center justify-center rounded-xl', c.tone)}>
              <c.icon className="size-5" />
            </div>
            <div>
              <p className="text-2xl font-semibold tabular-nums">{c.value ?? '—'}</p>
              <p className="text-sm text-muted-foreground">{c.label}</p>
            </div>
          </Card>
        ))}
      </div>
      {!!data?.withoutCost && (
        <p className="mb-5 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>
            {data.withoutCost} compra(s) recibida(s) no tienen costos y no están en este total.{' '}
            <Link to="/compras" className="font-medium underline">
              Completarlos en Historial
            </Link>
          </span>
        </p>
      )}
      {isLoading && <Skeleton className="h-40 w-full" />}
      {data?.suppliers.length === 0 && (
        <Card>
          <EmptyState title="No se debe nada" description="Todas las compras recibidas están pagadas." />
        </Card>
      )}
      <div className="space-y-4">
        {data?.suppliers.map((s) => (
          <Card key={s.id} className="gap-0 overflow-hidden py-0">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-muted/30 px-4 py-3">
              <div>
                <button type="button" onClick={() => setSupplierId(s.id)} className="text-left font-semibold hover:underline">
                  {s.name}
                </button>
                <p className="text-xs text-muted-foreground">
                  {[s.phone && `Cel. ${s.phone}`, s.city, `Deuda más antigua: ${age(s.days).toLowerCase()}`].filter(Boolean).join(' · ')}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-lg font-semibold text-red-700 tabular-nums">{formatBs(s.due)}</span>
                <Button size="sm" onClick={() => setPaying({ supplier: s, due: s.due })}>
                  <HandCoins /> Pagar
                </Button>
              </div>
            </div>
            <ul className="divide-y">
              {s.purchases.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p>
                      <button type="button" onClick={() => setPurchaseId(p.id)} className="font-medium hover:underline">
                        {purchaseNumber(p.number)}
                      </button>{' '}
                      · {formatDay(p.date)} <span className="text-muted-foreground">({age(p.days).toLowerCase()})</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Total {formatBs(p.total)} · pagado {formatBs(p.paid)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-3">
                    {p.paymentState && <Tag className={PAYMENT_STATE_META[p.paymentState].className}>{PAYMENT_STATE_META[p.paymentState].label}</Tag>}
                    <span className="font-semibold tabular-nums">{formatBs(p.balance)}</span>
                    <Button
                      size="sm"
                      variant="outline"
                      className="hidden sm:inline-flex"
                      onClick={() => setPaying({ supplier: s, purchase: { id: p.id, label: purchaseNumber(p.number) }, due: p.balance })}
                    >
                      Pagar esta
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
      <SupplierAccountDialog supplierId={supplierId} onClose={() => setSupplierId(null)} />
      <PurchaseDialog purchaseId={purchaseId} onClose={() => setPurchaseId(null)} />
      <PaymentDialog target={paying} onClose={() => setPaying(null)} />
    </>
  );
}
