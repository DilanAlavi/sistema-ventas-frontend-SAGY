import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { showPercent } from './report-table';

export function Kpi({ icon: Icon, color, label, value, detail }: { icon: LucideIcon; color: string; label: string; value: string; detail?: ReactNode }) {
  return (
    <Card className="flex-row items-start gap-3 p-4">
      <div className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', color)}>
        <Icon className="size-5" />
      </div>
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="text-xl font-semibold">{value}</p>
        {detail && <p className="text-xs text-muted-foreground">{detail}</p>}
      </div>
    </Card>
  );
}

export function Share({ value }: { value: number }) {
  return (
    <div className="flex items-center justify-end gap-2">
      <div className="hidden h-2 w-24 overflow-hidden rounded-full bg-muted sm:block">
        <div className="h-full rounded-full bg-blue-600" style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
      </div>
      <span className="w-14 text-right tabular-nums">{showPercent(value)}</span>
    </div>
  );
}
