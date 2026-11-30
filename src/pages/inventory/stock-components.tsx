import { Tag } from '@/components/common';
import { STATUS_META, breakdown, fmt, unitWord } from '@/lib/stock';
import { cn } from '@/lib/utils';
import type { BaseUnit, Product, StockStatus } from '@/types';

type PackFields = Pick<Product, 'baseUnit' | 'unitsPerPackage' | 'packagesPerBox' | 'unitsPerBox'>;

export function StockStatusBadge({ status }: { status: StockStatus }) {
  const meta = STATUS_META[status];
  return (
    <Tag className={meta.className}>
      <span className={cn('size-1.5 rounded-full', meta.dot)} />
      {meta.label}
    </Tag>
  );
}

/** Total primero y luego el desglose: cajas cerradas · paquetes · sueltas */
export function StockBreakdown({
  quantity,
  product,
  size = 'sm',
}: {
  quantity: number;
  product: PackFields;
  size?: 'sm' | 'lg';
}) {
  const b = breakdown(quantity, product);
  const unit = (n: number) => unitWord(product.baseUnit as BaseUnit, n);
  const parts: { label: string; value: number; hint?: string }[] = [];
  if (product.unitsPerBox) {
    parts.push({ label: b.boxes === 1 ? 'caja cerrada' : 'cajas cerradas', value: b.boxes });
  }
  if (product.unitsPerPackage) {
    parts.push({
      label: b.packages === 1 ? 'paquete' : 'paquetes',
      value: b.packages,
      hint:
        product.unitsPerBox && b.boxes > 0
          ? `${b.packagesOutsideBoxes} fuera de caja`
          : undefined,
    });
  }
  if (parts.length) {
    parts.push({ label: b.loose === 1 ? 'suelta' : 'sueltas', value: b.loose });
  }

  if (size === 'lg') {
    return (
      <div>
        <p className="text-3xl font-semibold tabular-nums">
          {fmt(quantity)} <span className="text-base font-medium text-muted-foreground">{unit(quantity)}</span>
        </p>
        {parts.length > 0 && (
          <div className="mt-2 grid grid-cols-3 gap-2">
            {parts.map((p) => (
              <div key={p.label} className="rounded-lg bg-muted/60 px-2 py-1.5 text-center">
                <p className="text-lg font-semibold tabular-nums">{fmt(p.value)}</p>
                <p className="text-[11px] leading-tight text-muted-foreground">{p.label}</p>
                {p.hint && <p className="text-[10px] text-muted-foreground">({p.hint})</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="leading-tight">
      <p className="font-semibold tabular-nums">
        {fmt(quantity)} <span className="text-xs font-normal text-muted-foreground">{unit(quantity)}</span>
      </p>
      {parts.length > 0 && (
        <p className="text-[11px] whitespace-nowrap text-muted-foreground">
          {parts.map((p) => `${fmt(p.value)} ${p.label}`).join(' · ')}
        </p>
      )}
    </div>
  );
}
