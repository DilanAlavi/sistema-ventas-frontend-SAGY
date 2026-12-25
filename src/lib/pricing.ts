/**
 * Mismo cálculo de precios que el backend (src/prices/pricing.ts),
 * para mostrar en vivo el resultado mientras se editan los precios.
 */
import type { PresentationKind, PriceList, PriceMode } from '@/types';

export const KIND_LABEL: Record<PresentationKind, string> = {
  PIEZA: 'PIEZA',
  PAR: 'PAR',
  JUEGO: 'JUEGO',
  DOCENA: 'DOCENA',
  MEDIA_DOCENA: 'MEDIA DOCENA',
  PAQUETE: 'PAQUETE',
  CAJA: 'CAJA',
  OTRO: 'OTRO',
};

export const KIND_UNITS: Partial<Record<PresentationKind, number>> = {
  PIEZA: 1,
  PAR: 2,
  DOCENA: 12,
  MEDIA_DOCENA: 6,
};

export interface Pack {
  unitsPerPackage: number | null;
  unitsPerBox: number | null;
}

export interface EditPresentation {
  id: string;
  kind: PresentationKind;
  name: string;
  units: number | null;
  costPrice: string;
}

export type EditCell =
  | { mode: 'FIXED'; amount: string }
  | { mode: 'DERIVED'; source: string };

export function unitsOf(p: Pick<EditPresentation, 'kind' | 'units'>, pack: Pack): number | null {
  if (p.kind === 'PAQUETE') return pack.unitsPerPackage;
  if (p.kind === 'CAJA') return pack.unitsPerBox;
  return KIND_UNITS[p.kind] ?? p.units;
}

export const cellKey = (presentationId: string, zoneId: string, listId: string) =>
  `${presentationId}|${zoneId}|${listId}`;

const toCents = (s: string) => {
  const v = Number(s.replace(',', '.'));
  return s.trim() !== '' && Number.isFinite(v) && v >= 0 ? Math.round(v * 100) : null;
};
const ceilToBs = (cents: number) => Math.ceil(cents / 100 - 1e-9) * 100;

export interface Resolved {
  cents: number;
  mode: PriceMode;
  fromListId: string;
  derivedFromId: string | null;
}

/** Precio efectivo (respaldo de listas + derivados redondeados hacia arriba) */
export function resolve(
  presentationId: string,
  listId: string,
  zoneId: string,
  ctx: {
    presentations: Map<string, EditPresentation>;
    cells: Map<string, EditCell>;
    lists: Map<string, PriceList>;
    pack: Pack;
  },
  depth = 0,
): Resolved | null {
  if (depth > 6) return null;
  const chain: string[] = [];
  let cur: string | null = listId;
  while (cur && !chain.includes(cur) && chain.length < 6) {
    chain.push(cur);
    cur = ctx.lists.get(cur)?.fallbackListId ?? null;
  }
  for (const lid of chain) {
    const cell = ctx.cells.get(cellKey(presentationId, zoneId, lid));
    if (!cell) continue;
    if (cell.mode === 'FIXED') {
      const c = toCents(cell.amount);
      if (c === null) continue;
      return { cents: c, mode: 'FIXED', fromListId: lid, derivedFromId: null };
    }
    const target = ctx.presentations.get(presentationId);
    const source = ctx.presentations.get(cell.source);
    if (!target || !source) return null;
    const tu = unitsOf(target, ctx.pack);
    const su = unitsOf(source, ctx.pack);
    if (!tu || !su) return null;
    const src = resolve(source.id, lid, zoneId, ctx, depth + 1);
    if (!src) return null;
    return {
      cents: ceilToBs((src.cents * tu) / su),
      mode: 'DERIVED',
      fromListId: lid,
      derivedFromId: source.id,
    };
  }
  return null;
}

export const money = (cents: number) => (cents / 100).toFixed(2);

const bs = new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Monto sin "Bs", para columnas que ya lo dicen en el título */
export const formatAmount = (v: string | number | null | undefined) => bs.format(Number(v ?? 0));

export const formatBs = (v: string | number | null | undefined) =>
  v === null || v === undefined || v === '' ? '—' : `Bs ${bs.format(Number(v))}`;
