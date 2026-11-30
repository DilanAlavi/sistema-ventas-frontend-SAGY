import { api } from './api';

/** Descarga un archivo del backend (con el token de sesión) */
export async function downloadFromApi(
  url: string,
  fallbackName: string,
  params?: Record<string, unknown>,
) {
  const res = await api.get<Blob>(url, { params, responseType: 'blob' });
  const disposition = String(res.headers['content-disposition'] ?? '');
  const match = /filename="?([^";]+)"?/i.exec(disposition);
  saveBlob(res.data, match?.[1] ?? fallbackName);
}

export function saveBlob(blob: Blob, fileName: string) {
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

/** Genera un CSV (compatible con Excel en español: separador ;) */
export function downloadCsv(fileName: string, rows: (string | number | null)[][]) {
  const escape = (v: string | number | null) => {
    const s = v === null ? '' : String(v);
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = '﻿' + rows.map((r) => r.map(escape).join(';')).join('\r\n');
  saveBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), fileName);
}
