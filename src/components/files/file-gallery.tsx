import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, FileText, ImageOff, Loader2, Star, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useCurrentUser } from '@/auth/auth-context';
import { ErrorAlert } from '@/components/common';
import { ConfirmDialog } from '@/components/feedback/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { api, getErrorMessage } from '@/lib/api';
import { formatDateTime, fullName } from '@/lib/format';
import { prepareFile } from '@/lib/images';
import { cn } from '@/lib/utils';
import type { FileKind, StoredFile } from '@/types';

/** Comprime y sube un archivo */
export async function uploadFile(kind: FileKind, ownerId: string, file: File) {
  const ready = await prepareFile(file, kind !== 'PRODUCT_IMAGE');
  const form = new FormData();
  form.append('kind', kind);
  form.append('ownerId', ownerId);
  form.append('file', ready.file, ready.name);
  if (ready.thumb) form.append('thumb', ready.thumb, 'miniatura.jpg');
  await api.post('/files', form);
}

/** Fotos y documentos de un producto, una compra o un pago: ver, subir y borrar */
export function FileGallery({
  kind,
  ownerId,
  title,
  hint,
  canEdit,
}: {
  kind: FileKind;
  ownerId: string;
  title: string;
  hint?: string;
  canEdit: boolean;
}) {
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<StoredFile | null>(null);
  const [deleting, setDeleting] = useState<StoredFile | null>(null);
  const isProduct = kind === 'PRODUCT_IMAGE';

  const { data, isLoading, error: loadError } = useQuery({
    queryKey: ['files', kind, ownerId],
    queryFn: async () =>
      (await api.get<{ configured: boolean; files: StoredFile[] }>('/files', { params: { kind, ownerId } })).data,
  });

  const run = async (action: () => Promise<unknown>, fallback: string) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(getErrorMessage(e, e instanceof Error && !('isAxiosError' in e) ? e.message : fallback));
    } finally {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['files', kind, ownerId] }),
        queryClient.invalidateQueries({ queryKey: isProduct ? ['products'] : ['supplier-payments'] }),
      ]);
      setBusy(false);
    }
  };
  const upload = (files: File[]) =>
    run(async () => {
      for (const f of files) await uploadFile(kind, ownerId, f);
    }, 'No se pudo subir el archivo');

  const files = data?.files ?? [];
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">{title}</p>
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
        {canEdit && data?.configured && (
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? <Loader2 className="animate-spin" /> : <Camera />} {isProduct ? 'Subir foto' : 'Subir foto o PDF'}
          </Button>
        )}
        <input
          ref={input}
          type="file"
          multiple
          hidden
          aria-label={title}
          accept={isProduct ? 'image/jpeg,image/png,image/webp' : 'image/jpeg,image/png,image/webp,application/pdf'}
          onChange={(e) => {
            const chosen = [...(e.target.files ?? [])];
            e.target.value = '';
            if (chosen.length) void upload(chosen);
          }}
        />
      </div>
      <ErrorAlert message={error ?? (loadError ? getErrorMessage(loadError) : null)} />
      {data && !data.configured ? (
        <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
          Las fotos todavía no están configuradas en el servidor (Supabase Storage).
        </p>
      ) : isLoading ? (
        <Loader2 className="size-4 animate-spin text-muted-foreground" />
      ) : files.length === 0 ? (
        <p className="rounded-lg border border-dashed p-3 text-center text-sm text-muted-foreground">Sin archivos</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {files.map((f) => (
            <li key={f.id}>
              <button
                type="button"
                onClick={() => setViewing(f)}
                title={f.name}
                className={cn(
                  'relative flex size-20 flex-col items-center justify-center gap-1 overflow-hidden rounded-lg border bg-white text-[10px] text-muted-foreground hover:ring-2 hover:ring-sky-300',
                  f.isMain && 'border-sky-500 ring-1 ring-sky-500',
                )}
              >
                {f.thumbUrl ? (
                  <img src={f.thumbUrl} alt={f.name} className="size-full object-cover" />
                ) : (
                  <>
                    {f.mimeType === 'application/pdf' ? <FileText className="size-6 text-red-600" /> : <ImageOff className="size-6" />}
                    <span className="w-full truncate px-1 text-center">{f.name}</span>
                  </>
                )}
                {f.isMain && <span className="absolute inset-x-0 bottom-0 bg-sky-600 py-0.5 text-center text-white">Principal</span>}
              </button>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-3xl">
          {viewing && (
            <>
              <DialogTitle className="truncate pr-6">{viewing.name}</DialogTitle>
              <DialogDescription>
                {viewing.user && `${fullName(viewing.user)} · `}
                {formatDateTime(viewing.createdAt)} · {Math.max(1, Math.round(viewing.size / 1024))} KB
              </DialogDescription>
              {!viewing.url ? (
                <p className="py-10 text-center text-sm text-muted-foreground">No se pudo cargar. Intenta de nuevo en un momento.</p>
              ) : viewing.mimeType === 'application/pdf' ? (
                <Button asChild variant="outline">
                  <a href={viewing.url} target="_blank" rel="noreferrer">
                    <FileText /> Abrir PDF
                  </a>
                </Button>
              ) : (
                <img src={viewing.url} alt={viewing.name} className="mx-auto max-h-[65svh] rounded-lg object-contain" />
              )}
              {canEdit && (
                <div className="flex flex-wrap justify-end gap-2">
                  {isProduct && !viewing.isMain && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setViewing(null);
                        void run(() => api.patch(`/files/${viewing.id}/main`), 'No se pudo cambiar la foto principal');
                      }}
                    >
                      <Star /> Usar como principal
                    </Button>
                  )}
                  {(isProduct || user.role === 'ADMIN' || viewing.user?.id === user.id) && (
                    <Button
                      type="button"
                      variant="outline"
                      className="text-destructive"
                      onClick={() => {
                        setDeleting(viewing);
                        setViewing(null);
                      }}
                    >
                      <Trash2 /> Borrar
                    </Button>
                  )}
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="¿Borrar este archivo?"
        description={`${deleting?.name ?? ''} dejará de verse. Queda registrado en auditoría.`}
        confirmLabel="Borrar"
        destructive
        onConfirm={() => {
          const f = deleting!;
          setDeleting(null);
          void run(() => api.delete(`/files/${f.id}`), 'No se pudo borrar');
        }}
      />
    </section>
  );
}
