import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Eye, HandCoins, Pencil, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useCurrentUser } from '@/auth/auth-context';
import { EmptyState, PageHeader, Pagination, StatusBadge, Tag } from '@/components/common';
import { useSuccessDialog } from '@/components/feedback/success-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useDebounce } from '@/hooks/use-debounce';
import { usePriceConfig } from '@/hooks/use-price-config';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { formatBs } from '@/lib/pricing';
import type { Customer, Paginated } from '@/types';
import { CreditTermsDialog } from './credit-components';
import { CustomerFormDialog } from './customer-form-dialog';

const ALL = 'all';

export function CustomersPage() {
  const showSuccess = useSuccessDialog();
  const { role } = useCurrentUser();
  const isAdmin = role === 'ADMIN';
  // Inventario registra clientes, pero no ve ventas ni cuentas
  const canOpen = role !== 'INVENTORY';
  const [creditOf, setCreditOf] = useState<Customer | null>(null);
  const { data: config } = usePriceConfig();
  const [search, setSearch] = useState('');
  const [listId, setListId] = useState(ALL);
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<{ open: boolean; customer: Customer | null }>({ open: false, customer: null });
  const debounced = useDebounce(search);

  const params = { search: debounced || undefined, priceListId: listId === ALL ? undefined : listId, page, pageSize: 20 };
  const { data, isLoading } = useQuery({
    queryKey: ['customers', 'list', params],
    queryFn: async () => (await api.get<Paginated<Customer>>('/customers', { params })).data,
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader
        title="Clientes"
        description="El tipo de cliente define qué precios paga en cada venta."
        actions={
          <Button onClick={() => setDialog({ open: true, customer: null })}>
            <Plus /> Nuevo cliente
          </Button>
        }
      />
      <Card className="gap-0 overflow-hidden py-0">
        <div className="flex flex-col gap-2 border-b p-4 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar por nombre, CI/NIT o celular…"
              className="pl-9"
            />
          </div>
          <Select
            value={listId}
            onValueChange={(v) => {
              setListId(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-full sm:w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todos los tipos</SelectItem>
              {config?.lists.map((l) => (
                <SelectItem key={l.id} value={l.id}>
                  {l.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5 font-medium">Cliente</th>
              <th className="hidden px-3 py-2.5 font-medium sm:table-cell">CI / NIT</th>
              <th className="hidden px-3 py-2.5 font-medium md:table-cell">Celular</th>
              <th className="px-3 py-2.5 font-medium">Tipo</th>
              <th className="hidden px-3 py-2.5 font-medium lg:table-cell">Crédito</th>
              <th className="hidden px-3 py-2.5 font-medium xl:table-cell">Registrado</th>
              <th className="hidden px-3 py-2.5 font-medium sm:table-cell">Estado</th>
              <th className="w-10 px-3" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {isLoading &&
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i}>
                  <td colSpan={8} className="px-4 py-2">
                    <Skeleton className="h-8 w-full" />
                  </td>
                </tr>
              ))}
            {data?.data.map((c) => (
              <tr key={c.id} className={c.isActive ? undefined : 'text-muted-foreground'}>
                <td className="px-4 py-2.5 font-medium">
                  {canOpen ? (
                    <Link to={`/ventas/clientes/${c.id}`} className="hover:underline">
                      {c.name}
                    </Link>
                  ) : (
                    c.name
                  )}
                </td>
                <td className="hidden px-3 py-2.5 sm:table-cell">{c.documentNumber ?? '—'}</td>
                <td className="hidden px-3 py-2.5 md:table-cell">{c.phone ?? '—'}</td>
                <td className="px-3 py-2.5">
                  <Tag className="border-sky-200 bg-sky-50 text-sky-700">{c.priceList.name}</Tag>
                </td>
                <td className="hidden px-3 py-2.5 lg:table-cell">
                  {c.creditEnabled ? `${formatBs(c.creditLimit)} · ${c.creditDays} días` : '—'}
                </td>
                <td className="hidden px-3 py-2.5 xl:table-cell">{formatDate(c.createdAt)}</td>
                <td className="hidden px-3 py-2.5 sm:table-cell">
                  <StatusBadge active={c.isActive} />
                </td>
                <td className="px-3 py-2.5 text-right whitespace-nowrap">
                  {canOpen && (
                    <Button asChild variant="ghost" size="icon-sm">
                      <Link to={`/ventas/clientes/${c.id}`} aria-label={`Abrir ${c.name}`} title={role === 'SELLER' ? 'Ver cuenta' : 'Compras, productos y cuenta'}>
                        <Eye />
                      </Link>
                    </Button>
                  )}
                  {isAdmin && (
                    <Button variant="ghost" size="icon-sm" onClick={() => setCreditOf(c)} aria-label="Crédito" title="Crédito del cliente">
                      <HandCoins />
                    </Button>
                  )}
                  <Button variant="ghost" size="icon-sm" onClick={() => setDialog({ open: true, customer: c })} aria-label="Editar">
                    <Pencil />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!isLoading && data?.data.length === 0 && <EmptyState title="No hay clientes" />}
        {data && data.total > 0 && (
          <Pagination page={data.page} totalPages={data.totalPages} total={data.total} pageSize={data.pageSize} onPageChange={setPage} />
        )}
      </Card>
      <CreditTermsDialog customer={creditOf} onClose={() => setCreditOf(null)} />
      <CustomerFormDialog
        open={dialog.open}
        onOpenChange={(o) => setDialog((d) => ({ ...d, open: o }))}
        customer={dialog.customer}
        onSaved={(c) =>
          showSuccess({
            title: dialog.customer ? 'Cliente actualizado' : 'Cliente guardado correctamente',
            description: `${c.name} · ${c.priceList.name}`,
          })
        }
      />
    </>
  );
}
