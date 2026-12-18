import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, History, Loader2, Plus, Trash2, Wand2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ErrorAlert, Tag } from '@/components/common';
import { useSuccessDialog } from '@/components/feedback/success-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api, getErrorMessage } from '@/lib/api';
import { formatDateTime, fullName } from '@/lib/format';
import {
  KIND_LABEL,
  cellKey,
  money,
  resolve,
  unitsOf,
  type EditCell,
  type EditPresentation,
} from '@/lib/pricing';
import { cn } from '@/lib/utils';
import { PackagingChain } from '@/pages/products/packaging-chain';
import type { PresentationKind, PriceList, ProductPriceDetail } from '@/types';

const ADDABLE: PresentationKind[] = ['PIEZA', 'PAR', 'MEDIA_DOCENA', 'DOCENA', 'JUEGO', 'PAQUETE', 'CAJA', 'OTRO'];
const SINGLE: PresentationKind[] = ['PIEZA', 'PAR', 'MEDIA_DOCENA', 'DOCENA', 'PAQUETE', 'CAJA'];

/** Una celda de la matriz: monto escrito o AUTO (calculado desde otra presentación) */
function PriceCellInput({
  cell,
  onChange,
  sources,
  effective,
  placeholder,
  cost,
  units,
}: {
  cell: EditCell | undefined;
  onChange: (c: EditCell | undefined) => void;
  sources: EditPresentation[];
  effective: { cents: number; mode: string; inherited: string | null } | null;
  placeholder: string | null;
  cost: number | null;
  units: number | null;
}) {
  const margin =
    effective && cost !== null && cost > 0 ? Math.round(((effective.cents - cost) / cost) * 100) : null;

  return (
    <div className="min-w-[8.5rem] space-y-1">
      {cell?.mode === 'DERIVED' ? (
        <div className="flex items-center gap-1 rounded-md border border-violet-200 bg-violet-50 px-1.5 py-1">
          <Wand2 className="size-3.5 shrink-0 text-violet-600" />
          <Select value={cell.source} onValueChange={(v) => onChange({ mode: 'DERIVED', source: v })}>
            <SelectTrigger className="h-7 border-0 bg-transparent px-1 text-xs shadow-none">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {sources.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  desde {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <button type="button" onClick={() => onChange(undefined)} aria-label="Quitar" className="text-muted-foreground hover:text-destructive">
            <X className="size-3.5" />
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-1">
          <Input
            inputMode="decimal"
            value={cell?.mode === 'FIXED' ? cell.amount : ''}
            onChange={(e) => {
              const v = e.target.value.replace(',', '.').replace(/[^\d.]/g, '');
              onChange(v ? { mode: 'FIXED', amount: v } : undefined);
            }}
            placeholder={placeholder ?? '—'}
            className={cn('h-8 w-24 text-right tabular-nums', !cell && placeholder && 'placeholder:text-muted-foreground/70')}
          />
          {sources.length > 0 && (
            <button
              type="button"
              title="Calcular desde otra presentación (redondea hacia arriba)"
              onClick={() => onChange({ mode: 'DERIVED', source: sources[0].id })}
              className="rounded p-1 text-muted-foreground hover:bg-violet-50 hover:text-violet-600"
            >
              <Wand2 className="size-3.5" />
            </button>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] leading-tight text-muted-foreground">
        {effective && cell?.mode === 'DERIVED' && <span className="font-semibold text-violet-700">= {money(effective.cents)}</span>}
        {effective && !cell && effective.inherited && <span>de {effective.inherited}</span>}
        {effective && units && units > 1 && <span>c/u {(effective.cents / 100 / units).toFixed(2)}</span>}
        {margin !== null && (
          <span className={cn('font-medium', margin < 0 ? 'text-red-600' : 'text-emerald-600')}>
            {margin >= 0 ? '+' : ''}
            {margin}%
          </span>
        )}
      </div>
    </div>
  );
}

interface EditTier {
  id: string;
  presentationId: string;
  zoneId: string;
  priceListId: string;
  minUnits: string;
  amount: string;
}

/** Precio por cantidad: desde N piezas del producto, una presentación cuesta menos */
function TierEditor({
  zoneId,
  tiers,
  setTiers,
  presentations,
  lists,
}: {
  zoneId: string;
  tiers: EditTier[];
  setTiers: (fn: (t: EditTier[]) => EditTier[]) => void;
  presentations: { id: string; name: string; units: number | null }[];
  lists: PriceList[];
}) {
  const rows = tiers.filter((t) => t.zoneId === zoneId);
  const set = (id: string, patch: Partial<EditTier>) => setTiers((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  const selectCls = 'h-8 rounded-md border bg-background px-2 text-sm';
  return (
    <div className="mt-3 rounded-xl border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">Precio por cantidad</p>
          <p className="text-xs text-muted-foreground">
            Si el cliente lleva desde N piezas de este producto (sumando todas sus presentaciones), esa presentación se cobra a
            este precio.
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          disabled={!presentations.length || !lists.length}
          onClick={() =>
            setTiers((ts) => [
              ...ts,
              {
                id: crypto.randomUUID(),
                zoneId,
                presentationId: presentations[presentations.length - 1].id,
                priceListId: (lists.find((l) => !l.isWholesale) ?? lists[0]).id,
                minUnits: '',
                amount: '',
              },
            ])
          }
        >
          <Plus /> Agregar
        </Button>
      </div>
      {rows.length > 0 && (
        <div className="mt-3 grid gap-2">
          {rows.map((t) => {
            const pres = presentations.find((p) => p.id === t.presentationId);
            const n = Number(t.minUnits);
            return (
              <div key={t.id} className="flex flex-wrap items-center gap-2 text-sm">
                <select className={selectCls} value={t.priceListId} onChange={(e) => set(t.id, { priceListId: e.target.value })}>
                  {lists.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
                <span className="text-muted-foreground">desde</span>
                <Input
                  className="h-8 w-20 text-right"
                  inputMode="numeric"
                  value={t.minUnits}
                  placeholder="20"
                  onChange={(e) => set(t.id, { minUnits: e.target.value.replace(/\D/g, '') })}
                />
                <span className="text-muted-foreground">pzas,</span>
                <select className={selectCls} value={t.presentationId} onChange={(e) => set(t.id, { presentationId: e.target.value })}>
                  {presentations.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <span className="text-muted-foreground">a Bs</span>
                <Input
                  className="h-8 w-24 text-right"
                  inputMode="decimal"
                  value={t.amount}
                  placeholder="0.00"
                  onChange={(e) => set(t.id, { amount: e.target.value.replace(/[^\d.]/g, '') })}
                />
                {pres?.units && pres.units > 1 && n >= pres.units && (
                  <span className="text-xs text-muted-foreground">
                    = {Number.isInteger(n / pres.units) ? n / pres.units : (n / pres.units).toFixed(1)} {pres.name}
                  </span>
                )}
                <Button variant="ghost" size="icon-sm" aria-label="Quitar" onClick={() => setTiers((ts) => ts.filter((x) => x.id !== t.id))}>
                  <Trash2 className="text-destructive" />
                </Button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function PriceEditorSheet({ productId, onClose }: { productId: string | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const showSuccess = useSuccessDialog();
  const [presentations, setPresentations] = useState<EditPresentation[]>([]);
  const [cells, setCells] = useState<Map<string, EditCell>>(new Map());
  const [saleMultiple, setSaleMultiple] = useState(1);
  const [closedOnly, setClosedOnly] = useState(false);
  const [zoneTab, setZoneTab] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [tiers, setTiers] = useState<EditTier[]>([]);

  const { data, isLoading } = useQuery({
    queryKey: ['prices', 'product', productId],
    queryFn: async () => (await api.get<ProductPriceDetail>(`/prices/products/${productId}`)).data,
    enabled: !!productId,
  });

  // Cargar el estado editable cuando llegan los datos
  useEffect(() => {
    if (!data) return;
    setPresentations(
      data.presentations.map((p) => ({
        id: p.id,
        kind: p.kind,
        name: p.name,
        units: p.units,
        costPrice: p.costPrice ?? '',
      })),
    );
    setCells(
      new Map(
        data.prices.map((r) => [
          cellKey(r.presentationId, r.zoneId, r.priceListId),
          r.mode === 'FIXED'
            ? { mode: 'FIXED', amount: Number(r.amount).toString() }
            : { mode: 'DERIVED', source: r.sourcePresentationId! },
        ]),
      ),
    );
    setTiers(
      (data.tiers ?? []).map((t) => ({
        id: crypto.randomUUID(),
        presentationId: t.presentationId,
        zoneId: t.zoneId,
        priceListId: t.priceListId,
        minUnits: String(t.minUnits),
        amount: Number(t.amount).toString(),
      })),
    );
    setSaleMultiple(data.product.saleMultiple);
    setClosedOnly(data.product.wholesaleClosedOnly);
    setZoneTab((z) => z || data.zones[0]?.id || '');
    setError(null);
  }, [data]);

  const product = data?.product;
  const lists = useMemo(() => (data?.lists ?? []).filter((l) => l.isActive), [data]);
  const listMap = useMemo(() => new Map<string, PriceList>((data?.lists ?? []).map((l) => [l.id, l])), [data]);
  const pack = product ?? { unitsPerPackage: null, unitsPerBox: null };
  const sorted = [...presentations].sort((a, b) => (unitsOf(a, pack) ?? 0) - (unitsOf(b, pack) ?? 0));
  const presMap = new Map(presentations.map((p) => [p.id, p]));

  const setCell = (key: string, c: EditCell | undefined) =>
    setCells((prev) => {
      const next = new Map(prev);
      if (c) next.set(key, c);
      else next.delete(key);
      return next;
    });

  const addPresentation = (kind: PresentationKind) => {
    let units: number | null = null;
    let name: string = KIND_LABEL[kind];
    if (kind === 'JUEGO' || kind === 'OTRO') {
      const n = Number(window.prompt(`¿Cuántas piezas trae ${kind === 'JUEGO' ? 'el juego' : 'la presentación'}?`, '4'));
      if (!Number.isInteger(n) || n < 1) return;
      units = n;
      if (kind === 'JUEGO') name = `JUEGO DE ${n}`;
      else {
        const custom = window.prompt('Nombre de la presentación (ej: ROLLO, BOLSA)', '')?.trim().toUpperCase();
        if (!custom) return;
        name = custom;
      }
    }
    setPresentations((p) => [...p, { id: crypto.randomUUID(), kind, name, units, costPrice: '' }]);
  };

  const removePresentation = (id: string) => {
    setPresentations((p) => p.filter((x) => x.id !== id));
    setTiers((ts) => ts.filter((t) => t.presentationId !== id));
    setCells((prev) => {
      const next = new Map(prev);
      for (const [k, c] of prev) {
        if (k.startsWith(`${id}|`) || (c.mode === 'DERIVED' && c.source === id)) next.delete(k);
      }
      return next;
    });
  };

  const copyZone = (fromZoneId: string, toZoneId: string) => {
    setTiers((ts) => [
      ...ts.filter((t) => t.zoneId !== toZoneId),
      ...ts.filter((t) => t.zoneId === fromZoneId).map((t) => ({ ...t, id: crypto.randomUUID(), zoneId: toZoneId })),
    ]);
    setCells((prev) => {
      const next = new Map(prev);
      for (const k of [...next.keys()]) if (k.split('|')[1] === toZoneId) next.delete(k);
      for (const [k, c] of prev) {
        const [p, z, l] = k.split('|');
        if (z === fromZoneId) next.set(cellKey(p, toZoneId, l), c);
      }
      return next;
    });
  };

  const mutation = useMutation({
    mutationFn: async () =>
      (
        await api.put<ProductPriceDetail>(`/prices/products/${productId}`, {
          saleMultiple,
          wholesaleClosedOnly: closedOnly,
          presentations: presentations.map((p) => ({
            id: p.id,
            kind: p.kind,
            name: p.name,
            units: p.kind === 'JUEGO' || p.kind === 'OTRO' ? p.units : null,
            costPrice: p.costPrice === '' ? null : Number(p.costPrice),
          })),
          prices: [...cells.entries()].map(([k, c]) => {
            const [presentationId, zoneId, priceListId] = k.split('|');
            return c.mode === 'FIXED'
              ? { presentationId, zoneId, priceListId, mode: 'FIXED', amount: Number(c.amount) }
              : { presentationId, zoneId, priceListId, mode: 'DERIVED', sourcePresentationId: c.source };
          }),
          tiers: tiers.map((t) => ({
            presentationId: t.presentationId,
            zoneId: t.zoneId,
            priceListId: t.priceListId,
            minUnits: Number(t.minUnits),
            amount: Number(t.amount),
          })),
        })
      ).data,
    onSuccess: async (saved) => {
      queryClient.setQueryData(['prices', 'product', productId], saved);
      await queryClient.invalidateQueries({ queryKey: ['prices'] });
      showSuccess({
        title: 'Precios guardados correctamente',
        description: `${saved.product.code} · ${saved.product.name}`,
      });
    },
    onError: (e) => setError(getErrorMessage(e, 'No se pudieron guardar los precios')),
  });

  const submit = () => {
    setError(null);
    for (const t of tiers) {
      if (!/^\d+$/.test(t.minUnits) || Number(t.minUnits) < 2)
        return setError('Precio por cantidad: la cantidad mínima debe ser 2 piezas o más');
      if (!/^\d+(\.\d{1,2})?$/.test(t.amount))
        return setError(`Precio por cantidad no válido: "${t.amount}" (usa máximo 2 decimales)`);
      if (!cells.has(cellKey(t.presentationId, t.zoneId, t.priceListId)))
        return setError('Precio por cantidad: pon primero el precio normal de esa presentación y tipo de cliente');
    }
    for (const [, c] of cells) {
      if (c.mode === 'FIXED' && (!/^\d+(\.\d{1,2})?$/.test(c.amount) || Number.isNaN(Number(c.amount)))) {
        return setError(`Precio no válido: "${c.amount}" (usa máximo 2 decimales)`);
      }
    }
    for (const p of presentations) {
      if (p.costPrice !== '' && !/^\d+(\.\d{1,2})?$/.test(p.costPrice)) {
        return setError(`Costo no válido en ${p.name}`);
      }
    }
    mutation.mutate();
  };

  const kindsPresent = new Set(presentations.map((p) => p.kind));
  const canAdd = (k: PresentationKind) =>
    (!SINGLE.includes(k) || !kindsPresent.has(k)) &&
    (k !== 'PAQUETE' || !!product?.unitsPerPackage) &&
    (k !== 'CAJA' || !!product?.unitsPerBox);

  return (
    <Sheet open={!!productId} onOpenChange={(o) => !o && !mutation.isPending && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-6xl">
        <SheetHeader className="border-b px-6 py-4">
          <SheetTitle className="text-lg">{product ? product.name : 'Cargando…'}</SheetTitle>
          <SheetDescription>
            {product && (
              <>
                <span className="font-mono">{product.code}</span> · {product.brand.name} · {product.category.name}
              </>
            )}
          </SheetDescription>
          {product && <PackagingChain product={product} />}
        </SheetHeader>

        {isLoading || !data || !product ? (
          <div className="space-y-3 p-6">
            <Skeleton className="h-24" />
            <Skeleton className="h-64" />
          </div>
        ) : (
          <Tabs defaultValue="prices" className="flex-1 gap-0 overflow-hidden">
            <TabsList className="mx-6 mt-3">
              <TabsTrigger value="prices">Precios</TabsTrigger>
              <TabsTrigger value="history">
                <History /> Historial
              </TabsTrigger>
            </TabsList>

            <TabsContent value="prices" className="space-y-6 overflow-y-auto px-6 py-4">
              <ErrorAlert message={error} />

              {/* Reglas de venta */}
              <section className="grid gap-4 rounded-xl border p-4 md:grid-cols-2">
                <div>
                  <Label className="mb-2 block">¿Cómo se vende?</Label>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { v: 1, label: 'Suelto (de 1 en 1)' },
                      { v: 2, label: 'Solo en pares' },
                    ].map((o) => (
                      <button
                        key={o.v}
                        type="button"
                        onClick={() => setSaleMultiple(o.v)}
                        className={cn(
                          'rounded-lg border px-3 py-1.5 text-sm font-medium transition',
                          saleMultiple === o.v ? 'border-sky-500 bg-sky-500 text-white' : 'hover:bg-sky-50',
                        )}
                      >
                        {o.label}
                      </button>
                    ))}
                    <div className="flex items-center gap-1.5 text-sm">
                      <span className="text-muted-foreground">o de</span>
                      <Input
                        inputMode="numeric"
                        value={saleMultiple > 2 ? String(saleMultiple) : ''}
                        placeholder="N"
                        onChange={(e) => {
                          const n = Number(e.target.value.replace(/\D/g, ''));
                          if (n >= 1) setSaleMultiple(n);
                        }}
                        className="h-8 w-16 text-center"
                      />
                      <span className="text-muted-foreground">en</span>
                    </div>
                  </div>
                </div>
                <div>
                  <Label className="mb-2 block">Al por mayor</Label>
                  <button
                    type="button"
                    onClick={() => setClosedOnly((v) => !v)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-lg border p-3 text-left text-sm transition',
                      closedOnly ? 'border-sky-500 bg-sky-50' : 'hover:bg-muted',
                    )}
                  >
                    <span
                      className={cn(
                        'flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition',
                        closedOnly ? 'justify-end bg-sky-500' : 'justify-start bg-muted-foreground/30',
                      )}
                    >
                      <span className="size-4 rounded-full bg-white shadow" />
                    </span>
                    <span>
                      <span className="block font-medium">Solo paquetes / cajas cerrados</span>
                      <span className="block text-xs text-muted-foreground">
                        Al mayorista no se le vende suelto (poca ganancia).
                      </span>
                    </span>
                  </button>
                </div>
              </section>

              {/* Presentaciones */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold">Presentaciones y costo</h3>
                  <div className="flex flex-wrap gap-1.5">
                    {ADDABLE.filter(canAdd).map((k) => (
                      <Button key={k} size="xs" variant="outline" onClick={() => addPresentation(k)}>
                        <Plus /> {k === 'OTRO' ? 'Otra' : KIND_LABEL[k].toLowerCase().replace(/^./, (c) => c.toUpperCase())}
                      </Button>
                    ))}
                  </div>
                </div>
                {presentations.length === 0 ? (
                  <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                    Agrega en qué se vende este producto (pieza, par, docena, paquete, caja…).
                  </p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {sorted.map((p) => {
                      const u = unitsOf(p, pack);
                      const invalid = u !== null && u % saleMultiple !== 0;
                      return (
                        <div
                          key={p.id}
                          className={cn('flex items-center gap-2 rounded-lg border p-2.5', invalid && 'border-red-300 bg-red-50')}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold">{p.name}</p>
                            <p className={cn('text-xs', invalid ? 'text-red-600' : 'text-muted-foreground')}>
                              {u ?? '?'} {product.baseUnit === 'PIEZA' ? 'pza(s)' : 'unid.'}
                              {invalid && ` — no es múltiplo de ${saleMultiple}`}
                            </p>
                          </div>
                          <div className="flex items-center gap-1">
                            <span className="text-xs text-muted-foreground">Costo</span>
                            <Input
                              inputMode="decimal"
                              value={p.costPrice}
                              placeholder="—"
                              onChange={(e) =>
                                setPresentations((list) =>
                                  list.map((x) =>
                                    x.id === p.id
                                      ? { ...x, costPrice: e.target.value.replace(',', '.').replace(/[^\d.]/g, '') }
                                      : x,
                                  ),
                                )
                              }
                              className="h-8 w-20 text-right tabular-nums"
                            />
                          </div>
                          <Button variant="ghost" size="icon-xs" onClick={() => removePresentation(p.id)} aria-label="Quitar">
                            <Trash2 className="text-destructive" />
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Matriz de precios por zona */}
              {presentations.length > 0 && (
                <section className="space-y-3">
                  <h3 className="font-semibold">Precios por zona y tipo de cliente</h3>
                  <p className="text-xs text-muted-foreground">
                    Vacío = no se vende o usa el precio del tipo de respaldo (se ve en gris).{' '}
                    <Wand2 className="inline size-3 text-violet-600" /> = calcular desde otra presentación y redondear hacia
                    arriba al Bs entero. El % es la ganancia sobre el costo.
                  </p>
                  <Tabs value={zoneTab} onValueChange={setZoneTab}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <TabsList>
                        {data.zones.map((z) => (
                          <TabsTrigger key={z.id} value={z.id}>
                            Zona {z.name}
                          </TabsTrigger>
                        ))}
                      </TabsList>
                      {data.zones
                        .filter((z) => z.id !== zoneTab)
                        .map((z) => (
                          <Button
                            key={z.id}
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              window.confirm(`¿Reemplazar los precios de esta zona con los de ${z.name}?`) &&
                              copyZone(z.id, zoneTab)
                            }
                          >
                            <Copy /> Copiar de {z.name}
                          </Button>
                        ))}
                    </div>
                    {data.zones.map((z) => (
                      <TabsContent key={z.id} value={z.id} className="mt-3">
                        <div className="overflow-x-auto rounded-xl border">
                          <table className="w-full text-sm">
                            <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
                              <tr>
                                <th className="sticky left-0 bg-muted/40 px-3 py-2 font-medium">Presentación</th>
                                {lists.map((l) => (
                                  <th key={l.id} className="px-3 py-2 font-medium whitespace-nowrap">
                                    {l.name}
                                    {l.isSpecial && (
                                      <span className="block text-[10px] font-normal text-amber-700">igual en todas las sucursales</span>
                                    )}
                                    {l.isWholesale && <Tag className="ml-1 border-sky-200 bg-sky-50 text-[10px] text-sky-700">mayor</Tag>}
                                    {l.fallback && <span className="block text-[10px] font-normal">si no: {l.fallback.name}</span>}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y">
                              {sorted.map((p) => {
                                const units = unitsOf(p, pack);
                                const cost = p.costPrice !== '' ? Math.round(Number(p.costPrice) * 100) : null;
                                const sources = sorted.filter((s) => s.id !== p.id);
                                const preferred = [
                                  ...sources.filter((s) => (unitsOf(s, pack) ?? 0) > (units ?? 0)),
                                  ...sources.filter((s) => (unitsOf(s, pack) ?? 0) <= (units ?? 0)),
                                ];
                                return (
                                  <tr key={p.id} className="align-top">
                                    <td className="sticky left-0 bg-card px-3 py-2">
                                      <p className="font-semibold">{p.name}</p>
                                      <p className="text-xs text-muted-foreground">{units ?? '?'} u.</p>
                                    </td>
                                    {lists.map((l) => {
                                      const key = cellKey(p.id, z.id, l.id);
                                      const eff = resolve(p.id, l.id, z.id, {
                                        presentations: presMap,
                                        cells,
                                        lists: listMap,
                                        pack,
                                      });
                                      const inherited = eff && eff.fromListId !== l.id ? listMap.get(eff.fromListId)?.name ?? null : null;
                                      return (
                                        <td key={l.id} className="px-3 py-2">
                                          <PriceCellInput
                                            cell={cells.get(key)}
                                            onChange={(c) =>
                                              l.isSpecial
                                                ? data.zones.forEach((zz) => setCell(cellKey(p.id, zz.id, l.id), c))
                                                : setCell(key, c)
                                            }
                                            sources={preferred}
                                            effective={eff ? { cents: eff.cents, mode: eff.mode, inherited } : null}
                                            placeholder={!cells.get(key) && eff ? money(eff.cents) : null}
                                            cost={cost}
                                            units={units}
                                          />
                                        </td>
                                      );
                                    })}
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                        <TierEditor
                          zoneId={z.id}
                          tiers={tiers}
                          setTiers={setTiers}
                          presentations={sorted.map((p) => ({ id: p.id, name: p.name, units: unitsOf(p, pack) }))}
                          lists={lists.filter((l) => !l.isSpecial)}
                        />
                      </TabsContent>
                    ))}
                  </Tabs>
                </section>
              )}
            </TabsContent>

            <TabsContent value="history" className="overflow-y-auto px-6 py-4">
              {data.history.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">Sin cambios de precio registrados.</p>
              ) : (
                <ul className="divide-y rounded-lg border text-sm">
                  {data.history.map((h) => (
                    <li key={h.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 p-3">
                      <span className="font-medium">
                        {h.field === 'COSTO' ? 'Costo' : 'Precio'} {h.presentation}
                      </span>
                      {h.zone && <Tag className="border-slate-200 bg-slate-50 text-slate-700">{h.zone}</Tag>}
                      {h.priceList && <Tag className="border-sky-200 bg-sky-50 text-sky-700">{h.priceList}</Tag>}
                      <span className="tabular-nums">
                        <span className="text-muted-foreground line-through">{h.oldValue ?? 'sin precio'}</span> →{' '}
                        <span className="font-semibold">{h.newValue ?? 'sin precio'}</span>
                      </span>
                      <span className="ml-auto text-xs text-muted-foreground">
                        {formatDateTime(h.createdAt)} · {fullName(h.user)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </TabsContent>
          </Tabs>
        )}

        <SheetFooter className="flex-row justify-end gap-2 border-t px-6 py-3">
          <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>
            Cerrar
          </Button>
          <Button onClick={submit} disabled={mutation.isPending || !data}>
            {mutation.isPending && <Loader2 className="animate-spin" />}
            Guardar precios
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

