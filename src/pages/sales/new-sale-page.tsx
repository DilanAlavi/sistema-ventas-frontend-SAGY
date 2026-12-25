import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  FileDown,
  HandCoins,
  Loader2,
  LockOpen,
  Minus,
  Plus,
  ScanBarcode,
  Search,
  ShoppingCart,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useCurrentUser } from '@/auth/auth-context';
import { CameraScanButton } from '@/components/barcode/camera-scanner';
import { ProductThumb } from '@/components/files/product-thumb';
import { ErrorAlert, PageHeader, Tag } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useCurrentCash } from '@/hooks/use-current-cash';
import { useDebounce } from '@/hooks/use-debounce';
import { usePriceConfig } from '@/hooks/use-price-config';
import { api, getErrorMessage } from '@/lib/api';
import { downloadFromApi } from '@/lib/download';
import { formatDay } from '@/lib/format';
import { formatBs } from '@/lib/pricing';
import { lineKey, quoteNumber, quotedPrices } from '@/lib/quotes';
import { cn } from '@/lib/utils';
import type { CatalogItem, CatalogResponse, Customer, CustomerAccount, EffectivePresentation, Quote, QuoteCart, Sale, SellingLocation } from '@/types';
import { OpenCashDialog } from './cash-components';
import { CustomerPicker } from './customer-picker';
import { QuoteFields, QuoteSavedDialog, QuoteSourceCard, type QuoteForm } from './quote-panels';

interface Line {
  key: string;
  product: CatalogItem;
  presentationId: string;
  quantity: number;
}

const GENERIC_CUSTOMER = 'CLIENTE GENERAL';
const EMPTY_QUOTE: QuoteForm = { name: '', phone: '', days: '7', note: '' };

const toCents = (v: string | null | undefined) => (v ? Math.round(Number(v) * 100) : 0);
const saleNumber = (n: number) => `VTA-${String(n).padStart(6, '0')}`;

type PriceOf = (p: CatalogItem, x: EffectivePresentation) => EffectivePresentation['prices'][string] | null;

/** Presentaciones que se pueden vender a este tipo de cliente */
function allowedPresentations(p: CatalogItem, priceOf: PriceOf, isWholesale: boolean) {
  return p.presentations.filter((x) => {
    if (!priceOf(p, x)) return false;
    if (isWholesale && p.wholesaleClosedOnly && p.minClosedUnits && (x.units ?? 0) < p.minClosedUnits) return false;
    return true;
  });
}

/** Caja. Con ?cotizacion=… cobra esa cotización */
export function NewSalePage() {
  const id = useSearchParams()[0].get('cotizacion');
  return <SaleScreen key={id ?? 'nueva'} mode="sale" sourceId={id} />;
}

/** La misma pantalla, pero guarda una cotización. Con ?copiar=… empieza con los productos de otra */
export function NewQuotePage() {
  const id = useSearchParams()[0].get('copiar');
  return <SaleScreen key={id ?? 'nueva'} mode="quote" sourceId={id} />;
}

