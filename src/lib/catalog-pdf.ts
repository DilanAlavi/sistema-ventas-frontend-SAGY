import JsBarcode from 'jsbarcode';

/**
 * Catálogo de productos en hoja carta para escanear con la cámara del celular.
 *
 * Formato pensado para el ayudante:
 *  - Una sola columna: nombre a la izquierda, código de barras a la derecha.
 *  - 10 productos por hoja, filas de 24 mm: entre un código y el siguiente
 *    quedan ~7 mm en blanco, así la cámara lee uno solo a la vez.
 *  - Orden alfabético y, dentro de cada producto, por medida (1/2", 3/4", 1", 1 1/2"…).
 *  - Código EAN-13 de ~45 mm × 13 mm (un poco más grande que el de un producto
 *    común), con márgenes blancos a los lados y barras vectoriales nítidas.
 */
export type CatalogItem = {
  code: string;
  name: string;
  barcode: string;
  brand?: string;
  category?: string;
  /** Foto principal (JPG); sin foto, el nombre ocupa ese lugar */
  imageUrl?: string | null;
};

const PAGE_W = 215.9; // carta, en mm
const MARGIN_X = 14;
const TOP = 30; // debajo del encabezado
export const CATALOG_PER_PAGE = 10;
const ROW_H = 24;
const BAR_H = 13;
const PHOTO = 20; // lado del recuadro de la foto
const BAR_MAX_W = 48;
const BAR_BOX_W = 62; // espacio del código (incluye zona blanca)

type Encoding = { data: string; text?: string };

/** Módulos (1 = barra) del código: EAN-13 y, si no es válido, Code 128 */
function encode(code: string): string {
  const target: { encodings?: Encoding[] } = {};
  try {
    JsBarcode(target, code, { format: 'EAN13', flat: true });
  } catch {
    JsBarcode(target, code, { format: 'CODE128' });
  }
  return (target.encodings ?? []).map((e) => e.data).join('');
}

/** Clave de orden: las medidas (1/2, 1 1/2, 3…) se comparan por su valor */
function sortKey(name: string) {
  return name.replace(
    /(\d+ )?(\d+)\/(\d+)|\d+(\.\d+)?/g,
    (m, whole?: string, num?: string, den?: string) => {
      const value = num ? (whole ? Number(whole) : 0) + Number(num) / Number(den) : Number(m);
      return value.toFixed(3).padStart(10, '0');
    },
  );
}

interface Photo {
  data: Uint8Array;
  width: number;
  height: number;
}

/** Descarga las fotos de a pocas; la que falle se omite y el catálogo sale igual */
async function loadPhotos(items: CatalogItem[]) {
  const photos = new Map<string, Photo>();
  const pending = items.filter((i) => i.imageUrl);
  const worker = async () => {
    for (let item = pending.pop(); item; item = pending.pop()) {
      try {
        const res = await fetch(item.imageUrl!, { signal: AbortSignal.timeout(15_000) });
        if (!res.ok) continue;
        const blob = await res.blob();
        const image = await createImageBitmap(blob);
        photos.set(item.code, { data: new Uint8Array(await blob.arrayBuffer()), width: image.width, height: image.height });
        image.close();
      } catch {
        /* sin foto */
      }
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  return photos;
}

const today = () =>
  new Date().toLocaleDateString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric' });

export async function downloadCatalogPdf(items: CatalogItem[], companyName?: string) {
  const { jsPDF } = await import('jspdf');
  items = [...items].sort((a, b) => sortKey(a.name).localeCompare(sortKey(b.name), 'es'));
  const doc = new jsPDF({ unit: 'mm', format: 'letter' });
  const pages = Math.max(1, Math.ceil(items.length / CATALOG_PER_PAGE));
  const photos = await loadPhotos(items);

  for (let page = 0; page < pages; page++) {
    if (page > 0) doc.addPage();

    // Encabezado
    doc.setTextColor(20);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text('CATÁLOGO DE PRODUCTOS', MARGIN_X, 17);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(90);
    doc.text(
      [companyName, today(), `Hoja ${page + 1} de ${pages}`].filter(Boolean).join('  ·  '),
      PAGE_W - MARGIN_X,
      17,
      { align: 'right' },
    );
    doc.text('Escanea con la cámara del celular un código a la vez.', MARGIN_X, 22.5);
    doc.setDrawColor(40);
    doc.setLineWidth(0.4);
    doc.line(MARGIN_X, 25, PAGE_W - MARGIN_X, 25);

    const slice = items.slice(page * CATALOG_PER_PAGE, (page + 1) * CATALOG_PER_PAGE);
    slice.forEach((item, i) => {
      const y = TOP + i * ROW_H; // borde superior de la fila
      const n = page * CATALOG_PER_PAGE + i + 1;

      // Número
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(140);
      doc.text(String(n), MARGIN_X, y + 8);

      // Foto, sin deformarla
      const photo = photos.get(item.code);
      const textX = MARGIN_X + 9 + (photo ? PHOTO + 4 : 0);
      if (photo) {
        const scale = PHOTO / Math.max(photo.width, photo.height);
        const [w, h] = [photo.width * scale, photo.height * scale];
        doc.addImage(photo.data, MARGIN_X + 9 + (PHOTO - w) / 2, y + 2 + (PHOTO - h) / 2, w, h);
      }

      // Nombre (hasta 2 líneas) y datos
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(15);
      const lines = (doc.splitTextToSize(item.name, PAGE_W - MARGIN_X - BAR_BOX_W - 3 - textX) as string[]).slice(0, 2);
      doc.text(lines, textX, y + 8);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(95);
      const details = [`Cód. ${item.code}`, item.brand, item.category].filter(Boolean).join('  ·  ');
      doc.text(
        (doc.splitTextToSize(details, PAGE_W - MARGIN_X - BAR_BOX_W - 3 - textX) as string[]).slice(0, 2),
        textX,
        y + 8 + lines.length * 5,
      );

      // Código de barras (vectorial)
      const modules = encode(item.barcode);
      const moduleW = Math.min(0.48, BAR_MAX_W / modules.length);
      const barW = moduleW * modules.length;
      const boxX = PAGE_W - MARGIN_X - BAR_BOX_W;
      const x0 = boxX + (BAR_BOX_W - barW) / 2;
      const by = y + 2.5;
      doc.setFillColor(0, 0, 0);
      let run = 0;
      for (let k = 0; k <= modules.length; k++) {
        if (modules[k] === '1') {
          run++;
        } else if (run > 0) {
          doc.rect(x0 + (k - run) * moduleW, by, run * moduleW, BAR_H, 'F');
          run = 0;
        }
      }
      doc.setFont('courier', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(0);
      doc.text(item.barcode, boxX + BAR_BOX_W / 2, by + BAR_H + 3.8, { align: 'center' });

      // Separador
      if (i < slice.length - 1) {
        doc.setDrawColor(210);
        doc.setLineWidth(0.2);
        doc.line(MARGIN_X, y + ROW_H, PAGE_W - MARGIN_X, y + ROW_H);
      }
    });
  }

  doc.save(`catalogo-productos-${new Date().toISOString().slice(0, 10)}.pdf`);
}
