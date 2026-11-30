import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, Ban, CheckCheck, Loader2, PackageCheck, Send, Truck, Undo2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useCurrentUser } from '@/auth/auth-context';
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
import { api, getErrorMessage } from '@/lib/api';
import { LOCATION_TYPE_LABELS, formatDateTime, fullName } from '@/lib/format';
import { STOCK_UNIT_LABEL, TRANSFER_STATUS_META, fmt, qtyLabel, transferNumber } from '@/lib/stock';
import { cn } from '@/lib/utils';
import type { LocationSummary, TransferDetail } from '@/types';
import { StockBreakdown } from './stock-components';
import { StockLinesEditor, validateLines, type StockLine } from './stock-lines-editor';

export function useAllLocations() {
  return useQuery({
    queryKey: ['inventory', 'transfer-locations'],
    queryFn: async () => (await api.get<LocationSummary[]>('/inventory/transfers/locations')).data,
    staleTime: 5 * 60_000,
  });
}

export function TransferStatusBadge({ status, hasDifferences }: { status: string; hasDifferences?: boolean }) {
  const meta = TRANSFER_STATUS_META[status];
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <Tag className={meta.className}>{meta.label}</Tag>
      {hasDifferences && (
        <Tag className="border-amber-200 bg-amber-50 text-amber-800">
          <AlertTriangle className="size-3" /> Con faltantes
        </Tag>
      )}
    </span>
  );
}

// ───────────────────────────── Nuevo envío ─────────────────────────────

