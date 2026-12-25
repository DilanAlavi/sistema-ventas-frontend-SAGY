import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowDownToLine, ArrowUpFromLine, FileDown, Loader2, Lock, LockOpen, Wallet } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ErrorAlert, Field, PageHeader } from '@/components/common';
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
import { Skeleton } from '@/components/ui/skeleton';
import { useCurrentCash } from '@/hooks/use-current-cash';
import { api, getErrorMessage } from '@/lib/api';
import { cashNumber, parseAmount } from '@/lib/cash';
import { formatDateTime } from '@/lib/format';
import { formatBs } from '@/lib/pricing';
import type { CashSession } from '@/types';
import {
  AmountInput,
  CashMovementsList,
  CashStatusTag,
  CashSummaryList,
  Difference,
  OpenCashDialog,
  downloadCashPdf,
} from './cash-components';

type ManualType = 'INCOME' | 'WITHDRAWAL';

function MovementDialog({ type, onClose }: { type: ManualType | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!type) return;
    setAmount('');
    setReason('');
    setError(null);
  }, [type]);

  const mutation = useMutation({
    mutationFn: async (value: number) =>
      (await api.post<CashSession>('/cash/movements', { type, amount: value, reason: reason.trim() })).data,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['cash'] });
      onClose();
    },
    onError: (e) => setError(getErrorMessage(e, 'No se pudo registrar')),
  });
  const submit = () => {
    setError(null);
    const value = parseAmount(amount);
    if (!value) return setError('El monto debe ser mayor a 0');
    if (!reason.trim()) return setError('Indica el motivo');
    mutation.mutate(value);
  };
  const income = type === 'INCOME';

  return (
    <Dialog open={!!type} onOpenChange={(o) => !o && !mutation.isPending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{income ? 'Registrar entrada' : 'Registrar retiro'}</DialogTitle>
          <DialogDescription>
            {income ? 'Efectivo que entra al cajón y no es una venta.' : 'Efectivo que sale del cajón (ej. pago de luz, retiro del dueño).'}
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <ErrorAlert message={error} />
          <Field label="Monto (Bs)" htmlFor="movement-amount" required>
            <AmountInput id="movement-amount" value={amount} onChange={setAmount} autoFocus />
          </Field>
          <Field label="Motivo" htmlFor="movement-reason" required>
            <Input id="movement-reason" value={reason} onChange={(e) => setReason(e.target.value)} className="uppercase" maxLength={250} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>
              Cancelar
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending && <Loader2 className="animate-spin" />}
              {income ? 'Registrar entrada' : 'Registrar retiro'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CloseCashDialog({
  open,
  onOpenChange,
  session,
  onClosed,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  session: CashSession;
  onClosed: (s: CashSession) => void;
}) {
  const queryClient = useQueryClient();
  const [counted, setCounted] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setCounted('');
    setNote('');
    setError(null);
    // Trae lo último (ej. una venta anulada por el admin hace un momento)
    void queryClient.invalidateQueries({ queryKey: ['cash', 'current'] });
  }, [open, queryClient]);

  const value = parseAmount(counted);
  const mutation = useMutation({
    mutationFn: async (countedAmount: number) =>
      (await api.post<CashSession>('/cash/close', { countedAmount, note: note.trim() || null })).data,
    onSuccess: async (s) => {
      onOpenChange(false);
      onClosed(s);
      await queryClient.invalidateQueries({ queryKey: ['cash'] });
    },
    onError: (e) => setError(getErrorMessage(e, 'No se pudo cerrar la caja')),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !mutation.isPending && onOpenChange(o)}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cerrar {cashNumber(session.number)}</DialogTitle>
          <DialogDescription>Cuenta el efectivo del cajón. Una caja cerrada no se puede volver a abrir.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            if (value === null) return setError('Escribe el efectivo contado');
            mutation.mutate(value);
          }}
        >
          <CashSummaryList session={session} />
          <ErrorAlert message={error} />
          <Field label="Efectivo contado (Bs)" htmlFor="counted-amount" required>
            <AmountInput id="counted-amount" value={counted} onChange={setCounted} autoFocus />
          </Field>
          {value !== null && (
            <p className="flex justify-between rounded-lg bg-muted px-3 py-2.5 text-sm">
              Diferencia
              <Difference
                value={((Math.round(value * 100) - Math.round(Number(session.summary.expected) * 100)) / 100).toFixed(2)}
              />
            </p>
          )}
          <Field label="Nota de cierre" htmlFor="closing-note">
            <Input id="closing-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
              Cancelar
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? <Loader2 className="animate-spin" /> : <Lock />} Cerrar caja
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CashPage() {
  const { data: session, isLoading, error } = useCurrentCash();
  const [opening, setOpening] = useState(false);
  const [closing, setClosing] = useState(false);
  const [movement, setMovement] = useState<ManualType | null>(null);
  const [closed, setClosed] = useState<CashSession | null>(null);

  return (
    <>
      <PageHeader
        title="Caja"
        description={
          session ? `${cashNumber(session.number)} · ${session.location.name} · abierta ${formatDateTime(session.openedAt)}` : 'Apertura y cierre de tu turno.'
        }
        actions={
          session && (
            <>
              <Button variant="outline" onClick={() => setMovement('INCOME')}>
                <ArrowDownToLine /> Entrada
              </Button>
              <Button variant="outline" onClick={() => setMovement('WITHDRAWAL')}>
                <ArrowUpFromLine /> Retiro
              </Button>
              <Button onClick={() => setClosing(true)}>
                <Lock /> Cerrar caja
              </Button>
            </>
          )
        }
      />

      {isLoading && <Skeleton className="h-64" />}
      {error && <ErrorAlert message={getErrorMessage(error)} />}

      {session === null && (
        <Card className="items-center gap-3 py-14 text-center">
          <div className="flex size-14 items-center justify-center rounded-full bg-muted">
            <Wallet className="size-7 text-muted-foreground" />
          </div>
          <div>
            <p className="font-medium">No tienes una caja abierta</p>
            <p className="text-sm text-muted-foreground">Ábrela para empezar a vender.</p>
          </div>
          <Button size="lg" onClick={() => setOpening(true)}>
            <LockOpen /> Abrir caja
          </Button>
        </Card>
      )}

      {session && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="gap-3 p-5">
            <div className="flex items-center justify-between">
              <p className="font-semibold">Turno actual</p>
              <CashStatusTag status={session.status} />
            </div>
            <CashSummaryList session={session} />
          </Card>
          <Card className="gap-3 p-5">
            <p className="font-semibold">Movimientos de efectivo</p>
            <CashMovementsList session={session} />
          </Card>
          <CloseCashDialog open={closing} onOpenChange={setClosing} session={session} onClosed={setClosed} />
        </div>
      )}

      <OpenCashDialog open={opening} onOpenChange={setOpening} />
      <MovementDialog type={movement} onClose={() => setMovement(null)} />

      <Dialog open={!!closed} onOpenChange={(o) => !o && setClosed(null)}>
        <DialogContent className="sm:max-w-md">
          {closed && (
            <>
              <DialogHeader>
                <DialogTitle>{cashNumber(closed.number)} cerrada</DialogTitle>
                <DialogDescription>
                  Esperado {formatBs(closed.expectedAmount ?? 0)} · contado {formatBs(closed.countedAmount ?? 0)}
                </DialogDescription>
              </DialogHeader>
              <Difference value={closed.difference} className="py-2 text-center text-2xl" />
              <DialogFooter>
                <Button variant="outline" onClick={() => void downloadCashPdf(closed)}>
                  <FileDown /> Arqueo en PDF
                </Button>
                <Button onClick={() => setClosed(null)}>Listo</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
