import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileDown, FileUp, Loader2, Pencil, Search, Upload, Wand2, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { useCurrentUser } from '@/auth/auth-context';
import { EmptyState, ErrorAlert, PageHeader, Pagination } from '@/components/common';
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
import { useCategories } from '@/hooks/use-catalogs';
import { useDebounce } from '@/hooks/use-debounce';
import { usePriceConfig } from '@/hooks/use-price-config';
import { api, getErrorMessage } from '@/lib/api';
import { downloadCsv, downloadFromApi } from '@/lib/download';
import { cn } from '@/lib/utils';
import type { PriceImportReport, PriceListResponse } from '@/types';
import { PriceEditorSheet } from './price-editor-sheet';

const ALL = 'all';
const PAGE_SIZE = 15;

function PriceImportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<PriceImportReport | null>(null);

  const mutation = useMutation({
    mutationFn: async (f: File) => {
      const form = new FormData();
      form.append('file', f);
      return (await api.post<PriceImportReport>('/prices/import', form, { timeout: 600_000 })).data;
    },
    onSuccess: async (r) => {
      setReport(r);
      await queryClient.invalidateQueries({ queryKey: ['prices'] });
    },
    onError: (e) => setError(getErrorMessage(e, 'No se pudo importar')),
  });

  const close = () => {
    if (mutation.isPending) return;
    onOpenChange(false);
    setTimeout(() => {
      setFile(null);
      setReport(null);
      setError(null);
    }, 200);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{report ? 'Resultado de la importación' : 'Importar precios desde Excel'}</DialogTitle>
          <DialogDescription>
            {report ? report.fileName : 'Usa el Excel exportado: cambia los precios y vuelve a subirlo.'}
          </DialogDescription>
        </DialogHeader>
        {!report ? (
          <div className="grid gap-4">
            <ul className="space-y-1 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
              <li>• Número = ese precio · <b>AUTO</b> = calculado desde la presentación mayor (redondeo hacia arriba).</li>
              <li>• Guion ( - ) = quitar el precio · vacío = no cambiar.</li>
              <li>• Los productos con errores no se cambian; los demás sí.</li>
            </ul>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="flex flex-col items-center gap-2 rounded-lg border-2 border-dashed p-6 text-sm hover:bg-muted/50"
            >
              <Upload className="size-7 text-muted-foreground" />
              {file ? <b>{file.name}</b> : 'Elige el archivo .xlsx'}
            </button>
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                e.target.value = '';
              }}
            />
            <ErrorAlert message={error} />
          </div>
        ) : (
          <div className="grid gap-3">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg border p-3">
                <p className="text-2xl font-semibold">{report.totalRows}</p>
                <p className="text-xs text-muted-foreground">Filas</p>
              </div>
              <div className="rounded-lg border border-emerald-200 p-3">
                <p className="text-2xl font-semibold text-emerald-600">{report.productsUpdated}</p>
                <p className="text-xs text-muted-foreground">Productos actualizados</p>
              </div>
              <div className="rounded-lg border border-red-200 p-3">
                <p className="text-2xl font-semibold text-red-600">{report.errors.length}</p>
                <p className="text-xs text-muted-foreground">Con errores</p>
              </div>
            </div>
            {report.errors.length > 0 && (
              <>
                <div className="max-h-60 overflow-y-auto rounded-lg border text-sm">
                  <ul className="divide-y">
                    {report.errors.map((e, i) => (
                      <li key={i} className="p-2.5">
                        <b>Fila {e.row}</b> <span className="font-mono text-xs">{e.code}</span>
                        <ul className="list-disc pl-5 text-xs text-red-700">
                          {e.errors.map((m, j) => (
                            <li key={j}>{m}</li>
                          ))}
                        </ul>
                      </li>
                    ))}
                  </ul>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="w-fit"
                  onClick={() =>
                    downloadCsv('errores-precios.csv', [
                      ['FILA', 'CODIGO', 'ERRORES'],
                      ...report.errors.map((e) => [e.row, e.code, e.errors.join(' | ')]),
                    ])
                  }
                >
                  <FileDown /> Descargar errores
                </Button>
              </>
            )}
          </div>
        )}
        <DialogFooter>
          {!report ? (
            <>
              <Button variant="outline" onClick={close} disabled={mutation.isPending}>
                Cancelar
              </Button>
              <Button onClick={() => file && mutation.mutate(file)} disabled={!file || mutation.isPending}>
                {mutation.isPending ? <Loader2 className="animate-spin" /> : <Upload />}
                {mutation.isPending ? 'Importando…' : 'Importar'}
              </Button>
            </>
          ) : (
            <Button onClick={close}>Listo</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PricesPage() {
  const user = useCurrentUser();
  const isAdmin = user.role === 'ADMIN';
  const { data: config } = usePriceConfig();
  const { data: categories = [] } = useCategories();
  const [zoneId, setZoneId] = useState('');
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState(ALL);
  const [priced, setPriced] = useState(ALL);
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const debouncedSearch = useDebounce(search);

  const params = {
    zoneId: isAdmin && zoneId ? zoneId : undefined,
    search: debouncedSearch || undefined,
    categoryId: categoryId === ALL ? undefined : categoryId,
    priced: priced === ALL ? undefined : priced,
    page,
    pageSize: PAGE_SIZE,
  };
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['prices', 'list', params],
    queryFn: async () => (await api.get<PriceListResponse>('/prices', { params })).data,
    placeholderData: keepPreviousData,
  });
  const lists = data?.lists ?? [];
  const zoneName = config?.zones.find((z) => z.id === data?.zoneId)?.name;
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };

  return (
    <>
      <PageHeader
        title="Lista de precios"
        description={
          isAdmin
            ? 'Precios por zona y tipo de cliente. Toca Editar para cambiar presentaciones, costos y precios.'
            : `Precios de la zona ${zoneName ?? 'de tu sede'}.`
        }
        actions={
          isAdmin && (
            <>
              <Button
                variant="outline"
                disabled={exporting}
                onClick={async () => {
                  setExporting(true);
                  try {
                    await downloadFromApi('/prices/export', 'precios.xlsx');
                  } finally {
                    setExporting(false);
                  }
                }}
              >
                {exporting ? <Loader2 className="animate-spin" /> : <FileDown />} Exportar Excel
              </Button>
              <Button variant="outline" onClick={() => setImportOpen(true)}>
                <FileUp /> Importar Excel
              </Button>
            </>
          )
        }
      />

      {data && !data.zoneId && (
        <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {isAdmin
            ? 'No hay zonas de precio. Créalas en Precios → Configuración.'
            : 'Tu sede no tiene zona de precios asignada. Pide al administrador que la configure.'}
        </p>
      )}

      <Card className="gap-0 overflow-hidden py-0">
        <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center">
          {isAdmin && config && (
            <div className="flex gap-1 rounded-lg border bg-muted/40 p-0.5">
              {config.zones
                .filter((z) => z.isActive)
                .map((z) => {
                  const active = (zoneId || data?.zoneId) === z.id;
                  return (
                    <button
                      key={z.id}
                      type="button"
                      onClick={() => reset(setZoneId)(z.id)}
                      className={cn(
                        'rounded-md px-3 py-1.5 text-sm font-medium transition',
                        active ? 'bg-sky-500 text-white shadow-sm' : 'hover:bg-sky-50',
                      )}
                    >
                      {z.name}
                    </button>
                  );
                })}
            </div>
          )}
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => reset(setSearch)(e.target.value)}
              placeholder="Buscar producto…"
              className="pl-9"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Select value={categoryId} onValueChange={reset(setCategoryId)}>
              <SelectTrigger className="w-full sm:w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todas las categorías</SelectItem>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={priced} onValueChange={reset(setPriced)}>
              <SelectTrigger className="w-full sm:w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todos</SelectItem>
                <SelectItem value="with">Con precio</SelectItem>
                <SelectItem value="without">Sin precio</SelectItem>
              </SelectContent>
            </Select>
            {(search || categoryId !== ALL || priced !== ALL) && (
              <Button
                variant="ghost"
                onClick={() => {
                  setSearch('');
                  setCategoryId(ALL);
                  setPriced(ALL);
                  setPage(1);
                }}
              >
                <X /> Limpiar
              </Button>
            )}
          </div>
        </div>

        <div className={cn('overflow-x-auto', isFetching && !isLoading && 'opacity-60 transition-opacity')}>
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Producto</th>
                <th className="px-3 py-2.5 font-medium">Presentación</th>
                {isAdmin && <th className="px-3 py-2.5 text-right font-medium">Costo</th>}
                {lists.map((l) => (
                  <th key={l.id} className="px-3 py-2.5 text-right font-medium whitespace-nowrap">
                    {l.name}
                  </th>
                ))}
                {isAdmin && <th className="w-10 px-3" />}
              </tr>
            </thead>
            <tbody>
              {isLoading &&
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={4 + lists.length} className="px-4 py-2">
                      <Skeleton className="h-10 w-full" />
                    </td>
                  </tr>
                ))}
              {data?.data.map((p) => {
                const rows = p.presentations.length ? p.presentations : [null];
                return rows.map((x, i) => (
                  <tr key={`${p.id}-${x?.id ?? 'none'}`} className={cn(i === 0 && 'border-t')}>
                    {i === 0 && (
                      <td rowSpan={rows.length} className="max-w-64 px-4 py-2 align-top">
                        <p className="font-mono text-xs text-muted-foreground">{p.code}</p>
                        <p className="font-medium">{p.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {p.brand.name}
                          {p.saleMultiple > 1 && ` · de ${p.saleMultiple} en ${p.saleMultiple}`}
                          {p.wholesaleClosedOnly && ' · mayor: solo cerrados'}
                        </p>
                      </td>
                    )}
                    {x ? (
                      <>
                        <td className="px-3 py-1.5 whitespace-nowrap">
                          <span className="font-medium">{x.name}</span>
                          {x.units && x.units > 1 && <span className="ml-1 text-xs text-muted-foreground">({x.units})</span>}
                        </td>
                        {isAdmin && (
                          <td className="px-3 py-1.5 text-right text-muted-foreground tabular-nums">{x.costPrice ?? '—'}</td>
                        )}
                        {lists.map((l) => {
                          const v = x.prices[l.id];
                          return (
                            <td key={l.id} className="px-3 py-1.5 text-right whitespace-nowrap tabular-nums">
                              {v ? (
                                <span className="inline-flex flex-col items-end leading-tight">
                                  <span
                                    className={cn(
                                      'font-semibold',
                                      v.inherited && 'font-normal text-muted-foreground',
                                      v.belowCost && 'text-red-600',
                                    )}
                                  >
                                    {v.mode === 'DERIVED' && <Wand2 className="mr-1 inline size-3 text-violet-500" />}
                                    {v.amount}
                                  </span>
                                  {x.units && x.units > 1 && v.perUnit && (
                                    <span className="text-[10px] text-muted-foreground">c/u {v.perUnit}</span>
                                  )}
                                </span>
                              ) : (
                                <span className="text-muted-foreground/50">—</span>
                              )}
                            </td>
                          );
                        })}
                      </>
                    ) : (
                      <td colSpan={(isAdmin ? 2 : 1) + lists.length} className="px-3 py-2 text-xs text-muted-foreground">
                        Sin presentaciones ni precios
                      </td>
                    )}
                    {isAdmin && i === 0 && (
                      <td rowSpan={rows.length} className="px-3 py-2 align-top">
                        <Button size="sm" variant="outline" onClick={() => setEditing(p.id)}>
                          <Pencil /> <span className="hidden xl:inline">Editar</span>
                        </Button>
                      </td>
                    )}
                  </tr>
                ));
              })}
            </tbody>
          </table>
          {!isLoading && data?.data.length === 0 && <EmptyState title="No se encontraron productos" />}
        </div>
        {data && data.total > 0 && (
          <Pagination
            page={data.page}
            totalPages={data.totalPages}
            total={data.total}
            pageSize={data.pageSize}
            onPageChange={setPage}
          />
        )}
      </Card>

      <p className="mt-3 text-xs text-muted-foreground">
        <Wand2 className="inline size-3 text-violet-500" /> calculado (redondeado hacia arriba) · en gris: usa el precio de
        otro tipo de cliente (respaldo) · en rojo: por debajo del costo.
      </p>

      {isAdmin && <PriceEditorSheet productId={editing} onClose={() => setEditing(null)} />}
      {isAdmin && <PriceImportDialog open={importOpen} onOpenChange={setImportOpen} />}
    </>
  );
}
