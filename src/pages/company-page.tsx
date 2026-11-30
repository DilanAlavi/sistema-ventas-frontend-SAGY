import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ImagePlus, Loader2, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ErrorAlert, Field, PageHeader } from '@/components/common';
import { useSuccessDialog } from '@/components/feedback/success-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useCompany } from '@/hooks/use-company';
import { api, getErrorMessage } from '@/lib/api';
import type { Company } from '@/types';

const schema = z.object({
  name: z.string().trim().min(1, 'El nombre es obligatorio').max(120),
  address: z.string().trim().max(250),
  phone: z.string().trim().regex(/^(\d{7,8})?$/, '7 u 8 dígitos'),
});
type FormValues = z.infer<typeof schema>;

const MAX_LOGO_SIZE = 256;

/** Reduce la imagen a 256px como máximo y la convierte en base64 (PNG) */
function resizeImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.type === 'image/svg+xml') {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
      return;
    }
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, MAX_LOGO_SIZE / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Imagen no válida'));
    };
    img.src = url;
  });
}

export function CompanyPage() {
  const { data: company, isLoading } = useCompany();
  const queryClient = useQueryClient();
  const showSuccess = useSuccessDialog();
  const fileRef = useRef<HTMLInputElement>(null);
  const [logo, setLogo] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (company) {
      reset({ name: company.name, address: company.address ?? '', phone: company.phone ?? '' });
      setLogo(company.logo);
    }
  }, [company, reset]);

  const logoChanged = (company?.logo ?? null) !== logo;

  const mutation = useMutation({
    mutationFn: async (v: FormValues) =>
      (
        await api.put<Company>('/company', {
          name: v.name,
          address: v.address || null,
          phone: v.phone || null,
          logo,
        })
      ).data,
    onSuccess: (saved) => {
      queryClient.setQueryData(['company'], saved);
      setServerError(null);
      showSuccess({ title: 'Información guardada', description: 'Los datos de la empresa se actualizaron.' });
    },
    onError: (e) => setServerError(getErrorMessage(e, 'No se pudo guardar')),
  });

  const onPickFile = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setServerError('El archivo debe ser una imagen');
      return;
    }
    try {
      setLogo(await resizeImage(file));
      setServerError(null);
    } catch {
      setServerError('No se pudo leer la imagen');
    }
  };

  return (
    <>
      <PageHeader
        title="Información de la empresa"
        description="Nombre, logo, dirección y teléfono. Se muestran en el menú y en el inicio de sesión."
      />

      {isLoading ? (
        <Skeleton className="h-96 max-w-3xl" />
      ) : (
        <Card className="max-w-3xl p-6">
          <form
            onSubmit={handleSubmit((v) => mutation.mutate(v))}
            className="grid gap-6 md:grid-cols-[200px_1fr]"
            noValidate
          >
            <div className="flex flex-col items-center gap-3">
              <div className="flex size-40 items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed bg-muted/40">
                {logo ? (
                  <img src={logo} alt="Logo" className="size-full object-contain p-2" />
                ) : (
                  <ImagePlus className="size-10 text-muted-foreground" />
                )}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="hidden"
                onChange={(e) => {
                  void onPickFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <div className="flex gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
                  <ImagePlus /> {logo ? 'Cambiar' : 'Subir logo'}
                </Button>
                {logo && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setLogo(null)}
                    aria-label="Quitar logo"
                  >
                    <Trash2 className="text-destructive" />
                  </Button>
                )}
              </div>
              <p className="text-center text-xs text-muted-foreground">PNG, JPG, WEBP o SVG</p>
            </div>

            <div className="grid content-start gap-4">
              <ErrorAlert message={serverError} />
              <Field label="Nombre de la empresa" htmlFor="name" error={errors.name?.message} required>
                <Input id="name" {...register('name')} />
              </Field>
              <Field label="Dirección" htmlFor="address" error={errors.address?.message}>
                <Input id="address" {...register('address')} />
              </Field>
              <Field label="Teléfono" htmlFor="phone" error={errors.phone?.message}>
                <Input id="phone" inputMode="numeric" maxLength={8} {...register('phone')} />
              </Field>
              <div className="flex justify-end pt-2">
                <Button type="submit" disabled={mutation.isPending || (!isDirty && !logoChanged)}>
                  {mutation.isPending && <Loader2 className="animate-spin" />}
                  Guardar cambios
                </Button>
              </div>
            </div>
          </form>
        </Card>
      )}
    </>
  );
}
