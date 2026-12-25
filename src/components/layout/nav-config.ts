import {
  CalendarCheck,
  ChartColumn,
  FileText,
  History,
  Wallet,
  CirclePlus,
  Contact,
  HandCoins,
  ShoppingBag,
  ShoppingCart,
  Barcode,
  BadgeDollarSign,
  Receipt,
  Settings2,
  Star,
  AlertTriangle,
  ArrowLeftRight,
  ClipboardList,
  PackagePlus,
  Trophy,
  Truck,
  Warehouse,
  Boxes,
  Package,
  PackageSearch,
  Tags,
  Building2,
  Info,
  LayoutDashboard,
  MapPin,
  ShieldCheck,
  UserCircle,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { Role } from '@/types';

export interface NavLinkItem {
  label: string;
  to: string;
  icon: LucideIcon;
  /** Si se omite, lo ven todos los roles */
  roles?: Role[];
}

export interface NavGroupItem {
  label: string;
  icon: LucideIcon;
  children: NavLinkItem[];
}

export type NavEntry = NavLinkItem | NavGroupItem;

export const isGroup = (e: NavEntry): e is NavGroupItem => 'children' in e;

/**
 * Menú lateral. Para agregar un módulo nuevo (Ventas, Inventario…),
 * se añade aquí y se crea su ruta en router.tsx.
 */
export const NAV: NavEntry[] = [
  { label: 'Inicio', to: '/', icon: LayoutDashboard },
  {
    label: 'Empresa',
    icon: Building2,
    children: [
      { label: 'Usuarios', to: '/empresa/usuarios', icon: Users, roles: ['ADMIN', 'BRANCH_ADMIN'] },
      { label: 'Sedes', to: '/empresa/sedes', icon: MapPin, roles: ['ADMIN', 'BRANCH_ADMIN'] },
      { label: 'Auditoría', to: '/empresa/auditoria', icon: ShieldCheck, roles: ['ADMIN', 'BRANCH_ADMIN'] },
      { label: 'Información', to: '/empresa/informacion', icon: Info, roles: ['ADMIN'] },
      { label: 'Mi perfil', to: '/empresa/mi-perfil', icon: UserCircle },
    ],
  },
  {
    label: 'Productos',
    icon: Boxes,
    children: [
      { label: 'Productos', to: '/productos', icon: PackageSearch },
      { label: 'Empaques', to: '/productos/empaques', icon: Package },
      { label: 'Categorías y marcas', to: '/productos/catalogos', icon: Tags, roles: ['ADMIN', 'INVENTORY'] },
      { label: 'Etiquetas', to: '/productos/etiquetas', icon: Barcode, roles: ['ADMIN', 'BRANCH_ADMIN', 'INVENTORY'] },
    ],
  },
  {
    label: 'Inventario',
    icon: Warehouse,
    children: [
      { label: 'Existencias', to: '/inventario', icon: ClipboardList },
      { label: 'Añadir stock', to: '/inventario/anadir-stock', icon: PackagePlus, roles: ['ADMIN', 'BRANCH_ADMIN'] },
      { label: 'Envíos', to: '/inventario/envios', icon: Truck },
      { label: 'Bajo stock', to: '/inventario/bajo-stock', icon: AlertTriangle },
      { label: 'Movimientos', to: '/inventario/movimientos', icon: ArrowLeftRight },
    ],
  },
  {
    label: 'Ventas',
    icon: ShoppingCart,
    children: [
      { label: 'Nueva venta', to: '/ventas/nueva', icon: CirclePlus, roles: ['ADMIN', 'BRANCH_ADMIN', 'SELLER'] },
      { label: 'Ventas del día', to: '/ventas', icon: CalendarCheck, roles: ['ADMIN', 'BRANCH_ADMIN', 'SELLER'] },
      { label: 'Cotizaciones', to: '/ventas/cotizaciones', icon: FileText, roles: ['ADMIN', 'BRANCH_ADMIN', 'SELLER'] },
      { label: 'Caja', to: '/ventas/caja', icon: Wallet, roles: ['ADMIN', 'BRANCH_ADMIN', 'SELLER'] },
      { label: 'Historial de cajas', to: '/ventas/cajas', icon: History, roles: ['ADMIN', 'BRANCH_ADMIN'] },
      { label: 'Cuentas por cobrar', to: '/ventas/cobranza', icon: HandCoins, roles: ['ADMIN', 'BRANCH_ADMIN', 'SELLER'] },
      { label: 'Clientes', to: '/ventas/clientes', icon: Contact },
    ],
  },
  {
    label: 'Compras',
    icon: ShoppingBag,
    children: [
      { label: 'Nueva compra', to: '/compras/nueva', icon: CirclePlus, roles: ['ADMIN', 'INVENTORY'] },
      { label: 'Historial', to: '/compras', icon: ClipboardList, roles: ['ADMIN', 'INVENTORY'] },
      { label: 'Por pagar', to: '/compras/por-pagar', icon: HandCoins, roles: ['ADMIN'] },
      { label: 'Pagos', to: '/compras/pagos', icon: Receipt, roles: ['ADMIN'] },
      { label: 'Proveedores', to: '/compras/proveedores', icon: Contact, roles: ['ADMIN', 'INVENTORY'] },
    ],
  },
  {
    label: 'Reportes',
    icon: ChartColumn,
    children: [
      { label: 'Ventas', to: '/reportes', icon: ChartColumn, roles: ['ADMIN', 'BRANCH_ADMIN'] },
      { label: 'Más vendidos', to: '/reportes/productos', icon: Trophy, roles: ['ADMIN', 'BRANCH_ADMIN'] },
    ],
  },
  {
    label: 'Precios',
    icon: BadgeDollarSign,
    children: [
      { label: 'Lista de precios', to: '/precios', icon: Receipt },
      { label: 'Configuración', to: '/precios/configuracion', icon: Settings2, roles: ['ADMIN'] },
      { label: 'Precios Plus', to: '/precios/plus', icon: Star, roles: ['ADMIN'] },
    ],
  },
];

export function visibleNav(role: Role): NavEntry[] {
  const allowed = (item: NavLinkItem) => !item.roles || item.roles.includes(role);
  return NAV.flatMap<NavEntry>((entry) => {
    if (!isGroup(entry)) return allowed(entry) ? [entry] : [];
    const children = entry.children.filter(allowed);
    return children.length ? [{ ...entry, children }] : [];
  });
}

/** Opción del menú a la que pertenece la página (Nueva cotización está dentro de Cotizaciones; un cliente, en Clientes; la ficha de un producto, en su reporte) */
export const navPath = (pathname: string) =>
  ['/ventas/cotizaciones', '/ventas/clientes', '/reportes/productos'].find((p) => pathname.startsWith(`${p}/`)) ?? pathname;

/** Título de la sección actual (para la barra superior) */
export function titleForPath(pathname: string): string {
  for (const entry of NAV) {
    const items = isGroup(entry) ? entry.children : [entry];
    const match = items.find((i) => i.to === navPath(pathname));
    if (match) return isGroup(entry) ? `${entry.label} / ${match.label}` : match.label;
  }
  return '';
}