export function NewTransferSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const showSuccess = useSuccessDialog();
  const { data: all = [] } = useAllLocations();
  const [originId, setOriginId] = useState('');
  const [destinationId, setDestinationId] = useState('');
  const [lines, setLines] = useState<StockLine[]>([]);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Orígenes: Admin cualquiera; Admin Sucursal su sede o un almacén (hacia su sede); resto su sede
  const origins = all.filter(
    (l) =>
      user.role === 'ADMIN' ||
      l.id === user.locationId ||
      (user.role === 'BRANCH_ADMIN' && l.type === 'WAREHOUSE'),
  );
  const origin = all.find((l) => l.id === originId);
  const pullingFromWarehouse =
    user.role === 'BRANCH_ADMIN' && origin?.type === 'WAREHOUSE' && origin.id !== user.locationId;
  const destinations = all.filter(
    (l) => l.id !== originId && (!pullingFromWarehouse || l.id === user.locationId),
  );

  useEffect(() => {
    if (!open) return;
    setOriginId(user.role === 'ADMIN' ? '' : user.locationId);
    setDestinationId('');
    setLines([]);
    setNote('');
    setError(null);
  }, [open, user]);

  useEffect(() => {
    if (pullingFromWarehouse) setDestinationId(user.locationId);
  }, [pullingFromWarehouse, user.locationId]);

  const mutation = useMutation({
    mutationFn: async () =>
      (
        await api.post<TransferDetail>('/inventory/transfers', {
          originId,
          destinationId,
          note: note.trim() || null,
          items: lines.map((l) => ({ productId: l.product.id, quantity: Number(l.quantity), unit: l.unit })),
        })
      ).data,
    onSuccess: async (t) => {
      await queryClient.invalidateQueries({ queryKey: ['inventory'] });
      onOpenChange(false);
      showSuccess({
        title: `Envío ${transferNumber(t.number)} enviado`,
        description: `${t.items.length} producto(s) de ${t.origin.name} a ${t.destination.name}. Queda en camino hasta que ${t.destination.name} confirme que lo recibió.`,
      });
    },
    onError: (e) => setError(getErrorMessage(e, 'No se pudo crear el envío')),
  });

  const submit = () => {
    setError(null);
    if (!originId) return setError('Selecciona la sede de origen');
    if (!destinationId) return setError('Selecciona la sede de destino');
    const msg = validateLines(lines, true);
    if (msg) return setError(msg);
    mutation.mutate();
  };

  return (
    <Sheet open={open} onOpenChange={(o) => !mutation.isPending && onOpenChange(o)}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-3xl">
        <SheetHeader className="border-b px-6 py-5">
          <SheetTitle className="text-lg">Nuevo envío</SheetTitle>
          <SheetDescription>
            El stock sale del origen al enviar y entra al destino cuando lo confirmen.
          </SheetDescription>
        </SheetHeader>
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <ErrorAlert message={error} />
          <div className="grid items-end gap-3 sm:grid-cols-[1fr_auto_1fr]">
            <Field label="Desde (origen)" required>
              <Select
                value={originId || undefined}
                onValueChange={(v) => {
                  setOriginId(v);
                  setLines([]);
                  if (v === destinationId) setDestinationId('');
                }}
                disabled={origins.length <= 1}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Seleccionar" />
                </SelectTrigger>
                <SelectContent>
                  {origins.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.name}
                      <span className="text-xs text-muted-foreground">{LOCATION_TYPE_LABELS[l.type]}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <ArrowRight className="mx-auto mb-2.5 hidden size-5 text-muted-foreground sm:block" />
            <Field label="Hacia (destino)" required>
              <Select
                value={destinationId || undefined}
                onValueChange={setDestinationId}
                disabled={!originId || pullingFromWarehouse}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Seleccionar" />
                </SelectTrigger>
                <SelectContent>
                  {destinations.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.name}
                      <span className="text-xs text-muted-foreground">{LOCATION_TYPE_LABELS[l.type]}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          {pullingFromWarehouse && (
            <p className="rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-800">
              Estás trayendo mercadería del almacén hacia tu sede.
            </p>
          )}

          <StockLinesEditor locationId={originId} lines={lines} onChange={setLines} checkAvailable />

          <Field label="Nota" hint="Opcional: quién lo lleva, observaciones">
            <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={250} className="uppercase" />
          </Field>
        </div>
        <SheetFooter className="flex-row justify-end gap-2 border-t px-6 py-4">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={mutation.isPending || lines.length === 0}>
            {mutation.isPending ? <Loader2 className="animate-spin" /> : <Send />}
            Enviar
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

// ───────────────────────────── Detalle del envío ─────────────────────────────

function TimelineRow({
  icon: Icon,
  tone,
  title,
  who,
  when,
  note,
}: {
  icon: typeof Send;
  tone: string;
  title: string;
  who?: string;
  when?: string | null;
  note?: string | null;
}) {
  return (
    <li className="flex gap-3">
      <div className={cn('flex size-8 shrink-0 items-center justify-center rounded-full', tone)}>
        <Icon className="size-4" />
      </div>
      <div className="text-sm">
        <p className="font-medium">{title}</p>
        {who && (
          <p className="text-muted-foreground">
            {who} · {formatDateTime(when)}
          </p>
        )}
        {note && <p className="mt-0.5 text-xs text-muted-foreground">“{note}”</p>}
      </div>
    </li>
  );
}

export function TransferDetailDialog({ transferId, onClose }: { transferId: string | null; onClose: () => void }) {
  const [receiving, setReceiving] = useState<TransferDetail | null>(null);
  const [closing, setClosing] = useState<{ t: TransferDetail; kind: 'reject' | 'cancel' } | null>(null);

  const { data: t, isLoading } = useQuery({
    queryKey: ['inventory', 'transfer', transferId],
    queryFn: async () => (await api.get<TransferDetail>(`/inventory/transfers/${transferId}`)).data,
    enabled: !!transferId,
  });

  const closedTitle =
    t?.status === 'RECEIVED'
      ? t.hasDifferences
        ? 'Recibido con faltantes'
        : 'Recibido completo'
      : t?.status === 'REJECTED'
        ? 'Rechazado (volvió al origen)'
        : 'Cancelado (volvió al origen)';

  return (
    <>
      <Dialog open={!!transferId} onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-2xl">
          {isLoading || !t ? (
            <>
              <DialogTitle className="sr-only">Cargando envío</DialogTitle>
              <Skeleton className="h-64" />
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle className="flex flex-wrap items-center gap-2">
                  {transferNumber(t.number)} <TransferStatusBadge status={t.status} hasDifferences={t.hasDifferences} />
                </DialogTitle>
                <DialogDescription className="flex items-center gap-2 text-base text-foreground">
                  {t.origin.name} <ArrowRight className="size-4" /> {t.destination.name}
                </DialogDescription>
              </DialogHeader>

              <ul className="space-y-3 rounded-lg border p-4">
                <TimelineRow
                  icon={Send}
                  tone="bg-sky-100 text-sky-700"
                  title={`Enviado desde ${t.origin.name}`}
                  who={fullName(t.createdBy)}
                  when={t.createdAt}
                  note={t.note}
                />
                {t.status === 'IN_TRANSIT' ? (
                  <TimelineRow icon={Truck} tone="bg-amber-100 text-amber-700" title={`Esperando que ${t.destination.name} confirme`} />
                ) : (
                  <TimelineRow
                    icon={t.status === 'RECEIVED' ? PackageCheck : t.status === 'REJECTED' ? Ban : Undo2}
                    tone={
                      t.status === 'RECEIVED'
                        ? t.hasDifferences
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-emerald-100 text-emerald-700'
                        : 'bg-red-100 text-red-700'
                    }
                    title={closedTitle}
                    who={t.closedBy ? fullName(t.closedBy) : undefined}
                    when={t.closedAt}
                    note={t.closeNote}
                  />
                )}
              </ul>

              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-medium">Producto</th>
                      <th className="px-3 py-2 text-right font-medium">Enviado</th>
                      <th className="px-3 py-2 text-right font-medium">Llegó</th>
                      <th className="px-3 py-2 text-right font-medium">Faltó</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {t.items.map((i) => {
                      const missing = i.receivedQuantity !== null ? i.quantity - i.receivedQuantity : null;
                      return (
                        <tr key={i.id}>
                          <td className="px-3 py-2">
                            <p className="font-mono text-xs text-muted-foreground">{i.product.code}</p>
                            <p className="font-medium">{i.product.name}</p>
                          </td>
                          <td className="px-3 py-2 text-right whitespace-nowrap">
                            <p className="font-semibold tabular-nums">{qtyLabel(i.quantity, i.product.baseUnit)}</p>
                            {i.unit !== 'PIEZA' && (
                              <p className="text-xs text-muted-foreground">
                                {i.unitQty} {STOCK_UNIT_LABEL[i.unit](i.unitQty, i.product.baseUnit)}
                              </p>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {i.receivedQuantity !== null ? fmt(i.receivedQuantity) : '—'}
                          </td>
                          <td
                            className={cn(
                              'px-3 py-2 text-right font-semibold tabular-nums',
                              missing ? 'text-red-600' : 'text-muted-foreground',
                            )}
                          >
                            {missing === null ? '—' : missing ? fmt(missing) : '0'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {(t.canReceive || t.canCancel) && (
                <DialogFooter className="gap-2 sm:justify-between">
                  {t.canCancel ? (
                    <Button variant="ghost" className="text-destructive" onClick={() => setClosing({ t, kind: 'cancel' })}>
                      <Undo2 /> Cancelar envío
                    </Button>
                  ) : (
                    <span />
                  )}
                  {t.canReceive && (
                    <div className="flex gap-2">
                      <Button variant="outline" onClick={() => setClosing({ t, kind: 'reject' })}>
                        <Ban /> Rechazar
                      </Button>
                      <Button onClick={() => setReceiving(t)}>
                        <PackageCheck /> Recibir
                      </Button>
                    </div>
                  )}
                </DialogFooter>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      <ReceiveDialog transfer={receiving} onClose={() => setReceiving(null)} />
      <CloseTransferDialog target={closing} onClose={() => setClosing(null)} />
    </>
  );
}

// ───────────────────────────── Recibir (popup) ─────────────────────────────

export function ReceiveDialog({ transfer, onClose }: { transfer: TransferDetail | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const showSuccess = useSuccessDialog();
  const [received, setReceived] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!transfer) return;
    setReceived(Object.fromEntries(transfer.items.map((i) => [i.id, String(i.quantity)])));
    setNote('');
    setError(null);
  }, [transfer]);

  const value = (id: string) => (/^\d+$/.test(received[id] ?? '') ? Number(received[id]) : 0);
  const missingItems = transfer?.items.filter((i) => value(i.id) < i.quantity) ?? [];

  const mutation = useMutation({
    mutationFn: async () =>
      (
        await api.post<TransferDetail>(`/inventory/transfers/${transfer!.id}/receive`, {
          note: note.trim() || null,
          items: transfer!.items.map((i) => ({ itemId: i.id, receivedQuantity: value(i.id) })),
        })
      ).data,
    onSuccess: async (t) => {
      await queryClient.invalidateQueries({ queryKey: ['inventory'] });
      onClose();
      showSuccess({
        title: t.hasDifferences ? 'Recibido con faltantes' : 'Envío recibido completo',
        description: `${transferNumber(t.number)}: el stock de ${t.destination.name} ya se actualizó.${
          t.hasDifferences ? ' Los faltantes quedaron registrados.' : ''
        }`,
      });
    },
    onError: (e) => setError(getErrorMessage(e, 'No se pudo confirmar la recepción')),
  });

  const submit = () => {
    setError(null);
    const over = transfer!.items.find((i) => value(i.id) > i.quantity);
    if (over) return setError(`${over.product.code}: no puede llegar más de lo enviado (${over.quantity})`);
    mutation.mutate();
  };

  return (
    <Dialog open={!!transfer} onOpenChange={(o) => !o && !mutation.isPending && onClose()}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-2xl">
        {transfer && (
          <>
            <DialogHeader>
              <DialogTitle>Recibir {transferNumber(transfer.number)}</DialogTitle>
              <DialogDescription>
                De {transfer.origin.name}. Revisa lo que llegó y corrige las cantidades si falta algo.
              </DialogDescription>
            </DialogHeader>
            <ErrorAlert message={error} />
            <div className="divide-y rounded-lg border">
              {transfer.items.map((i) => {
                const got = value(i.id);
                const missing = i.quantity - got;
                return (
                  <div key={i.id} className="grid gap-3 p-3 sm:grid-cols-[1fr_auto] sm:items-center">
                    <div className="min-w-0">
                      <p className="font-mono text-xs text-muted-foreground">{i.product.code}</p>
                      <p className="font-medium">{i.product.name}</p>
                      <div className="mt-1 text-xs text-muted-foreground">
                        Enviado: <StockBreakdown quantity={i.quantity} product={i.product} />
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="text-right">
                        <p className="mb-1 text-xs text-muted-foreground">Llegó ({i.product.baseUnit === 'PIEZA' ? 'piezas' : 'unidades'})</p>
                        <Input
                          inputMode="numeric"
                          value={received[i.id] ?? ''}
                          onChange={(e) => setReceived((r) => ({ ...r, [i.id]: e.target.value.replace(/\D/g, '') }))}
                          className={cn(
                            'w-28 text-right text-base font-semibold tabular-nums',
                            missing > 0 && 'border-amber-400',
                            missing < 0 && 'border-red-400',
                          )}
                        />
                      </div>
                      <div className="w-24 text-right text-sm">
                        {missing > 0 ? (
                          <span className="font-semibold text-red-600">Faltan {fmt(missing)}</span>
                        ) : missing === 0 ? (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-600">
                            <CheckCheck className="size-4" /> Completo
                          </span>
                        ) : (
                          <span className="text-red-600">Excede</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            {missingItems.length > 0 && (
              <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                {missingItems.length} producto(s) llegaron incompletos. Se sumará solo lo que llegó y la diferencia quedará
                registrada como faltante.
              </p>
            )}
            <Field label="Nota" hint="Opcional: estado de la mercadería, observaciones">
              <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={250} className="uppercase" />
            </Field>
            <DialogFooter>
              <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>
                Volver
              </Button>
              <Button onClick={submit} disabled={mutation.isPending}>
                {mutation.isPending ? <Loader2 className="animate-spin" /> : <PackageCheck />}
                Confirmar recepción
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ───────────────────────────── Rechazar / cancelar ─────────────────────────────

function CloseTransferDialog({
  target,
  onClose,
}: {
  target: { t: TransferDetail; kind: 'reject' | 'cancel' } | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const showSuccess = useSuccessDialog();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const isReject = target?.kind === 'reject';

  useEffect(() => {
    setNote('');
    setError(null);
  }, [target]);

  const mutation = useMutation({
    mutationFn: async () =>
      (
        await api.post<TransferDetail>(`/inventory/transfers/${target!.t.id}/${target!.kind}`, {
          note: note.trim() || (isReject ? '' : null),
        })
      ).data,
    onSuccess: async (t) => {
      await queryClient.invalidateQueries({ queryKey: ['inventory'] });
      onClose();
      showSuccess({
        title: isReject ? 'Envío rechazado' : 'Envío cancelado',
        description: `${transferNumber(t.number)}: la mercadería volvió al stock de ${t.origin.name}.`,
      });
    },
    onError: (e) => setError(getErrorMessage(e)),
  });

  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && !mutation.isPending && onClose()}>
      <DialogContent className="sm:max-w-md">
        {target && (
          <>
            <DialogHeader>
              <DialogTitle>{isReject ? 'Rechazar envío' : 'Cancelar envío'}</DialogTitle>
              <DialogDescription>
                {transferNumber(target.t.number)}: todo vuelve al stock de {target.t.origin.name}.
              </DialogDescription>
            </DialogHeader>
            <ErrorAlert message={error} />
            <Field label="Motivo" required={isReject}>
              <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={250} autoFocus className="uppercase" />
            </Field>
            <DialogFooter>
              <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>
                Volver
              </Button>
              <Button
                variant="destructive"
                disabled={mutation.isPending}
                onClick={() => (isReject && !note.trim() ? setError('Indica el motivo del rechazo') : mutation.mutate())}
              >
                {mutation.isPending && <Loader2 className="animate-spin" />}
                {isReject ? 'Rechazar' : 'Cancelar envío'}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
