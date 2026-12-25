import { useSearchParams } from 'react-router-dom';
import { useCurrentUser } from '@/auth/auth-context';
import { periodRange, periodUrl, readPeriod, type Period } from './period';

/** Los filtros viven en la dirección: se pueden compartir, recargar y volver atrás sin perderlos */
export function useReportUrl() {
  const [url, setUrl] = useSearchParams();
  const isAdmin = useCurrentUser().role === 'ADMIN';
  const period = readPeriod(url, 'month');
  const range = periodRange(period);
  const set = (values: Record<string, string | null>) =>
    setUrl(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [key, value] of Object.entries(values)) {
          if (value === null) next.delete(key);
          else next.set(key, value);
        }
        return next;
      },
      { replace: true },
    );
  return {
    url,
    set,
    period,
    setPeriod: (p: Period) => set(periodUrl(p)),
    ready: !!range.from && !!range.to,
    params: {
      ...range,
      locationId: (isAdmin && url.get('sede')) || undefined,
      type: url.get('tipo') ?? undefined,
    },
    /** Para ir a la ficha y volver con los mismos filtros y la misma vista */
    query: url.toString(),
  };
}
