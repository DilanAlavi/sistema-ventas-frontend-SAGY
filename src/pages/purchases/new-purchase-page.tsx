import { useMutation } from '@tanstack/react-query';
import { Loader2, PackageCheck, Save, Trash2, Truck } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCurrentUser } from '@/auth/auth-context';
import { ErrorAlert, Field, PageHeader } from '@/components/common';
import { ProductThumb } from '@/components/files/product-thumb';
import { useSuccessDialog } from '@/components/feedback/success-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { api, getErrorMessage } from '@/lib/api';
import { cleanAmount, parseAmount } from '@/lib/cash';
import { todayBolivia } from '@/lib/format';
import { formatBs } from '@/lib/pricing';
import { purchaseNumber } from '@/lib/purchases';
import { qtyLabel, toBase } from '@/lib/stock';
import { cn } from '@/lib/utils';
import type { PickerProduct, PurchaseDetail, StockUnit, Supplier } from '@/types';
import { ProductSearch, UnitToggle } from '../inventory/stock-lines-editor';
import { useAllLocations } from '../inventory/transfer-dialogs';
import { SupplierPicker } from './supplier-picker';
import { useRefreshPurchases } from './use-refresh-purchases';

interface Line {
  key: string;
  product: PickerProduct;
  quantity: string;
  unit: StockUnit;
  cost: string;
}

const UNIT_NAME: Record<StockUnit, string> = { PIEZA: 'pieza', PAQUETE: 'paquete', CAJA: 'caja' };
const unitName = (l: Line) => (l.unit === 'PIEZA' && l.product.baseUnit === 'UNIDAD' ? 'unidad' : UNIT_NAME[l.unit]);
const unitsFor = (p: PickerProduct): StockUnit[] => [
  'PIEZA',
  ...(p.unitsPerPackage ? (['PAQUETE'] as const) : []),
  ...(p.unitsPerBox ? (['CAJA'] as const) : []),
];
const quantityOf = (l: Line) => Number(l.quantity || 0);
/** Subtotal en centavos, o null si falta el costo */
const subtotal = (l: Line) => {
  const cost = parseAmount(l.cost);
  return cost === null ? null : Math.round(cost * 100) * quantityOf(l);
};

