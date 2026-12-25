import type { BaseUnit, LocationSummary, Product, StockStatus, StockUnit, User } from '@/types';

type PackInfo = Pick<Product, 'unitsPerPackage' | 'packagesPerBox' | 'unitsPerBox'>;

const nf = new Intl.NumberFormat('es-BO');
export const fmt = (n: number) => nf.format(n);

export interface Breakdown {
  total: number;
  boxes: number;
  /** Paquetes en total (incluye los de dentro de las cajas) */
  packages: number;
  packagesOutsideBoxes: number;
  loose: number;
}

/** Igual que en el backend: 1055 codos → 1 caja · 21 paquetes · 5 sueltas */
export function breakdown(total: number, p: PackInfo): Breakdown {
  const boxes = p.unitsPerBox ? Math.floor(total / p.unitsPerBox) : 0;
  const packages = p.unitsPerPackage ? Math.floor(total / p.unitsPerPackage) : 0;
  const packagesOutsideBoxes = p.unitsPerPackage
    ? Math.floor((total - boxes * (p.unitsPerBox ?? 0)) / p.unitsPerPackage)
    : 0;
  const loose = p.unitsPerPackage
    ? total % p.unitsPerPackage
    : p.unitsPerBox
      ? total % p.unitsPerBox
      : total;
  return { total, boxes, packages, packagesOutsideBoxes, loose };
}

export function unitWord(baseUnit: BaseUnit, n: number) {
  if (baseUnit === 'PIEZA') return n === 1 ? 'PZA' : 'PZAS';
  return 'UNID.';
}

export const qtyLabel = (n: number, baseUnit: BaseUnit) => `${fmt(n)} ${unitWord(baseUnit, n)}`;

export const STOCK_UNIT_LABEL: Record<StockUnit, (n: number, base: BaseUnit) => string> = {
  PIEZA: (n, base) => unitWord(base, n),
  PAQUETE: (n) => (n === 1 ? 'PAQUETE' : 'PAQUETES'),
  CAJA: (n) => (n === 1 ? 'CAJA' : 'CAJAS'),
};

/** "2 PAQUETES (100 PZAS)" */
export function minLabel(
  minQty: number | null,
  minUnit: StockUnit | null,
  minBase: number | null,
  baseUnit: BaseUnit,
) {
  if (!minQty || !minUnit) return null;
  const main = `${fmt(minQty)} ${STOCK_UNIT_LABEL[minUnit](minQty, baseUnit)}`;
  return minUnit === 'PIEZA' || !minBase ? main : `${main} (${qtyLabel(minBase, baseUnit)})`;
}

export function stockStatus(quantity: number, minBase: number | null): StockStatus {
  if (quantity === 0) return 'OUT';
  if (minBase === null) return 'NO_MIN';
  return quantity < minBase ? 'LOW' : 'OK';
}

export const STATUS_META: Record<StockStatus, { label: string; className: string; dot: string }> = {
  OUT: { label: 'Sin stock', className: 'border-red-200 bg-red-50 text-red-700', dot: 'bg-red-500' },
  LOW: { label: 'Bajo stock', className: 'border-amber-200 bg-amber-50 text-amber-800', dot: 'bg-amber-500' },
  OK: { label: 'OK', className: 'border-emerald-200 bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
  NO_MIN: { label: 'Sin mínimo', className: 'border-slate-200 bg-slate-50 text-slate-600', dot: 'bg-slate-400' },
};

export const MOVEMENT_LABELS: Record<string, string> = {
  INITIAL: 'Carga inicial',
  ENTRY: 'Ingreso',
  ADJUSTMENT: 'Ajuste',
  TRANSFER_OUT: 'Envío (salida)',
  TRANSFER_IN: 'Envío (entrada)',
  TRANSFER_RETURN: 'Devolución de envío',
  SALE: 'Venta',
  SALE_CANCEL: 'Venta anulada',
  RETURN: 'Devolución de venta',
  PURCHASE_CANCEL: 'Compra anulada',
};

export const transferNumber = (n: number) => `ENV-${String(n).padStart(6, '0')}`;

export const TRANSFER_STATUS_META: Record<string, { label: string; className: string }> = {
  IN_TRANSIT: { label: 'En camino', className: 'border-sky-200 bg-sky-50 text-sky-700' },
  RECEIVED: { label: 'Recibido', className: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  REJECTED: { label: 'Rechazado', className: 'border-red-200 bg-red-50 text-red-700' },
  CANCELLED: { label: 'Cancelado', className: 'border-slate-200 bg-slate-100 text-slate-600' },
};

/** Convierte la cantidad escrita en la unidad elegida a piezas/unidades */
export function toBase(
  qty: number,
  unit: StockUnit,
  p: Pick<Product, 'unitsPerPackage' | 'unitsPerBox'>,
) {
  if (unit === 'PAQUETE') return qty * (p.unitsPerPackage ?? 0);
  if (unit === 'CAJA') return qty * (p.unitsPerBox ?? 0);
  return qty;
}

/** Admin carga en cualquier sede; Admin Sucursal solo en la suya (no almacenes) */
export function canManageStock(user: User, location: Pick<LocationSummary, 'id' | 'type'>) {
  if (user.role === 'ADMIN') return true;
  return (
    user.role === 'BRANCH_ADMIN' &&
    location.id === user.locationId &&
    location.type !== 'WAREHOUSE'
  );
}

export function canManageAnyStock(user: User) {
  return user.role === 'ADMIN' || user.role === 'BRANCH_ADMIN';
}
