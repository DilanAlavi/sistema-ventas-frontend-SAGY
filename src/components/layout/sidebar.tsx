import { ChevronDown, LogOut, Menu } from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '@/auth/auth-context';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { useCompany } from '@/hooks/use-company';
import { ROLE_LABELS, initials } from '@/lib/format';
import { cn } from '@/lib/utils';
import { NAV, isGroup, navPath, visibleNav, type NavGroupItem, type NavLinkItem } from './nav-config';

const linkBase =
  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors';
const linkIdle = 'text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-accent-foreground';
const linkActive = 'bg-sidebar-primary text-sidebar-primary-foreground shadow-sm';

function SidebarLink({
  item,
  nested,
  onNavigate,
}: {
  item: NavLinkItem;
  nested?: boolean;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  const current = navPath(useLocation().pathname) === item.to;
  return (
    <NavLink
      to={item.to}
      end
      onClick={onNavigate}
      className={cn(linkBase, nested && 'py-1.5', current ? linkActive : linkIdle)}
    >
      <Icon className={cn('shrink-0', nested ? 'size-4' : 'size-[18px]')} />
      <span className="truncate">{item.label}</span>
    </NavLink>
  );
}

function SidebarGroup({
  group,
  open,
  onToggle,
  onNavigate,
}: {
  group: NavGroupItem;
  open: boolean;
  onToggle: () => void;
  onNavigate?: () => void;
}) {
  const { pathname } = useLocation();
  const containsActive = group.children.some((c) => c.to === navPath(pathname));
  const Icon = group.icon;

  return (
    <Collapsible open={open} onOpenChange={onToggle}>
      <CollapsibleTrigger
        className={cn(
          linkBase,
          'w-full',
          containsActive ? 'text-sidebar-accent-foreground' : linkIdle,
        )}
      >
        <Icon className="size-[18px] shrink-0" />
        <span className="flex-1 text-left">{group.label}</span>
        <ChevronDown
          className={cn('size-4 shrink-0 transition-transform duration-200', open && 'rotate-180')}
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="overflow-hidden data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down">
        <div className="mt-1 ml-[21px] flex flex-col gap-0.5 border-l border-sidebar-border pl-3">
          {group.children.map((child) => (
            <SidebarLink key={child.to} item={child} nested onNavigate={onNavigate} />
          ))}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

/** Contenido del menú: se usa fijo en escritorio y dentro de un panel en celular */
export function SidebarContent({
  onNavigate,
  onClose,
}: {
  onNavigate?: () => void;
  /** Solo en celular: muestra el botón ☰ para ocultar el menú */
  onClose?: () => void;
}) {
  const { user, logout } = useAuth();
  const { data: company } = useCompany();
  const { pathname } = useLocation();

  // Grupo que contiene la página actual (en Inicio no hay ninguno → todo cerrado)
  const activeGroup =
    NAV.find((e) => isGroup(e) && e.children.some((c) => c.to === navPath(pathname)))?.label ?? null;

  // Acordeón: solo un grupo abierto a la vez
  const [openGroup, setOpenGroup] = useState<string | null>(activeGroup);

  // Si se llega a una página por otro camino (ej. accesos rápidos), abre su grupo
  useEffect(() => {
    if (activeGroup) setOpenGroup(activeGroup);
  }, [activeGroup]);

  if (!user) return null;

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      {/* Marca */}
      <div className="flex h-16 shrink-0 items-center gap-3 border-b border-sidebar-border px-5">
        {company?.logo ? (
          <img
            src={company.logo}
            alt=""
            className="size-9 rounded-lg bg-white object-contain p-0.5"
          />
        ) : (
          <div className="flex size-9 items-center justify-center rounded-lg bg-sidebar-primary text-lg font-bold text-white">
            {(company?.name ?? 'S')[0]}
          </div>
        )}
        <div className="min-w-0">
          <p className="truncate font-semibold text-white">{company?.name ?? 'SAGY'}</p>
          <p className="truncate text-xs text-sidebar-muted">Ventas e Inventarios</p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Ocultar menú"
            className="ml-auto flex size-9 shrink-0 items-center justify-center rounded-lg text-sidebar-muted transition-colors hover:bg-sidebar-accent hover:text-white"
          >
            <Menu className="size-5" />
          </button>
        )}
      </div>

      {/* Navegación */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {visibleNav(user.role).map((entry) =>
          isGroup(entry) ? (
            <SidebarGroup
              key={entry.label}
              group={entry}
              open={openGroup === entry.label}
              onToggle={() =>
                setOpenGroup((current) => (current === entry.label ? null : entry.label))
              }
              onNavigate={onNavigate}
            />
          ) : (
            <SidebarLink key={entry.to} item={entry} onNavigate={onNavigate} />
          ),
        )}
      </nav>

      {/* Usuario + cerrar sesión */}
      <div className="shrink-0 border-t border-sidebar-border p-3">
        <div className="mb-2 flex items-center gap-3 rounded-lg px-2 py-2">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-sidebar-accent text-sm font-semibold text-white">
            {initials(user)}
          </div>
          <div className="min-w-0 text-sm">
            <p className="truncate font-medium text-white">
              {user.firstName} {user.lastName}
            </p>
            <p className="truncate text-xs text-sidebar-muted">
              {ROLE_LABELS[user.role]} · {user.location.name}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          className={cn(linkBase, linkIdle, 'w-full hover:bg-red-500/15 hover:text-red-300')}
        >
          <LogOut className="size-[18px]" />
          Cerrar sesión
        </button>
      </div>
    </div>
  );
}
