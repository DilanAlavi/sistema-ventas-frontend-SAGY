import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useCurrentUser } from '@/auth/auth-context';
import { ErrorAlert, Field } from '@/components/common';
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
import { usePriceConfig } from '@/hooks/use-price-config';
import { api, getErrorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { Customer } from '@/types';

/** Crear o editar un cliente (nombre, CI/NIT, celular y tipo de cliente) */
export function CustomerFormDialog({
  open,
  onOpenChange,
  customer,
  initialName,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  customer?: Customer | null;
  initialName?: string;
  onSaved?: (c: Customer) => void;
}) {
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const { data: config } = usePriceConfig();
  const isAdmin = user.role === 'ADMIN';
  // Los precios Plus solo los asigna el Admin
  const lists = (config?.lists ?? []).filter((l) => l.isActive && (isAdmin || !l.isSpecial));
  const lockedPlus = !isAdmin && !!customer?.priceList.isSpecial;
  const [name, setName] = useState('');
  const [doc, setDoc] = useState('');
  const [phone, setPhone] = useState('');
  const [listId, setListId] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(customer?.name ?? initialName ?? '');
    setDoc(customer?.documentNumber ?? '');
    setPhone(customer?.phone ?? '');
    setListId(customer?.priceListId ?? '');
    setIsActive(customer?.isActive ?? true);
    setError(null);
  }, [open, customer, initialName]);

  const mutation = useMutation({
    mutationFn: async () => {
      const body = {
        name: name.trim().toUpperCase(),
        documentNumber: doc.trim() ? doc.trim().toUpperCase() : null,
        phone: phone.trim() || null,
        ...(lockedPlus ? {} : { priceListId: listId }),
        ...(customer && user.role === 'ADMIN' ? { isActive } : {}),
      };
      return customer
        ? (await api.patch<Customer>(`/customers/${customer.id}`, body)).data
        : (await api.post<Customer>('/customers', body)).data;
    },
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: ['customers'] });
      onOpenChange(false);
      onSaved?.(saved);
    },
    onError: (e) => setError(getErrorMessage(e, 'No se pudo guardar el cliente')),
  });

  const submit = () => {
    setError(null);
    if (!name.trim()) return setError('El nombre es obligatorio');
    if (!listId && !lockedPlus) return setError('Elige el tipo de cliente');
    if (phone && !/^\d{7,8}$/.test(phone)) return setError('El celular debe tener 7 u 8 dígitos');
    mutation.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !mutation.isPending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{customer ? 'Editar cliente' : 'Nuevo cliente'}</DialogTitle>
          <DialogDescription>El tipo de cliente define qué precios paga.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <ErrorAlert message={error} />
          <Field label="Nombre o razón social" required>
            <Input value={name} onChange={(e) => setName(e.target.value)} className="uppercase" autoFocus maxLength={120} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="CI / NIT">
              <Input value={doc} onChange={(e) => setDoc(e.target.value)} className="uppercase" maxLength={20} />
            </Field>
            <Field label="Celular">
              <Input
                value={phone}
                inputMode="numeric"
                maxLength={8}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
              />
            </Field>
          </div>
          <Field label="Tipo de cliente" required>
            {lockedPlus ? (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                <b>{customer?.priceList.name}</b> · precio Plus asignado por el Administrador
              </p>
            ) : (
            <div className="grid grid-cols-2 gap-2">
              {lists.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => setListId(l.id)}
                  className={cn(
                    'rounded-lg border px-3 py-2 text-sm font-medium transition',
                    listId === l.id ? 'border-sky-500 bg-sky-500 text-white' : 'hover:bg-sky-50',
                  )}
                >
                  {l.name}
                  {(l.isWholesale || l.isSpecial) && (
                    <span className={cn('block text-[10px] font-normal', listId === l.id ? 'text-sky-50' : 'text-muted-foreground')}>
                      {l.isSpecial ? 'plus' : 'mayorista'}
                    </span>
                  )}
                </button>
              ))}
            </div>
            )}
          </Field>
          {customer && user.role === 'ADMIN' && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="size-4 accent-sky-500" />
              Cliente activo
            </label>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={mutation.isPending}>
            {mutation.isPending && <Loader2 className="animate-spin" />}
            Guardar cliente
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
