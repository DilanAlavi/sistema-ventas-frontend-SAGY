import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Barcode, Box, Loader2, Package, Puzzle, X } from 'lucide-react';
import { useEffect, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { useCurrentUser } from '@/auth/auth-context';
import { ErrorAlert, Field, StatusBadge } from '@/components/common';
import { FileGallery } from '@/components/files/file-gallery';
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
import { useBrands, useCategories } from '@/hooks/use-catalogs';
import { api, getErrorMessage } from '@/lib/api';
import { formatDateTime, fullName } from '@/lib/format';
import { PACKAGING_TYPE_HINTS, PACKAGING_TYPE_LABELS, packagingType } from '@/lib/packaging';
import { cn } from '@/lib/utils';
import type { PackagingType, Product } from '@/types';
import { ProductPurchases } from '../purchases/product-purchases';
import { PackagingChain } from './packaging-chain';

const upper = (s: string) => s.trim().replace(/\s+/g, ' ').toUpperCase();
const CODE_REGEX = /^[A-Z0-9Ñ](?:[A-Z0-9Ñ ._/-]{0,38}[A-Z0-9Ñ])?$/;

const qty = z
  .string()
  .trim()
  .refine((v) => v === '' || /^\d+$/.test(v), 'Solo números enteros')
  .refine((v) => v === '' || (Number(v) > 0 && Number(v) <= 1_000_000), 'Debe ser mayor a 0');

const schema = z
  .object({
    code: z
      .string()
      .transform(upper)
      .pipe(z.string().min(1, 'El código es obligatorio').regex(CODE_REGEX, 'Letras, números, espacio, punto, guion o / (máx. 40)')),
    name: z.string().transform(upper).pipe(z.string().min(1, 'El nombre es obligatorio').max(150)),
    brandName: z.string().transform(upper).pipe(z.string().min(1, 'La marca es obligatoria').max(80)),
    categoryId: z.string().min(1, 'Selecciona una categoría'),
    baseUnit: z.enum(['PIEZA', 'UNIDAD']),
    packaging: z.enum(['BOX_PACKAGE', 'BOX', 'PACKAGE', 'NONE']),
    unitsPerPackage: qty,
    packagesPerBox: qty,
    unitsPerBox: qty,
  })
  .superRefine((v, ctx) => {
    const need = (field: 'unitsPerPackage' | 'packagesPerBox' | 'unitsPerBox') => {
      if (!v[field]) ctx.addIssue({ code: 'custom', path: [field], message: 'Obligatorio para este empaque' });
    };
    if (v.packaging === 'BOX_PACKAGE') {
      need('unitsPerPackage');
      need('packagesPerBox');
    }
    if (v.packaging === 'PACKAGE') need('unitsPerPackage');
    if (v.packaging === 'BOX') need('unitsPerBox');
  });

type FormInput = z.input<typeof schema>;
type FormOutput = z.output<typeof schema>;

function toForm(p?: Product | null): FormInput {
  return {
    code: p?.code ?? '',
    name: p?.name ?? '',
    brandName: p?.brand.name ?? '',
    categoryId: p?.categoryId ?? '',
    baseUnit: p?.baseUnit ?? 'PIEZA',
    packaging: p ? packagingType(p) : 'NONE',
    unitsPerPackage: p?.unitsPerPackage ? String(p.unitsPerPackage) : '',
    packagesPerBox: p?.packagesPerBox ? String(p.packagesPerBox) : '',
    unitsPerBox: p?.unitsPerBox ? String(p.unitsPerBox) : '',
  };
}

const PACKAGING_ICONS: Record<PackagingType, typeof Box> = {
  BOX_PACKAGE: Box,
  BOX: Box,
  PACKAGE: Package,
  NONE: Puzzle,
};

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

/** Campo de "chips" para los nombres alternativos */
function AltNamesInput({
  value,
  onChange,
  disabled,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const parts = draft.split(/[;,]/).map(upper).filter(Boolean);
    const next = [...value];
    for (const p of parts) if (!next.includes(p)) next.push(p);
    onChange(next.slice(0, 15));
    setDraft('');
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',' || e.key === ';') {
      e.preventDefault();
      add();
    } else if (e.key === 'Backspace' && !draft && value.length) {
      onChange(value.slice(0, -1));
    }
  };
  return (
    <div
      className={cn(
        'flex min-h-9 flex-wrap items-center gap-1.5 rounded-md border bg-transparent px-2 py-1.5 shadow-xs',
        disabled && 'opacity-60',
      )}
    >
      {value.map((v) => (
        <span
          key={v}
          className="inline-flex items-center gap-1 rounded-md bg-secondary px-2 py-0.5 text-xs font-medium"
        >
          {v}
          {!disabled && (
            <button
              type="button"
              onClick={() => onChange(value.filter((x) => x !== v))}
              className="rounded text-muted-foreground hover:text-destructive"
              aria-label={`Quitar ${v}`}
            >
              <X className="size-3" />
            </button>
          )}
        </span>
      ))}
      {!disabled && (
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKey}
          onBlur={() => draft && add()}
          placeholder={value.length ? '' : 'Escribe y presiona Enter'}
          className="min-w-32 flex-1 bg-transparent px-1 text-sm uppercase outline-none placeholder:normal-case placeholder:text-muted-foreground"
        />
      )}
    </div>
  );
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product?: Product | null;
  /** Solo lectura (para quienes no pueden editar) */
  readOnly?: boolean;
}

