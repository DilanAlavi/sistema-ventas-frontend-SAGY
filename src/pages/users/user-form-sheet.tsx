import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { useAuth, useCurrentUser } from '@/auth/auth-context';
import { ErrorAlert, Field } from '@/components/common';
import { useSuccessDialog } from '@/components/feedback/success-dialog';
import { Button } from '@/components/ui/button';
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
import { api, getErrorMessage } from '@/lib/api';
import { CI_EXTENSIONS, LOCATION_TYPE_LABELS, ROLE_LABELS, fullName } from '@/lib/format';
import { assignableRoles } from '@/lib/permissions';
import type { CiExtension, LocationSummary, Role, User } from '@/types';

const ROLES = ['ADMIN', 'BRANCH_ADMIN', 'SELLER', 'INVENTORY'] as const;
const EXTENSIONS = ['LP', 'CB', 'SC', 'OR', 'PT', 'CH', 'TJ', 'BE', 'PD'] as const;

function buildSchema(isEdit: boolean) {
  return z.object({
    firstName: z.string().trim().min(1, 'El nombre es obligatorio').max(80),
    lastName: z.string().trim().min(1, 'El primer apellido es obligatorio').max(80),
    secondLastName: z.string().trim().max(80),
    ciNumber: z.string().trim().regex(/^\d{5,10}$/, 'Entre 5 y 10 dígitos'),
    ciComplement: z
      .string()
      .trim()
      .regex(/^([0-9A-Za-z]{1,2})?$/, 'Máximo 2 caracteres (ej: 1A)'),
    ciExtension: z.enum(EXTENSIONS, { message: 'Selecciona dónde se expidió' }),
    email: z.string().trim().email('Correo electrónico no válido'),
    phone: z.string().trim().regex(/^[67]\d{7}$/, '8 dígitos, empieza con 6 o 7'),
    address: z.string().trim().min(1, 'La dirección es obligatoria').max(250),
    username: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9._-]{3,30}$/, '3 a 30 caracteres: letras, números, . _ -'),
    password: isEdit
      ? z.string().refine((v) => v === '' || (v.length >= 8 && v.length <= 72), {
          message: 'Mínimo 8 caracteres',
        })
      : z.string().min(8, 'Mínimo 8 caracteres').max(72),
    role: z.enum(ROLES, { message: 'Selecciona un rol' }),
    locationId: z.string().min(1, 'Selecciona una sede'),
  });
}

type FormValues = z.infer<ReturnType<typeof buildSchema>>;

function toFormValues(user?: User | null): FormValues {
  return {
    firstName: user?.firstName ?? '',
    lastName: user?.lastName ?? '',
    secondLastName: user?.secondLastName ?? '',
    ciNumber: user?.ciNumber ?? '',
    ciComplement: user?.ciComplement ?? '',
    ciExtension: (user?.ciExtension ?? '') as CiExtension,
    email: user?.email ?? '',
    phone: user?.phone ?? '',
    address: user?.address ?? '',
    username: user?.username ?? '',
    password: '',
    role: (user?.role ?? '') as Role,
    locationId: user?.locationId ?? '',
  };
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="grid gap-4">
      <legend className="mb-1 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
        {title}
      </legend>
      {children}
    </fieldset>
  );
}

interface UserFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Usuario a editar; null/undefined = crear nuevo */
  user?: User | null;
}

