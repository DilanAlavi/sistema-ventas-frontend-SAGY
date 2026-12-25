import { useMutation } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ErrorAlert, Field } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { api, getErrorMessage } from '@/lib/api';
import { useRefreshPurchases } from './use-refresh-purchases';

/** Anular una compra, un pago o una cotización: siempre con motivo */
export function ReasonDialog({
  open,
  onClose,
  title,
  description,
  url,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  url: string;
  /** Qué recargar al terminar (sin enviar: las compras) */
  onSaved?: () => Promise<unknown>;
}) {
  const refresh = useRefreshPurchases();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setReason('');
    setError(null);
  }, [open]);
  const mutation = useMutation({
    mutationFn: async () => api.post(url, { reason: reason.trim() }),
    onSuccess: async () => {
      await (onSaved ?? refresh)();
      onClose();
    },
    onError: (e) => setError(getErrorMessage(e, 'No se pudo anular')),
  });
  return (
    <Dialog open={open} onOpenChange={(o) => !o && !mutation.isPending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <ErrorAlert message={error} />
        <Field label="Motivo" htmlFor="cancel-reason" required>
          <Input id="cancel-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={250} autoFocus className="uppercase" />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>
            Volver
          </Button>
          <Button variant="destructive" onClick={() => mutation.mutate()} disabled={mutation.isPending || !reason.trim()}>
            {mutation.isPending && <Loader2 className="animate-spin" />} Anular
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
