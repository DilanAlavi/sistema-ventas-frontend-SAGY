import type {
  CiExtension,
  LocationType,
  Role,
  SessionEndReason,
  User,
} from '@/types';

export const TIME_ZONE = 'America/La_Paz';

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: 'Administrador',
  BRANCH_ADMIN: 'Admin Sucursal',
  SELLER: 'Vendedor',
  INVENTORY: 'Inventario',
};

export const ROLE_BADGE_CLASS: Record<Role, string> = {
  ADMIN: 'bg-violet-100 text-violet-700 border-violet-200',
  BRANCH_ADMIN: 'bg-blue-100 text-blue-700 border-blue-200',
  SELLER: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  INVENTORY: 'bg-amber-100 text-amber-800 border-amber-200',
};

export const LOCATION_TYPE_LABELS: Record<LocationType, string> = {
  HEADQUARTERS: 'Central',
  BRANCH: 'Sucursal',
  WAREHOUSE: 'Almacén',
};

export const LOCATION_TYPE_BADGE_CLASS: Record<LocationType, string> = {
  HEADQUARTERS: 'bg-indigo-100 text-indigo-700 border-indigo-200',
  BRANCH: 'bg-sky-100 text-sky-700 border-sky-200',
  WAREHOUSE: 'bg-orange-100 text-orange-700 border-orange-200',
};

export const CI_EXTENSIONS: { value: CiExtension; label: string }[] = [
  { value: 'LP', label: 'LP - La Paz' },
  { value: 'CB', label: 'CB - Cochabamba' },
  { value: 'SC', label: 'SC - Santa Cruz' },
  { value: 'OR', label: 'OR - Oruro' },
  { value: 'PT', label: 'PT - Potosí' },
  { value: 'CH', label: 'CH - Chuquisaca' },
  { value: 'TJ', label: 'TJ - Tarija' },
  { value: 'BE', label: 'BE - Beni' },
  { value: 'PD', label: 'PD - Pando' },
];

