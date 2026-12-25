import { useMutation } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ErrorAlert, Field } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { api, getErrorMessage } from '@/lib/api';
import type { Supplier } from '@/types';
import { useRefreshPurchases } from './use-refresh-purchases';

const EMPTY = { name: '', documentNumber: '', phone: '', city: '', address: '', contact: '', notes: '' };
type Form = typeof EMPTY;

/** Crear o editar un proveedor */
export function SupplierFormDialog({
  open,
  onOpenChange,
  supplier,
  initialName,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  supplier?: Supplier | null;
  initialName?: string;
  onSaved?: (s: Supplier) => void;
}) {
  const refresh = useRefreshPurchases();
  const [form, setForm] = useState<Form>(EMPTY);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setForm(
      supplier
        ? (Object.fromEntries(Object.keys(EMPTY).map((k) => [k, supplier[k as keyof Form] ?? ''])) as Form)
        : { ...EMPTY, name: initialName ?? '' },
    );
    setError(null);
  }, [open, supplier, initialName]);

  const mutation = useMutation({
    mutationFn: async () => {
      const body = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim() || null]));
      return supplier
        ? (await api.patch<Supplier>(`/suppliers/${supplier.id}`, body)).data
        : (await api.post<Supplier>('/suppliers', body)).data;
    },
    onSuccess: async (saved) => {
      await refresh();
      onOpenChange(false);
      onSaved?.(saved);
    },
    onError: (e) => setError(getErrorMessage(e, 'No se pudo guardar el proveedor')),
  });
  const submit = () => {
    setError(null);
    if (!form.name.trim()) return setError('El nombre es obligatorio');
    if (form.phone.trim() && !/^\+?[\d\s-]{7,20}$/.test(form.phone.trim())) return setError('El celular no es válido');
    mutation.mutate();
  };
  const text = (key: keyof Form, maxLength: number) => ({
    value: form[key],
    maxLength,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value }),
    className: 'uppercase',
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !mutation.isPending && onOpenChange(o)}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{supplier ? 'Editar proveedor' : 'Nuevo proveedor'}</DialogTitle>
          <DialogDescription>Solo el nombre es obligatorio.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <ErrorAlert message={error} />
          <Field label="Nombre o razón social" htmlFor="supplier-name" required>
            <Input id="supplier-name" autoFocus {...text('name', 120)} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="NIT / CI" htmlFor="supplier-doc">
              <Input id="supplier-doc" {...text('documentNumber', 20)} />
            </Field>
            <Field label="Celular" htmlFor="supplier-phone">
              <Input id="supplier-phone" inputMode="tel" placeholder="70000000 o +56 9…" {...text('phone', 20)} />
            </Field>
            <Field label="Ciudad o país" htmlFor="supplier-city">
              <Input id="supplier-city" {...text('city', 80)} />
            </Field>
            <Field label="Persona de contacto" htmlFor="supplier-contact">
              <Input id="supplier-contact" {...text('contact', 120)} />
            </Field>
          </div>
          <Field label="Dirección" htmlFor="supplier-address">
            <Input id="supplier-address" {...text('address', 200)} />
          </Field>
          <Field label="Notas" htmlFor="supplier-notes">
            <Input id="supplier-notes" {...text('notes', 500)} />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={mutation.isPending}>
            {mutation.isPending && <Loader2 className="animate-spin" />}
            Guardar proveedor
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
