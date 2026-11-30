import { LogOut, Menu, UserCircle } from 'lucide-react';
import { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { useCurrentUser, useAuth } from '@/auth/auth-context';
import { Tag } from '@/components/common';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { ROLE_BADGE_CLASS, ROLE_LABELS, initials } from '@/lib/format';
import { titleForPath } from './nav-config';
import { NotificationBell } from './notification-bell';
import { SidebarContent } from './sidebar';

export function AppLayout() {
  const user = useCurrentUser();
  const { logout } = useAuth();
  const { pathname } = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-svh">
      {/* Menú fijo en escritorio */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 md:block">
        <SidebarContent />
      </aside>

      {/* Menú desplegable en celular */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-72 border-none p-0" showCloseButton={false}>
          <SheetTitle className="sr-only">Menú</SheetTitle>
          <SheetDescription className="sr-only">Navegación principal</SheetDescription>
          <SidebarContent
            onNavigate={() => setMobileOpen(false)}
            onClose={() => setMobileOpen(false)}
          />
        </SheetContent>
      </Sheet>

      <div className="md:pl-64">
        {/* Barra superior */}
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur sm:px-6">
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Abrir menú"
          >
            <Menu />
          </Button>
          <p className="truncate text-sm font-medium text-muted-foreground">
            {titleForPath(pathname)}
          </p>

          <div className="ml-auto flex items-center gap-3">
            <NotificationBell />
            <div className="hidden text-right text-sm leading-tight sm:block">
              <p className="font-medium">
                {user.firstName} {user.lastName}
              </p>
              <p className="text-xs text-muted-foreground">{user.location.name}</p>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex size-10 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground ring-offset-2 transition hover:ring-2 hover:ring-primary/40"
                  aria-label="Menú de usuario"
                >
                  {initials(user)}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel className="font-normal">
                  <p className="font-medium">
                    {user.firstName} {user.lastName}
                  </p>
                  <p className="text-xs text-muted-foreground">@{user.username}</p>
                  <Tag className={`mt-2 ${ROLE_BADGE_CLASS[user.role]}`}>
                    {ROLE_LABELS[user.role]}
                  </Tag>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to="/empresa/mi-perfil">
                    <UserCircle /> Mi perfil
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onClick={() => void logout()}>
                  <LogOut /> Cerrar sesión
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
