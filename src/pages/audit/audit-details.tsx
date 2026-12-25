import { ArrowRight } from 'lucide-react';
import {
  CI_EXTENSIONS,
  FIELD_LABELS,
  LOCATION_TYPE_LABELS,
  LOGIN_FAILED_REASONS,
  ROLE_LABELS,
  formatDay,
} from '@/lib/format';
import { PAYMENT_METHOD_LABELS } from '@/lib/purchases';
import { cn } from '@/lib/utils';
import type { AuditLog, LocationType, Role, SupplierPaymentMethod } from '@/types';

type Values = Record<string, unknown>;

function displayValue(field: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return 'vacío';
  if (Array.isArray(value)) return value.length ? value.join(', ') : 'vacío';
  if (field === 'role') return ROLE_LABELS[value as Role] ?? String(value);
  if (field === 'type') return LOCATION_TYPE_LABELS[value as LocationType] ?? String(value);
  if (field === 'creditEnabled') return value ? 'Habilitado' : 'Sin crédito';
  if (field === 'isActive') return value ? 'Activo' : 'Inactivo';
  if (field === 'ciExtension') {
    return CI_EXTENSIONS.find((e) => e.value === value)?.label ?? String(value);
  }
  if (field === 'locationId') return 'otra sede';
  return String(value);
}

