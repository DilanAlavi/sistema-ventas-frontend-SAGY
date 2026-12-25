import { useState } from 'react';
import { formatDay } from '@/lib/format';
import type { ProductPurchase } from '@/types';

const HEIGHT = 160;
const number = new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
/** Costo de una pieza: puede ser menor a un centavo */
export const formatPieceCost = (v: string | number) => `Bs ${number.format(Number(v))}`;

/** Evolución del costo por pieza. Los mismos datos están en la lista de abajo */
export function CostChart({ items }: { items: ProductPurchase[] }) {
  const [active, setActive] = useState<number | null>(null);
  const points = [...items].reverse();
  const costs = points.map((p) => Number(p.pieceCost));
  const low = Math.min(...costs);
  const high = Math.max(...costs);
  const margin = (high - low) * 0.15 || high * 0.1 || 1;
  const min = Math.max(0, low - margin);
  const max = high + margin;
  const start = Date.parse(points[0].date);
  const span = Date.parse(points[points.length - 1].date) - start;
  // Posición según la fecha; si todas son del mismo día, repartidas
  const xy = points.map((p, i) => ({
    x: 2 + 96 * (span ? (Date.parse(p.date) - start) / span : i / Math.max(1, points.length - 1)),
    y: 100 * (1 - (Number(p.pieceCost) - min) / (max - min)),
  }));
  const current = active === null ? null : points[active];
  const nearest = (clientX: number, box: DOMRect) => {
    const x = ((clientX - box.left) / box.width) * 100;
    return xy.reduce((best, p, i) => (Math.abs(p.x - x) < Math.abs(xy[best].x - x) ? i : best), 0);
  };
  return (
    <figure className="flex gap-2 text-xs text-muted-foreground" aria-label="Evolución del costo por pieza. El detalle está en la lista.">
      <div className="relative w-16 shrink-0 tabular-nums" style={{ height: HEIGHT }}>
        {[max, (max + min) / 2, min].map((v, i) => (
          <span key={i} className="absolute right-0 -translate-y-1/2" style={{ top: (HEIGHT * i) / 2 }}>
            {number.format(Number(v.toPrecision(3)))}
          </span>
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <div
          className="relative"
          style={{ height: HEIGHT }}
          onMouseMove={(e) => setActive(nearest(e.clientX, e.currentTarget.getBoundingClientRect()))}
          onClick={(e) => setActive(nearest(e.clientX, e.currentTarget.getBoundingClientRect()))}
          onMouseLeave={() => setActive(null)}
        >
          {[0, 50, 100].map((top) => (
            <div key={top} className="absolute inset-x-0 border-t" style={{ top: `${top}%` }} />
          ))}
          {active !== null && <div className="absolute inset-y-0 border-l border-muted-foreground/50" style={{ left: `${xy[active].x}%` }} />}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden>
            <polyline
              points={xy.map((p) => `${p.x},${p.y}`).join(' ')}
              fill="none"
              strokeWidth={2}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              className="stroke-blue-600"
            />
          </svg>
          {xy.map((p, i) => (
            <span
              key={points[i].id}
              className="absolute size-2.5 -translate-1/2 rounded-full bg-blue-600 ring-2 ring-background"
              style={{ left: `${p.x}%`, top: `${p.y}%` }}
            />
          ))}
          {current && active !== null && (
            <div
              className="pointer-events-none absolute bottom-full z-10 mb-1 rounded-lg border bg-popover px-3 py-2 whitespace-nowrap text-popover-foreground shadow-md"
              style={{ left: `${xy[active].x}%`, transform: `translateX(-${xy[active].x}%)` }}
            >
              <p>{formatDay(current.date)}</p>
              <p className="text-sm font-semibold">{formatPieceCost(current.pieceCost!)}</p>
              <p className="text-muted-foreground">{current.supplier.name}</p>
            </div>
          )}
        </div>
        <div className="mt-1.5 flex justify-between">
          <span>{formatDay(points[0].date)}</span>
          {span > 0 && <span>{formatDay(points[points.length - 1].date)}</span>}
        </div>
      </div>
    </figure>
  );
}
