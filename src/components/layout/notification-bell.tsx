import { useQuery } from '@tanstack/react-query';
import { Bell, ChevronRight, PackageCheck } from 'lucide-react';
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

/** Campanita: productos en bajo stock (todos los roles; cada uno ve su sede) */
export function NotificationBell() {
  const navigate = useNavigate();
  const { data } = useQuery({
    queryKey: ['inventory', 'alerts'],
    queryFn: async () => (await api.get<StockAlerts>('/inventory/alerts')).data,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });

  const count = data?.count ?? 0;
  const badge = count > 99 ? '99+' : String(count);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={count ? `${count} productos en bajo stock` : 'Notificaciones'}
        >
          <Bell className={cn('size-5', count > 0 && 'animate-[wiggle_1s_ease-in-out_1]')} />
          {count > 0 && (
            <span
              className={cn(
                'absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-bold text-white ring-2 ring-background',
                data?.outCount ? 'bg-red-500' : 'bg-amber-500',
              )}
            >
              {badge}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[min(92vw,380px)] p-0">
        <DropdownMenuLabel className="flex items-center justify-between px-4 py-3">
          <span className="font-semibold">Bajo stock</span>
          {count > 0 && (
            <span className="text-xs font-normal text-muted-foreground">
              {count} producto(s){data?.outCount ? ` · ${data.outCount} sin stock` : ''}
            </span>
          )}
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="m-0" />
        {count === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
            <PackageCheck className="size-8 text-emerald-500" />
            <p className="text-sm font-medium">Todo en orden</p>
            <p className="text-xs text-muted-foreground">Ningún producto está por debajo de su mínimo.</p>
          </div>
        ) : (
          <div className="max-h-80 overflow-y-auto py-1">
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
          Ver todos <ChevronRight className="size-4" />
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
