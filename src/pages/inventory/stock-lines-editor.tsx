import { useQuery } from '@tanstack/react-query';
import { Loader2, ScanBarcode, Search, Trash2 } from 'lucide-react';
import { useRef, useState, type KeyboardEvent } from 'react';
import { CameraScanButton } from '@/components/barcode/camera-scanner';
import { ProductThumb } from '@/components/files/product-thumb';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useDebounce } from '@/hooks/use-debounce';
import { api } from '@/lib/api';
import { fmt, qtyLabel, toBase } from '@/lib/stock';
import { cn } from '@/lib/utils';
import type { PickerProduct, StockUnit } from '@/types';

export interface StockLine {
  product: PickerProduct;
  quantity: string;
  unit: StockUnit;
}

export const lineBase = (l: StockLine) =>
  toBase(/^\d+$/.test(l.quantity) ? Number(l.quantity) : 0, l.unit, l.product);

/** Siempre las 3 opciones; las que el producto no tiene se ven deshabilitadas */
function unitOptions(p: PickerProduct) {
  return [
    { value: 'PIEZA' as const, label: p.baseUnit === 'PIEZA' ? 'Piezas' : 'Unidades', detail: null, enabled: true },
    {
      value: 'PAQUETE' as const,
      label: 'Paquetes',
      detail: p.unitsPerPackage ? `× ${fmt(p.unitsPerPackage)}` : 'no aplica',
      enabled: !!p.unitsPerPackage,
    },
    {
      value: 'CAJA' as const,
      label: 'Cajas',
      detail: p.unitsPerBox ? `× ${fmt(p.unitsPerBox)}` : 'no aplica',
      enabled: !!p.unitsPerBox,
    },
  ];
}

