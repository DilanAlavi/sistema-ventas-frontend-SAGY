import { ArrowRight } from 'lucide-react';
import {
  CI_EXTENSIONS,
  FIELD_LABELS,
  LOCATION_TYPE_LABELS,
  LOGIN_FAILED_REASONS,
  ROLE_LABELS,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import type { AuditLog, LocationType, Role } from '@/types';

type Values = Record<string, unknown>;

function displayValue(field: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return 'vacío';
  if (field === 'role') return ROLE_LABELS[value as Role] ?? String(value);
  if (field === 'type') return LOCATION_TYPE_LABELS[value as LocationType] ?? String(value);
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
