import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileDown, Loader2, LockOpen, Pencil } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useCurrentUser } from '@/auth/auth-context';
import { ErrorAlert, Field, Tag } from '@/components/common';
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
import { Skeleton } from '@/components/ui/skeleton';
import { api, getErrorMessage } from '@/lib/api';
import { CASH_MOVEMENT_LABELS, cashNumber, cleanAmount, isCashOut, parseAmount } from '@/lib/cash';
import { downloadFromApi } from '@/lib/download';
import { formatDateTime, fullName } from '@/lib/format';
import { formatBs } from '@/lib/pricing';
import { cn } from '@/lib/utils';
import type { CashSession, SellingLocation } from '@/types';

export const downloadCashPdf = (s: Pick<CashSession, 'id' | 'number'>) =>
  downloadFromApi(`/cash/sessions/${s.id}/pdf`, `arqueo-${cashNumber(s.number)}.pdf`);

export function CashStatusTag({ status }: { status: CashSession['status'] }) {
  return status === 'OPEN' ? (
    <Tag className="border-sky-200 bg-sky-50 text-sky-700">Abierta</Tag>
  ) : (
    <Tag className="border-slate-200 bg-slate-100 text-slate-600">Cerrada</Tag>
  );
}

/** Diferencia del arqueo: rojo si falta, verde si sobra o cuadra */
export function Difference({ value, className }: { value: string | null; className?: string }) {
  if (value === null) return <span className="text-muted-foreground">—</span>;
  const n = Number(value);
  return (
    <span className={cn('font-semibold tabular-nums', n < 0 ? 'text-red-700' : 'text-emerald-700', className)}>
      {n === 0 ? 'Cuadra' : `${n > 0 ? 'Sobra' : 'Falta'} ${formatBs(Math.abs(n))}`}
    </span>
  );
}

/** Campo para montos en Bs */
export function AmountInput({
  value,
  onChange,
  ...props
}: Omit<React.ComponentProps<typeof Input>, 'value' | 'onChange'> & { value: string; onChange: (v: string) => void }) {
  return (
    <Input
      inputMode="decimal"
      placeholder="0.00"
      {...props}
      value={value}
      onChange={(e) => onChange(cleanAmount(e.target.value))}
      className={cn('h-12 text-right text-xl font-semibold tabular-nums', props.className)}
    />
  );
}

export function OpenCashDialog({
  open,
  onOpenChange,
  locationId,
  onOpened,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** Sede fija (desde Nueva venta). Si no se envía, el Admin la elige */
  locationId?: string;
  onOpened?: (s: CashSession) => void;
}) {
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState('');
  const [chosen, setChosen] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { data: locations = [] } = useQuery({
    queryKey: ['sales', 'locations'],
    queryFn: async () => (await api.get<SellingLocation[]>('/sales/locations')).data,
    enabled: open,
  });
  const selected =
    locationId || chosen || (locations.find((l) => l.id === user.locationId) ?? locations[0])?.id || '';

  useEffect(() => {
    if (!open) return;
    setAmount('');
    setChosen('');
    setError(null);
  }, [open]);

  const mutation = useMutation({
    mutationFn: async (openingAmount: number) =>
      (await api.post<CashSession>('/cash/open', { openingAmount, locationId: selected || undefined })).data,
    onSuccess: async (s) => {
      await queryClient.invalidateQueries({ queryKey: ['cash'] });
      onOpenChange(false);
      onOpened?.(s);
    },
    onError: (e) => setError(getErrorMessage(e, 'No se pudo abrir la caja')),
  });

  const submit = () => {
    setError(null);
    const value = parseAmount(amount);
    if (value === null) return setError('Escribe cuánto efectivo hay en el cajón (0 si está vacío)');
    mutation.mutate(value);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !mutation.isPending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Abrir caja</DialogTitle>
          <DialogDescription>Cuenta el efectivo que hay ahora en el cajón. Sin caja abierta no se puede vender.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <ErrorAlert message={error} />
          {locations.length > 1 && (
            <Field label="Sede" required>
              <Select value={selected} onValueChange={setChosen} disabled={!!locationId}>
                <SelectTrigger className="w-full">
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
            </Field>
          )}
          <Field label="Monto inicial (Bs)" htmlFor="opening-amount" required>
            <AmountInput id="opening-amount" value={amount} onChange={setAmount} autoFocus />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
              Cancelar
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? <Loader2 className="animate-spin" /> : <LockOpen />} Abrir caja
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Resumen del turno: de dónde sale el efectivo esperado */
export function CashSummaryList({ session }: { session: CashSession }) {
  const s = session.summary;
  const rows: [string, string][] = [
    ['Monto inicial', session.openingAmount],
    [`+ Ventas en efectivo (${s.salesCount} ventas)`, s.salesTotal],
    ['− Devoluciones', s.refunds],
    ['+ Cobros de crédito', s.creditPayments],
    ['+ Entradas', s.income],
    ['− Retiros', s.withdrawals],
  ];
  return (
    <div className="text-sm">
      <dl className="divide-y">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between py-1.5">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="tabular-nums">{formatBs(value)}</dd>
          </div>
        ))}
        <div className="flex justify-between py-2 text-base font-bold">
          <dt>Efectivo esperado</dt>
          <dd className="tabular-nums">{formatBs(s.expected)}</dd>
        </div>
        {session.status === 'CLOSED' && (
          <>
            <div className="flex justify-between py-2 font-semibold">
              <dt>Efectivo contado</dt>
              <dd className="tabular-nums">{formatBs(session.countedAmount ?? 0)}</dd>
            </div>
            <div className="flex justify-between py-2 font-semibold">
              <dt>Diferencia</dt>
              <dd>
                <Difference value={session.difference} />
              </dd>
            </div>
          </>
        )}
      </dl>
      {Number(s.creditSales ?? 0) > 0 && (
        <p className="mt-2 text-xs text-muted-foreground">
          Vendido a crédito: {formatBs(s.creditSales ?? 0)}. No entra al cajón hasta que el cliente abona.
        </p>
      )}
      {s.cancelledCount > 0 && (
        <p className="mt-2 text-xs text-muted-foreground">
          {s.cancelledCount} venta(s) anulada(s) por {formatBs(s.cancelledTotal)}: no suman al esperado.
        </p>
      )}
    </div>
  );
}

