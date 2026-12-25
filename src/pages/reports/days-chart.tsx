import { formatDay } from '@/lib/format';
import { formatBs } from '@/lib/pricing';
import type { ReportRow } from '@/types';
import { BarsChart } from './bars-chart';

/** Neto de cada día. Los mismos datos están en la tabla de abajo */
export function DaysChart({ days }: { days: ReportRow[] }) {
  return (
    <BarsChart
      label="Neto vendido por día. El detalle está en la tabla."
      bars={days.map((d) => ({
        key: d.key,
        value: Number(d.net),
        axis: formatDay(d.key).slice(0, 5),
        title: formatDay(d.key),
        main: formatBs(d.net),
        detail: `${d.sales} venta(s)${Number(d.returned) > 0 ? ` · devuelto ${formatBs(d.returned)}` : ''}`,
      }))}
    />
  );
}
