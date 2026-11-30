import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
  XCircle,
} from 'lucide-react';
import { useRef, useState, type DragEvent } from 'react';
import { ErrorAlert } from '@/components/common';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api, getErrorMessage } from '@/lib/api';
import { downloadCsv, downloadFromApi } from '@/lib/download';
import { cn } from '@/lib/utils';
import type { ImportReport } from '@/types';

export function ImportDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [downloading, setDownloading] = useState(false);

  const reset = () => {
    setFile(null);
    setError(null);
    setReport(null);
  };

  const mutation = useMutation({
    mutationFn: async (f: File) => {
      const form = new FormData();
      form.append('file', f);
      return (
        await api.post<ImportReport>('/products/import', form, { timeout: 180_000 })
      ).data;
    },
    onSuccess: async (r) => {
      setReport(r);
      await queryClient.invalidateQueries({ queryKey: ['products'] });
      await queryClient.invalidateQueries({ queryKey: ['catalogs'] });
    },
    onError: (e) => setError(getErrorMessage(e, 'No se pudo importar el archivo')),
  });

  const pick = (f?: File | null) => {
    setError(null);
    if (!f) return;
    if (!/\.xlsx$/i.test(f.name)) {
      setError('El archivo debe ser .xlsx (Excel)');
      return;
    }
    if (f.size > 5 * 1024 * 1024) {
      setError('El archivo supera los 5 MB');
      return;
    }
    setFile(f);
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    pick(e.dataTransfer.files?.[0]);
  };

  const downloadTemplate = async () => {
    setDownloading(true);
    try {
      await downloadFromApi('/products/import/template', 'plantilla-productos.xlsx');
    } catch (e) {
      setError(getErrorMessage(e, 'No se pudo descargar la plantilla'));
    } finally {
      setDownloading(false);
    }
  };

  const downloadErrors = () => {
    if (!report) return;
    downloadCsv(`errores-importacion-${new Date().toISOString().slice(0, 10)}.csv`, [
      ['FILA', 'CODIGO', 'NOMBRE', 'ERRORES'],
      ...report.errors.map((e) => [e.row, e.code, e.name, e.errors.join(' | ')]),
    ]);
  };

  const close = (o: boolean) => {
    if (mutation.isPending) return;
    onOpenChange(o);
    if (!o) setTimeout(reset, 200);
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{report ? 'Resultado de la importación' : 'Importar productos desde Excel'}</DialogTitle>
          <DialogDescription>
            {report
              ? report.fileName
              : 'Sube muchos productos de una vez, con su empaque incluido.'}
          </DialogDescription>
        </DialogHeader>

        {!report ? (
          <div className="grid gap-5">
            {/* Paso 1 */}
            <div className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary">
                1
              </div>
              <div className="flex-1 text-sm">
                <p className="font-medium">Descarga la plantilla</p>
                <p className="text-muted-foreground">
                  Trae las columnas correctas, listas de categorías, ejemplos e instrucciones.
                </p>
              </div>
              <Button variant="outline" onClick={() => void downloadTemplate()} disabled={downloading}>
                {downloading ? <Loader2 className="animate-spin" /> : <Download />}
                Plantilla
              </Button>
            </div>

            {/* Paso 2 */}
            <div className="flex gap-3 rounded-lg border p-4">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary">
                2
              </div>
              <div className="flex-1 text-sm">
                <p className="font-medium">Sube el Excel lleno</p>
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={onDrop}
                  onClick={() => inputRef.current?.click()}
                  className={cn(
                    'mt-3 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-6 text-center transition',
                    dragging ? 'border-primary bg-primary/5' : 'hover:bg-muted/50',
                  )}
                >
                  {file ? (
                    <>
                      <FileSpreadsheet className="size-8 text-emerald-600" />
                      <p className="font-medium">{file.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {(file.size / 1024).toFixed(0)} KB · haz clic para cambiar
                      </p>
                    </>
                  ) : (
                    <>
                      <Upload className="size-8 text-muted-foreground" />
                      <p>
                        Arrastra el archivo aquí o <span className="font-medium text-primary">elígelo</span>
                      </p>
                      <p className="text-xs text-muted-foreground">Solo .xlsx · máximo 5 MB · hasta 5000 filas</p>
                    </>
                  )}
                </div>
                <input
                  ref={inputRef}
                  type="file"
                  accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  className="hidden"
                  onChange={(e) => {
                    pick(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </div>
            </div>

            <ul className="space-y-1 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
              <li>• Todo se convierte a MAYÚSCULAS.</li>
              <li>• Los códigos repetidos (en el archivo o ya existentes) se rechazan.</li>
              <li>• Las filas con error no se suben; el resto sí. Verás el detalle al terminar.</li>
            </ul>

            <ErrorAlert message={error} />
          </div>
        ) : (
          <ImportResult report={report} onDownloadErrors={downloadErrors} />
        )}

        <DialogFooter>
          {!report ? (
            <>
              <Button variant="outline" onClick={() => close(false)} disabled={mutation.isPending}>
                Cancelar
              </Button>
              <Button onClick={() => file && mutation.mutate(file)} disabled={!file || mutation.isPending}>
                {mutation.isPending ? <Loader2 className="animate-spin" /> : <Upload />}
                {mutation.isPending ? 'Importando…' : 'Importar'}
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={reset}>
                Importar otro archivo
              </Button>
              <Button onClick={() => close(false)}>Listo</Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ImportResult({
  report,
  onDownloadErrors,
}: {
  report: ImportReport;
  onDownloadErrors: () => void;
}) {
  const allOk = report.failed === 0;
  return (
    <div className="grid gap-4">
      <div
        className={cn(
          'flex items-center gap-3 rounded-lg border p-4',
          allOk ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50',
        )}
      >
        {allOk ? (
          <CheckCircle2 className="size-8 shrink-0 text-emerald-600" />
        ) : (
          <AlertTriangle className="size-8 shrink-0 text-amber-600" />
        )}
        <div className="text-sm">
          <p className="font-semibold">
            {allOk
              ? `¡Listo! Se importaron los ${report.created} productos.`
              : `Se importaron ${report.created} de ${report.totalRows} productos.`}
          </p>
          {!allOk && (
            <p className="text-muted-foreground">
              {report.failed} fila(s) tienen errores y no se subieron. Corrígelas y vuelve a importarlas.
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg border p-3">
          <p className="text-2xl font-semibold">{report.totalRows}</p>
          <p className="text-xs text-muted-foreground">Filas leídas</p>
        </div>
        <div className="rounded-lg border border-emerald-200 p-3">
          <p className="text-2xl font-semibold text-emerald-600">{report.created}</p>
          <p className="text-xs text-muted-foreground">Subidos</p>
        </div>
        <div className="rounded-lg border border-red-200 p-3">
          <p className="text-2xl font-semibold text-red-600">{report.failed}</p>
          <p className="text-xs text-muted-foreground">Con errores</p>
        </div>
      </div>

      {report.newBrands.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Marcas nuevas creadas: <span className="font-medium text-foreground">{report.newBrands.join(', ')}</span>
        </p>
      )}

      <Tabs defaultValue={report.failed ? 'errors' : 'created'}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TabsList>
            <TabsTrigger value="errors">No subidos ({report.failed})</TabsTrigger>
            <TabsTrigger value="created">Subidos ({report.created})</TabsTrigger>
          </TabsList>
          {report.failed > 0 && (
            <Button variant="outline" size="sm" onClick={onDownloadErrors}>
              <Download /> Descargar errores
            </Button>
          )}
        </div>
        <TabsContent value="errors">
          <div className="max-h-72 overflow-y-auto rounded-lg border">
            {report.errors.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted-foreground">Ninguna fila con errores 🎉</p>
            ) : (
              <ul className="divide-y text-sm">
                {report.errors.map((e) => (
                  <li key={e.row} className="flex gap-3 p-3">
                    <XCircle className="mt-0.5 size-4 shrink-0 text-red-500" />
                    <div className="min-w-0">
                      <p className="font-medium">
                        Fila {e.row}
                        {e.code && <span className="ml-2 font-mono text-xs">{e.code}</span>}
                        {e.name && <span className="ml-2 text-muted-foreground">{e.name}</span>}
                      </p>
                      <ul className="mt-0.5 list-disc pl-4 text-xs text-red-700">
                        {e.errors.map((msg, i) => (
                          <li key={i}>{msg}</li>
                        ))}
                      </ul>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </TabsContent>
        <TabsContent value="created">
          <div className="max-h-72 overflow-y-auto rounded-lg border">
            {report.createdItems.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted-foreground">No se subió ningún producto.</p>
            ) : (
              <ul className="divide-y text-sm">
                {report.createdItems.map((c) => (
                  <li key={c.row} className="flex items-center gap-3 p-2.5">
                    <CheckCircle2 className="size-4 shrink-0 text-emerald-500" />
                    <span className="w-14 shrink-0 text-xs text-muted-foreground">Fila {c.row}</span>
                    <span className="font-mono text-xs">{c.code}</span>
                    <span className="min-w-0 flex-1 truncate">{c.name}</span>
                    <span className="hidden font-mono text-xs text-muted-foreground sm:inline">{c.barcode}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