export function ProductFormSheet({ open, onOpenChange, product, readOnly }: Props) {
  const queryClient = useQueryClient();
  const showSuccess = useSuccessDialog();
  const [serverError, setServerError] = useState<string | null>(null);
  const [altNames, setAltNames] = useState<string[]>([]);
  const isEdit = !!product;
  const isAdmin = useCurrentUser().role === 'ADMIN';
  const [tab, setTab] = useState<'data' | 'photos' | 'purchases'>('data');

  const { data: categories = [] } = useCategories(open);
  const { data: brands = [] } = useBrands(open && !readOnly);

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormInput, unknown, FormOutput>({
    resolver: zodResolver(schema),
    defaultValues: toForm(product),
  });

  useEffect(() => {
    if (open) {
      reset(toForm(product));
      setAltNames(product?.alternativeNames ?? []);
      setServerError(null);
      setTab('data');
    }
  }, [open, product, reset]);

  const watched = useWatch({ control });
  const pkg = (watched.packaging ?? 'NONE') as PackagingType;
  const n = (v?: string) => (v && /^\d+$/.test(v) && Number(v) > 0 ? Number(v) : null);
  const preview = {
    baseUnit: (watched.baseUnit ?? 'PIEZA') as 'PIEZA' | 'UNIDAD',
    unitsPerPackage: pkg === 'BOX_PACKAGE' || pkg === 'PACKAGE' ? n(watched.unitsPerPackage) : null,
    packagesPerBox: pkg === 'BOX_PACKAGE' ? n(watched.packagesPerBox) : null,
    unitsPerBox:
      pkg === 'BOX_PACKAGE'
        ? (n(watched.unitsPerPackage) ?? 0) * (n(watched.packagesPerBox) ?? 0) || null
        : pkg === 'BOX'
          ? n(watched.unitsPerBox)
          : null,
  };
  const unitWord = preview.baseUnit === 'PIEZA' ? 'piezas' : 'unidades';

  // Categorías activas + la actual (aunque esté desactivada)
  const categoryOptions = categories.filter(
    (c) => c.isActive || c.id === product?.categoryId,
  );

  const mutation = useMutation({
    mutationFn: async (v: FormOutput) => {
      const num = (s: string) => (s ? Number(s) : null);
      const payload = {
        code: v.code,
        name: v.name,
        alternativeNames: altNames,
        brandName: v.brandName,
        categoryId: v.categoryId,
        baseUnit: v.baseUnit,
        unitsPerPackage:
          v.packaging === 'BOX_PACKAGE' || v.packaging === 'PACKAGE' ? num(v.unitsPerPackage) : null,
        packagesPerBox: v.packaging === 'BOX_PACKAGE' ? num(v.packagesPerBox) : null,
        unitsPerBox: v.packaging === 'BOX' ? num(v.unitsPerBox) : null,
      };
      return isEdit
        ? (await api.patch<Product>(`/products/${product.id}`, payload)).data
        : (await api.post<Product>('/products', payload)).data;
    },
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: ['products'] });
      await queryClient.invalidateQueries({ queryKey: ['catalogs'] });
      onOpenChange(false);
      showSuccess({
        title: isEdit ? 'Producto actualizado' : 'Producto guardado correctamente',
        description: `${saved.code} · ${saved.name}${isEdit ? '' : ` — código de barras ${saved.barcode}`}`,
      });
    },
    onError: (e) => setServerError(getErrorMessage(e, 'No se pudo guardar el producto')),
  });

  return (
    <Sheet open={open} onOpenChange={(o) => !mutation.isPending && onOpenChange(o)}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
        <SheetHeader className="border-b px-6 py-5">
          <SheetTitle className="text-lg">
            {readOnly ? 'Detalle del producto' : isEdit ? 'Editar producto' : 'Nuevo producto'}
          </SheetTitle>
          <SheetDescription>
            {isEdit
              ? `${product.code} · ${product.name}`
              : 'Todo se guarda en MAYÚSCULAS. El código de barras se genera solo. Las fotos se suben después de guardar.'}
          </SheetDescription>
        </SheetHeader>

        {isEdit && (
          <div role="tablist" className="flex gap-1 border-b px-6">
            {(
              [
                ['data', 'Datos'],
                ['photos', 'Fotos'],
                ...(isAdmin ? [['purchases', 'Compras'] as const] : []),
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={tab === value}
                onClick={() => setTab(value)}
                className={cn(
                  '-mb-px border-b-2 px-3 py-2.5 text-sm font-medium',
                  tab === value ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {product && tab !== 'data' && (
          <div className="flex-1 overflow-y-auto px-6 py-6">
            {tab === 'photos' ? (
              <FileGallery
                kind="PRODUCT_IMAGE"
                ownerId={product.id}
                title="Fotos del producto"
                hint="La principal se ve en Productos, en la caja y en el catálogo."
                canEdit={!readOnly}
              />
            ) : (
              <ProductPurchases productId={product.id} />
            )}
          </div>
        )}

        {/* Se oculta en vez de quitarse: así no se pierde lo escrito al cambiar de pestaña */}
        <form
          id="product-form"
          onSubmit={handleSubmit((v) => mutation.mutate(v))}
          className={cn('flex-1 space-y-7 overflow-y-auto px-6 py-6', tab !== 'data' && 'hidden')}
          noValidate
        >
          <ErrorAlert message={serverError} />

          {isEdit && (
            <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/40 p-3">
              <div className="flex items-center gap-3">
                <Barcode className="size-8 text-muted-foreground" />
                <div>
                  <p className="text-xs text-muted-foreground">Código de barras (EAN-13)</p>
                  <p className="font-mono text-lg font-semibold tracking-widest">{product.barcode}</p>
                </div>
              </div>
              <StatusBadge active={product.isActive} />
            </div>
          )}

          <fieldset disabled={readOnly} className="space-y-7">
            <Section title="Datos del producto">
              <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
                <Field label="Código" htmlFor="code" error={errors.code?.message} required>
                  <Input id="code" className="font-mono uppercase" placeholder="COD-PVC-12" {...register('code')} />
                </Field>
                <Field label="Nombre" htmlFor="name" error={errors.name?.message} required>
                  <Input id="name" className="uppercase" placeholder='CODO PVC 1/2"' {...register('name')} />
                </Field>
              </div>
              <Field
                label="Nombres alternativos"
                hint="Otros nombres con los que lo buscan los clientes. Presiona Enter para agregar."
              >
                <AltNamesInput value={altNames} onChange={setAltNames} disabled={readOnly} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Marca"
                  htmlFor="brandName"
                  error={errors.brandName?.message}
                  hint={readOnly ? undefined : 'Si no existe, se crea automáticamente'}
                  required
                >
                  <Input
                    id="brandName"
                    list="brand-options"
                    autoComplete="off"
                    className="uppercase"
                    {...register('brandName')}
                  />
                  <datalist id="brand-options">
                    {brands
                      .filter((b) => b.isActive)
                      .map((b) => (
                        <option key={b.id} value={b.name} />
                      ))}
                  </datalist>
                </Field>
                <Field label="Categoría" error={errors.categoryId?.message} required>
                  <Controller
                    control={control}
                    name="categoryId"
                    render={({ field }) => (
                      <Select value={field.value || undefined} onValueChange={field.onChange} disabled={readOnly}>
                        <SelectTrigger className="w-full" aria-invalid={!!errors.categoryId}>
                          <SelectValue placeholder="Seleccionar" />
                        </SelectTrigger>
                        <SelectContent>
                          {categoryOptions.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </Field>
              </div>
            </Section>

            <Section title="Empaque">
              <Field label="Unidad base">
                <Controller
                  control={control}
                  name="baseUnit"
                  render={({ field }) => (
                    <div className="grid grid-cols-2 gap-2">
                      {(['PIEZA', 'UNIDAD'] as const).map((u) => (
                        <button
                          type="button"
                          key={u}
                          onClick={() => field.onChange(u)}
                          className={cn(
                            'rounded-lg border px-3 py-2 text-sm font-medium transition',
                            field.value === u
                              ? 'border-primary bg-primary/5 text-primary ring-1 ring-primary'
                              : 'hover:bg-muted',
                          )}
                        >
                          {u}
                        </button>
                      ))}
                    </div>
                  )}
                />
              </Field>

              <Field label="¿Cómo viene?">
                <Controller
                  control={control}
                  name="packaging"
                  render={({ field }) => (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {(['BOX_PACKAGE', 'BOX', 'PACKAGE', 'NONE'] as const).map((t) => {
                        const Icon = PACKAGING_ICONS[t];
                        const active = field.value === t;
                        return (
                          <button
                            type="button"
                            key={t}
                            onClick={() => field.onChange(t)}
                            className={cn(
                              'flex items-start gap-3 rounded-lg border p-3 text-left transition',
                              active ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'hover:bg-muted',
                            )}
                          >
                            <Icon className={cn('mt-0.5 size-5 shrink-0', active ? 'text-primary' : 'text-muted-foreground')} />
                            <span>
                              <span className="block text-sm font-medium">{PACKAGING_TYPE_LABELS[t]}</span>
                              <span className="block text-xs text-muted-foreground">{PACKAGING_TYPE_HINTS[t]}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                />
              </Field>

              {(pkg === 'BOX_PACKAGE' || pkg === 'PACKAGE') && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field
                    label={`${unitWord[0].toUpperCase()}${unitWord.slice(1)} por paquete`}
                    htmlFor="unitsPerPackage"
                    error={errors.unitsPerPackage?.message}
                    required
                  >
                    <Input id="unitsPerPackage" inputMode="numeric" placeholder="50" {...register('unitsPerPackage')} />
                  </Field>
                  {pkg === 'BOX_PACKAGE' && (
                    <Field
                      label="Paquetes por caja"
                      htmlFor="packagesPerBox"
                      error={errors.packagesPerBox?.message}
                      required
                    >
                      <Input id="packagesPerBox" inputMode="numeric" placeholder="17" {...register('packagesPerBox')} />
                    </Field>
                  )}
                </div>
              )}
              {pkg === 'BOX' && (
                <Field
                  label={`${unitWord[0].toUpperCase()}${unitWord.slice(1)} por caja`}
                  htmlFor="unitsPerBox"
                  error={errors.unitsPerBox?.message}
                  className="sm:max-w-[50%]"
                  required
                >
                  <Input id="unitsPerBox" inputMode="numeric" placeholder="1" {...register('unitsPerBox')} />
                </Field>
              )}

              <div className="rounded-lg border border-dashed bg-muted/30 p-4">
                <p className="mb-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  Vista previa
                </p>
                <PackagingChain product={preview} size="md" />
              </div>
            </Section>
          </fieldset>

          {isEdit && (
            <p className="text-xs text-muted-foreground">
              Creado el {formatDateTime(product.createdAt)}
              {product.createdBy ? ` por ${fullName(product.createdBy)}` : ''} · Última modificación{' '}
              {formatDateTime(product.updatedAt)}
            </p>
          )}
        </form>

        <SheetFooter className="flex-row justify-end gap-2 border-t px-6 py-4">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
            {readOnly || tab !== 'data' ? 'Cerrar' : 'Cancelar'}
          </Button>
          {!readOnly && tab === 'data' && (
            <Button type="submit" form="product-form" disabled={mutation.isPending}>
              {mutation.isPending && <Loader2 className="animate-spin" />}
              {isEdit ? 'Guardar cambios' : 'Crear producto'}
            </Button>
          )}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
