import type { ReportedProduct, SoldFigures } from '@/types';

/** Por qué se ordena. Las mismas reglas que el Excel y el PDF (product-tables.ts en el backend) */
export type Measure = 'units' | 'net' | 'sales';
export const MEASURES: { value: Measure; label: string; column: string; share: string }[] = [
  { value: 'units', label: 'Cantidad', column: 'Piezas', share: '% de piezas' },
  { value: 'net', label: 'Monto', column: 'Monto (Bs)', share: '% del monto' },
  { value: 'sales', label: 'N.º de ventas', column: 'Ventas', share: '% de las ventas' },
];

/** De mayor a menor; los empates se deciden con los otros dos datos */
export const byMeasure = (m: Measure) => (a: SoldFigures, b: SoldFigures) =>
  [m, 'units' as const, 'net' as const, 'sales' as const].reduce((d, k) => d || Number(b[k]) - Number(a[k]), 0);

const moved = (p: SoldFigures) => p.sales > 0 || p.units !== 0 || Number(p.net) !== 0;

/** Mayúsculas y sin tildes, salvo la Ñ: igual que el texto de búsqueda guardado */
const searchKey = (text: string) =>
  text
    .toUpperCase()
    .normalize('NFD')
    .replace(/N\u0303/g, 'Ñ')
    .replace(/\p{M}/gu, '');

export function matcher(search: string) {
  const terms = searchKey(search).split(/\s+/).filter(Boolean);
  return (text: string) => {
    const key = searchKey(text);
    return terms.every((t) => key.includes(t));
  };
}

export type Ranked<T> = T & { rank: number | null };

/** Con su puesto en el ranking completo. Al buscar salen también los que no se vendieron */
export function ranking(products: ReportedProduct[], measure: Measure, search: string, at?: string): Ranked<ReportedProduct>[] {
  const found = matcher(search);
  const none = { units: 0, net: '0', sales: 0 };
  const rows = at ? products.map((p) => ({ ...p, ...(p.byLocation[at] ?? none) })) : [...products];
  const sort = byMeasure(measure);
  return rows
    .sort((a, b) => Number(moved(b)) - Number(moved(a)) || sort(a, b) || a.code.localeCompare(b.code))
    .map((p, i) => ({ ...p, rank: moved(p) ? i + 1 : null }))
    .filter((p) => (p.rank !== null || search.trim()) && found(p.search));
}

/** Lo que no se mueve: primero lo que tiene más stock parado; entre iguales, lo que lleva más sin venderse */
export function unsoldProducts(products: ReportedProduct[], search: string) {
  const found = matcher(search);
  return products
    .filter((p) => p.active && p.units <= 0 && found(p.search))
    .sort((a, b) => b.stock - a.stock || (a.lastSale ?? '').localeCompare(b.lastSale ?? '') || a.code.localeCompare(b.code));
}