/** Resumen legible de los detalles de un registro de auditoría */
export function AuditDetails({ log, className }: { log: AuditLog; className?: string }) {
  const d = (log.details ?? {}) as Values;
  const target = typeof d.target === 'string' ? d.target : null;
  const before = (d.before ?? null) as Values | null;
  const after = (d.after ?? null) as Values | null;

  const lines: React.ReactNode[] = [];

  if (target) {
    lines.push(
      <p key="target" className="text-muted-foreground">
        Sobre: <span className="font-medium text-foreground">{target}</span>
      </p>,
    );
  }

  if (log.action === 'LOGIN_FAILED') {
    const reason = typeof d.reason === 'string' ? LOGIN_FAILED_REASONS[d.reason] : null;
    const username = typeof d.username === 'string' ? d.username : null;
    lines.push(
      <p key="reason" className="text-muted-foreground">
        Motivo: {reason ?? 'desconocido'}
        {username && (
          <>
            {' '}
            · usuario escrito: <span className="font-mono text-foreground">{username}</span>
          </>
        )}
        {typeof d.attempt === 'number' && <> · intento {d.attempt}</>}
      </p>,
    );
  }

  if ((log.action === 'STOCK_ENTRY' || log.action === 'STOCK_ADJUSTMENT') && typeof d.quantity === 'number') {
    lines.push(
      <p key="stock" className="text-muted-foreground">
        {String(d.location)} ·{' '}
        <span className={d.quantity > 0 ? 'text-emerald-700' : 'text-red-700'}>
          {d.quantity > 0 ? '+' : ''}
          {d.quantity}
        </span>{' '}
        ({String(d.before)} → {String(d.after)}){d.reason ? ` · ${String(d.reason)}` : ''}
      </p>,
    );
  }

  if (log.action === 'SALE_RETURNED') {
    lines.push(
      <p key="return" className="text-muted-foreground">
        De {String(d.sale)} · Bs {String(d.total)}
        {d.cash ? ` · salió de ${String(d.cash)}` : ''}
        {d.debtReduced ? ` · bajó la deuda Bs ${String(d.debtReduced)}` : ''} · {String(d.reason)}
        {Array.isArray(d.items) && <span className="block">{d.items.join(', ')}</span>}
      </p>,
    );
  }

  if (log.action === 'CREDIT_SALE') {
    lines.push(
      <p key="credit" className="text-muted-foreground">
        {String(d.sale)} · a crédito Bs {String(d.credit)} · efectivo Bs {String(d.cash)} · vence {formatDay(String(d.dueDate))}
        {d.authorizedNote ? <span className="block text-amber-700">Autorizada por el administrador: {String(d.authorizedNote)}</span> : null}
      </p>,
    );
  }

  if (['QUOTE_CREATED', 'QUOTE_CONVERTED', 'QUOTE_CANCELLED'].includes(log.action)) {
    const parts = [
      d.customer,
      d.sale,
      `Bs ${String(d.total)}`,
      d.quoted && d.quoted !== d.total && `se cotizó Bs ${String(d.quoted)}`,
      d.keptPrices === true && 'respetó los precios cotizados',
      d.keptPrices === false && 'con precios de hoy',
      d.validUntil && `válida hasta ${formatDay(String(d.validUntil))}`,
      d.reason,
    ].filter(Boolean);
    lines.push(
      <p key="quote" className="text-muted-foreground">
        {parts.join(' · ')}
      </p>,
    );
  }

  if (log.action === 'CUSTOMER_PAYMENT') {
    lines.push(
      <p key="payment" className="text-muted-foreground">
        {String(d.receipt)} · Bs {String(d.amount)} · entró a {String(d.cash)} · queda debiendo Bs {String(d.balance)}
        {Array.isArray(d.sales) && <span className="block">{d.sales.join(', ')}</span>}
      </p>,
    );
  }

  if (['PURCHASE_CREATED', 'PURCHASE_RECEIVED', 'PURCHASE_CANCELLED', 'PRODUCT_COST_UPDATED'].includes(log.action)) {
    const parts = [
      d.supplier,
      d.location,
      d.invoice && `Factura ${String(d.invoice)}`,
      d.total && `Bs ${String(d.total)}`,
      d.hasDifferences && 'llegó distinto a lo pedido',
      d.reason,
    ].filter(Boolean);
    lines.push(
      <p key="purchase" className="text-muted-foreground">
        {parts.join(' · ')}
        {Array.isArray(d.items) && <span className="block">{d.items.join(', ')}</span>}
      </p>,
    );
  }

  if (log.action === 'SUPPLIER_PAYMENT' || log.action === 'SUPPLIER_PAYMENT_CANCELLED') {
    lines.push(
      <p key="supplier-payment" className="text-muted-foreground">
        {String(d.receipt)} · Bs {String(d.amount)}
        {d.method ? ` · ${PAYMENT_METHOD_LABELS[d.method as SupplierPaymentMethod]}` : ''}
        {d.reason ? ` · ${String(d.reason)}` : ''}
        {Array.isArray(d.purchases) && <span className="block">{d.purchases.join(', ')}</span>}
      </p>,
    );
  }

  if (log.action === 'FILE_UPLOADED' || log.action === 'FILE_DELETED') {
    lines.push(
      <p key="file" className="text-muted-foreground">
        {String(d.name)}
      </p>,
    );
  }

  if (log.action === 'CASH_OPENED') {
    lines.push(
      <p key="cash-open" className="text-muted-foreground">
        {String(d.location)} · inicial Bs {String(d.openingAmount)}
      </p>,
    );
  }

  if (log.action === 'CASH_MOVEMENT') {
    lines.push(
      <p key="cash-move" className="text-muted-foreground">
        {d.type === 'INCOME' ? 'Entrada' : 'Retiro'} de Bs {String(d.amount)} · {String(d.reason)}
      </p>,
    );
  }

  if (log.action === 'CASH_CLOSED') {
    lines.push(
      <p key="cash-close" className="text-muted-foreground">
        Esperado Bs {String(d.expected)} · contado Bs {String(d.counted)} · diferencia{' '}
        <span className={Number(d.difference) < 0 ? 'text-red-700' : 'text-emerald-700'}>Bs {String(d.difference)}</span>
      </p>,
    );
  }

  if (log.action === 'STOCK_MINIMUM_UPDATED' && d.location) {
    lines.push(
      <p key="minloc" className="text-muted-foreground">
        Sede: {String(d.location)}
      </p>,
    );
  }

  if (log.action === 'PRODUCTS_IMPORTED' && typeof d.created === 'number') {
    lines.push(
      <p key="import" className="text-muted-foreground">
        {d.totalRows as number} filas · <span className="text-emerald-700">{d.created} subidos</span> ·{' '}
        <span className="text-red-700">{d.failed as number} con errores</span>
      </p>,
    );
  }

  if (log.action === 'PRODUCTS_EXPORTED' && typeof d.count === 'number') {
    lines.push(
      <p key="export" className="text-muted-foreground">
        {d.count} productos exportados
      </p>,
    );
  }

  if (log.action === 'ACCOUNT_LOCKED' && typeof d.minutes === 'number') {
    lines.push(
      <p key="lock" className="text-muted-foreground">
        Bloqueada por {d.minutes} minutos
      </p>,
    );
  }

  if (before && after) {
    for (const key of Object.keys(after)) {
      lines.push(
        <p key={key} className="flex flex-wrap items-center gap-1.5">
          <span className="text-muted-foreground">{FIELD_LABELS[key] ?? key}:</span>
          <span className="line-through decoration-red-400/70">{displayValue(key, before[key])}</span>
          <ArrowRight className="size-3 text-muted-foreground" />
          <span className="font-medium">{displayValue(key, after[key])}</span>
        </p>,
      );
    }
  }

  if (!lines.length) return null;
  return <div className={cn('space-y-0.5 text-xs', className)}>{lines}</div>;
}
