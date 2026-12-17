import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, PackagePlus, Pencil, Plus, Search, Star, X } from 'lucide-react';
import { useState } from 'react';
import { EmptyState, ErrorAlert, PageHeader, Tag } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useDebounce } from '@/hooks/use-debounce';
import { usePriceConfig } from '@/hooks/use-price-config';
import { api, getErrorMessage } from '@/lib/api';
import { formatBs } from '@/lib/pricing';
import type { Customer, Paginated, PlusList, PriceList, Product } from '@/types';
import { ListDialog } from './price-config-page';
import { PriceEditorSheet } from './price-editor-sheet';

/** Buscador corto (clientes o productos) que muestra resultados debajo */
function SearchAdd<T extends { id: string }>({
  placeholder,
  queryKey,
  fetcher,
  render,
  onPick,
  exclude,
}: {
  placeholder: string;
  queryKey: string;
  fetcher: (term: string) => Promise<T[]>;
  render: (item: T) => React.ReactNode;
  onPick: (item: T) => void;
  exclude?: Set<string>;
}) {
  const [term, setTerm] = useState('');
  const debounced = useDebounce(term, 250);
  const { data, isFetching } = useQuery({
    queryKey: ['plus-search', queryKey, debounced],
    queryFn: () => fetcher(debounced),
    enabled: debounced.trim().length > 0,
  });
  const items = (data ?? []).filter((x) => !exclude?.has(x.id));
  return (
    <div className="relative">
      <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
      <Input value={term} onChange={(e) => setTerm(e.target.value)} placeholder={placeholder} className="pl-8 uppercase" />
      {debounced.trim() && (
        <div className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border bg-popover shadow-lg">
          {isFetching && !data ? (
            <p className="p-3 text-sm text-muted-foreground">Buscando…</p>
          ) : items.length === 0 ? (
            <p className="p-3 text-sm text-muted-foreground">Sin resultados</p>
          ) : (
            items.map((x) => (
              <button
                key={x.id}
                type="button"
                className="block w-full px-3 py-2 text-left text-sm hover:bg-muted"
                onClick={() => {
                  onPick(x);
                  setTerm('');
                }}
              >
                {render(x)}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function PlusCard({
  plus,
  lists,
  onEdit,
  onEditProduct,
}: {
  plus: PlusList;
  lists: PriceList[];
  onEdit: () => void;
  onEditProduct: (productId: string) => void;
}) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const fallback = lists.find((l) => l.id === plus.fallbackListId);

  const assign = useMutation({
    mutationFn: async ({ customerId, listId }: { customerId: string; listId: string }) =>
      (await api.patch(`/customers/${customerId}`, { priceListId: listId })).data,
    onSuccess: async () => {
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ['prices', 'plus'] });
      await queryClient.invalidateQueries({ queryKey: ['customers'] });
    },
    onError: (e) => setError(getErrorMessage(e)),
  });

  // Agrupar precios por producto
  const products = new Map<string, { code: string; name: string; rows: PlusList['prices'] }>();
  for (const r of plus.prices) {
    const g = products.get(r.productId) ?? { code: r.productCode, name: r.productName, rows: [] };
    g.rows.push(r);
    products.set(r.productId, g);
  }
  const memberIds = new Set(plus.customers.map((c) => c.id));

  return (
    <Card className="gap-0 py-0">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-xl border-b bg-amber-50/60 px-4 py-3">
        <div>
          <p className="flex items-center gap-2 text-lg font-semibold">
            <Star className="size-4 fill-amber-400 text-amber-500" /> {plus.name}
            {!plus.isActive && <Tag className="border-red-200 bg-red-50 text-red-700">inactivo</Tag>}
          </p>
          <p className="text-xs text-muted-foreground">
            Lo que no tenga precio Plus se cobra como <b>{fallback?.name ?? 'NINGUNO (no se vende)'}</b>
            {plus.isWholesale && ' · aplica la regla de paquete cerrado del mayor'}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={onEdit}>
          <Pencil /> Editar
        </Button>
      </div>
      <ErrorAlert message={error} />
      <div className="grid gap-0 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] md:divide-x">
        {/* Clientes */}
        <section className="grid content-start gap-3 p-4">
          <h3 className="text-sm font-semibold">Clientes ({plus.customers.length})</h3>
          <SearchAdd<Customer>
            placeholder="Agregar cliente (nombre, CI, celular)…"
            queryKey="customers"
            exclude={memberIds}
            fetcher={async (term) =>
              (await api.get<Paginated<Customer>>('/customers', { params: { search: term, status: 'active', pageSize: 8 } })).data.data
            }
            render={(c) => (
              <span className="flex items-center justify-between gap-2">
                <span>
                  <b>{c.name}</b>
                  <span className="block text-xs text-muted-foreground">{c.documentNumber ?? 'Sin CI/NIT'}</span>
                </span>
                <Tag className="border-sky-200 bg-sky-50 text-sky-700">{c.priceList.name}</Tag>
              </span>
            )}
            onPick={(c) => {
              if (
                c.priceList.isSpecial &&
                !window.confirm(`${c.name} ya tiene ${c.priceList.name}. ¿Cambiarlo a ${plus.name}?`)
              )
                return;
              assign.mutate({ customerId: c.id, listId: plus.id });
            }}
          />
          {plus.customers.length === 0 ? (
            <p className="text-sm text-muted-foreground">Ningún cliente tiene este precio todavía.</p>
          ) : (
            <ul className="divide-y rounded-lg border text-sm">
              {plus.customers.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2 px-3 py-2">
                  <span>
                    <b>{c.name}</b>
                    <span className="block text-xs text-muted-foreground">
                      {c.documentNumber ?? 'Sin CI/NIT'}
                      {c.phone ? ` · ${c.phone}` : ''}
                    </span>
                  </span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Quitar"
                    title={fallback ? `Quitar (vuelve a ${fallback.name})` : 'Quitar'}
                    disabled={!fallback || assign.isPending}
                    onClick={() =>
                      fallback &&
                      window.confirm(`¿Quitar el precio Plus a ${c.name}? Vuelve a ${fallback.name}.`) &&
                      assign.mutate({ customerId: c.id, listId: fallback.id })
                    }
                  >
                    {assign.isPending ? <Loader2 className="animate-spin" /> : <X />}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Productos */}
        <section className="grid content-start gap-3 p-4">
          <h3 className="text-sm font-semibold">Productos con precio Plus ({products.size})</h3>
          <SearchAdd<Product>
            placeholder="Agregar producto (código o nombre)…"
            queryKey="products"
            exclude={new Set(products.keys())}
            fetcher={async (term) =>
              (await api.get<Paginated<Product>>('/products', { params: { search: term, status: 'active', pageSize: 8 } })).data.data
            }
            render={(p) => (
              <span>
                <span className="font-mono text-xs text-muted-foreground">{p.code}</span> <b>{p.name}</b>
              </span>
            )}
            onPick={(p) => onEditProduct(p.id)}
          />
          {products.size === 0 ? (
            <p className="text-sm text-muted-foreground">
              Sin productos. Agrega uno y llena la columna <b>{plus.name}</b> (por ejemplo solo la CAJA).
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="py-1.5 font-medium">Producto</th>
                  <th className="py-1.5 font-medium">Presentación</th>
                  <th className="py-1.5 font-medium">Zona</th>
                  <th className="py-1.5 text-right font-medium">Precio</th>
                  <th className="w-8" />
                </tr>
              </thead>
              <tbody className="divide-y">
                {[...products.entries()].map(([id, g]) =>
                  g.rows.map((r, i) => (
                    <tr key={`${id}-${i}`}>
                      <td className="py-1.5 pr-2">
                        {i === 0 && (
                          <>
                            <b>{g.name}</b>
                            <span className="block font-mono text-xs text-muted-foreground">{g.code}</span>
                          </>
                        )}
                      </td>
                      <td className="py-1.5">{r.presentation}</td>
                      <td className="py-1.5">{r.zone}</td>
                      <td className="py-1.5 text-right font-semibold tabular-nums">
                        {r.mode === 'FIXED' ? formatBs(r.amount) : 'calculado'}
                      </td>
                      <td className="py-1.5 text-right">
                        {i === 0 && (
                          <Button variant="ghost" size="icon-sm" aria-label="Editar precios" onClick={() => onEditProduct(id)}>
                            <Pencil />
                          </Button>
                        )}
                      </td>
                    </tr>
                  )),
                )}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </Card>
  );
}

export function PlusPricesPage() {
  const { data: config } = usePriceConfig();
  const { data, isLoading } = useQuery({
    queryKey: ['prices', 'plus'],
    queryFn: async () => (await api.get<PlusList[]>('/prices/plus')).data,
  });
  const [dialog, setDialog] = useState<{ open: boolean; list: PriceList | null }>({ open: false, list: null });
  const [editing, setEditing] = useState<{ productId: string; listId: string } | null>(null);
  const lists = config?.lists ?? [];

  return (
    <>
      <PageHeader
        title="Precios Plus"
        description="Precios especiales solo para ciertos clientes. Lo que no tenga precio Plus se cobra con su tipo de cliente normal (ej. MAYOR 1)."
        actions={
          <Button onClick={() => setDialog({ open: true, list: null })}>
            <Plus /> Nuevo precio Plus
          </Button>
        }
      />
      <p className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
        <PackagePlus className="mt-0.5 size-4 shrink-0" />
        <span>
          Usa un <b>PLUS</b> general para un grupo de clientes, o uno por cliente (ej. <b>PLUS TEFLÓN JUAN</b>) con el precio de un solo
          producto. Pon el precio Plus solo en la <b>CAJA</b> si debe llevar caja cerrada. Solo el Administrador asigna estos precios.
        </span>
      </p>
      {isLoading || !data ? (
        <Skeleton className="h-64" />
      ) : data.length === 0 ? (
        <EmptyState title="Sin precios Plus" description="Crea uno con “Nuevo precio Plus”." />
      ) : (
        <div className="grid gap-4">
          {data.map((p) => (
            <PlusCard
              key={p.id}
              plus={p}
              lists={lists}
              onEdit={() => setDialog({ open: true, list: lists.find((l) => l.id === p.id) ?? p })}
              onEditProduct={(productId) => setEditing({ productId, listId: p.id })}
            />
          ))}
        </div>
      )}
      <ListDialog
        list={dialog.list}
        lists={lists}
        open={dialog.open}
        special
        onClose={() => setDialog({ open: false, list: null })}
      />
      <PriceEditorSheet
        productId={editing?.productId ?? null}
        focusListId={editing?.listId}
        onClose={() => setEditing(null)}
      />
    </>
  );
}
