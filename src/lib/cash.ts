import type { CashMovementType } from '@/types';

export const cashNumber = (n: number) => `CAJA-${String(n).padStart(6, '0')}`;

export const CASH_MOVEMENT_LABELS: Record<CashMovementType, string> = {
  INCOME: 'Entrada',
  WITHDRAWAL: 'Retiro',
  REFUND: 'Devolución',
  CREDIT_PAYMENT: 'Cobro de crédito',
};

export const isCashOut = (t: CashMovementType) => t === 'WITHDRAWAL' || t === 'REFUND';

/** Deja solo un monto escrito: dígitos y punto decimal */
export const cleanAmount = (v: string) => v.replace(',', '.').replace(/[^\d.]/g, '');

/** Monto válido (≥ 0, hasta 2 decimales) o null */
export function parseAmount(v: string): number | null {
  return /^(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(v.trim()) ? Number(v) : null;
}