export function NewPurchasePage() {
  const user = useCurrentUser();
  const isAdmin = user.role === 'ADMIN';
  const navigate = useNavigate();
  const refresh = useRefreshPurchases();
  const showSuccess = useSuccessDialog();
  const { data: allLocations = [] } = useAllLocations();
  const locations = isAdmin ? allLocations : allLocations.filter((l) => l.id === user.locationId);

  const [supplier, setSupplier] = useState<Supplier | null>(null);
  const [chosenLocation, setLocation] = useState('');
  const locationId = isAdmin ? chosenLocation : user.locationId;
  const [date, setDate] = useState(todayBolivia());
  const [invoice, setInvoice] = useState('');
  const [notes, setNotes] = useState('');
  const [received, setReceived] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [error, setError] = useState<string | null>(null);

  const add = (product: PickerProduct) => {
    setError(null);
    // El mismo producto puede venir en cajas y además en piezas sueltas
    const used = lines.filter((l) => l.product.id === product.id).map((l) => l.unit);
    const unit = [...unitsFor(product)].reverse().find((u) => !used.includes(u));
    if (!unit) return setError(`${product.code} ya está en la lista: cambia su cantidad`);
    setLines([{ key: crypto.randomUUID(), product, quantity: '', unit, cost: '' }, ...lines]);
  };
  const update = (key: string, patch: Partial<Line>) => setLines(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const missingCosts = lines.filter((l) => subtotal(l) === null).length;
  const total = lines.reduce((s, l) => s + (subtotal(l) ?? 0), 0);

  const mutation = useMutation({
    mutationFn: async () =>
      (
        await api.post<PurchaseDetail>('/purchases', {
          supplierId: supplier!.id,
          locationId,
          date,
          invoiceNumber: invoice.trim() || null,
          notes: notes.trim() || null,
          received,
          items: lines.map((l) => ({
            productId: l.product.id,
            unit: l.unit,
            quantity: quantityOf(l),
            ...(isAdmin ? { unitCost: parseAmount(l.cost) } : {}),
          })),
        })
      ).data,
    onSuccess: async (p) => {
      await refresh();
      navigate(`/compras?ver=${p.id}`);
      showSuccess({
        title: `Compra ${purchaseNumber(p.number)} guardada`,
        description: received
          ? `El stock de ${p.location.name} ya se actualizó. Ahora puedes subir la foto de la factura.`
          : 'Queda como PEDIDA. Cuando llegue la mercadería, márcala como recibida para que entre al stock.',
      });
    },
    onError: (e) => setError(getErrorMessage(e, 'No se pudo guardar la compra')),
  });

  const submit = () => {
    setError(null);
    if (!supplier) return setError('Elige el proveedor');
    if (!locationId) return setError('Elige a qué sede o almacén llega');
    if (!date || date > todayBolivia()) return setError('La fecha no puede ser futura');
    if (!lines.length) return setError('Agrega al menos un producto');
    const empty = lines.find((l) => quantityOf(l) <= 0);
    if (empty) return setError(`Indica la cantidad de ${empty.product.code}`);
    const repeated = lines.find((l, i) => lines.some((o, j) => j < i && o.product.id === l.product.id && o.unit === l.unit));
    if (repeated) return setError(`${repeated.product.code} está dos veces en la misma presentación`);
    mutation.mutate();
  };

  return (
    <>
      <PageHeader
        title="Nueva compra"
        description={isAdmin ? 'Registra a quién compras, qué, cuánto y a qué costo.' : 'Registra lo que llega a tu sede. El Administrador completa los costos.'}
      />
      <div className="grid gap-5 xl:grid-cols-[1fr_340px] xl:items-start">
        <div className="min-w-0 space-y-5">
          <Card className="gap-4 p-4">
            <Field label="Proveedor" required>
              <SupplierPicker supplier={supplier} onChange={setSupplier} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Llega a" required>
                <Select value={locationId} onValueChange={setLocation} disabled={!isAdmin}>
                  <SelectTrigger className="w-full" aria-label="Sede de destino">
                    <SelectValue placeholder="Elegir sede o almacén" />
                  </SelectTrigger>
                  <SelectContent>
                    {locations.map((l) => (
                      <SelectItem key={l.id} value={l.id}>
                        {l.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Fecha de compra" htmlFor="purchase-date" required>
                <Input id="purchase-date" type="date" value={date} max={todayBolivia()} onChange={(e) => setDate(e.target.value)} />
              </Field>
              <Field label="N° de factura o nota" htmlFor="purchase-invoice">
                <Input id="purchase-invoice" value={invoice} onChange={(e) => setInvoice(e.target.value)} maxLength={60} className="uppercase" />
              </Field>
            </div>
          </Card>

          <Card className="gap-4 p-4">
            <ProductSearch locationId={locationId} onPick={add} />
            {lines.length === 0 ? (
              <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
                Busca o escanea los productos que compraste.
              </p>
            ) : (
              <ul className="divide-y rounded-lg border">
                {lines.map((l) => {
                  const base = toBase(quantityOf(l), l.unit, l.product);
                  const sub = subtotal(l);
                  return (
                    <li key={l.key} className="space-y-3 p-3">
                      <div className="flex items-start gap-3">
                        <ProductThumb url={l.product.imageUrl} />
                        <div className="min-w-0 flex-1">
                          <p className="font-mono text-xs text-muted-foreground">{l.product.code}</p>
                          <p className="font-medium">{l.product.name}</p>
                        </div>
                        <Button variant="ghost" size="icon-sm" onClick={() => setLines(lines.filter((x) => x.key !== l.key))} aria-label={`Quitar ${l.product.code}`}>
                          <Trash2 className="text-destructive" />
                        </Button>
                      </div>
                      <div className="flex flex-wrap items-end gap-3">
                        <label className="grid gap-1 text-xs text-muted-foreground">
                          Cantidad
                          <Input
                            inputMode="numeric"
                            value={l.quantity}
                            onChange={(e) => update(l.key, { quantity: e.target.value.replace(/\D/g, '').slice(0, 7) })}
                            placeholder="0"
                            aria-label={`Cantidad de ${l.product.code}`}
                            className="h-10 w-24 text-right text-base font-semibold text-foreground tabular-nums"
                          />
                        </label>
                        <UnitToggle product={l.product} value={l.unit} onChange={(unit) => update(l.key, { unit })} />
                        {isAdmin && (
                          <label className="grid gap-1 text-xs text-muted-foreground">
                            Costo por {unitName(l)} (Bs)
                            <Input
                              inputMode="decimal"
                              value={l.cost}
                              onChange={(e) => update(l.key, { cost: cleanAmount(e.target.value) })}
                              placeholder="0.00"
                              aria-label={`Costo de ${l.product.code}`}
                              className="h-10 w-32 text-right text-base font-semibold text-foreground tabular-nums"
                            />
                          </label>
                        )}
                        <div className="ml-auto text-right text-xs text-muted-foreground tabular-nums">
                          {l.unit !== 'PIEZA' && base > 0 && <p>= {qtyLabel(base, l.product.baseUnit)}</p>}
                          {isAdmin && sub !== null && <p className="text-base font-semibold text-foreground">{formatBs(sub / 100)}</p>}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>

        <Card className="gap-4 p-4 xl:sticky xl:top-20">
          <Field label="¿La mercadería ya llegó?">
            <div role="radiogroup" className="grid gap-2">
              {[
                { value: false, icon: Truck, title: 'Todavía no', text: 'Queda PEDIDA. El stock no cambia.' },
                { value: true, icon: PackageCheck, title: 'Sí, llegó completa', text: 'Queda RECIBIDA y entra al stock ahora.' },
              ].map((o) => (
                <button
                  key={o.title}
                  type="button"
                  role="radio"
                  aria-checked={received === o.value}
                  onClick={() => setReceived(o.value)}
                  className={cn(
                    'flex items-start gap-3 rounded-lg border p-3 text-left transition',
                    received === o.value ? 'border-sky-500 bg-sky-50 ring-1 ring-sky-500' : 'hover:bg-muted',
                  )}
                >
                  <o.icon className={cn('mt-0.5 size-5 shrink-0', received === o.value ? 'text-sky-600' : 'text-muted-foreground')} />
                  <span>
                    <span className="block text-sm font-medium">{o.title}</span>
                    <span className="block text-xs text-muted-foreground">{o.text}</span>
                  </span>
                </button>
              ))}
            </div>
          </Field>
          <p className="text-xs text-muted-foreground">Si llegó incompleta, guárdala como “Todavía no” y luego recíbela con las cantidades reales.</p>
          <Field label="Notas" htmlFor="purchase-notes">
            <Input id="purchase-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} className="uppercase" />
          </Field>
          <div className="border-t pt-3">
            <p className="flex justify-between text-sm text-muted-foreground">
              <span>Productos</span>
              <span>{lines.length}</span>
            </p>
            {isAdmin && (
              <p className="flex items-baseline justify-between">
                <span className="font-medium">Total</span>
                <span className="text-2xl font-semibold tabular-nums">{formatBs(total / 100)}</span>
              </p>
            )}
            {isAdmin && missingCosts > 0 && (
              <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Falta el costo de {missingCosts} producto(s). Puedes guardar y completarlo después; hasta entonces no se sabe cuánto se debe.
              </p>
            )}
          </div>
          <ErrorAlert message={error} />
          <Button size="lg" onClick={submit} disabled={mutation.isPending}>
            {mutation.isPending ? <Loader2 className="animate-spin" /> : <Save />} Guardar compra
          </Button>
        </Card>
      </div>
    </>
  );
}