export function UserFormSheet({ open, onOpenChange, user }: UserFormSheetProps) {
  const actor = useCurrentUser();
  const { refreshUser } = useAuth();
  const queryClient = useQueryClient();
  const showSuccess = useSuccessDialog();
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const isEdit = !!user;
  const isSelf = user?.id === actor.id;

  const { data: locations = [] } = useQuery({
    queryKey: ['locations', 'options'],
    queryFn: async () => (await api.get<LocationSummary[]>('/locations/options')).data,
    enabled: open,
  });

  const form = useForm<FormValues>({
    resolver: zodResolver(buildSchema(isEdit)),
    defaultValues: toFormValues(user),
  });
  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isDirty },
  } = form;

  useEffect(() => {
    if (open) {
      reset(toFormValues(user));
      setServerError(null);
      setShowPassword(false);
    }
  }, [open, user, reset]);

  // El Admin Sucursal solo puede asignar su propia sede
  useEffect(() => {
    if (open && !isEdit && actor.role === 'BRANCH_ADMIN') {
      setValue('locationId', actor.locationId);
    }
  }, [open, isEdit, actor, setValue]);

  const roleOptions = isSelf ? [actor.role] : assignableRoles(actor.role);
  // El Admin Sucursal no puede asignar almacenes
  const locationOptions =
    actor.role === 'BRANCH_ADMIN'
      ? locations.filter((l) => l.type !== 'WAREHOUSE')
      : locations;

  const mutation = useMutation({
    mutationFn: async (values: FormValues) => {
      const payload: Record<string, unknown> = {
        ...values,
        secondLastName: values.secondLastName || null,
        ciComplement: values.ciComplement ? values.ciComplement.toUpperCase() : null,
      };
      if (!values.password) delete payload.password;
      if (isSelf) {
        delete payload.role;
        delete payload.locationId;
      }
      const res = isEdit
        ? await api.patch<User>(`/users/${user.id}`, payload)
        : await api.post<User>('/users', payload);
      return res.data;
    },
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: ['users'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      if (isSelf) await refreshUser();
      onOpenChange(false);
      showSuccess({
        title: isEdit ? 'Usuario actualizado' : 'Usuario guardado correctamente',
        description: `${fullName(saved)} (@${saved.username}) ${
          isEdit ? 'fue actualizado.' : 'ya puede ingresar al sistema.'
        }`,
      });
    },
    onError: (e) => setServerError(getErrorMessage(e, 'No se pudo guardar el usuario')),
  });

  return (
    <Sheet open={open} onOpenChange={(o) => !mutation.isPending && onOpenChange(o)}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
        <SheetHeader className="border-b px-6 py-5">
          <SheetTitle className="text-lg">
            {isEdit ? (isSelf ? 'Editar mis datos' : 'Editar usuario') : 'Nuevo usuario'}
          </SheetTitle>
          <SheetDescription>
            {isEdit
              ? `Modifica los datos de ${fullName(user)}.`
              : 'Completa los datos para crear el acceso al sistema.'}
          </SheetDescription>
        </SheetHeader>

        <form
          id="user-form"
          onSubmit={handleSubmit((v) => mutation.mutate(v))}
          className="flex-1 space-y-7 overflow-y-auto px-6 py-6"
          noValidate
        >
          <ErrorAlert message={serverError} />

          <Section title="Datos personales">
            <Field label="Nombre(s)" htmlFor="firstName" error={errors.firstName?.message} required>
              <Input id="firstName" {...register('firstName')} aria-invalid={!!errors.firstName} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Primer apellido" htmlFor="lastName" error={errors.lastName?.message} required>
                <Input id="lastName" {...register('lastName')} aria-invalid={!!errors.lastName} />
              </Field>
              <Field
                label="Segundo apellido"
                htmlFor="secondLastName"
                error={errors.secondLastName?.message}
                hint="Opcional"
              >
                <Input id="secondLastName" {...register('secondLastName')} />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-[1fr_90px_1fr]">
              <Field label="Carnet de identidad" htmlFor="ciNumber" error={errors.ciNumber?.message} required>
                <Input
                  id="ciNumber"
                  inputMode="numeric"
                  {...register('ciNumber')}
                  aria-invalid={!!errors.ciNumber}
                />
              </Field>
              <Field label="Compl." htmlFor="ciComplement" error={errors.ciComplement?.message}>
                <Input
                  id="ciComplement"
                  placeholder="1A"
                  maxLength={2}
                  className="uppercase"
                  {...register('ciComplement')}
                />
              </Field>
              <Field label="Expedido en" error={errors.ciExtension?.message} required>
                <Controller
                  control={control}
                  name="ciExtension"
                  render={({ field }) => (
                    <Select value={field.value || undefined} onValueChange={field.onChange}>
                      <SelectTrigger className="w-full" aria-invalid={!!errors.ciExtension}>
                        <SelectValue placeholder="Seleccionar" />
                      </SelectTrigger>
                      <SelectContent>
                        {CI_EXTENSIONS.map((e) => (
                          <SelectItem key={e.value} value={e.value}>
                            {e.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
            </div>
          </Section>

          <Section title="Contacto">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Correo electrónico" htmlFor="email" error={errors.email?.message} required>
                <Input id="email" type="email" {...register('email')} aria-invalid={!!errors.email} />
              </Field>
              <Field label="Celular" htmlFor="phone" error={errors.phone?.message} required>
                <Input
                  id="phone"
                  inputMode="numeric"
                  maxLength={8}
                  placeholder="70000000"
                  {...register('phone')}
                  aria-invalid={!!errors.phone}
                />
              </Field>
            </div>
            <Field label="Dirección (dónde vive)" htmlFor="address" error={errors.address?.message} required>
              <Input
                id="address"
                placeholder="Zona, calle y número"
                {...register('address')}
                aria-invalid={!!errors.address}
              />
            </Field>
          </Section>

          <Section title="Acceso al sistema">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Usuario" htmlFor="username" error={errors.username?.message} required>
                <Input
                  id="username"
                  autoComplete="off"
                  className="lowercase"
                  {...register('username')}
                  aria-invalid={!!errors.username}
                />
              </Field>
              <Field
                label={isEdit ? 'Nueva contraseña' : 'Contraseña'}
                htmlFor="password"
                error={errors.password?.message}
                hint={isEdit ? 'Déjalo vacío para no cambiarla' : undefined}
                required={!isEdit}
              >
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    className="pr-10"
                    {...register('password')}
                    aria-invalid={!!errors.password}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Rol"
                error={errors.role?.message}
                hint={isSelf ? 'No puedes cambiar tu propio rol' : undefined}
                required
              >
                <Controller
                  control={control}
                  name="role"
                  render={({ field }) => (
                    <Select
                      value={field.value || undefined}
                      onValueChange={field.onChange}
                      disabled={isSelf}
                    >
                      <SelectTrigger className="w-full" aria-invalid={!!errors.role}>
                        <SelectValue placeholder="Seleccionar rol" />
                      </SelectTrigger>
                      <SelectContent>
                        {roleOptions.map((r) => (
                          <SelectItem key={r} value={r}>
                            {ROLE_LABELS[r]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
              <Field
                label="Sede"
                error={errors.locationId?.message}
                hint={
                  isSelf
                    ? 'No puedes cambiar tu propia sede'
                    : actor.role === 'BRANCH_ADMIN'
                      ? 'Solo puedes asignar tu sede'
                      : undefined
                }
                required
              >
                <Controller
                  control={control}
                  name="locationId"
                  render={({ field }) => (
                    <Select
                      value={field.value || undefined}
                      onValueChange={field.onChange}
                      disabled={isSelf || actor.role === 'BRANCH_ADMIN'}
                    >
                      <SelectTrigger className="w-full" aria-invalid={!!errors.locationId}>
                        <SelectValue placeholder="Seleccionar sede">
                          {(isSelf || actor.role === 'BRANCH_ADMIN') &&
                          !locationOptions.some((l) => l.id === field.value)
                            ? (user?.location.name ?? actor.location.name)
                            : undefined}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {locationOptions.map((l) => (
                          <SelectItem key={l.id} value={l.id}>
                            {l.name}
                            <span className="text-xs text-muted-foreground">
                              {LOCATION_TYPE_LABELS[l.type]}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
            </div>
          </Section>
        </form>

        <SheetFooter className="flex-row justify-end gap-2 border-t px-6 py-4">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={mutation.isPending}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            form="user-form"
            disabled={mutation.isPending || (isEdit && !isDirty)}
          >
            {mutation.isPending && <Loader2 className="animate-spin" />}
            {isEdit ? 'Guardar cambios' : 'Crear usuario'}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
