import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileDown, HandCoins, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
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
import { Skeleton } from '@/components/ui/skeleton';
import { useCurrentCash } from '@/hooks/use-current-cash';
import { api, getErrorMessage } from '@/lib/api';
import { cleanAmount, parseAmount } from '@/lib/cash';
import { downloadFromApi } from '@/lib/download';
import { formatDateTime, formatDay } from '@/lib/format';
import { formatAmount, formatBs } from '@/lib/pricing';
import { cn } from '@/lib/utils';
import type { Customer, CustomerAccount } from '@/types';
import { AmountInput, OpenCashDialog } from './cash-components';

const saleNumber = (n: number) => `VTA-${String(n).padStart(6, '0')}`;
const receiptNumber = (n: number) => `REC-${String(n).padStart(6, '0')}`;
const OLDEST = 'oldest';

/** Solo Admin: habilitar crédito, límite y plazo */
export function CreditTermsDialog({ customer, onClose }: { customer: Customer | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const showSuccess = useSuccessDialog();
  const [enabled, setEnabled] = useState(false);
  const [limit, setLimit] = useState('');
  const [days, setDays] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!customer) return;
    setEnabled(customer.creditEnabled);
    setLimit(Number(customer.creditLimit) ? String(Number(customer.creditLimit)) : '');
    setDays(customer.creditDays ? String(customer.creditDays) : '');
    setError(null);
  }, [customer]);

  const mutation = useMutation({
    mutationFn: async () =>
      (
        await api.put(`/customers/${customer!.id}/credit`, {
          creditEnabled: enabled,
          creditLimit: parseAmount(limit) ?? 0,
          creditDays: Number(days) || 0,
        })
      ).data,
    onSuccess: async () => {
      await Promise.all(['customers', 'receivables'].map((k) => queryClient.invalidateQueries({ queryKey: [k] })));
      onClose();
      showSuccess({ title: enabled ? 'Crédito guardado' : 'Crédito deshabilitado', description: customer?.name });
    },
    onError: (e) => setError(getErrorMessage(e, 'No se pudo guardar el crédito')),
  });
  const submit = () => {
    setError(null);
    if (enabled && !parseAmount(limit)) return setError('Indica el límite de crédito');
    if (enabled && !Number(days)) return setError('Indica los días de plazo');
    mutation.mutate();
  };

  return (
    <Dialog open={!!customer} onOpenChange={(o) => !o && !mutation.isPending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Crédito del cliente</DialogTitle>
          <DialogDescription>{customer?.name}</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <ErrorAlert message={error} />
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="size-4 accent-sky-500" />
            Puede comprar a crédito
          </label>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Límite (Bs)" htmlFor="credit-limit" hint="Lo máximo que puede deber">
              <Input id="credit-limit" inputMode="decimal" value={limit} disabled={!enabled} onChange={(e) => setLimit(cleanAmount(e.target.value))} />
            </Field>
            <Field label="Días de plazo" htmlFor="credit-days" hint="Para pagar cada venta">
              <Input id="credit-days" inputMode="numeric" value={days} maxLength={3} disabled={!enabled} onChange={(e) => setDays(e.target.value.replace(/\D/g, ''))} />
            </Field>
          </div>
          {!enabled && customer?.creditEnabled && (
            <p className="text-xs text-muted-foreground">No podrá comprar más a crédito. Lo que ya debe se sigue cobrando.</p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>
              Cancelar
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending && <Loader2 className="animate-spin" />} Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Stat({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className="rounded-lg border px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn('font-semibold tabular-nums', className)}>{value}</p>
    </div>
  );
}

const useAccount = (customerId: string | null) =>
  useQuery({
    queryKey: ['receivables', 'account', customerId],
    queryFn: async () => (await api.get<CustomerAccount>(`/receivables/${customerId}`)).data,
    enabled: !!customerId,
  });

/** Estado de cuenta en una ventana (Cuentas por cobrar) */
export function AccountDialog({ customerId, onClose }: { customerId: string | null; onClose: () => void }) {
  const { data: account } = useAccount(customerId);
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={!!customerId} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-3xl">
        {account ? (
          <DialogHeader>
            <DialogTitle>{account.customer.name}</DialogTitle>
            <DialogDescription>
              {account.customer.priceList}
              {account.customer.documentNumber && ` · CI/NIT ${account.customer.documentNumber}`}
              {account.customer.phone && ` · Cel. ${account.customer.phone}`}
            </DialogDescription>
          </DialogHeader>
        ) : (
          <DialogTitle className="sr-only">Estado de cuenta</DialogTitle>
        )}
        {customerId && <AccountPanel customerId={customerId} onBusyChange={setBusy} />}
      </DialogContent>
    </Dialog>
  );
}

/** Estado de cuenta de un cliente y registro de abonos */
export function AccountPanel({ customerId, onBusyChange }: { customerId: string; onBusyChange?: (busy: boolean) => void }) {
  const queryClient = useQueryClient();
  const { data: cash } = useCurrentCash();
  const [openingCash, setOpeningCash] = useState(false);
  const [paying, setPaying] = useState(false);
  const [value, setValue] = useState('');
  const [saleId, setSaleId] = useState(OLDEST);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{ customerId: string; id: string; number: number; amount: string; balanceAfter: string } | null>(null);

  const { data: account, error: loadError } = useAccount(customerId);
  const resetForm = () => {
    setPaying(false);
    setValue('');
    setSaleId(OLDEST);
    setNote('');
    setError(null);
  };
  useEffect(resetForm, [customerId]);

  const downloadReceipt = (cid: string, id: string, number: string) =>
    void downloadFromApi(`/receivables/${cid}/payments/${id}/pdf`, `recibo-${number}.pdf`);

  const target = account?.debts.find((d) => d.saleId === saleId);
  const payable = target?.balance ?? account?.balance ?? '0';

  const mutation = useMutation({
    mutationFn: async (amount: number) =>
      (
        await api.post<{ id: string; number: number; amount: string; balanceAfter: string }>(`/receivables/${customerId}/payments`, {
          amount,
          saleId: target?.saleId ?? null,
          note: note.trim() || null,
        })
      ).data,
    onSuccess: async (r) => {
      setReceipt({ ...r, customerId });
      resetForm();
      await Promise.all(['receivables', 'cash', 'sales'].map((k) => queryClient.invalidateQueries({ queryKey: [k] })));
    },
    onError: (e) => {
      setError(getErrorMessage(e, 'No se pudo registrar el abono'));
      // Otra persona pudo cobrar o cerrar la caja
      void queryClient.invalidateQueries({ queryKey: ['receivables'] });
      void queryClient.invalidateQueries({ queryKey: ['cash'] });
    },
  });
  useEffect(() => onBusyChange?.(mutation.isPending), [mutation.isPending, onBusyChange]);
  const submit = () => {
    setError(null);
    const amount = parseAmount(value);
    if (!amount) return setError('Escribe cuánto paga el cliente');
    if (amount > Number(payable)) return setError(`El abono supera lo que debe: ${formatBs(payable)}`);
    if (cash === null) return setOpeningCash(true);
    mutation.mutate(amount);
  };

  return (
    <>
      {!account ? (
        loadError ? (
          <ErrorAlert message={getErrorMessage(loadError)} />
        ) : (
          <Skeleton className="h-64" />
        )
      ) : (
        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="Debe" value={formatBs(account.balance)} className="text-lg" />
            <Stat label="Vencido" value={formatBs(account.overdue)} className={cn('text-lg', Number(account.overdue) > 0 && 'text-red-700')} />
            <Stat
              label="Límite"
              value={account.customer.creditEnabled ? `${formatBs(account.customer.creditLimit)} · ${account.customer.creditDays} días` : 'Sin crédito'}
            />
            <Stat label="Disponible" value={formatBs(account.available)} />
          </div>

          {paying && (
            <form
              className="grid gap-3 rounded-lg border border-sky-200 bg-sky-50/50 p-3"
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              <ErrorAlert message={error} />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Efectivo recibido (Bs)" htmlFor="payment-amount" required hint={`Hasta ${formatBs(payable)}`}>
                  <AmountInput id="payment-amount" value={value} onChange={setValue} autoFocus />
                </Field>
                <div className="grid content-start gap-3">
                  <Field label="Aplicar a">
                    <Select value={saleId} onValueChange={setSaleId}>
                      <SelectTrigger className="w-full bg-white" aria-label="Aplicar a">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={OLDEST}>La deuda más antigua primero</SelectItem>
                        {account.debts.map((d) => (
                          <SelectItem key={d.saleId} value={d.saleId}>
                            {saleNumber(d.number)} · debe {formatBs(d.balance)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Nota (opcional)" aria-label="Nota" maxLength={250} className="bg-white uppercase" />
                </div>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="outline" className="mr-auto" onClick={() => setValue(payable)}>
                  Paga todo
                </Button>
                <Button type="button" variant="ghost" onClick={resetForm} disabled={mutation.isPending}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={mutation.isPending}>
                  {mutation.isPending ? <Loader2 className="animate-spin" /> : <HandCoins />} Guardar abono
                </Button>
              </div>
            </form>
          )}

          {account.debts.length > 0 && (
            <div>
              <p className="mb-1 text-sm font-semibold">Ventas por pagar</p>
              <ul className="divide-y rounded-lg border text-sm">
                {account.debts.map((d) => (
                  <li key={d.saleId} className="flex items-center justify-between gap-3 px-3 py-2">
                    <div>
                      <p className="font-mono font-semibold">{saleNumber(d.number)}</p>
                      <p className="text-xs text-muted-foreground">
                        {d.location} · vence {formatDay(d.dueDate)}
                      </p>
                    </div>
                    {d.daysLate > 0 && <Tag className="ml-auto border-red-200 bg-red-50 text-red-700">{d.daysLate} día(s) de atraso</Tag>}
                    <div className="text-right tabular-nums">
                      <p className="font-semibold whitespace-nowrap">{formatBs(d.balance)}</p>
                      {d.balance !== d.credit && <p className="text-xs text-muted-foreground">de {formatBs(d.credit)}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <p className="mb-1 text-sm font-semibold">Estado de cuenta</p>
            {account.statement.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Todavía no tiene ventas a crédito.</p>
            ) : (
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-medium">Movimiento</th>
                      <th className="px-3 py-2 text-right font-medium">Monto (Bs)</th>
                      <th className="px-3 py-2 text-right font-medium">Saldo (Bs)</th>
                      <th className="w-10" />
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {/* Lo más reciente primero */}
                    {[...account.statement].reverse().map((e) => (
                      <tr key={`${e.type}-${e.number}`}>
                        <td className="px-3 py-2">
                          <p className="font-medium">{e.detail}</p>
                          <p className="text-xs text-muted-foreground">
                            <span className="font-mono">{e.number}</span> · {formatDateTime(e.date)} · {e.location}
                          </p>
                        </td>
                        <td className={cn('px-3 py-2 text-right font-semibold whitespace-nowrap tabular-nums', e.charge ? 'text-red-700' : 'text-emerald-700')}>
                          {e.charge ? `+ ${formatAmount(e.charge)}` : `− ${formatAmount(e.credit)}`}
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">{formatAmount(e.balance)}</td>
                        <td className="pr-2">
                          {e.type === 'PAYMENT' && (
                            <Button variant="ghost" size="icon-sm" onClick={() => downloadReceipt(account.customer.id, e.id, e.number)} aria-label="Recibo" title="Recibo (PDF)">
                              <FileDown />
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <DialogFooter className="gap-2 sm:justify-between">
            <Button variant="outline" onClick={() => void downloadFromApi(`/receivables/${account.customer.id}/pdf`, `estado-de-cuenta-${account.customer.name}.pdf`)}>
              <FileDown /> Estado de cuenta (PDF)
            </Button>
            {!paying && Number(account.balance) > 0 && (
              <Button onClick={() => setPaying(true)}>
                <HandCoins /> Registrar abono
              </Button>
            )}
          </DialogFooter>
        </div>
      )}
      <OpenCashDialog open={openingCash} onOpenChange={setOpeningCash} onOpened={() => setError(null)} />
      <Dialog open={!!receipt} onOpenChange={(o) => !o && setReceipt(null)}>
        <DialogContent className="sm:max-w-sm">
          {receipt && (
            <>
              <DialogHeader>
                <DialogTitle>Abono registrado</DialogTitle>
                <DialogDescription>
                  {receiptNumber(receipt.number)} · {formatBs(receipt.amount)} ·{' '}
                  {Number(receipt.balanceAfter) > 0 ? `queda debiendo ${formatBs(receipt.balanceAfter)}` : 'cuenta al día'}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={() => downloadReceipt(receipt.customerId, receipt.id, receiptNumber(receipt.number))}>
                  <FileDown /> Recibo (PDF)
                </Button>
                <Button onClick={() => setReceipt(null)}>Listo</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