/** Selector de unidad a la vista: Piezas | Paquetes | Cajas (la elegida en celeste) */
export function UnitToggle({
  product,
  value,
  onChange,
}: {
  product: PickerProduct;
  value: StockUnit;
  onChange: (u: StockUnit) => void;
}) {
  return (
    <div role="radiogroup" aria-label="Unidad" className="inline-flex rounded-lg border bg-muted/40 p-0.5">
      {unitOptions(product).map((o) => {
        const active = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={!o.enabled}
            title={o.enabled ? undefined : `Este producto no viene en ${o.label.toLowerCase()}`}
            onClick={() => onChange(o.value)}
            className={cn(
              'flex min-w-[4.75rem] flex-col items-center rounded-md px-2.5 py-1 text-xs font-medium transition',
              active
                ? 'bg-sky-500 text-white shadow-sm'
                : o.enabled
                  ? 'text-foreground hover:bg-sky-50 hover:text-sky-700'
                  : 'cursor-not-allowed text-muted-foreground/50',
            )}
          >
            <span>{o.label}</span>
            {o.detail && (
              <span className={cn('text-[10px] font-normal', active ? 'text-sky-50' : 'text-muted-foreground')}>
                {o.detail}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Buscador de productos (también funciona con lector de código de barras + Enter) */
export function ProductSearch({
  locationId,
  onPick,
}: {
  locationId: string;
  onPick: (p: PickerProduct) => void;
}) {
  const [term, setTerm] = useState('');
  const [open, setOpen] = useState(false);
  const debounced = useDebounce(term, 250);
  const inputRef = useRef<HTMLInputElement>(null);

  const { data = [], isFetching } = useQuery({
    queryKey: ['inventory', 'picker', locationId, debounced],
    queryFn: async () =>
      (await api.get<PickerProduct[]>('/inventory/picker', { params: { locationId, search: debounced } })).data,
    enabled: !!locationId && debounced.trim().length > 0,
  });

  const pick = (p: PickerProduct) => {
    onPick(p);
    setTerm('');
    setOpen(false);
    inputRef.current?.focus();
  };

  const [scanMsg, setScanMsg] = useState<string | null>(null);

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      // Lector de código de barras: coincidencia exacta primero
      const exact = data.find((p) => p.barcode === term.trim() || p.code === term.trim().toUpperCase());
      if (exact) pick(exact);
      else if (data.length === 1) pick(data[0]);
    }
    if (e.key === 'Escape') setOpen(false);
  };

  /** Cámara del celular: busca el código leído y agrega el producto */
  const onScan = async (code: string) => {
    setScanMsg(null);
    try {
      const { data: found } = await api.get<PickerProduct[]>('/inventory/picker', {
        params: { locationId, search: code },
      });
      const exact = found.find((p) => p.barcode === code || p.code === code.toUpperCase());
      if (exact) pick(exact);
      else if (found.length === 1) pick(found[0]);
      else {
        setTerm(code);
        setOpen(true);
        if (found.length === 0) setScanMsg(`No hay ningún producto con el código ${code}`);
      }
    } catch {
      setScanMsg('No se pudo buscar el código escaneado');
    }
  };

  return (
    <div className="space-y-1">
    <div className="flex gap-2">
    <div className="relative flex-1">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        ref={inputRef}
        value={term}
        disabled={!locationId}
        onChange={(e) => {
          setTerm(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={onKey}
        placeholder={locationId ? 'Buscar o escanear producto (código, nombre, código de barras)…' : 'Primero elige la sede'}
        className="h-11 pr-10 pl-9"
      />
      {isFetching ? (
        <Loader2 className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
      ) : (
        <ScanBarcode className="absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" />
      )}
      {open && debounced.trim() && (
        <div className="absolute z-50 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border bg-popover shadow-lg">
          {data.length === 0 && !isFetching ? (
            <p className="p-4 text-center text-sm text-muted-foreground">Sin resultados</p>
          ) : (
            data.map((p) => (
              <button
                key={p.id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(p)}
                className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-muted"
              >
                {p.imageUrl && <ProductThumb url={p.imageUrl} />}
                <span className="w-28 shrink-0 truncate font-mono text-xs text-muted-foreground">{p.code}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{p.name}</span>
                  <span className="block text-xs text-muted-foreground">{p.brand.name}</span>
                </span>
                <span
                  className={cn(
                    'shrink-0 text-xs tabular-nums',
                    p.available > 0 ? 'text-muted-foreground' : 'text-red-600',
                  )}
                >
                  hay {qtyLabel(p.available, p.baseUnit)}
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
    {locationId && <CameraScanButton onDetected={(c) => void onScan(c)} className="h-11 w-11" />}
    </div>
    {scanMsg && <p className="text-sm text-red-600">{scanMsg}</p>}
    </div>
  );
}

/** Lista de productos con cantidad y unidad (piezas por defecto) */
export function StockLinesEditor({
  locationId,
  lines,
  onChange,
  checkAvailable = false,
}: {
  locationId: string;
  lines: StockLine[];
  onChange: (lines: StockLine[]) => void;
  /** En envíos: no se puede enviar más de lo disponible */
  checkAvailable?: boolean;
}) {
  const add = (p: PickerProduct) => {
    if (lines.some((l) => l.product.id === p.id)) return;
    onChange([...lines, { product: p, quantity: '', unit: 'PIEZA' }]);
  };
  const update = (i: number, patch: Partial<StockLine>) =>
    onChange(lines.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  const remove = (i: number) => onChange(lines.filter((_, idx) => idx !== i));

  return (
    <div className="space-y-3">
      <ProductSearch locationId={locationId} onPick={add} />

      {lines.length === 0 ? (
        <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          Busca y agrega uno o varios productos.
        </div>
      ) : (
        <div className="divide-y rounded-lg border">
          {lines.map((l, i) => {
            const base = lineBase(l);
            const over = checkAvailable && base > l.product.available;
            return (
              <div key={l.product.id} className="grid gap-3 p-3 sm:grid-cols-[1fr_auto] sm:items-center">
                <div className="min-w-0">
                  <p className="font-mono text-xs text-muted-foreground">{l.product.code}</p>
                  <p className="truncate font-medium">{l.product.name}</p>
                  <p className={cn('text-xs', over ? 'font-medium text-red-600' : 'text-muted-foreground')}>
                    Disponible: {qtyLabel(l.product.available, l.product.baseUnit)}
                    {over && ' — no alcanza'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    inputMode="numeric"
                    value={l.quantity}
                    onChange={(e) => update(i, { quantity: e.target.value.replace(/\D/g, '') })}
                    placeholder="0"
                    aria-label={`Cantidad de ${l.product.code}`}
                    className={cn('h-10 w-24 text-right text-base font-semibold tabular-nums', over && 'border-red-400')}
                  />
                  <UnitToggle product={l.product} value={l.unit} onChange={(unit) => update(i, { unit })} />
                  <span className="w-24 text-right text-xs text-muted-foreground tabular-nums">
                    {l.unit !== 'PIEZA' && base > 0 ? `= ${qtyLabel(base, l.product.baseUnit)}` : ''}
                  </span>
                  <Button variant="ghost" size="icon-sm" onClick={() => remove(i)} aria-label="Quitar">
                    <Trash2 className="text-destructive" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Valida las líneas antes de enviar; devuelve un mensaje de error o null */
export function validateLines(lines: StockLine[], checkAvailable: boolean): string | null {
  if (lines.length === 0) return 'Agrega al menos un producto';
  for (const l of lines) {
    const base = lineBase(l);
    if (base <= 0) return `Indica la cantidad de ${l.product.code}`;
    if (checkAvailable && base > l.product.available) {
      return `No hay suficiente ${l.product.code}: hay ${l.product.available} y quieres enviar ${base}`;
    }
  }
  return null;
}
