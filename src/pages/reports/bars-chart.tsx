import { useState } from 'react';
import { formatAmount } from '@/lib/pricing';
import { cn } from '@/lib/utils';

const HEIGHT = 200;

/** Tope del eje: 1, 2 o 5 por una potencia de 10 */
function niceMax(value: number) {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 5, 10].map((n) => n * power).find((n) => n >= value)!;
}

export interface Bar {
  key: string;
  value: number;
  /** Texto bajo la barra */
  axis: string;
  title: string;
  main: string;
  detail: string;
}

/** Barras de una sola serie. Los mismos datos van siempre en una tabla */
export function BarsChart({ bars, label }: { bars: Bar[]; label: string }) {
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(...bars.map((b) => b.value)));
  // En el celular caben menos fechas en el eje
  const every = Math.ceil(bars.length / 12);
  const everyMobile = Math.ceil(bars.length / 5);
  const current = active === null ? null : bars[active];
  const position = active === null ? 0 : ((active + 0.5) / bars.length) * 100;

  return (
    <div className="flex gap-2 text-xs text-muted-foreground" role="img" aria-label={label}>
      <div className="relative w-16 shrink-0 tabular-nums" style={{ height: HEIGHT }}>
        {[1, 0.5, 0].map((step) => (
          <span key={step} className="absolute right-0 -translate-y-1/2" style={{ top: HEIGHT * (1 - step) }}>
            {formatAmount(max * step).replace(/,00$/, '')}
          </span>
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <div className="relative" style={{ height: HEIGHT }} onMouseLeave={() => setActive(null)}>
          {[1, 0.5, 0].map((step) => (
            <div key={step} className={cn('absolute inset-x-0 border-t', step === 0 && 'border-muted-foreground/40')} style={{ top: HEIGHT * (1 - step) }} />
          ))}
          <div className="absolute inset-0 flex">
            {bars.map((b, i) => (
              // Toda la columna responde al cursor o al dedo, no solo la barra
              <div
                key={b.key}
                className="flex min-w-0 flex-1 items-end justify-center"
                onMouseEnter={() => setActive(i)}
                onClick={() => setActive(i)}
              >
                <div
                  className={cn('w-[80%] max-w-10 rounded-t-[4px] bg-blue-600 transition-opacity', active !== null && active !== i && 'opacity-40')}
                  style={{ height: `${(Math.max(0, b.value) / max) * 100}%` }}
                />
              </div>
            ))}
          </div>
          {current && (
            <div
              className="pointer-events-none absolute bottom-full z-10 mb-1 rounded-lg border bg-popover px-3 py-2 whitespace-nowrap text-popover-foreground shadow-md"
              style={{ left: `${position}%`, transform: `translateX(-${position}%)` }}
            >
              <p>{current.title}</p>
              <p className="text-sm font-semibold">{current.main}</p>
              <p className="text-muted-foreground">{current.detail}</p>
            </div>
          )}
        </div>
        <div className="mt-1.5 flex">
          {bars.map((b, i) => (
            <div key={b.key} className="relative h-4 min-w-0 flex-1">
              {(i % every === 0 || i % everyMobile === 0) && (
                <span
                  className={cn(
                    'absolute left-1/2 -translate-x-1/2 whitespace-nowrap',
                    i % everyMobile !== 0 && 'hidden sm:inline',
                    i % every !== 0 && 'sm:hidden',
                  )}
                >
                  {b.axis}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