export function CashMovementsList({ session }: { session: CashSession }) {
  if (!session.movements.length) {
    return <p className="py-4 text-center text-sm text-muted-foreground">Sin entradas ni retiros en este turno.</p>;
  }
  return (
    <ul className="divide-y text-sm">
      {session.movements.map((m) => {
        const out = isCashOut(m.type);
        return (
          <li key={m.id} className="flex items-start justify-between gap-3 py-2">
            <div className="min-w-0">
              <p className="font-medium break-words">{m.reason}</p>
              <p className="text-xs text-muted-foreground">
                {CASH_MOVEMENT_LABELS[m.type]} · {formatDateTime(m.createdAt)} · {fullName(m.user)}
              </p>
            </div>
            <span className={cn('shrink-0 font-semibold tabular-nums', out ? 'text-red-700' : 'text-emerald-700')}>
              {out ? '−' : '+'} {formatBs(m.amount)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Detalle de un turno; el Admin puede dejar una nota si ya está cerrado */
export function CashDetailDialog({ sessionId, onClose }: { sessionId: string | null; onClose: () => void }) {
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { data: session, error: loadError } = useQuery({
    queryKey: ['cash', 'detail', sessionId],
    queryFn: async () => (await api.get<CashSession>(`/cash/sessions/${sessionId}`)).data,
    enabled: !!sessionId,
  });
  useEffect(() => {
    setEditing(false);
    setError(null);
  }, [sessionId]);

  const mutation = useMutation({
    mutationFn: async () => (await api.put(`/cash/sessions/${sessionId}/admin-note`, { note: note.trim() })).data,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['cash'] });
      setEditing(false);
    },
    onError: (e) => setError(getErrorMessage(e, 'No se pudo guardar la nota')),
  });

  return (
    <Dialog open={!!sessionId} onOpenChange={(o) => !o && !mutation.isPending && onClose()}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-lg">
        {!session ? (
          <>
            <DialogTitle className="sr-only">Detalle de caja</DialogTitle>
            {loadError ? <ErrorAlert message={getErrorMessage(loadError)} /> : <Skeleton className="h-64" />}
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="flex flex-wrap items-center gap-2">
                {cashNumber(session.number)} <CashStatusTag status={session.status} />
              </DialogTitle>
              <DialogDescription>
                {fullName(session.user)} · {session.location.name}
                <br />
                Abierta {formatDateTime(session.openedAt)}
                {session.closedAt && ` · Cerrada ${formatDateTime(session.closedAt)}`}
              </DialogDescription>
            </DialogHeader>
            <CashSummaryList session={session} />
            <div className="border-t pt-3">
              <p className="text-sm font-semibold">Movimientos de efectivo</p>
              <CashMovementsList session={session} />
            </div>
            {session.closingNote && (
              <p className="rounded-lg bg-muted px-3 py-2 text-sm break-words">
                <b>Nota de cierre:</b> {session.closingNote}
              </p>
            )}
            {session.adminNote && !editing && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm break-words text-amber-900">
                <b>Nota del administrador:</b> {session.adminNote}
                <span className="block text-xs">
                  {session.adminNoteBy && fullName(session.adminNoteBy)} · {formatDateTime(session.adminNoteAt)}
                </span>
              </p>
            )}
            {editing && (
              <div className="grid gap-2">
                <ErrorAlert message={error} />
                <Field label="Nota del administrador" htmlFor="admin-note" required hint="Los montos del cierre no cambian.">
                  <Input id="admin-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} autoFocus />
                </Field>
              </div>
            )}
            <DialogFooter className="gap-2 sm:justify-between">
              <Button variant="outline" onClick={() => void downloadCashPdf(session)}>
                <FileDown /> Arqueo en PDF
              </Button>
              {user.role === 'ADMIN' &&
                session.status === 'CLOSED' &&
                (editing ? (
                  <Button
                    disabled={mutation.isPending}
                    onClick={() => (note.trim() ? mutation.mutate() : setError('Escribe la nota'))}
                  >
                    {mutation.isPending && <Loader2 className="animate-spin" />} Guardar nota
                  </Button>
                ) : (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setNote(session.adminNote ?? '');
                      setError(null);
                      setEditing(true);
                    }}
                  >
                    <Pencil /> {session.adminNote ? 'Editar nota' : 'Añadir nota'}
                  </Button>
                ))}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
