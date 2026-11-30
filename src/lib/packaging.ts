import type { BaseUnit, PackagingType, Product } from '@/types';

type PackagingFields = Pick<
  Product,
  'baseUnit' | 'unitsPerPackage' | 'packagesPerBox' | 'unitsPerBox'
>;

export const BASE_UNIT_LABELS: Record<BaseUnit, string> = {
  PIEZA: 'PIEZA',
  UNIDAD: 'UNIDAD',
};

export const PACKAGING_TYPE_LABELS: Record<PackagingType, string> = {
  BOX_PACKAGE: 'Caja con paquetes',
  BOX: 'Caja',
  PACKAGE: 'Solo paquete',
  NONE: 'Suelto',
};

export const PACKAGING_TYPE_HINTS: Record<PackagingType, string> = {
  BOX_PACKAGE: 'Ej: CODO 1/2" → caja de 17 paquetes de 50 piezas',
  BOX: 'Ej: BOMBA DE AGUA → caja de 1 pieza',
  PACKAGE: 'Ej: GRASA → paquete de 24 unidades',
  NONE: 'Se maneja por pieza o unidad, sin empaque',
};

export function packagingType(p: Omit<PackagingFields, 'baseUnit'>): PackagingType {
  if (p.packagesPerBox) return 'BOX_PACKAGE';
  if (p.unitsPerBox) return 'BOX';
  if (p.unitsPerPackage) return 'PACKAGE';
  return 'NONE';
}

/** "PZA"/"PZAS" o "UNID." según cantidad */
export function unitShort(baseUnit: BaseUnit, n: number) {
  if (baseUnit === 'PIEZA') return n === 1 ? 'PZA' : 'PZAS';
  return n === 1 ? 'UNID.' : 'UNID.';
}

export interface PackagingLevel {
  label: string;
  detail?: string;
}

/** Niveles para dibujar: CAJA (17 PAQ.) → PAQUETE (50 PZAS) → PIEZA */
export function packagingLevels(p: PackagingFields): PackagingLevel[] {
  const unit = BASE_UNIT_LABELS[p.baseUnit];
  const type = packagingType(p);
  if (type === 'BOX_PACKAGE') {
    return [
      { label: 'CAJA', detail: `${p.packagesPerBox} PAQ.` },
      { label: 'PAQUETE', detail: `${p.unitsPerPackage} ${unitShort(p.baseUnit, p.unitsPerPackage!)}` },
      { label: unit },
    ];
  }
  if (type === 'BOX') {
    return [
      { label: 'CAJA', detail: `${p.unitsPerBox} ${unitShort(p.baseUnit, p.unitsPerBox!)}` },
      { label: unit },
    ];
  }
  if (type === 'PACKAGE') {
    return [
      { label: 'PAQUETE', detail: `${p.unitsPerPackage} ${unitShort(p.baseUnit, p.unitsPerPackage!)}` },
      { label: unit },
    ];
  }
  return [{ label: `${unit} SUELTA` }];
}

/** Total por el empaque mayor: "850 PZAS por caja" */
export function packagingTotal(p: PackagingFields): string | null {
  if (p.unitsPerBox) return `${p.unitsPerBox} ${unitShort(p.baseUnit, p.unitsPerBox)} por caja`;
  if (p.unitsPerPackage) return `${p.unitsPerPackage} ${unitShort(p.baseUnit, p.unitsPerPackage)} por paquete`;
  return null;
}