export const SESSION_END_LABELS: Record<SessionEndReason, string> = {
  MANUAL: 'Cerró sesión',
  INACTIVITY: 'Inactividad',
  EXPIRED: 'Expiró',
  FORCED: 'Forzado (desactivado)',
};

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  LOGIN: 'Inicio de sesión',
  LOGIN_FAILED: 'Intento fallido de ingreso',
  ACCOUNT_LOCKED: 'Cuenta bloqueada',
  LOGOUT: 'Cierre de sesión',
  USER_CREATED: 'Creó un usuario',
  USER_UPDATED: 'Editó un usuario',
  USER_PASSWORD_RESET: 'Cambió contraseña de un usuario',
  USER_ACTIVATED: 'Activó un usuario',
  USER_DEACTIVATED: 'Desactivó un usuario',
  LOCATION_CREATED: 'Creó una sede',
  LOCATION_UPDATED: 'Editó una sede',
  COMPANY_UPDATED: 'Editó la información de la empresa',
  PRODUCT_CREATED: 'Creó un producto',
  PRODUCT_UPDATED: 'Editó un producto',
  PRODUCT_ACTIVATED: 'Activó un producto',
  PRODUCT_DEACTIVATED: 'Desactivó un producto',
  PRODUCTS_IMPORTED: 'Importó productos (Excel)',
  PRODUCTS_EXPORTED: 'Exportó productos (Excel)',
  CATEGORY_CREATED: 'Creó una categoría',
  CATEGORY_UPDATED: 'Editó una categoría',
  BRAND_CREATED: 'Creó una marca',
  BRAND_UPDATED: 'Editó una marca',
  STOCK_ENTRY: 'Ingresó stock',
  STOCK_ADJUSTMENT: 'Ajustó stock',
  STOCK_MINIMUM_UPDATED: 'Cambió un stock mínimo',
  INVENTORY_EXPORTED: 'Exportó inventario (Excel)',
  REPORT_EXPORTED: 'Exportó reporte de ventas',
  TRANSFER_SENT: 'Envió mercadería',
  TRANSFER_RECEIVED: 'Recibió un envío',
  TRANSFER_REJECTED: 'Rechazó un envío',
  TRANSFER_CANCELLED: 'Canceló un envío',
  PRICES_UPDATED: 'Cambió precios',
  PRICES_IMPORTED: 'Importó precios (Excel)',
  PRICE_LIST_CREATED: 'Creó un tipo de cliente',
  PRICE_LIST_UPDATED: 'Editó un tipo de cliente',
  PLUS_GROUP_CREATED: 'Creó un estado Plus',
  PLUS_GROUP_UPDATED: 'Editó un estado Plus',
  PLUS_GROUP_DELETED: 'Eliminó un estado Plus',
  PLUS_PRODUCT_REMOVED: 'Quitó un producto del Plus',
  PRICE_ZONE_CREATED: 'Creó una zona de precios',
  PRICE_ZONE_UPDATED: 'Editó una zona de precios',
  SETTINGS_UPDATED: 'Cambió la configuración',
  CUSTOMER_CREATED: 'Creó un cliente',
  CUSTOMER_UPDATED: 'Editó un cliente',
  SALE_CREATED: 'Registró una venta',
  SALE_CANCELLED: 'Anuló una venta',
  SALE_RETURNED: 'Registró una devolución',
  CREDIT_SALE: 'Vendió a crédito',
  QUOTE_CREATED: 'Hizo una cotización',
  QUOTE_CONVERTED: 'Convirtió una cotización en venta',
  QUOTE_CANCELLED: 'Anuló una cotización',
  CUSTOMER_PAYMENT: 'Registró un abono',
  CREDIT_LIMIT_CHANGED: 'Cambió el crédito de un cliente',
  CASH_OPENED: 'Abrió caja',
  CASH_CLOSED: 'Cerró caja',
  CASH_MOVEMENT: 'Movió efectivo de caja',
  CASH_NOTE_UPDATED: 'Anotó un cierre de caja',
  SUPPLIER_CREATED: 'Creó un proveedor',
  SUPPLIER_UPDATED: 'Editó un proveedor',
  SUPPLIER_ACTIVATED: 'Activó un proveedor',
  SUPPLIER_DEACTIVATED: 'Desactivó un proveedor',
  PURCHASE_CREATED: 'Registró una compra',
  PURCHASE_UPDATED: 'Editó una compra',
  PURCHASE_RECEIVED: 'Recibió una compra',
  PURCHASE_CANCELLED: 'Anuló una compra',
  PRODUCT_COST_UPDATED: 'Actualizó costos de productos',
  SUPPLIER_PAYMENT: 'Pagó a un proveedor',
  SUPPLIER_PAYMENT_CANCELLED: 'Anuló un pago a proveedor',
  FILE_UPLOADED: 'Subió un archivo',
  FILE_DELETED: 'Borró un archivo',
};

export const AUDIT_ACTION_TONE: Record<string, string> = {
  LOGIN: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  LOGOUT: 'bg-slate-100 text-slate-700 border-slate-200',
  LOGIN_FAILED: 'bg-red-100 text-red-700 border-red-200',
  ACCOUNT_LOCKED: 'bg-red-100 text-red-700 border-red-200',
  USER_DEACTIVATED: 'bg-orange-100 text-orange-700 border-orange-200',
};

export const FIELD_LABELS: Record<string, string> = {
  creditEnabled: 'Crédito',
  creditLimit: 'Límite de crédito (Bs)',
  creditDays: 'Días de plazo',
  username: 'Usuario',
  firstName: 'Nombre',
  lastName: 'Primer apellido',
  secondLastName: 'Segundo apellido',
  ciNumber: 'CI',
  ciComplement: 'Complemento CI',
  ciExtension: 'Expedido',
  email: 'Correo',
  phone: 'Celular',
  address: 'Dirección',
  role: 'Rol',
  locationId: 'Sede',
  code: 'Código',
  name: 'Nombre',
  type: 'Tipo',
  isActive: 'Estado',
  alternativeNames: 'Nombres alternativos',
  brand: 'Marca',
  category: 'Categoría',
  baseUnit: 'Unidad base',
  unitsPerPackage: 'Unid. por paquete',
  packagesPerBox: 'Paquetes por caja',
  unitsPerBox: 'Unid. por caja',
  minimum: 'Mínimo',
  note: 'Nota',
  notes: 'Notas',
  total: 'Total (Bs)',
  documentNumber: 'NIT / CI',
  city: 'Ciudad o país',
  contact: 'Contacto',
  date: 'Fecha',
  invoiceNumber: 'N° de factura o nota',
};

