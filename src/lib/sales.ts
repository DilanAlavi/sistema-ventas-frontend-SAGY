import type { Sale } from '@/types';
import { downloadFromApi } from './download';

export const saleNumber = (n: number) => `VTA-${String(n).padStart(6, '0')}`;

/** Nota de venta */
export const downloadSalePdf = (s: Pick<Sale, 'id' | 'number'>) =>
  downloadFromApi(`/sales/${s.id}/pdf`, `nota-${saleNumber(s.number)}.pdf`);
