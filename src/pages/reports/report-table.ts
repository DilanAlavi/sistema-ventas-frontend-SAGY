/** Medidas de las tablas de reportes */
export const TH = 'px-3 py-2.5 text-right font-medium';
export const TD = 'px-3 py-2 text-right whitespace-nowrap tabular-nums';

export const percent = (part: number | string, total: number | string) => (Number(total) > 0 ? (Number(part) / Number(total)) * 100 : 0);
export const showPercent = (v: number) => `${(Math.abs(v) < 0.05 ? 0 : v).toFixed(1).replace('.', ',')} %`;
