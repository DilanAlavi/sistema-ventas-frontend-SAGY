import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Loader2, Pencil, Plus, Search, Star, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { EmptyState, ErrorAlert, PageHeader, Tag } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useDebounce } from '@/hooks/use-debounce';
import { api, getErrorMessage } from '@/lib/api';
import { formatBs } from '@/lib/pricing';
import { cn } from '@/lib/utils';
import type { Customer, Paginated, PlusGroup, PlusOverview } from '@/types';
import { PriceEditorSheet } from './price-editor-sheet';

const KEY = ['prices', 'plus'];

/** Buscador corto que muestra resultados debajo */
function SearchAdd<T extends { id: string }>({
  placeholder,
  term,
  setTerm,
  data,
  loading = false,
  render,
  onPick,
}: {
  placeholder: string;
  term: string;
  setTerm: (v: string) => void;
  data: T[];
  loading?: boolean;
  render: (item: T) => React.ReactNode;
  onPick: (item: T) => void;
}) {
  return (
    <div className="relative">
      <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
      <Input value={term} onChange={(e) => setTerm(e.target.value)} placeholder={placeholder} className="pl-8 uppercase" />
      {term.trim() && (
        <div className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border bg-popover shadow-lg">
          {loading ? (
            <p className="p-3 text-sm text-muted-foreground">Buscando…</p>
          ) : data.length === 0 ? (
            <p className="p-3 text-sm text-muted-foreground">Sin resultados</p>
          ) : (
            data.map((x) => (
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

function PeopleSection({ group, onAdd, onRemove, busy }: { group: PlusGroup; onAdd: (id: string) => void; onRemove: (id: string, name: string) => void; busy: boolean }) {
  const [term, setTerm] = useState('');
  const debounced = useDebounce(term, 250);
  // Solo clientes MAYOR que aún no están aquí
  const { data, isFetching } = useQuery({
    queryKey: ['customers', 'plus-picker', debounced],
    queryFn: async () =>
      (
        await api.get<Paginated<Customer>>('/customers', {
          params: { search: debounced, status: 'active', wholesale: true, pageSize: 10 },
        })
      ).data.data,
    enabled: debounced.trim().length > 0,
  });
  const members = new Set(group.customers.map((c) => c.id));
  return (
    <section className="grid content-start gap-3 p-4">
      <h3 className="text-sm font-semibold">Personas ({group.customers.length})</h3>
      <SearchAdd<Customer>
        placeholder="Agregar cliente mayorista…"
        term={term}
        setTerm={setTerm}
        data={(data ?? []).filter((c) => !members.has(c.id))}
        loading={isFetching && !data}
        render={(c) => (
          <span className="flex items-center justify-between gap-2">
            <span>
              <b>{c.name}</b>
              <span className="block text-xs text-muted-foreground">{c.documentNumber ?? 'Sin CI/NIT'}</span>
            </span>
            <Tag className="border-violet-200 bg-violet-50 text-violet-700">{c.priceList.name}</Tag>
          </span>
        )}
        onPick={(c) => onAdd(c.id)}
      />
      {group.customers.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nadie todavía.</p>
      ) : (
        <ul className="divide-y rounded-lg border text-sm">
          {group.customers.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2 px-3 py-2">
              <span>
                <b>{c.name}</b>
                <span className="block text-xs text-muted-foreground">
                  {c.priceList.name}
                  {c.documentNumber ? ` · ${c.documentNumber}` : ''}
                  {c.phone ? ` · ${c.phone}` : ''}
                </span>
              </span>
              <Button variant="ghost" size="icon-sm" aria-label="Quitar" disabled={busy} onClick={() => onRemove(c.id, c.name)}>
                <X />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Solo busca entre los productos que tienen precio Plus */
function ProductSearch({
  options,
  priceText,
  onPick,
}: {
  options: PlusOverview['products'];
  priceText: (id: string) => string | undefined;
  onPick: (productId: string) => void;
}) {
  const [term, setTerm] = useState('');
  const t = term.trim().toUpperCase();
  return (
    <SearchAdd
      placeholder="Agregar producto con precio Plus…"
      term={term}
      setTerm={setTerm}
      data={options.filter((p) => p.name.includes(t) || p.code.includes(t))}
      render={(p) => (
        <span>
          <b>{p.name}</b> <span className="font-mono text-xs text-muted-foreground">{p.code}</span>
          <span className="block text-xs text-muted-foreground">{priceText(p.id)}</span>
        </span>
      )}
      onPick={(p) => onPick(p.id)}
    />
  );
}

export function PlusPricesPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: KEY,
    queryFn: async () => (await api.get<PlusOverview>('/prices/plus')).data,
  });
  const [error, setError] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: async (fn: () => Promise<unknown>) => fn(),
    onSuccess: async () => {
      setError(null);
      await queryClient.invalidateQueries({ queryKey: KEY });
      await queryClient.invalidateQueries({ queryKey: ['customers'] });
    },
    onError: (e) => setError(getErrorMessage(e)),
  });
  const run = (fn: () => Promise<unknown>) => mutation.mutate(fn);

  const main = data?.groups.find((g) => g.isMain);
  const states = data?.groups.filter((g) => !g.isMain) ?? [];
  const plusProducts = data?.products ?? [];
  const priceText = (productId: string) =>
    plusProducts
      .find((p) => p.id === productId)
      ?.prices.map((x) => `${x.presentation} ${x.derived ? 'calculado' : formatBs(x.amount)}`)
      .join(' · ');

  const addPerson = (g: PlusGroup) => (customerId: string) =>
    run(() => api.post(`/prices/plus/groups/${g.id}/customers`, { customerId }));
  const removePerson = (g: PlusGroup) => (customerId: string, name: string) =>
    window.confirm(`¿Quitar a ${name} de ${g.name}?`) &&
    run(() => api.delete(`/prices/plus/groups/${g.id}/customers/${customerId}`));

  return (
    <>
      <PageHeader
        title="Precios Plus"
        description="El precio Plus de cada producto se pone en su matriz (columna PLUS) y es igual en todas las sucursales. Aquí decides quién lo recibe. Solo clientes MAYOR."
      />
      <ErrorAlert message={error} />
      {isLoading || !data || !main ? (
        <Skeleton className="h-64" />
      ) : (
        <div className="grid gap-4">
          {/* PLUS principal */}
          <Card className="gap-0 py-0">
            <div className="rounded-t-xl border-b bg-amber-50/70 px-4 py-3">
              <p className="flex items-center gap-2 text-lg font-semibold">
                <Star className="size-4 fill-amber-400 text-amber-500" /> {main.name}
              </p>
              <p className="text-xs text-muted-foreground">
                Todos los productos con precio Plus. Las personas de aquí reciben el precio Plus en <b>todos</b> ellos.
              </p>
            </div>
            <div className="grid md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] md:divide-x">
              <section className="grid content-start gap-3 p-4">
                <h3 className="text-sm font-semibold">Productos con precio Plus ({plusProducts.length})</h3>
                {plusProducts.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Ninguno. Abre un producto en <b>Lista de precios</b> y llena su columna <b>PLUS</b>.
                  </p>
                ) : (
                  <ul className="divide-y rounded-lg border text-sm">
                    {plusProducts.map((p) => (
                      <li key={p.id} className="flex items-center justify-between gap-2 px-3 py-2">
                        <span>
                          <b>{p.name}</b> <span className="font-mono text-xs text-muted-foreground">{p.code}</span>
                          <span className="block text-xs text-muted-foreground">{priceText(p.id)}</span>
                        </span>
                        <span className="flex shrink-0 gap-1">
                          <Button variant="ghost" size="icon-sm" aria-label="Editar precio" onClick={() => setEditing(p.id)}>
                            <Pencil />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Quitar del Plus"
                            title="Quitar del Plus (borra su precio Plus)"
                            disabled={mutation.isPending}
                            onClick={() =>
                              window.confirm(
                                `¿Quitar ${p.name} del Plus?\nSe borra su precio Plus y sale de todos los estados.`,
                              ) && run(() => api.delete(`/prices/plus/products/${p.id}`))
                            }
                          >
                            <Trash2 className="text-red-600" />
                          </Button>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <PeopleSection group={main} onAdd={addPerson(main)} onRemove={removePerson(main)} busy={mutation.isPending} />
            </div>
          </Card>

          {/* Estados */}
          <div className="flex flex-wrap items-end justify-between gap-3 pt-2">
            <div>
              <h2 className="text-lg font-semibold">Estados</h2>
              <p className="text-sm text-muted-foreground">
                Grupos con algunos productos Plus y sus personas. Un producto o una persona puede estar en varios estados.
              </p>
            </div>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!newName.trim()) return;
                run(async () => {
                  const { data: g } = await api.post<{ id: string }>('/prices/plus/groups', { name: newName.trim().toUpperCase() });
                  setNewName('');
                  setOpenId(g.id);
                });
              }}
            >
              <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Ej: PLUS CINTAS" className="w-56 uppercase" maxLength={60} />
              <Button type="submit" disabled={mutation.isPending || !newName.trim()}>
                {mutation.isPending ? <Loader2 className="animate-spin" /> : <Plus />} Crear estado
              </Button>
            </form>
          </div>

          {states.length === 0 ? (
            <EmptyState title="Sin estados" description="Crea uno, por ejemplo PLUS TEFLÓN, y agrega sus productos y personas." />
          ) : (
            states.map((g) => {
              const open = openId === g.id;
              const inGroup = new Set(g.products.map((p) => p.id));
              return (
                <Card key={g.id} className="gap-0 py-0">
                  <div className={cn('flex flex-wrap items-center justify-between gap-2 px-4 py-3', open && 'border-b')}>
                    <button type="button" className="flex flex-1 items-center gap-2 text-left" onClick={() => setOpenId(open ? null : g.id)}>
                      <ChevronDown className={cn('size-4 transition', !open && '-rotate-90')} />
                      <span className="font-semibold">{g.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {g.products.length} producto(s) · {g.customers.length} persona(s)
                      </span>
                    </button>
                    <span className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Renombrar"
                        onClick={() => {
                          const name = window.prompt('Nuevo nombre del estado', g.name)?.trim().toUpperCase();
                          if (name && name !== g.name) run(() => api.patch(`/prices/plus/groups/${g.id}`, { name }));
                        }}
                      >
                        <Pencil />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Eliminar estado"
                        onClick={() =>
                          window.confirm(`¿Eliminar el estado ${g.name}? Sus personas dejan de recibir esos precios Plus.`) &&
                          run(() => api.delete(`/prices/plus/groups/${g.id}`))
                        }
                      >
                        <Trash2 className="text-red-600" />
                      </Button>
                    </span>
                  </div>
                  {open && (
                    <div className="grid md:grid-cols-2 md:divide-x">
                      <section className="grid content-start gap-3 p-4">
                        <h3 className="text-sm font-semibold">Productos ({g.products.length})</h3>
                        <ProductSearch
                          options={plusProducts.filter((p) => !inGroup.has(p.id))}
                          priceText={priceText}
                          onPick={(productId) => run(() => api.post(`/prices/plus/groups/${g.id}/products`, { productId }))}
                        />
                        {g.products.length === 0 ? (
                          <p className="text-sm text-muted-foreground">Sin productos.</p>
                        ) : (
                          <ul className="divide-y rounded-lg border text-sm">
                            {g.products.map((p) => (
                              <li key={p.id} className="flex items-center justify-between gap-2 px-3 py-2">
                                <span>
                                  <b>{p.name}</b> <span className="font-mono text-xs text-muted-foreground">{p.code}</span>
                                  <span className="block text-xs text-muted-foreground">{priceText(p.id)}</span>
                                </span>
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label="Quitar"
                                  disabled={mutation.isPending}
                                  onClick={() => run(() => api.delete(`/prices/plus/groups/${g.id}/products/${p.id}`))}
                                >
                                  <X />
                                </Button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </section>
                      <PeopleSection group={g} onAdd={addPerson(g)} onRemove={removePerson(g)} busy={mutation.isPending} />
                    </div>
                  )}
                </Card>
              );
            })
          )}
        </div>
      )}
      <PriceEditorSheet productId={editing} onClose={() => setEditing(null)} />
    </>
  );
}
