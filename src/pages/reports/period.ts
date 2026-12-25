import { todayBolivia } from '@/lib/format';

export type Preset = 'today' | 'week' | 'month' | 'custom';
/** Las fechas solo se usan en el rango libre: los demás periodos se calculan al mirar */
export interface Period {
  preset: Preset;
  from: string;
  to: string;
}

export const PRESETS: { value: Preset; label: string }[] = [
  { value: 'today', label: 'Hoy' },
  { value: 'week', label: 'Semana' },
  { value: 'month', label: 'Mes' },
  { value: 'custom', label: 'Rango' },
];

/** Semana: desde el lunes. Mes: desde el día 1. Hasta hoy */
export function periodRange({ preset, from, to }: Period) {
  if (preset === 'custom') return { from, to };
  const today = todayBolivia();
  if (preset === 'today') return { from: today, to: today };
  if (preset === 'month') return { from: `${today.slice(0, 8)}01`, to: today };
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return { from: d.toISOString().slice(0, 10), to: today };
}

/** Periodo de la dirección: `periodo`, o `desde` y `hasta` */
export function readPeriod(url: URLSearchParams, fallback: Exclude<Preset, 'custom'>): Period {
  const today = todayBolivia();
  const named = PRESETS.find((p) => p.value !== 'custom' && p.value === url.get('periodo'));
  if (named) return { preset: named.value, from: '', to: '' };
  if (!url.has('desde') || !url.has('hasta')) return { preset: fallback, from: '', to: '' };
  const from = url.get('desde')!;
  const to = url.get('hasta')!;
  return from === today && to === today ? { preset: 'today', from, to } : { preset: 'custom', from, to };
}

/** Lo que va en la dirección para volver a ver el mismo periodo */
export const periodUrl = (p: Period) =>
  p.preset === 'custom' ? { periodo: '', desde: p.from, hasta: p.to } : { periodo: p.preset, desde: null, hasta: null };
