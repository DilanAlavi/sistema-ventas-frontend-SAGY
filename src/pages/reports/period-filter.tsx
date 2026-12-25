import { Input } from '@/components/ui/input';
import { formatDay } from '@/lib/format';
import { cn } from '@/lib/utils';
import { PRESETS, periodRange, type Period } from './period';

/** Hoy, semana, mes o un rango libre */
export function PeriodFilter({ value, onChange }: { value: Period; onChange: (p: Period) => void }) {
  const range = periodRange(value);
  return (
    <>
      <div className="grid grid-cols-4 gap-1 rounded-lg bg-muted p-1" role="group" aria-label="Periodo">
        {PRESETS.map((p) => (
          <button
            key={p.value}
            type="button"
            aria-pressed={value.preset === p.value}
            // El rango libre empieza con las fechas que se estaban viendo
            onClick={() => onChange({ preset: p.value, ...range })}
            className={cn('rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground', value.preset === p.value && 'bg-background text-foreground shadow-sm')}
          >
            {p.label}
          </button>
        ))}
      </div>
      {value.preset === 'custom' ? (
        <div className="grid grid-cols-2 gap-2">
          <Input type="date" value={value.from} max={value.to || undefined} onChange={(e) => onChange({ ...value, from: e.target.value })} aria-label="Desde" title="Desde" />
          <Input type="date" value={value.to} min={value.from || undefined} onChange={(e) => onChange({ ...value, to: e.target.value })} aria-label="Hasta" title="Hasta" />
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          {range.from === range.to ? formatDay(range.from) : `${formatDay(range.from)} al ${formatDay(range.to)}`}
        </p>
      )}
    </>
  );
}
