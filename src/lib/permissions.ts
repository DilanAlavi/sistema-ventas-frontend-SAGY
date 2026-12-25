import type { PriceList, Role, User } from '@/types';

/** Usuarios logueados que pueden entrar a la gestión de la empresa */
export const MANAGER_ROLES: Role[] = ['ADMIN', 'BRANCH_ADMIN'];

export function isManager(role?: Role) {
  return !!role && MANAGER_ROLES.includes(role);
}

/** Roles que el usuario actual puede asignar al crear/editar */
export function assignableRoles(actorRole: Role): Role[] {
  if (actorRole === 'ADMIN') return ['ADMIN', 'BRANCH_ADMIN', 'SELLER', 'INVENTORY'];
  if (actorRole === 'BRANCH_ADMIN') return ['SELLER', 'INVENTORY'];
  return [];
}

/** Misma regla que el backend: quién puede editar a quién */
export function canEditUser(actor: User, target: User) {
  if (actor.role === 'ADMIN' || actor.id === target.id) return true;
  return (
    actor.role === 'BRANCH_ADMIN' &&
    target.locationId === actor.locationId &&
    (target.role === 'SELLER' || target.role === 'INVENTORY')
  );
}

/** Misma regla que el backend: tipos de cliente que el usuario puede asignar */
export function assignablePriceLists(role: Role, lists: PriceList[]) {
  const byId = new Map(lists.map((l) => [l.id, l]));
  const givesWholesale = (l: PriceList) => {
    const seen = new Set<string>();
    let cur: PriceList | undefined = l;
    while (cur && !seen.has(cur.id)) {
      if (cur.isWholesale) return true;
      seen.add(cur.id);
      cur = cur.fallbackListId ? byId.get(cur.fallbackListId) : undefined;
    }
    return false;
  };
  // PLUS no es un tipo de cliente: se da en Precios → Precios Plus
  return lists.filter((l) => l.isActive && !l.isSpecial && (isManager(role) || !givesWholesale(l)));
}

/** Crear, editar e importar productos, categorías y marcas */
export function canManageProducts(role?: Role) {
  return role === 'ADMIN' || role === 'INVENTORY';
}

export function canToggleUser(actor: User, target: User) {
  return actor.id !== target.id && canEditUser(actor, target);
}