export const LOGIN_FAILED_REASONS: Record<string, string> = {
  USER_NOT_FOUND: 'usuario inexistente',
  USER_INACTIVE: 'usuario desactivado',
  ACCOUNT_LOCKED: 'cuenta bloqueada',
  WRONG_PASSWORD: 'contraseña incorrecta',
};

export function fullName(
  u: Pick<User, 'firstName' | 'lastName'> & { secondLastName?: string | null },
) {
  return [u.firstName, u.lastName, u.secondLastName].filter(Boolean).join(' ');
}

export function initials(u: Pick<User, 'firstName' | 'lastName'>) {
  return `${u.firstName[0] ?? ''}${u.lastName[0] ?? ''}`.toUpperCase();
}

export function formatCi(u: Pick<User, 'ciNumber' | 'ciComplement' | 'ciExtension'>) {
  return `${u.ciNumber}${u.ciComplement ? `-${u.ciComplement}` : ''} ${u.ciExtension}`;
}

const dateTimeFmt = new Intl.DateTimeFormat('es-BO', {
  timeZone: TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const dateFmt = new Intl.DateTimeFormat('es-BO', {
  timeZone: TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const timeFmt = new Intl.DateTimeFormat('es-BO', {
  timeZone: TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

export function formatDateTime(value?: string | null) {
  return value ? dateTimeFmt.format(new Date(value)) : '—';
}

/** Fecha de calendario (YYYY-MM-DD…) → DD/MM/AAAA, sin pasar por la zona horaria */
/** Hoy en Bolivia, AAAA-MM-DD */
export const todayBolivia = () => new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10);

export const formatDay = (value?: string | null) => (value ? value.slice(0, 10).split('-').reverse().join('/') : '—');

export function formatDate(value?: string | null) {
  return value ? dateFmt.format(new Date(value)) : '—';
}

export function formatTime(value?: string | null) {
  return value ? timeFmt.format(new Date(value)) : '—';
}

/** Duración legible entre dos fechas: "2 h 15 min" */
export function formatDuration(from: string, to?: string | null) {
  const ms = (to ? new Date(to) : new Date()).getTime() - new Date(from).getTime();
  const totalMin = Math.max(0, Math.round(ms / 60_000));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m} min`;
  return `${h} h ${m} min`;
}

/** Hace cuánto: "hace 5 min" */
export function timeAgo(value?: string | null) {
  if (!value) return 'Nunca';
  const diffMin = Math.round((Date.now() - new Date(value).getTime()) / 60_000);
  if (diffMin < 1) return 'Hace un momento';
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const h = Math.round(diffMin / 60);
  if (h < 24) return `Hace ${h} h`;
  const d = Math.round(h / 24);
  if (d < 30) return `Hace ${d} día${d === 1 ? '' : 's'}`;
  return formatDate(value);
}

/** Navegador legible a partir del user-agent */
export function describeUserAgent(ua?: string | null) {
  if (!ua) return '—';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\//.test(ua)
      ? 'Opera'
      : /Chrome\//.test(ua)
        ? 'Chrome'
        : /Firefox\//.test(ua)
          ? 'Firefox'
          : /Safari\//.test(ua)
            ? 'Safari'
            : ua.split(' ')[0];
  const os = /Windows/.test(ua)
    ? 'Windows'
    : /Android/.test(ua)
      ? 'Android'
      : /iPhone|iPad/.test(ua)
        ? 'iOS'
        : /Mac OS/.test(ua)
          ? 'macOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : '';
  return os ? `${browser} · ${os}` : browser;
}

/** Fecha "YYYY-MM-DD" → inicio/fin del día en hora de Bolivia (ISO) */
export function dayStartIso(day: string) {
  return `${day}T00:00:00-04:00`;
}
export function dayEndIso(day: string) {
  return `${day}T23:59:59-04:00`;
}
