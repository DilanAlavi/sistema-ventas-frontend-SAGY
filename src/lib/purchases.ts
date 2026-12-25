import type { PaymentState, PurchaseItem, PurchaseStatus, SupplierPaymentMethod } from '@/types';
import { STOCK_UNIT_LABEL, fmt } from './stock';

export const purchaseNumber = (n: number) => `COM-${String(n).padStart(6, '0')}`;
export const supplierPaymentNumber = (n: number) => `PAG-${String(n).padStart(6, '0')}`;

export const PURCHASE_STATUS_META: Record<PurchaseStatus, { label: string; className: string }> = {
  ORDERED: { label: 'Pedida', className: 'border-sky-200 bg-sky-50 text-sky-700' },
  RECEIVED: { label: 'Recibida', className: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  CANCELLED: { label: 'Anulada', className: 'border-slate-200 bg-slate-100 text-slate-600' },
};

export const PAYMENT_STATE_META: Record<PaymentState, { label: string; className: string }> = {
  PAID: { label: 'Pagada', className: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  PARTIAL: { label: 'Parcial', className: 'border-amber-200 bg-amber-50 text-amber-800' },
  PENDING: { label: 'Pendiente', className: 'border-red-200 bg-red-50 text-red-700' },
};

export const PAYMENT_METHOD_LABELS: Record<SupplierPaymentMethod, string> = {
  CASH: 'Efectivo',
  TRANSFER: 'Transferencia',
  QR: 'QR',
  CHECK: 'Cheque',
};

/** "2 CAJAS" */
export const itemQuantity = (i: Pick<PurchaseItem, 'quantity' | 'unit' | 'product'>) =>
  `${fmt(i.quantity)} ${STOCK_UNIT_LABEL[i.unit](i.quantity, i.product.baseUnit)}`;
