import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, MapPin, Pencil, Phone, Plus, Search, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { useCurrentUser } from '@/auth/auth-context';
import { EmptyState, ErrorAlert, Field, PageHeader, StatusBadge, Tag } from '@/components/common';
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
import { useDebounce } from '@/hooks/use-debounce';
import { api, getErrorMessage } from '@/lib/api';
import { LOCATION_TYPE_BADGE_CLASS, LOCATION_TYPE_LABELS } from '@/lib/format';
import type { Location, LocationType } from '@/types';

const ALL = 'all';
const TYPES = ['HEADQUARTERS', 'BRANCH', 'WAREHOUSE'] as const;

const schema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{2,15}$/, '2 a 15 caracteres: letras, números o guion (ej: SUC-C)'),
  name: z.string().trim().min(1, 'El nombre es obligatorio').max(80),
  type: z.enum(TYPES, { message: 'Selecciona el tipo' }),
  address: z.string().trim().max(250),
  phone: z.string().trim().regex(/^(\d{7,8})?$/, '7 u 8 dígitos'),
  isActive: z.enum(['true', 'false']),
});
type FormValues = z.infer<typeof schema>;

function LocationFormDialog({
  open,
  onOpenChange,
  location,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  location: Location | null;
}) {
  const queryClient = useQueryClient();
  const showSuccess = useSuccessDialog();
  const [serverError, setServerError] = useState<string | null>(null);
  const isEdit = !!location;

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    reset({
      code: location?.code ?? '',
      name: location?.name ?? '',
      type: (location?.type ?? '') as LocationType,
      address: location?.address ?? '',
      phone: location?.phone ?? '',
      isActive: location?.isActive === false ? 'false' : 'true',
    });
  }, [open, location, reset]);

  const mutation = useMutation({
    mutationFn: async (v: FormValues) => {
      const payload = {
        code: v.code,
        name: v.name,
        type: v.type,
        address: v.address || null,
        phone: v.phone || null,
        ...(isEdit ? { isActive: v.isActive === 'true' } : {}),
      };
      return isEdit
        ? (await api.patch<Location>(`/locations/${location.id}`, payload)).data
        : (await api.post<Location>('/locations', payload)).data;
    },
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: ['locations'] });
      onOpenChange(false);
      showSuccess({
        title: isEdit ? 'Sede actualizada' : 'Sede guardada correctamente',
        description: `${saved.name} (${LOCATION_TYPE_LABELS[saved.type]})`,
      });
    },
    onError: (e) => setServerError(getErrorMessage(e, 'No se pudo guardar la sede')),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !mutation.isPending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Editar sede' : 'Nueva sede'}</DialogTitle>
          <DialogDescription>Centrales, sucursales y almacenes son independientes.</DialogDescription>
        </DialogHeader>
        <form
          id="location-form"
          onSubmit={handleSubmit((v) => mutation.mutate(v))}
          className="grid gap-4"
          noValidate
        >
          <ErrorAlert message={serverError} />
          <div className="grid gap-4 sm:grid-cols-[140px_1fr]">
            <Field label="Código" htmlFor="code" error={errors.code?.message} required>
              <Input id="code" className="uppercase" placeholder="SUC-C" {...register('code')} />
            </Field>
            <Field label="Nombre" htmlFor="name" error={errors.name?.message} required>
              <Input id="name" placeholder="Sucursal C" {...register('name')} />
            </Field>
          </div>
          <Field label="Tipo" error={errors.type?.message} required>
            <Controller
              control={control}
              name="type"
              render={({ field }) => (
                <Select value={field.value || undefined} onValueChange={field.onChange}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Seleccionar tipo" />
                  </SelectTrigger>
                  <SelectContent>
                    {TYPES.map((t) => (
                      <SelectItem key={t} value={t}>
                        {LOCATION_TYPE_LABELS[t]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
          <Field label="Dirección" htmlFor="address" error={errors.address?.message}>
            <Input id="address" {...register('address')} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Teléfono" htmlFor="phone" error={errors.phone?.message}>
              <Input id="phone" inputMode="numeric" maxLength={8} {...register('phone')} />
            </Field>
            {isEdit && (
              <Field label="Estado">
                <Controller
                  control={control}
                  name="isActive"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="true">Activa</SelectItem>
                        <SelectItem value="false">Inactiva</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
            )}
          </div>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
            Cancelar
          </Button>
          <Button type="submit" form="location-form" disabled={mutation.isPending}>
            {mutation.isPending && <Loader2 className="animate-spin" />}
            {isEdit ? 'Guardar cambios' : 'Crear sede'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function LocationsPage() {
  const actor = useCurrentUser();
  const isAdmin = actor.role === 'ADMIN';
  const [search, setSearch] = useState('');
  const [type, setType] = useState<string>(ALL);
  const debouncedSearch = useDebounce(search);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Location | null>(null);

  const params = {
    search: debouncedSearch || undefined,
    type: type === ALL ? undefined : type,
  };
  const { data: locations, isLoading } = useQuery({
    queryKey: ['locations', 'list', params],
    queryFn: async () => (await api.get<Location[]>('/locations', { params })).data,
  });

  return (
    <>
      <PageHeader
        title="Sedes"
        description={
          isAdmin ? 'Centrales, sucursales y almacenes de la empresa.' : 'Información de tu sede.'
        }
        actions={
          isAdmin && (
            <Button
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              <Plus /> Nueva sede
            </Button>
          )
        }
      />

      {isAdmin && (
        <div className="mb-4 flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nombre, código o dirección…"
              className="bg-card pl-9"
            />
          </div>
          <Select value={type} onValueChange={setType}>
            <SelectTrigger className="w-full bg-card sm:w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todos los tipos</SelectItem>
              {TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  {LOCATION_TYPE_LABELS[t]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-44" />
          ))}
        </div>
      ) : !locations?.length ? (
        <Card>
          <EmptyState title="No se encontraron sedes" />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {locations.map((l) => (
            <Card key={l.id} className={`gap-3 p-5 ${!l.isActive ? 'opacity-60' : ''}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-mono text-xs text-muted-foreground">{l.code}</p>
                  <h3 className="truncate text-lg font-semibold">{l.name}</h3>
                </div>
                <Tag className={LOCATION_TYPE_BADGE_CLASS[l.type]}>{LOCATION_TYPE_LABELS[l.type]}</Tag>
              </div>
              <div className="space-y-1.5 text-sm text-muted-foreground">
                <p className="flex items-center gap-2">
                  <MapPin className="size-4 shrink-0" /> {l.address || 'Sin dirección'}
                </p>
                <p className="flex items-center gap-2">
                  <Phone className="size-4 shrink-0" /> {l.phone || 'Sin teléfono'}
                </p>
                <p className="flex items-center gap-2">
                  <Users className="size-4 shrink-0" /> {l._count?.users ?? 0} usuario(s) activo(s)
                </p>
              </div>
              <div className="mt-auto flex items-center justify-between pt-2">
                <StatusBadge active={l.isActive} />
                {isAdmin && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setEditing(l);
                      setFormOpen(true);
                    }}
                  >
                    <Pencil /> Editar
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {isAdmin && (
        <LocationFormDialog open={formOpen} onOpenChange={setFormOpen} location={editing} />
      )}
    </>
  );
}
