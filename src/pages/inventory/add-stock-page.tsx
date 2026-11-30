import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, PackagePlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useCurrentUser } from '@/auth/auth-context';
import { ErrorAlert, Field, PageHeader } from '@/components/common';
import { useSuccessDialog } from '@/components/feedback/success-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { api, getErrorMessage } from '@/lib/api';
import { LOCATION_TYPE_LABELS } from '@/lib/format';
import { canManageStock, fmt } from '@/lib/stock';
import { StockLinesEditor, lineBase, validateLines, type StockLine } from './stock-lines-editor';
import { useInventoryLocations } from './stock-page';

interface EntryResult {
  location: { id: string; name: string };
  items: { code: string; name: string; added: number; balance: number }[];
}

/** Añadir stock: varios productos a la vez (Admin en cualquier sede, Admin Sucursal en la suya) */
export function AddStockPage() {
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const showSuccess = useSuccessDialog();
  const { data: allLocations = [] } = useInventoryLocations();
  const locations = allLocations.filter((l) => canManageStock(user, l));

  const [locationId, setLocationId] = useState('');
  const [lines, setLines] = useState<StockLine[]>([]);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Admin Sucursal: su sede fija
  useEffect(() => {
    if (!locationId && locations.length === 1) setLocationId(locations[0].id);
  }, [locations, locationId]);

  const mutation = useMutation({
    mutationFn: async () =>
      (
        await api.post<EntryResult>('/inventory/entries', {
          locationId,
          note: note.trim() || null,
          items: lines.map((l) => ({ productId: l.product.id, quantity: Number(l.quantity), unit: l.unit })),
        })
      ).data,
    onSuccess: async (res) => {
      await queryClient.invalidateQueries({ queryKey: ['inventory'] });
      setLines([]);
      setNote('');
      showSuccess({
        title: 'Stock añadido correctamente',
        description: `${res.items.length} producto(s) en ${res.location.name}: ${res.items
          .map((i) => `${i.code} +${fmt(i.added)}`)
          .join(', ')}`,
      });
    },
    onError: (e) => setError(getErrorMessage(e, 'No se pudo añadir el stock')),
  });

  const submit = () => {
    setError(null);
    if (!locationId) return setError('Selecciona la sede');
    const msg = validateLines(lines, false);
    if (msg) return setError(msg);
    mutation.mutate();
  };

  const totalUnits = lines.reduce((s, l) => s + lineBase(l), 0);

  return (
    <>
      <PageHeader
        title="Añadir stock"
        description="Registra la mercadería que llegó. Puedes cargar varios productos a la vez, en piezas, paquetes o cajas."
      />
      <Card className="max-w-4xl gap-5 p-5 sm:p-6">
        <ErrorAlert message={error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Sede" required>
            <Select
              value={locationId || undefined}
              onValueChange={(v) => {
                setLocationId(v);
                setLines([]);
              }}
              disabled={locations.length <= 1}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Seleccionar sede" />
              </SelectTrigger>
              <SelectContent>
                {locations.map((l) => (
                  <SelectItem key={l.id} value={l.id}>
                    {l.name}
                    <span className="text-xs text-muted-foreground">{LOCATION_TYPE_LABELS[l.type]}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Nota" hint="Opcional: proveedor, factura, observación">
            <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={250} className="uppercase" />
          </Field>
        </div>

        <StockLinesEditor locationId={locationId} lines={lines} onChange={setLines} />

        <div className="flex flex-col items-stretch justify-between gap-3 border-t pt-4 sm:flex-row sm:items-center">
          <p className="text-sm text-muted-foreground">
            {lines.length} producto(s) · {fmt(totalUnits)} piezas/unidades en total
          </p>
          <Button size="lg" onClick={submit} disabled={mutation.isPending || lines.length === 0}>
            {mutation.isPending ? <Loader2 className="animate-spin" /> : <PackagePlus />}
            Registrar ingreso
          </Button>
        </div>
      </Card>
    </>
  );
}
