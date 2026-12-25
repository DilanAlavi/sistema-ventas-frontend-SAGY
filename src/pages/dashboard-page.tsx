import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  FileText,
  HandCoins,
  PackagePlus,
  Receipt,
  ShoppingCart,
  TicketPercent,
  TrendingUp,
  Truck,
  Users,
  Wallet,
  Warehouse,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useCurrentUser } from '@/auth/auth-context';
import { ErrorAlert, Tag } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api, getErrorMessage } from '@/lib/api';
import { formatDay, formatTime, fullName, ROLE_BADGE_CLASS, ROLE_LABELS, TIME_ZONE, timeAgo } from '@/lib/format';
import { formatBs } from '@/lib/pricing';
import { cn } from '@/lib/utils';
import type { Dashboard, DashboardPrevious, DashboardTop } from '@/types';
import { DaysChart } from './reports/days-chart';

const ALL = 'all';

function greeting() {
  const hour = Number(
    new Intl.DateTimeFormat('es-BO', { hour: 'numeric', hourCycle: 'h23', timeZone: TIME_ZONE }).format(new Date()),
  );
  if (hour < 12) return 'Buenos días';
  if (hour < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

/** Dirección de una pantalla con sus filtros puestos */
function link(path: string, filters: Record<string, string | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value) query.set(key, value);
  return query.size ? `${path}?${query}` : path;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// ───────────── Piezas ─────────────

/** Un número: toda la tarjeta lleva a su pantalla detallada */
function Stat({ to, icon: Icon, tone, label, value, children }: {
  to: string;
  icon: LucideIcon;
  tone: string;
  label: string;
  value: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Link to={to} className="group rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
      <Card className="h-full flex-row items-start gap-3 p-4 transition group-hover:border-primary/40 group-hover:shadow-md">
        <div className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', tone)}>
          <Icon className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="text-xl font-semibold break-words">{value}</p>
          {children && <div className="mt-0.5 text-xs text-muted-foreground">{children}</div>}
        </div>
        <ArrowRight className="mt-1 size-4 shrink-0 text-muted-foreground/50 transition group-hover:translate-x-0.5 group-hover:text-primary" />
      </Card>
    </Link>
  );
}

/** Hoy contra lo que se llevaba ese día a esta misma hora */
function Comparison({ to, label, today, previous }: { to: string; label: string; today: string; previous: DashboardPrevious }) {
  const before = Number(previous.soFar);
  const change = before > 0 ? ((Number(today) - before) / before) * 100 : null;
  const up = (change ?? 0) >= 0;
  return (
    <Link to={to} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 transition hover:border-primary/40 hover:shadow-sm">
      <div className="min-w-0 text-sm">
        <p className="font-medium">{label}</p>
        <p className="text-xs text-muted-foreground">
          <span className="whitespace-nowrap">A esta hora {formatBs(previous.soFar)}</span> ·{' '}
          <span className="whitespace-nowrap">todo el día {formatBs(previous.net)}</span>
        </p>
      </div>
      {change === null ? (
        <span className="shrink-0 text-xs text-muted-foreground">Sin ventas a esta hora</span>
      ) : (
        <span className={cn('shrink-0 font-semibold tabular-nums', up ? 'text-emerald-700' : 'text-red-700')}>
          {up ? '▲' : '▼'} {Math.abs(change).toFixed(0)} %<span className="sr-only"> {up ? 'más' : 'menos'}</span>
        </span>
      )}
    </Link>
  );
}

function Section({ title, to, action, className, children }: { title: string; to?: string; action?: string; className?: string; children: ReactNode }) {
  return (
    <Card className={cn('gap-3 p-4', className)}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">{title}</h2>
        {to && (
          <Link to={to} className="shrink-0 text-sm font-medium text-primary hover:underline">
            {action}
          </Link>
        )}
      </div>
      {children}
    </Card>
  );
}

function TopList({ rows, empty }: { rows: DashboardTop[]; empty: string }) {
  if (!rows.length) return <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>;
  const max = Number(rows[0].net);
  return (
    <ol className="space-y-1">
      {rows.map((p, i) => (
        <li key={p.id}>
          <Link to={link('/productos', { buscar: p.code })} className="block rounded-lg px-2 py-1.5 hover:bg-muted/60">
            <span className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 break-words">
                <span className="text-muted-foreground">{i + 1}.</span> {p.name}
              </span>
              <b className="shrink-0 tabular-nums">{formatBs(p.net)}</b>
            </span>
            <span className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                <span className="block h-full rounded-full bg-blue-600" style={{ width: `${(Number(p.net) / max) * 100}%` }} />
              </span>
              {p.units.toLocaleString('es-BO')} {p.units === 1 ? 'pieza' : 'piezas'}
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

function TopProducts({ top }: { top: NonNullable<Dashboard['top']> }) {
  const today = <TopList rows={top.today} empty="Todavía no hay ventas hoy." />;
  if (!top.month) return <Section title="Tus productos más vendidos hoy">{today}</Section>;
  return (
    <Section title="Productos más vendidos">
      <Tabs defaultValue="today">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="today">Hoy</TabsTrigger>
          <TabsTrigger value="month">Este mes</TabsTrigger>
        </TabsList>
        <TabsContent value="today">{today}</TabsContent>
        <TabsContent value="month">
          <TopList rows={top.month} empty="Todavía no hay ventas este mes." />
        </TabsContent>
      </Tabs>
    </Section>
  );
}

function OpenCash({ cash, showLocation, to }: { cash: NonNullable<Dashboard['cash']>; showLocation: boolean; to: string }) {
  return (
    <Section title={`Cajas abiertas ahora (${cash.length})`} to={to} action="Ver cajas">
      {cash.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No hay cajas abiertas.</p>}
      <ul className="max-h-72 divide-y overflow-y-auto">
        {cash.map((c) => (
          <li key={c.id}>
            <Link to={link('/ventas/cajas', { estado: 'OPEN', ver: c.id })} className="flex items-center justify-between gap-3 rounded-lg px-2 py-2 text-sm hover:bg-muted/60">
              <span className="min-w-0">
                <span className="block font-medium break-words">{fullName(c.user)}</span>
                <span className="block text-xs text-muted-foreground">
                  CAJA-{String(c.number).padStart(6, '0')}
                  {showLocation && ` · ${c.location.name}`}
                </span>
              </span>
              <span className="shrink-0 text-right text-xs text-muted-foreground">{timeAgo(c.openedAt)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}

const GRID = 'grid gap-3 sm:grid-cols-2 xl:grid-cols-3';

/** Admin y Admin Sucursal */
function CompanyPanel({ data, sede }: { data: Dashboard; sede?: string }) {
  const { sales, top, cash, receivable, payable, quotes, transfers, team, date } = data;
  if (!sales || !top || !cash || !receivable || !quotes || !transfers || !team) return null;
  const { today } = sales;
  const isAdmin = data.scope === 'company';
  const report = (desde: string, hasta = desde, seccion?: string) => link('/reportes', { desde, hasta, sede, seccion });
  const days = sales.days!;
  return (
    <div className="space-y-5">
      <div className={GRID}>
        <Stat to={report(date)} icon={TrendingUp} tone="bg-emerald-100 text-emerald-700" label="Vendido hoy" value={formatBs(today.net)}>
          {Number(today.returned) > 0 && `Ya restadas devoluciones por ${formatBs(today.returned)}`}
        </Stat>
        <Stat to={link('/ventas', { fecha: date, sede })} icon={Receipt} tone="bg-sky-100 text-sky-700" label="Ventas de hoy" value={today.sales} />
        <Stat to={report(date)} icon={TicketPercent} tone="bg-indigo-100 text-indigo-700" label="Ticket promedio" value={formatBs(today.averageTicket)}>
          Lo vendido entre la cantidad de ventas
        </Stat>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Comparison to={report(sales.yesterday!.date)} label={`Contra ayer, ${formatDay(sales.yesterday!.date)}`} today={today.net} previous={sales.yesterday!} />
        <Comparison
          to={report(sales.lastWeek!.date)}
          label={`Contra el mismo día de la semana pasada, ${formatDay(sales.lastWeek!.date)}`}
          today={today.net}
          previous={sales.lastWeek!}
        />
      </div>

      <Section title="Ventas de los últimos 30 días" to={report(days[0].key, date, 'days')} action="Ver reporte">
        <DaysChart days={days} />
      </Section>

      <div className={GRID}>
        <Stat to={link('/ventas/cobranza', { sede })} icon={HandCoins} tone="bg-violet-100 text-violet-700" label="Por cobrar" value={formatBs(receivable.total)}>
          {plural(receivable.customers, 'cliente debe', 'clientes deben')}
        </Stat>
        <Stat
          to={link('/ventas/cobranza', { sede, vencidas: '1' })}
          icon={HandCoins}
          tone={Number(receivable.overdue) > 0 ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-600'}
          label="Vencido por cobrar"
          value={formatBs(receivable.overdue)}
        >
          {receivable.overdueCustomers ? plural(receivable.overdueCustomers, 'cliente atrasado', 'clientes atrasados') : 'Nadie está atrasado'}
        </Stat>
        {payable && (
          <Stat to="/compras/por-pagar" icon={Wallet} tone="bg-amber-100 text-amber-700" label="Por pagar a proveedores" value={formatBs(payable.total)}>
            {payable.purchases
              ? `${plural(payable.purchases, 'compra', 'compras')} de ${plural(payable.suppliers, 'proveedor', 'proveedores')}`
              : 'No se debe nada'}
            {sede && ' · toda la empresa'}
          </Stat>
        )}
        <Stat
          to={link('/inventario/envios', { sede })}
          icon={Truck}
          tone={transfers.pending ? 'bg-orange-100 text-orange-700' : 'bg-slate-100 text-slate-600'}
          label="Envíos por recibir"
          value={transfers.pending}
        >
          {transfers.oldest ? `El más antiguo salió ${timeAgo(transfers.oldest).toLowerCase()}` : 'Nada en camino'}
        </Stat>
        <Stat to={link('/ventas/cotizaciones', { estado: 'VALID', sede })} icon={FileText} tone="bg-teal-100 text-teal-700" label="Cotizaciones vigentes" value={quotes.valid}>
          Por {formatBs(quotes.validTotal)}
        </Stat>
        <Stat
          to={link('/ventas/cotizaciones', { estado: 'CONVERTED', desde: quotes.from, sede })}
          icon={FileText}
          tone="bg-teal-100 text-teal-700"
          label="Cotizaciones que fueron venta"
          value={quotes.created ? `${Math.round((quotes.converted / quotes.created) * 100)} %` : '—'}
        >
          {quotes.created ? `${quotes.converted} de ${quotes.created} hechas este mes` : 'Ninguna hecha este mes'}
        </Stat>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <TopProducts top={top} />
        <OpenCash cash={cash} showLocation={isAdmin && !sede} to={link('/ventas/cajas', { estado: 'OPEN', sede })} />
      </div>

      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <Users className="size-4" aria-hidden />
        <Link to="/empresa/usuarios" className="hover:text-foreground hover:underline">
          {plural(team.active, 'usuario activo', 'usuarios activos')}
        </Link>
        <Link to="/empresa/auditoria" className="hover:text-foreground hover:underline">
          {team.online} en línea ahora
        </Link>
        <Link to="/empresa/auditoria" className={cn('hover:underline', team.failedLogins > 0 ? 'text-red-700' : 'hover:text-foreground')}>
          {plural(team.failedLogins, 'intento fallido', 'intentos fallidos')} de ingreso hoy
        </Link>
      </p>
    </div>
  );
}

/** Vendedor: solo lo suyo del día */
function SellerPanel({ data }: { data: Dashboard }) {
  const user = useCurrentUser();
  const { sales, top, cash, quotes, date } = data;
  if (!sales || !top || !cash || !quotes) return null;
  const { today } = sales;
  const open = cash[0];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        <Button asChild>
          <Link to="/ventas/nueva">
            <ShoppingCart /> Nueva venta
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/ventas/cotizaciones/nueva">
            <FileText /> Nueva cotización
          </Link>
        </Button>
      </div>
      <div className={GRID}>
        <Stat to="/ventas" icon={TrendingUp} tone="bg-emerald-100 text-emerald-700" label="Vendiste hoy" value={formatBs(today.net)}>
          {Number(today.returned) > 0 && `Ya restadas devoluciones por ${formatBs(today.returned)}`}
        </Stat>
        <Stat to="/ventas" icon={Receipt} tone="bg-sky-100 text-sky-700" label="Tus ventas de hoy" value={today.sales} />
        <Stat to="/ventas" icon={TicketPercent} tone="bg-indigo-100 text-indigo-700" label="Ticket promedio" value={formatBs(today.averageTicket)} />
        <Stat
          to="/ventas/caja"
          icon={Wallet}
          tone={open ? 'bg-violet-100 text-violet-700' : 'bg-amber-100 text-amber-700'}
          label="Tu caja"
          value={open ? 'Abierta' : 'Cerrada'}
        >
          {open ? `Desde las ${formatTime(open.openedAt).slice(0, 5)} · ${open.location.name}` : 'Ábrela para poder vender'}
        </Stat>
        <Stat
          to={link('/ventas/cotizaciones', { estado: 'VALID', vendedor: user.id })}
          icon={FileText}
          tone="bg-teal-100 text-teal-700"
          label="Tus cotizaciones vigentes"
          value={quotes.valid}
        >
          Por {formatBs(quotes.validTotal)}
        </Stat>
        <Stat
          to={link('/ventas/cotizaciones', { vendedor: user.id, desde: date })}
          icon={FileText}
          tone="bg-teal-100 text-teal-700"
          label="Cotizaciones que hiciste hoy"
          value={quotes.created}
        >
          {quotes.converted ? plural(quotes.converted, 'ya es venta', 'ya son venta') : 'Ninguna es venta todavía'}
        </Stat>
      </div>
      <TopProducts top={top} />
    </div>
  );
}

function InventoryPanel({ data }: { data: Dashboard }) {
  const pending = data.transfers?.pending ?? 0;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline">
          <Link to="/inventario">
            <Warehouse /> Ver stock
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/compras">
            <PackagePlus /> Compras
          </Link>
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Stat to="/inventario/envios" icon={Truck} tone={pending ? 'bg-orange-100 text-orange-700' : 'bg-slate-100 text-slate-600'} label="Envíos por recibir" value={pending}>
          {data.transfers?.oldest ? `El más antiguo salió ${timeAgo(data.transfers.oldest).toLowerCase()}` : 'Nada en camino'}
        </Stat>
      </div>
    </div>
  );
}

// ───────────── Pantalla ─────────────

export function DashboardPage() {
  const user = useCurrentUser();
  const isAdmin = user.role === 'ADMIN';
  // La sucursal queda en la dirección: al volver atrás se conserva
  const [url, setUrl] = useSearchParams();
  const sede = (isAdmin && url.get('sede')) || undefined;
  const { data, error, isPlaceholderData } = useQuery({
    queryKey: ['dashboard', user.id, sede],
    queryFn: async () => (await api.get<Dashboard>('/dashboard', { params: { locationId: sede } })).data,
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
    staleTime: 0,
  });

  const today = new Intl.DateTimeFormat('es-BO', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: TIME_ZONE,
  }).format(new Date());

  return (
    <>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-muted-foreground first-letter:uppercase">{today}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            {greeting()}, {user.firstName}
          </h1>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Tag className={ROLE_BADGE_CLASS[user.role]}>{ROLE_LABELS[user.role]}</Tag>
            {!isAdmin && user.location.name}
          </p>
        </div>
        {isAdmin && (
          <Select value={sede ?? ALL} onValueChange={(v) => setUrl(v === ALL ? {} : { sede: v }, { replace: true })}>
            <SelectTrigger className="w-full sm:w-56" aria-label="Sucursal">
              <SelectValue placeholder="Sucursal" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todas las sucursales</SelectItem>
              {data?.locations?.map((l) => (
                <SelectItem key={l.id} value={l.id}>
                  {l.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      {error && (
        <div className="mb-4">
          <ErrorAlert message={getErrorMessage(error)} />
        </div>
      )}
      {!data && !error && (
        <div className={GRID}>
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      )}
      {data && (
        <div className={cn('transition-opacity', isPlaceholderData && 'pointer-events-none opacity-50')}>
          {data.scope === 'seller' ? (
            <SellerPanel data={data} />
          ) : data.scope === 'inventory' ? (
            <InventoryPanel data={data} />
          ) : (
            <CompanyPanel data={data} sede={sede} />
          )}
        </div>
      )}
    </>
  );
}
