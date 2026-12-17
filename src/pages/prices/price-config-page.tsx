import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, Pencil, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ErrorAlert, Field, PageHeader, StatusBadge, Tag } from '@/components/common';
import { useSuccessDialog } from '@/components/feedback/success-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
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
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { usePriceConfig } from '@/hooks/use-price-config';
import { api, getErrorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { PriceList, PriceZone } from '@/types';

const NONE = 'none';

function Toggle({ value, onChange, label, hint }: { value: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!value)}
      className={cn('flex w-full items-center gap-3 rounded-lg border p-3 text-left text-sm', value ? 'border-sky-500 bg-sky-50' : 'hover:bg-muted')}
    >
      <span className={cn('flex h-5 w-9 shrink-0 items-center rounded-full p-0.5', value ? 'justify-end bg-sky-500' : 'justify-start bg-muted-foreground/30')}>
        <span className="size-4 rounded-full bg-white shadow" />
      </span>
      <span>
        <span className="block font-medium">{label}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
    </button>
  );
}

export function ListDialog({
  list,
  lists,
  open,
  onClose,
  special = false,
}: {
  list: PriceList | null;
  lists: PriceList[];
  open: boolean;
  onClose: () => void;
  /** Al crear: nace como precio Plus (mayorista y hereda del primer mayorista) */
  special?: boolean;
}) {
  const queryClient = useQueryClient();
  const showSuccess = useSuccessDialog();
  const [name, setName] = useState('');
  const [sortOrder, setSortOrder] = useState('0');
  const [isWholesale, setIsWholesale] = useState(false);
  const [isSpecial, setIsSpecial] = useState(false);
  const [fallback, setFallback] = useState(NONE);
  const [isActive, setIsActive] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(list?.name ?? '');
    setSortOrder(String(list?.sortOrder ?? lists.length + 1));
    const defaultFallback = special ? lists.find((l) => l.isWholesale && !l.isSpecial)?.id : undefined;
    setIsWholesale(list?.isWholesale ?? special);
    setIsSpecial(list?.isSpecial ?? special);
    setFallback(list?.fallbackListId ?? defaultFallback ?? NONE);
    setIsActive(list?.isActive ?? true);
    setError(null);
  }, [open, list, lists, special]);

  const mutation = useMutation({
    mutationFn: async () => {
      const body = {
        name: name.trim().toUpperCase(),
        sortOrder: Number(sortOrder) || 0,
        isWholesale,
        isSpecial,
        fallbackListId: fallback === NONE ? null : fallback,
        ...(list ? { isActive } : {}),
      };
      return list ? (await api.patch(`/prices/lists/${list.id}`, body)).data : (await api.post('/prices/lists', body)).data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['prices'] });
      onClose();
      showSuccess({ title: list ? 'Tipo de cliente actualizado' : 'Tipo de cliente creado', description: name.toUpperCase() });
    },
    onError: (e) => setError(getErrorMessage(e)),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !mutation.isPending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {list ? (list.isSpecial ? 'Editar precio Plus' : 'Editar tipo de cliente') : special ? 'Nuevo precio Plus' : 'Nuevo tipo de cliente'}
          </DialogTitle>
          <DialogDescription>
            {special || list?.isSpecial ? 'Ej: PLUS, PLUS TEFLÓN JUAN PÉREZ…' : 'Ej: MENOR 1, MAYOR 2, CARPINTERO, PLOMERO…'}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <ErrorAlert message={error} />
          <div className="grid grid-cols-[1fr_90px] gap-3">
            <Field label="Nombre" required>
              <Input value={name} onChange={(e) => setName(e.target.value)} className="uppercase" autoFocus maxLength={40} />
            </Field>
            <Field label="Orden">
              <Input inputMode="numeric" value={sortOrder} onChange={(e) => setSortOrder(e.target.value.replace(/\D/g, ''))} />
            </Field>
          </div>
          <Field label="Si no tiene precio, usar el de" hint="Ej: CARPINTERO usa MAYOR 1 en los productos sin precio especial">
            <Select value={fallback} onValueChange={setFallback}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Ninguno (no se vende)</SelectItem>
                {lists
                  .filter((l) => l.id !== list?.id)
                  .map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </Field>
          <Toggle value={isWholesale} onChange={setIsWholesale} label="Es mayorista" hint="Aplica la regla “al mayor solo paquetes cerrados” de cada producto" />
          <Toggle
            value={isSpecial}
            onChange={setIsSpecial}
            label="Precio Plus"
            hint="Solo el Administrador lo asigna a clientes. No sale en la lista de precios general."
          />
          {list && <Toggle value={isActive} onChange={setIsActive} label="Activo" />}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>
            Cancelar
          </Button>
          <Button onClick={() => (name.trim() ? mutation.mutate() : setError('El nombre es obligatorio'))} disabled={mutation.isPending}>
            {mutation.isPending && <Loader2 className="animate-spin" />}
            Guardar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ZoneDialog({
  zone,
  open,
  onClose,
}: {
  zone: PriceZone | null;
  open: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const showSuccess = useSuccessDialog();
  const { data: config } = usePriceConfig();
  const [name, setName] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [isActive, setIsActive] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(zone?.name ?? '');
    setSelected(zone?.locations?.map((l) => l.id) ?? []);
    setIsActive(zone?.isActive ?? true);
    setError(null);
  }, [open, zone]);

  const mutation = useMutation({
    mutationFn: async () => {
      const body = { name: name.trim().toUpperCase(), locationIds: selected, ...(zone ? { isActive } : {}) };
      return zone ? (await api.patch(`/prices/zones/${zone.id}`, body)).data : (await api.post('/prices/zones', body)).data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['prices'] });
      onClose();
      showSuccess({ title: zone ? 'Zona actualizada' : 'Zona creada', description: name.toUpperCase() });
    },
    onError: (e) => setError(getErrorMessage(e)),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !mutation.isPending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{zone ? 'Editar zona' : 'Nueva zona de precios'}</DialogTitle>
          <DialogDescription>Las sedes de una zona venden con los mismos precios.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <ErrorAlert message={error} />
          <Field label="Nombre" required>
            <Input value={name} onChange={(e) => setName(e.target.value)} className="uppercase" autoFocus maxLength={40} />
          </Field>
          <Field label="Sedes que venden con estos precios">
            <div className="grid gap-1.5">
              {config?.sellingLocations.map((l) => {
                const checked = selected.includes(l.id);
                const other = l.priceZoneId && l.priceZoneId !== zone?.id ? config.zones.find((z) => z.id === l.priceZoneId)?.name : null;
                return (
                  <label key={l.id} className={cn('flex cursor-pointer items-center gap-2 rounded-lg border p-2.5 text-sm', checked && 'border-sky-500 bg-sky-50')}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => setSelected((s) => (checked ? s.filter((x) => x !== l.id) : [...s, l.id]))}
                      className="size-4 accent-sky-500"
                    />
                    <span className="flex-1 font-medium">{l.name}</span>
                    {other && <span className="text-xs text-amber-700">ahora en {other}</span>}
                  </label>
                );
              })}
            </div>
          </Field>
          {zone && <Toggle value={isActive} onChange={setIsActive} label="Activa" />}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>
            Cancelar
          </Button>
          <Button onClick={() => (name.trim() ? mutation.mutate() : setError('El nombre es obligatorio'))} disabled={mutation.isPending}>
            {mutation.isPending && <Loader2 className="animate-spin" />}
            Guardar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PriceConfigPage() {
  const { data, isLoading } = usePriceConfig();
  const [listDialog, setListDialog] = useState<{ open: boolean; list: PriceList | null }>({ open: false, list: null });
  const [zoneDialog, setZoneDialog] = useState<{ open: boolean; zone: PriceZone | null }>({ open: false, zone: null });

  return (
    <>
      <PageHeader title="Configuración de precios" description="Tipos de cliente (listas de precios) y zonas de precio." />
      {isLoading || !data ? (
        <Skeleton className="h-64" />
      ) : (
        <Tabs defaultValue="lists">
          <TabsList className="mb-3">
            <TabsTrigger value="lists">Tipos de cliente</TabsTrigger>
            <TabsTrigger value="zones">Zonas</TabsTrigger>
          </TabsList>
          <TabsContent value="lists">
            <Card className="gap-0 overflow-hidden py-0">
              <div className="flex justify-end border-b p-3">
                <Button onClick={() => setListDialog({ open: true, list: null })}>
                  <Plus /> Nuevo tipo de cliente
                </Button>
              </div>
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">#</th>
                    <th className="px-3 py-2.5 font-medium">Nombre</th>
                    <th className="px-3 py-2.5 font-medium">Si no tiene precio usa</th>
                    <th className="px-3 py-2.5 font-medium">Estado</th>
                    <th className="w-10 px-3" />
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.lists.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-2.5 text-muted-foreground">{l.sortOrder}</td>
                      <td className="px-3 py-2.5 font-medium">
                        {l.name} {l.isWholesale && <Tag className="ml-1 border-sky-200 bg-sky-50 text-sky-700">mayorista</Tag>}
                        {l.isSpecial && <Tag className="ml-1 border-amber-200 bg-amber-50 text-amber-700">plus</Tag>}
                      </td>
                      <td className="px-3 py-2.5 text-muted-foreground">{l.fallback?.name ?? '—'}</td>
                      <td className="px-3 py-2.5">
                        <StatusBadge active={l.isActive} />
                      </td>
                      <td className="px-3 py-2.5">
                        <Button variant="ghost" size="icon-sm" onClick={() => setListDialog({ open: true, list: l })} aria-label="Editar">
                          <Pencil />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </TabsContent>
          <TabsContent value="zones">
            <Card className="gap-0 overflow-hidden py-0">
              <div className="flex justify-end border-b p-3">
                <Button onClick={() => setZoneDialog({ open: true, zone: null })}>
                  <Plus /> Nueva zona
                </Button>
              </div>
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Zona</th>
                    <th className="px-3 py-2.5 font-medium">Sedes</th>
                    <th className="px-3 py-2.5 font-medium">Estado</th>
                    <th className="w-10 px-3" />
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.zones.map((z) => (
                    <tr key={z.id}>
                      <td className="px-4 py-2.5 font-medium">{z.name}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap gap-1">
                          {z.locations?.length ? (
                            z.locations.map((l) => (
                              <Tag key={l.id} className="border-slate-200 bg-slate-50 text-slate-700">
                                {l.name}
                              </Tag>
                            ))
                          ) : (
                            <span className="text-xs text-muted-foreground">Sin sedes</span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusBadge active={z.isActive} />
                      </td>
                      <td className="px-3 py-2.5">
                        <Button variant="ghost" size="icon-sm" onClick={() => setZoneDialog({ open: true, zone: z })} aria-label="Editar">
                          <Pencil />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </TabsContent>
        </Tabs>
      )}
      <ListDialog list={listDialog.list} lists={data?.lists ?? []} open={listDialog.open} onClose={() => setListDialog({ open: false, list: null })} />
      <ZoneDialog zone={zoneDialog.zone} open={zoneDialog.open} onClose={() => setZoneDialog({ open: false, zone: null })} />
    </>
  );
}
