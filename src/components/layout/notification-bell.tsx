import { useQuery } from '@tanstack/react-query';
import { Bell, ChevronRight, PackageCheck, Truck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { api } from '@/lib/api';
import { STATUS_META, qtyLabel } from '@/lib/stock';
import { cn } from '@/lib/utils';
import type { StockAlerts } from '@/types';

/** Campanita: envíos por recibir + productos en bajo stock (cada uno ve su sede) */
export function NotificationBell() {
  const navigate = useNavigate();
  const { data } = useQuery({
    queryKey: ['inventory', 'alerts'],
    queryFn: async () => (await api.get<StockAlerts>('/inventory/alerts')).data,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });

  const low = data?.count ?? 0;
  const incoming = data?.incomingTransfers ?? 0;
  const total = low + incoming;
  const badge = total > 99 ? '99+' : String(total);
  const urgent = incoming > 0 || (data?.outCount ?? 0) > 0;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={total ? `${total} notificaciones` : 'Notificaciones'}
        >
          <Bell className={cn('size-5', total > 0 && 'animate-[wiggle_1s_ease-in-out_1]')} />
          {total > 0 && (
            <span
              className={cn(
                'absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-bold text-white ring-2 ring-background',
                urgent ? 'bg-red-500' : 'bg-amber-500',
              )}
            >
              {badge}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[min(92vw,380px)] p-0">
        {/* Envíos por recibir */}
        {incoming > 0 && (
          <>
            <DropdownMenuItem
              className="flex items-center gap-3 rounded-none bg-sky-50 px-4 py-3 focus:bg-sky-100"
              onClick={() => navigate('/inventario/envios')}
            >
              <div className="flex size-9 items-center justify-center rounded-full bg-sky-100 text-sky-700">
                <Truck className="size-4" />
              </div>
              <span className="flex-1">
                <span className="block text-sm font-semibold">
                  {incoming} envío{incoming === 1 ? '' : 's'} por recibir
                </span>
                <span className="block text-xs text-muted-foreground">Confirma lo que llegó para sumar el stock</span>
              </span>
              <ChevronRight className="size-4" />
            </DropdownMenuItem>
            <DropdownMenuSeparator className="m-0" />
          </>
        )}

        <DropdownMenuLabel className="flex items-center justify-between px-4 py-3">
          <span className="font-semibold">Bajo stock</span>
          {low > 0 && (
            <span className="text-xs font-normal text-muted-foreground">
              {low} producto(s){data?.outCount ? ` · ${data.outCount} sin stock` : ''}
            </span>
          )}
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="m-0" />
        {low === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
            <PackageCheck className="size-8 text-emerald-500" />
            <p className="text-sm font-medium">Todo en orden</p>
            <p className="text-xs text-muted-foreground">Ningún producto está por debajo de su mínimo.</p>
          </div>
        ) : (
          <div className="max-h-72 overflow-y-auto py-1">
            {data!.items.map((item) => (
              <DropdownMenuItem
                key={item.id}
                className="flex items-start gap-3 rounded-none px-4 py-2.5"
                onClick={() => navigate('/inventario/bajo-stock')}
              >
                <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', STATUS_META[item.status].dot)} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{item.product.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {item.location.name} · hay {qtyLabel(item.quantity, item.product.baseUnit)} · mín.{' '}
                    {qtyLabel(item.minBase ?? 0, item.product.baseUnit)}
                  </span>
                </span>
              </DropdownMenuItem>
            ))}
          </div>
        )}
        <DropdownMenuSeparator className="m-0" />
        <DropdownMenuItem
          className="justify-center rounded-none py-3 font-medium text-primary"
          onClick={() => navigate('/inventario/bajo-stock')}
        >
          Ver todo el bajo stock <ChevronRight className="size-4" />
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