function SaleScreen({ mode, sourceId }: { mode: 'sale' | 'quote'; sourceId: string | null }) {
  const quoting = mode === 'quote';
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const [, setUrl] = useSearchParams();
  const { data: currentCash } = useCurrentCash();
  // Cotizar no necesita caja
  const cash = quoting ? null : currentCash;
  const [openingCash, setOpeningCash] = useState(false);
  const [locationId, setLocationId] = useState('');
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [paid, setPaid] = useState('');
  const [onCredit, setOnCredit] = useState(false);
  const [creditNote, setCreditNote] = useState('');
  const [term, setTerm] = useState('');
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Sale | null>(null);
  const [quoteForm, setQuoteForm] = useState(EMPTY_QUOTE);
  const [savedQuote, setSavedQuote] = useState<Quote | null>(null);
  const [keepQuoted, setKeepQuoted] = useState(true);
  const loaded = useRef(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const debounced = useDebounce(term, 250);

  const { data: locations = [] } = useQuery({
    queryKey: ['sales', 'locations'],
    queryFn: async () => (await api.get<SellingLocation[]>('/sales/locations')).data,
  });
  useEffect(() => {
    // Con caja abierta se vende en la sede de esa caja
    if (cash) return setLocationId(cash.locationId);
    if (cash === null && !sourceId && !locationId && locations.length) {
      setLocationId(locations.find((l) => l.id === user.locationId)?.id ?? locations[0].id);
    }
  }, [cash, sourceId, locations, locationId, user.locationId]);

  // Cotización que se cobra o se copia, con los productos a precio de hoy
  const { data: cart, error: cartError } = useQuery({
    queryKey: ['quotes', 'cart', sourceId],
    queryFn: async () => (await api.get<QuoteCart>(`/quotes/${sourceId}/cart`)).data,
    enabled: !!sourceId,
    gcTime: 0,
  });
  const source = quoting ? undefined : cart?.quote;
  const blocked =
    source && !done
      ? source.state === 'CONVERTED'
        ? `${quoteNumber(source.number)} ya se convirtió en venta.`
        : source.state === 'CANCELLED'
          ? `${quoteNumber(source.number)} está anulada.`
          : cash && cash.locationId !== source.location.id
            ? `${quoteNumber(source.number)} es de ${source.location.name}: para cobrarla abre una caja en esa sede.`
            : null
      : null;
  useEffect(() => {
    if (!cart || loaded.current || blocked || cash === undefined) return;
    loaded.current = true;
    const { quote, products } = cart;
    const missing: string[] = [];
    const next: Line[] = [];
    for (const i of quote.items ?? []) {
      const product = products.find((p) => p.id === i.productId);
      if (product?.presentations.some((x) => x.id === i.presentationId))
        next.push({ key: i.id, product: { ...product, exactMatch: false }, presentationId: i.presentationId, quantity: i.quantity });
      else missing.push(`${i.productName} (${i.presentationName})`);
    }
    setLocationId(quote.location.id);
    setCustomer(cart.customer);
    setLines(next);
    if (quoting)
      setQuoteForm({
        ...EMPTY_QUOTE,
        name: quote.customerId || quote.customerName === GENERIC_CUSTOMER ? '' : quote.customerName,
        phone: quote.phone ?? '',
        note: quote.note ?? '',
      });
    const notes = [
      missing.length > 0 && `Ya no se venden y se quitaron: ${missing.join(', ')}.`,
      quote.customerId && !cart.customer && `El cliente ${quote.customerName} está desactivado.`,
    ].filter(Boolean);
    if (notes.length) setNotice(notes.join(' '));
  }, [cart, blocked, cash, quoting]);
  const location = locations.find((l) => l.id === locationId);

  const { data: defaultList } = useQuery({
    queryKey: ['sales', 'default-list'],
    queryFn: async () => (await api.get<{ id: string; name: string }>('/sales/default-list')).data,
  });

  // Tipo de cliente actual: el del cliente o el de CLIENTE GENERAL
  const listId = customer?.priceList.id ?? defaultList?.id ?? '';
  const listName = customer?.priceList.name ?? defaultList?.name ?? '';
  const isWholesale = customer?.priceList.isWholesale ?? false;

  // Precio Plus: cliente MAYOR en un estado Plus que incluye el producto, y la
  // presentación tiene precio Plus propio (ej. solo la caja cerrada)
  const { data: priceConfig } = usePriceConfig();
  const plusListId = priceConfig?.lists.find((l) => l.isSpecial && l.isActive)?.id ?? null;
  const plusGroups = isWholesale ? (customer?.plusGroups ?? []) : [];
  const plusAll = plusGroups.some((g) => g.group.isMain);
  const plusKey = plusAll ? 'ALL' : plusGroups.flatMap((g) => g.group.products.map((x) => x.productId)).sort().join(',');
  const priceOf = useCallback<PriceOf>(
    (p, x) => {
      if (plusListId && (plusKey === 'ALL' || plusKey.split(',').includes(p.id))) {
        const plus = x.prices[plusListId];
        if (plus && !plus.inherited) return plus;
      }
      return x.prices[listId] ?? null;
    },
    [listId, plusListId, plusKey],
  );
  const isPlusPrice = (p: CatalogItem, x: EffectivePresentation) =>
    !!plusListId && priceOf(p, x) === x.prices[plusListId];

  const { data: results, isFetching } = useQuery({
    queryKey: ['sales', 'catalog', locationId, debounced],
    queryFn: async () =>
      (await api.get<CatalogResponse>('/sales/catalog', { params: { locationId, search: debounced } })).data,
    enabled: !!locationId && debounced.trim().length > 0,
  });

  // Si cambia el cliente: se mantienen los productos y se recalculan los precios.
  // Si una presentación no aplica al nuevo cliente, se cambia a la primera válida.
  useEffect(() => {
    if (!listId) return;
    setLines((prev) => {
      let changed = false;
      const next = prev.map((l) => {
        const allowed = allowedPresentations(l.product, priceOf, isWholesale);
        if (allowed.some((a) => a.id === l.presentationId) || allowed.length === 0) return l;
        changed = true;
        return { ...l, presentationId: allowed[0].id };
      });
      if (changed) setNotice('Algunas presentaciones se cambiaron porque no aplican a este tipo de cliente.');
      return changed ? next : prev;
    });
  }, [listId, priceOf, isWholesale]);

  const addProduct = (p: CatalogItem) => {
    setError(null);
    setNotice(null);
    const allowed = allowedPresentations(p, priceOf, isWholesale);
    if (allowed.length === 0) {
      setError(`${p.code} ${p.name}: no tiene precio para ${listName} en esta zona`);
      return;
    }
    setLines((prev) => {
      const same = prev.find((l) => l.product.id === p.id && l.presentationId === allowed[0].id);
      if (same) return prev.map((l) => (l === same ? { ...l, quantity: l.quantity + 1 } : l));
      return [...prev, { key: crypto.randomUUID(), product: p, presentationId: allowed[0].id, quantity: 1 }];
    });
    setTerm('');
    setOpen(false);
    searchRef.current?.focus();
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const items = results?.items ?? [];
      const exact = items.find((i) => i.exactMatch);
      if (exact) addProduct(exact);
      else if (items.length === 1) addProduct(items[0]);
    }
    if (e.key === 'Escape') setOpen(false);
  };

  const onScan = async (code: string) => {
    if (!locationId) return;
    try {
      const { data } = await api.get<CatalogResponse>('/sales/catalog', { params: { locationId, search: code } });
      const exact = data.items.find((i) => i.exactMatch) ?? (data.items.length === 1 ? data.items[0] : null);
      if (exact) addProduct(exact);
      else setError(`No se encontró ningún producto con el código ${code}`);
    } catch (e) {
      setError(getErrorMessage(e));
    }
  };

  const update = (key: string, patch: Partial<Line>) =>
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  // Al cobrar una cotización: los precios que se ofrecieron, solo a ese cliente y si sigue vigente
  const sameCustomer = !source || (customer?.id ?? null) === source.customerId;
  const keeping = !!source && source.state === 'VALID' && sameCustomer && keepQuoted;

  const priced = useMemo(() => {
    const quoted = source
      ? quotedPrices(source, lines.map((l) => ({ productId: l.product.id, presentationId: l.presentationId, quantity: l.quantity })))
      : new Map<string, number>();
    // Piezas de cada producto en la venta (para el precio por cantidad)
    const units = new Map<string, number>();
    for (const l of lines) {
      const pres = l.product.presentations.find((x) => x.id === l.presentationId);
      units.set(l.product.id, (units.get(l.product.id) ?? 0) + (pres?.units ?? 0) * l.quantity);
    }
    return lines.map((l) => {
      const pres = l.product.presentations.find((x) => x.id === l.presentationId);
      const price = pres ? priceOf(l.product, pres) : null;
      // No se combina con el precio Plus
      const tier =
        pres && price && !isPlusPrice(l.product, pres)
          ? (pres.tiers?.[listId] ?? []).filter((t) => t.minUnits <= (units.get(l.product.id) ?? 0)).at(-1)
          : undefined;
      const todayCents = toCents(tier?.amount ?? price?.amount);
      const quotedCents = quoted.get(lineKey({ productId: l.product.id, presentationId: l.presentationId }));
      const unitCents = keeping && quotedCents !== undefined ? quotedCents : todayCents;
      return { ...l, pres, price, tier, todayCents, quotedCents, unitCents, subtotalCents: unitCents * l.quantity };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, priceOf, listId, source, keeping]);
  const totalCents = priced.reduce((s, l) => s + l.subtotalCents, 0);
  const priceChanges = priced.flatMap((l) =>
    l.price && l.quotedCents !== undefined && l.quotedCents !== l.todayCents
      ? [{ key: l.key, label: `${l.product.name} (${l.pres?.name})`, quoted: l.quotedCents, today: l.todayCents }]
      : [],
  );
  const sumBy = (cents: (l: (typeof priced)[number]) => number) => priced.reduce((s, l) => s + cents(l) * l.quantity, 0);
  const paidCents = toCents(paid || '0');
  // A crédito: lo que no paga ahora queda como deuda
  const { data: account } = useQuery({
    queryKey: ['receivables', 'account', customer?.id],
    queryFn: async () => (await api.get<CustomerAccount>(`/receivables/${customer!.id}`)).data,
    enabled: !!customer && !quoting,
  });
  const canCredit = !!customer && !!account?.customer.creditEnabled;
  const credit = onCredit && canCredit;
  const creditCents = credit ? Math.max(0, totalCents - paidCents) : 0;
  const creditBlock =
    credit && account
      ? Number(account.overdue) > 0
        ? `Tiene deudas vencidas por ${formatBs(account.overdue)}.`
        : creditCents > toCents(account.available)
          ? `Supera su límite: disponible ${formatBs(account.available)}.`
          : null
      : null;
  const pickCustomer = (c: Customer | null) => {
    setCustomer(c);
    setOnCredit(false);
    setCreditNote('');
    if (quoting) setQuoteForm((f) => ({ ...f, phone: c?.phone ?? '' }));
  };
  const changeCents = paidCents - (totalCents - creditCents);
  const invalidLine = priced.find((l) => !l.price);

  const mutation = useMutation({
    mutationFn: async () =>
      (
        await api.post<Sale>('/sales', {
          locationId,
          customerId: customer?.id ?? null,
          paid: paidCents / 100,
          ...(creditCents ? { credit: creditCents / 100, creditNote: (creditBlock && creditNote.trim()) || null } : {}),
          ...(source ? { quoteId: source.id, keepQuotedPrices: keeping } : {}),
          items: lines.map((l) => ({ productId: l.product.id, presentationId: l.presentationId, quantity: l.quantity })),
        })
      ).data,
    onSuccess: (sale) => {
      setDone(sale);
      setLines([]);
      setPaid('');
      pickCustomer(null);
      setError(null);
      setNotice(null);
      void queryClient.invalidateQueries({ queryKey: ['cash'] });
      void queryClient.invalidateQueries({ queryKey: ['receivables'] });
      if (source) void queryClient.invalidateQueries({ queryKey: ['quotes'] });
    },
    onError: (e) => {
      setError(getErrorMessage(e, 'No se pudo registrar la venta'));
      // Puede haberse cerrado la caja o cambiado la deuda en otra pestaña
      void queryClient.invalidateQueries({ queryKey: ['cash'] });
      void queryClient.invalidateQueries({ queryKey: ['receivables'] });
      if (source) void queryClient.invalidateQueries({ queryKey: ['quotes'] });
    },
  });

  const saveQuote = useMutation({
    mutationFn: async () =>
      (
        await api.post<Quote>('/quotes', {
          locationId,
          customerId: customer?.id ?? null,
          customerName: customer ? null : quoteForm.name.trim() || null,
          phone: quoteForm.phone || null,
          validDays: Number(quoteForm.days),
          note: quoteForm.note.trim() || null,
          items: lines.map((l) => ({ productId: l.product.id, presentationId: l.presentationId, quantity: l.quantity })),
        })
      ).data,
    onSuccess: (quote) => {
      setSavedQuote(quote);
      setLines([]);
      setCustomer(null);
      setQuoteForm(EMPTY_QUOTE);
      setNotice(null);
      void queryClient.invalidateQueries({ queryKey: ['quotes', 'list'] });
    },
    onError: (e) => setError(getErrorMessage(e, 'No se pudo guardar la cotización')),
  });

  /** Empezar otra desde cero */
  const startOver = () => {
    setDone(null);
    setSavedQuote(null);
    if (sourceId) setUrl({}, { replace: true });
    else setTimeout(() => searchRef.current?.focus(), 100);
  };

  const charge = () => {
    setError(null);
    if (blocked) return;
    if (lines.length === 0) return setError('Agrega al menos un producto');
    if (invalidLine) return setError(`${invalidLine.product.code}: sin precio para ${listName}`);
    if (quoting) {
      if (quoteForm.phone && quoteForm.phone.length < 7) return setError('El celular debe tener 7 u 8 dígitos');
      if (!(Number(quoteForm.days) >= 1 && Number(quoteForm.days) <= 90)) return setError('La vigencia va de 1 a 90 días');
      return saveQuote.mutate();
    }
    if (credit && creditCents === 0) return setError('El cliente paga todo ahora: elige Efectivo');
    if (creditBlock && user.role !== 'ADMIN') return setError(`${creditBlock} Solo el Administrador puede autorizar esta venta.`);
    if (creditBlock && !creditNote.trim()) return setError(`${creditBlock} Escribe una nota para autorizarla.`);
    if (!credit && paidCents < totalCents) return setError('El monto recibido no alcanza el total');
    if (cash === null) return setOpeningCash(true);
    mutation.mutate();
  };

  return (
    <>
      <PageHeader
        title={quoting ? 'Nueva cotización' : 'Nueva venta'}
        description={location ? `${location.name} · zona ${location.priceZone?.name ?? '—'}` : 'Cargando sede…'}
        actions={
          locations.length > 1 && !cash && !source && (
            <Select
              value={locationId}
              onValueChange={(v) => {
                if (lines.length && !window.confirm('Cambiar de sede cambia los precios. ¿Vaciar los productos?')) return;
                setLines([]);
                setLocationId(v);
              }}
            >
              <SelectTrigger className="w-52">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {locations.map((l) => (
                  <SelectItem key={l.id} value={l.id}>
                    {l.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )
        }
      />

      {locations.length === 0 && (
        <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Tu sede no puede vender (no tiene zona de precios). Pide al administrador que la configure.
        </p>
      )}

      {!quoting && cash === null && locations.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <p>No tienes una caja abierta. Ábrela para poder cobrar.</p>
          <Button size="sm" onClick={() => setOpeningCash(true)}>
            <LockOpen /> Abrir caja
          </Button>
        </div>
      )}
      <OpenCashDialog open={openingCash} onOpenChange={setOpeningCash} locationId={locationId} onOpened={() => setError(null)} />

      {(blocked || cartError) && (
        <div className="mb-4">
          <ErrorAlert message={blocked ?? getErrorMessage(cartError)} />
        </div>
      )}
      {source && !blocked && !done && lines.length > 0 && (
        <QuoteSourceCard
          quote={source}
          sameCustomer={sameCustomer}
          changes={priceChanges}
          keep={keepQuoted}
          onKeep={setKeepQuoted}
          totals={{ quoted: sumBy((l) => l.quotedCents ?? l.todayCents), today: sumBy((l) => l.todayCents) }}
        />
      )}

      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          {/* Cliente */}
          <Card className="gap-2 p-4">
            <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">Cliente</p>
            <CustomerPicker customer={customer} onChange={pickCustomer} defaultListName={defaultList?.name ?? 'MENOR 1'} />
            {!customer && quoting && (
              <Input
                value={quoteForm.name}
                onChange={(e) => setQuoteForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="O escribe solo el nombre (opcional)"
                aria-label="Nombre del cliente sin registrar"
                maxLength={120}
                className="uppercase placeholder:normal-case"
              />
            )}
            {!customer && (
              <p className="text-xs text-muted-foreground">
                Sin cliente registrado: {quoting ? 'se cotiza' : 'se vende'} a <b>{GENERIC_CUSTOMER}</b> con precio <b>{defaultList?.name}</b>.
              </p>
            )}
          </Card>

          {/* Buscador / escáner */}
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
              <Input
                ref={searchRef}
                value={term}
                autoFocus
                disabled={!locationId}
                onChange={(e) => {
                  setTerm(e.target.value);
                  setOpen(true);
                }}
                onFocus={() => setOpen(true)}
                onBlur={() => setTimeout(() => setOpen(false), 150)}
                onKeyDown={onKey}
                placeholder="Buscar o escanear producto (nombre, código, código de barras)…"
                className="h-12 pr-10 pl-10 text-base"
              />
              {isFetching ? (
                <Loader2 className="absolute top-1/2 right-3 size-5 -translate-y-1/2 animate-spin text-muted-foreground" />
              ) : (
                <ScanBarcode className="absolute top-1/2 right-3 size-5 -translate-y-1/2 text-muted-foreground" />
              )}
              {open && debounced.trim() && results && (
                <div className="absolute z-50 mt-1 max-h-80 w-full overflow-y-auto rounded-lg border bg-popover shadow-lg">
                  {results.items.length === 0 ? (
                    <p className="p-4 text-center text-sm text-muted-foreground">Sin resultados</p>
                  ) : (
                    results.items.map((p) => {
                      const allowed = allowedPresentations(p, priceOf, isWholesale);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => addProduct(p)}
                          className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-muted"
                        >
                          <ProductThumb url={p.imageUrl} />
                          <span className="hidden w-24 shrink-0 truncate font-mono sm:block text-xs text-muted-foreground">{p.code}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">{p.name}</span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {allowed.length
                                ? allowed.map((a) => `${a.name} ${priceOf(p, a)?.amount}${isPlusPrice(p, a) ? ' ★PLUS' : ''}`).join(' · ')
                                : `Sin precio para ${listName}`}
                            </span>
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>
            <CameraScanButton onDetected={(c) => void onScan(c)} className="h-12 w-12" />
          </div>

          <ErrorAlert message={error} />
          {notice && (
            <p className="flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
              <AlertTriangle className="size-4" /> {notice}
            </p>
          )}

          {/* Carrito */}
          <Card className="gap-0 overflow-hidden py-0">
            {priced.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-14 text-center text-muted-foreground">
                <ShoppingCart className="size-10" />
                <p className="text-sm">Busca o escanea productos para empezar la {quoting ? 'cotización' : 'venta'}.</p>
              </div>
            ) : (
              <ul className="divide-y">
                {priced.map((l) => {
                  const options = l.product.presentations;
                  return (
                    <li key={l.key} className="space-y-2.5 p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-3">
                          <ProductThumb url={l.product.imageUrl} />
                          <div className="min-w-0">
                            <p className="font-mono text-xs text-muted-foreground">{l.product.code}</p>
                            <p className="font-medium">{l.product.name}</p>
                          </div>
                        </div>
                        <Button variant="ghost" size="icon-sm" onClick={() => setLines((p) => p.filter((x) => x.key !== l.key))} aria-label="Quitar">
                          <Trash2 className="text-destructive" />
                        </Button>
                      </div>
                        {/* Presentación: botones visibles; la elegida en celeste */}
                        <div className="flex flex-wrap gap-1.5">
                          {options.map((o) => {
                            const ok = allowedPresentations(l.product, priceOf, isWholesale).some((a) => a.id === o.id);
                            const active = o.id === l.presentationId;
                            return (
                              <button
                                key={o.id}
                                type="button"
                                disabled={!ok}
                                onClick={() => update(l.key, { presentationId: o.id })}
                                title={ok ? undefined : isWholesale && l.product.wholesaleClosedOnly ? 'Al mayor solo cerrados' : `Sin precio para ${listName}`}
                                className={cn(
                                  'rounded-md border px-2.5 py-1 text-xs font-medium transition',
                                  active
                                    ? 'border-sky-500 bg-sky-500 text-white'
                                    : ok
                                      ? 'hover:bg-sky-50'
                                      : 'cursor-not-allowed text-muted-foreground/50 line-through',
                                )}
                              >
                                {o.name}
                                {o.units && o.units > 1 ? ` (${o.units})` : ''}
                                {ok && (
                                  <span className={cn('ml-1', active ? 'text-sky-50' : 'text-muted-foreground')}>
                                    {priceOf(l.product, o)?.amount}
                                    {isPlusPrice(l.product, o) && ' ★'}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-1">
                          <Button size="icon-sm" variant="outline" onClick={() => update(l.key, { quantity: Math.max(1, l.quantity - 1) })} aria-label="Menos">
                            <Minus />
                          </Button>
                          <Input
                            inputMode="numeric"
                            value={String(l.quantity)}
                            onChange={(e) => update(l.key, { quantity: Math.max(1, Number(e.target.value.replace(/\D/g, '')) || 1) })}
                            className="h-8 w-14 text-center font-semibold tabular-nums"
                            aria-label="Cantidad"
                          />
                          <Button size="icon-sm" variant="outline" onClick={() => update(l.key, { quantity: l.quantity + 1 })} aria-label="Más">
                            <Plus />
                          </Button>
                        </div>
                        <div className="text-right">
                          <p className="text-xs text-muted-foreground">{l.price ? `${l.quantity} × ${(l.unitCents / 100).toFixed(2)}` : 'sin precio'}
                            {l.tier && l.unitCents === l.todayCents && (
                              <span className="ml-1 text-emerald-700" title={`Antes ${l.price?.amount}`}>
                                · por cantidad (desde {l.tier.minUnits} pzas)
                              </span>
                            )}
                          </p>
                          {keeping && l.quotedCents !== undefined && l.quotedCents !== l.todayCents && (
                            <p className="text-xs text-sky-700">precio cotizado</p>
                          )}
                          {keeping && l.quotedCents === undefined && source?.items?.some((i) => i.productId === l.product.id) && (
                            <p className="text-xs text-amber-700">distinto a lo cotizado: precio de hoy</p>
                          )}
                          <p className="text-lg font-semibold tabular-nums">{(l.subtotalCents / 100).toFixed(2)}</p>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>

        {/* Cobro */}
        <div className="xl:sticky xl:top-20 xl:self-start">
          <Card className="gap-4 p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Precio</span>
              <Tag
                className={cn(
                  isWholesale
                      ? 'border-violet-200 bg-violet-50 text-violet-700'
                      : 'border-sky-200 bg-sky-50 text-sky-700',
                )}
              >
                {listName}
                {plusGroups.length > 0 && ' · ★ PLUS'}
              </Tag>
            </div>
            <div className="flex items-end justify-between border-b pb-4">
              <span className="text-sm text-muted-foreground">{lines.length} producto(s)</span>
              <div className="text-right">
                <p className="text-xs text-muted-foreground">TOTAL</p>
                <p className="text-3xl font-bold tabular-nums">{formatBs(totalCents / 100)}</p>
              </div>
            </div>
            {quoting ? (
              <QuoteFields
                form={quoteForm}
                onChange={(patch) => setQuoteForm((f) => ({ ...f, ...patch }))}
                totalCents={totalCents}
                saving={saveQuote.isPending}
                disabled={lines.length === 0}
                onSave={charge}
              />
            ) : (
              <>
                {canCredit && (
                  <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Forma de pago">
                    {[false, true].map((v) => (
                      <Button
                        key={String(v)}
                        variant={credit === v ? 'default' : 'outline'}
                        aria-pressed={credit === v}
                        onClick={() => {
                          setOnCredit(v);
                          setPaid('');
                          setError(null);
                        }}
                      >
                        {v ? <HandCoins /> : <Wallet />} {v ? 'A crédito' : 'Efectivo'}
                      </Button>
                    ))}
                  </div>
                )}
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <Wallet className="size-4" /> {credit ? 'Paga ahora en efectivo (opcional)' : 'Recibido en efectivo'}
                  </label>
                  <Input
                    inputMode="decimal"
                    value={paid}
                    onChange={(e) => setPaid(e.target.value.replace(',', '.').replace(/[^\d.]/g, ''))}
                    placeholder="0.00"
                    className="h-12 text-right text-xl font-semibold tabular-nums"
                  />
                  <div className={cn('grid grid-cols-4 gap-1.5', credit && 'hidden')}>
                    <Button size="sm" variant="outline" onClick={() => setPaid((totalCents / 100).toFixed(2))}>
                      Exacto
                    </Button>
                    {[50, 100, 200].map((v) => (
                      <Button key={v} size="sm" variant="outline" onClick={() => setPaid(String(v))}>
                        {v}
                      </Button>
                    ))}
                  </div>
                </div>
                {credit && account && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between rounded-lg bg-violet-50 px-3 py-2.5 text-violet-800">
                      <span className="text-sm font-medium">Queda a crédito</span>
                      <span className="text-xl font-bold tabular-nums">{formatBs(creditCents / 100)}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Debe {formatBs(account.balance)} · disponible {formatBs(account.available)} de {formatBs(account.customer.creditLimit)} · plazo{' '}
                      {account.customer.creditDays} días
                    </p>
                    {creditBlock && (
                      <div className="space-y-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                        <p>
                          {creditBlock} {user.role !== 'ADMIN' && 'Solo el Administrador puede autorizar esta venta.'}
                        </p>
                        {user.role === 'ADMIN' && (
                          <Input
                            value={creditNote}
                            onChange={(e) => setCreditNote(e.target.value)}
                            placeholder="Nota para autorizarla"
                            aria-label="Nota para autorizar el crédito"
                            maxLength={250}
                            className="bg-white text-foreground uppercase"
                          />
                        )}
                      </div>
                    )}
                  </div>
                )}
                <div
                  className={cn(
                    credit && changeCents <= 0 && 'hidden',
                    'flex items-center justify-between rounded-lg px-3 py-2.5',
                    paid && changeCents < 0 ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-800',
                  )}
                >
                  <span className="text-sm font-medium">{paid && changeCents < 0 ? 'Falta' : 'Cambio'}</span>
                  <span className="text-xl font-bold tabular-nums">{formatBs(Math.abs(paid ? changeCents : 0) / 100)}</span>
                </div>
                <Button size="lg" className="h-12 text-base" onClick={charge} disabled={mutation.isPending || lines.length === 0 || !!blocked}>
                  {mutation.isPending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}
                  {credit ? 'Vender a crédito' : 'Cobrar'} {totalCents > 0 && formatBs(totalCents / 100)}
                </Button>
                <p className="text-center text-[11px] text-muted-foreground">Los precios no se pueden modificar</p>
              </>
            )}
          </Card>
        </div>
      </div>

      {/* Venta registrada */}
      <QuoteSavedDialog quote={savedQuote} onClose={startOver} />
      <Dialog open={!!done} onOpenChange={(o) => !o && startOver()}>
        <DialogContent showCloseButton={false} className="max-w-sm text-center sm:max-w-sm">
          <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-success/15">
            <CheckCircle2 className="size-9 text-success" />
          </div>
          <DialogTitle className="text-center text-xl">Venta registrada</DialogTitle>
          {done && (
            <DialogDescription asChild>
              <div className="space-y-1 text-center">
                <p className="font-mono text-base font-semibold text-foreground">{saleNumber(done.number)}</p>
                <p>
                  {done.customerName} · {done.priceListName}
                </p>
                <p className="pt-2 text-foreground">
                  Total <b>{formatBs(done.total)}</b> · Recibido {formatBs(done.paid)}
                </p>
                {Number(done.creditAmount) > 0 ? (
                  <p className="text-xl font-bold text-violet-700">
                    A crédito {formatBs(done.creditAmount)}
                    <span className="block text-sm font-normal text-muted-foreground">Vence {formatDay(done.dueDate)}</span>
                  </p>
                ) : (
                  <p className="text-2xl font-bold text-emerald-700">Cambio {formatBs(done.change)}</p>
                )}
              </div>
            </DialogDescription>
          )}
          <div className="mt-2 grid gap-2">
            <Button
              variant="outline"
              onClick={() => done && void downloadFromApi(`/sales/${done.id}/pdf`, `nota-${saleNumber(done.number)}.pdf`)}
            >
              <FileDown /> Descargar nota (PDF)
            </Button>
            <Button
              size="lg"
              autoFocus
              onClick={startOver}
            >
              Nueva venta
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
