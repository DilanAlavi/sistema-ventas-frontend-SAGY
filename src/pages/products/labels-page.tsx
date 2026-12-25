import { useQuery } from '@tanstack/react-query';
import JsBarcode from 'jsbarcode';
import { BookOpen, Loader2, Minus, Plus, Printer, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { PageHeader } from '@/components/common';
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
import { useCategories } from '@/hooks/use-catalogs';
import { useCompany } from '@/hooks/use-company';
import { CATALOG_PER_PAGE, downloadCatalogPdf } from '@/lib/catalog-pdf';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { Paginated, Product } from '@/types';

const ALL = 'all';
/** Hoja carta: 3 columnas × 10 filas de 2⅝" × 1" (formato estándar de etiquetas) */
const PER_PAGE = 30;

type LabelProduct = Pick<Product, 'id' | 'code' | 'name' | 'barcode' | 'category' | 'brand' | 'imageUrl'>;

/** Todos los productos activos (se piden de a 100) */
function useAllProducts() {
  return useQuery({
    queryKey: ['products', 'labels-all'],
    queryFn: async () => {
      const all: LabelProduct[] = [];
      for (let page = 1; page < 200; page++) {
        const { data } = await api.get<Paginated<Product>>('/products', {
          params: { status: 'active', page, pageSize: 100, sortBy: 'code' },
        });
        all.push(...data.data);
        if (page >= data.totalPages) break;
      }
      return all;
    },
    staleTime: 60_000,
  });
}

const svgCache = new Map<string, string>();
/** SVG del código de barras (EAN-13; si no es válido, Code 128) */
function barcodeSvg(code: string) {
  const cached = svgCache.get(code);
  if (cached) return cached;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const opts = { width: 1.5, height: 34, fontSize: 12, margin: 0, textMargin: 1, font: 'monospace' };
  try {
    JsBarcode(svg, code, { ...opts, format: 'EAN13', flat: true });
  } catch {
    JsBarcode(svg, code, { ...opts, format: 'CODE128' });
  }
  svg.removeAttribute('width');
  svg.removeAttribute('height');
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  const html = svg.outerHTML;
  svgCache.set(code, html);
  return html;
}

function Label({ p }: { p: LabelProduct }) {
  const svg = useMemo(() => barcodeSvg(p.barcode), [p.barcode]);
  return (
    <div className="label-cell">
      <div className="label-name">{p.name}</div>
      <div className="label-code">{p.code}</div>
      <div className="label-barcode" dangerouslySetInnerHTML={{ __html: svg }} />
    </div>
  );
}

function Sheets({ labels }: { labels: LabelProduct[] }) {
  const pages: LabelProduct[][] = [];
  for (let i = 0; i < labels.length; i += PER_PAGE) pages.push(labels.slice(i, i + PER_PAGE));
  return (
    <>
      {pages.map((page, i) => (
        <div key={i} className="label-sheet">
          {page.map((p, j) => (
            <Label key={`${p.id}-${j}`} p={p} />
          ))}
        </div>
      ))}
    </>
  );
}

export function LabelsPage() {
  const { data: products = [], isLoading } = useAllProducts();
  const { data: categories = [] } = useCategories();
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState(ALL);
  const [copies, setCopies] = useState<Record<string, number>>({});
  const [defaultCopies, setDefaultCopies] = useState(1);
  const [printing, setPrinting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const { data: company } = useCompany();

  const filtered = products.filter((p) => {
    if (categoryId !== ALL && p.category.id !== categoryId) return false;
    if (!search.trim()) return true;
    const t = search.trim().toUpperCase();
    return p.code.includes(t) || p.name.includes(t) || p.barcode.includes(t) || p.brand.name.includes(t);
  });
  const copiesOf = (id: string) => copies[id] ?? defaultCopies;

  // Lista final de etiquetas (cada producto repetido según sus copias)
  const labels = filtered.flatMap((p) => Array.from({ length: copiesOf(p.id) }, () => p));
  const pages = Math.ceil(labels.length / PER_PAGE);

  // Imprimir: se dibujan todas las hojas solo al momento de imprimir
  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(false);
    window.addEventListener('afterprint', done);
    const t = setTimeout(() => window.print(), 300);
    return () => {
      clearTimeout(t);
      window.removeEventListener('afterprint', done);
    };
  }, [printing]);

  // Catálogo: los productos filtrados (sin copias), uno por fila
  const catalogPages = Math.ceil(filtered.length / CATALOG_PER_PAGE);
  const downloadCatalog = async () => {
    setDownloading(true);
    try {
      const items = filtered.map((p) => ({
        code: p.code,
        name: p.name,
        barcode: p.barcode,
        brand: p.brand.name,
        category: p.category.name,
        imageUrl: p.imageUrl,
      }));
      await downloadCatalogPdf(items, company?.name);
    } finally {
      setDownloading(false);
    }
  };

  const setCopy = (id: string, n: number) => setCopies((c) => ({ ...c, [id]: Math.max(0, Math.min(99, n)) }));

  return (
    <>
      <PageHeader
        title="Etiquetas de código de barras"
        description="Imprime en hoja carta (30 etiquetas por hoja) o guarda como PDF desde la ventana de impresión."
        actions={
          <div className="flex flex-col items-stretch gap-2 sm:items-end">
            <Button onClick={() => setPrinting(true)} disabled={labels.length === 0 || printing}>
              {printing ? <Loader2 className="animate-spin" /> : <Printer />}
              Imprimir / PDF ({labels.length} etiquetas · {pages} hoja{pages === 1 ? '' : 's'})
            </Button>
            <Button variant="outline" onClick={downloadCatalog} disabled={filtered.length === 0 || downloading}>
              {downloading ? <Loader2 className="animate-spin" /> : <BookOpen />}
              Descargar catálogo ({filtered.length} productos · {catalogPages} hoja{catalogPages === 1 ? '' : 's'})
            </Button>
          </div>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_auto]">
        <Card className="gap-0 overflow-hidden py-0">
          <div className="flex flex-col gap-2 border-b p-4 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filtrar productos…" className="pl-9" />
            </div>
            <Select value={categoryId} onValueChange={setCategoryId}>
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
            <div className="flex items-center gap-2 text-sm">
              <span className="whitespace-nowrap text-muted-foreground">Copias c/u</span>
              <Input
                inputMode="numeric"
                value={String(defaultCopies)}
                onChange={(e) => {
                  setDefaultCopies(Math.max(0, Math.min(99, Number(e.target.value.replace(/\D/g, '')) || 0)));
                  setCopies({});
                }}
                className="w-16 text-center"
              />
            </div>
          </div>
          <div className="max-h-[60svh] divide-y overflow-y-auto">
            {isLoading ? (
              <div className="flex items-center justify-center gap-2 p-10 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Cargando productos…
              </div>
            ) : (
              filtered.map((p) => (
                <div key={p.id} className={cn('flex items-center gap-3 px-4 py-2', copiesOf(p.id) === 0 && 'opacity-50')}>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{p.name}</p>
                    <p className="font-mono text-xs text-muted-foreground">
                      {p.code} · {p.barcode}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button size="icon-xs" variant="outline" onClick={() => setCopy(p.id, copiesOf(p.id) - 1)} aria-label="Menos">
                      <Minus />
                    </Button>
                    <span className="w-7 text-center text-sm tabular-nums">{copiesOf(p.id)}</span>
                    <Button size="icon-xs" variant="outline" onClick={() => setCopy(p.id, copiesOf(p.id) + 1)} aria-label="Más">
                      <Plus />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
          <p className="border-t px-4 py-2 text-xs text-muted-foreground">
            {filtered.length} producto(s) · {labels.length} etiqueta(s)
          </p>
        </Card>

        {/* Vista previa de la primera hoja */}
        <div>
          <p className="mb-2 text-sm font-medium">Vista previa (hoja 1)</p>
          <div className="label-preview overflow-hidden rounded-lg border bg-white shadow-sm">
            <Sheets labels={labels.slice(0, PER_PAGE)} />
          </div>
        </div>
      </div>

      {printing && createPortal(<div id="labels-print"><Sheets labels={labels} /></div>, document.body)}
    </>
  );
}
