import { Box, ChevronRight, Package, Puzzle } from 'lucide-react';
import { packagingLevels, packagingTotal } from '@/lib/packaging';
import { cn } from '@/lib/utils';
import type { Product } from '@/types';

type Fields = Pick<Product, 'baseUnit' | 'unitsPerPackage' | 'packagesPerBox' | 'unitsPerBox'>;

const ICONS = { CAJA: Box, PAQUETE: Package } as const;
const TONES: Record<string, string> = {
  CAJA: 'border-amber-200 bg-amber-50 text-amber-800',
  PAQUETE: 'border-sky-200 bg-sky-50 text-sky-800',
};

/** CAJA (17 PAQ.) › PAQUETE (50 PZAS) › PIEZA */
export function PackagingChain({
  product,
  showTotal = true,
  size = 'sm',
}: {
  product: Fields;
  showTotal?: boolean;
  size?: 'sm' | 'md';
}) {
  const levels = packagingLevels(product);
  const total = packagingTotal(product);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-1">
        {levels.map((level, i) => {
          const Icon = ICONS[level.label as keyof typeof ICONS] ?? Puzzle;
          return (
            <div key={i} className="flex items-center gap-1">
              {i > 0 && <ChevronRight className="size-3.5 text-muted-foreground" />}
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-md border font-medium whitespace-nowrap',
                  size === 'sm' ? 'px-1.5 py-0.5 text-[11px]' : 'px-2 py-1 text-xs',
                  TONES[level.label] ?? 'border-slate-200 bg-slate-50 text-slate-700',
                )}
              >
                <Icon className={size === 'sm' ? 'size-3' : 'size-3.5'} />
                {level.label}
                {level.detail && <span className="font-normal opacity-80">({level.detail})</span>}
              </span>
            </div>
          );
        })}
      </div>
      {showTotal && total && (
        <span className="text-xs font-medium text-muted-foreground">= {total}</span>
      )}
    </div>
  );
}
