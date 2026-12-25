import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowRight, PackageCheck, Search, Send } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useCurrentUser } from '@/auth/auth-context';
import { EmptyState, PageHeader, Pagination } from '@/components/common';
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useDebounce } from '@/hooks/use-debounce';
import { api } from '@/lib/api';
import { formatDateTime, fullName } from '@/lib/format';
import { TRANSFER_STATUS_META, transferNumber } from '@/lib/stock';
import type { Paginated, TransferListItem } from '@/types';
import { NewTransferSheet, TransferDetailDialog, TransferStatusBadge, useAllLocations } from './transfer-dialogs';

const ALL = 'all';
const PAGE_SIZE = 15;
type Box = 'incoming' | 'outgoing' | 'all';

export function TransfersPage() {
  const user = useCurrentUser();
  const isAdmin = user.role === 'ADMIN';
  // Filtros iniciales desde la dirección (enlaces del Inicio)
  const [url] = useSearchParams();
  const [box, setBox] = useState<Box>('incoming');
  const [status, setStatus] = useState(ALL);
  const [locationId, setLocationId] = useState(url.get('sede') ?? ALL);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [newOpen, setNewOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const debouncedSearch = useDebounce(search);
  const { data: locations = [] } = useAllLocations();

  // "Por recibir" muestra por defecto lo que está en camino
  const effectiveStatus = status === ALL ? (box === 'incoming' ? 'IN_TRANSIT' : undefined) : status;
  const params = {
    box,
    status: effectiveStatus,
    locationId: isAdmin && locationId !== ALL ? locationId : undefined,
    search: debouncedSearch || undefined,
    page,
    pageSize: PAGE_SIZE,
  };
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['inventory', 'transfers', params],
    queryFn: async () => (await api.get<Paginated<TransferListItem>>('/inventory/transfers', { params })).data,
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });

  return (
    <>
      <PageHeader
        title="Envíos"
        description={
          isAdmin
            ? 'Mercadería que viaja entre sedes. Cada envío lo confirma la sede que recibe.'
            : `Envíos que salen y llegan a ${user.location.name}.`
        }
        actions={
          <Button onClick={() => setNewOpen(true)}>
            <Send /> Nuevo envío
          </Button>
        }
      />

      <Tabs
        value={box}
        onValueChange={(v) => {
          setBox(v as Box);
          setStatus(ALL);
          setPage(1);
        }}
      >
        <TabsList className="mb-3">
          <TabsTrigger value="incoming">Por recibir</TabsTrigger>
          <TabsTrigger value="outgoing">Enviados</TabsTrigger>
          <TabsTrigger value="all">Historial</TabsTrigger>
        </TabsList>
      </Tabs>

      <Card className="gap-0 overflow-hidden py-0">
        <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar por número de envío o producto…"
              className="pl-9"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            {isAdmin && (
              <Select
                value={locationId}
                onValueChange={(v) => {
                  setLocationId(v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full sm:w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Todas las sedes</SelectItem>
                  {locations.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Select
              value={status}
              onValueChange={(v) => {
                setStatus(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full sm:w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>{box === 'incoming' ? 'En camino' : 'Todos los estados'}</SelectItem>
                {Object.entries(TRANSFER_STATUS_META).map(([v, m]) => (
                  <SelectItem key={v} value={v}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className={isFetching && !isLoading ? 'opacity-60 transition-opacity' : ''}>
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead className="pl-4">Envío</TableHead>
                <TableHead>Ruta</TableHead>
                <TableHead className="hidden lg:table-cell">Productos</TableHead>
                <TableHead className="hidden md:table-cell">Enviado</TableHead>
                <TableHead className="hidden xl:table-cell">Confirmado</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="pr-4 text-right">
                  <span className="sr-only">Acciones</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading &&
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={7} className="px-4">
                      <Skeleton className="h-10 w-full" />
                    </TableCell>
                  </TableRow>
                ))}
              {data?.data.map((t) => (
                <TableRow key={t.id} className="cursor-pointer" onClick={() => setSelected(t.id)}>
                  <TableCell className="pl-4 font-mono text-sm font-semibold">{transferNumber(t.number)}</TableCell>
                  <TableCell>
                    <span className="inline-flex flex-wrap items-center gap-1 text-sm">
                      {t.origin.name} <ArrowRight className="size-3.5 text-muted-foreground" /> {t.destination.name}
                    </span>
                  </TableCell>
                  <TableCell className="hidden max-w-64 lg:table-cell">
                    <p className="text-sm font-medium">{t.items.length} producto(s)</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {t.items.map((i) => i.product.code).join(', ')}
                    </p>
                  </TableCell>
                  <TableCell className="hidden text-xs md:table-cell">
                    <p>{formatDateTime(t.createdAt)}</p>
                    <p className="text-muted-foreground">{fullName(t.createdBy)}</p>
                  </TableCell>
                  <TableCell className="hidden text-xs xl:table-cell">
                    {t.closedAt ? (
                      <>
                        <p>{formatDateTime(t.closedAt)}</p>
                        <p className="text-muted-foreground">{t.closedBy ? fullName(t.closedBy) : ''}</p>
                      </>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <TransferStatusBadge status={t.status} hasDifferences={t.hasDifferences} />
                  </TableCell>
                  <TableCell className="pr-4 text-right">
                    {t.canReceive && (
                      <Button size="sm" onClick={(e) => (e.stopPropagation(), setSelected(t.id))}>
                        <PackageCheck /> <span className="hidden sm:inline">Recibir</span>
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {!isLoading && data?.data.length === 0 && (
            <EmptyState
              title={box === 'incoming' && status === ALL ? 'No hay envíos por recibir' : 'No hay envíos'}
              description={box === 'incoming' && status === ALL ? 'Cuando otra sede te envíe mercadería, aparecerá aquí.' : undefined}
            />
          )}
        </div>
        {data && (
          <Pagination
            page={data.page}
            totalPages={data.totalPages}
            total={data.total}
            pageSize={data.pageSize}
            onPageChange={setPage}
          />
        )}
      </Card>

      <NewTransferSheet open={newOpen} onOpenChange={setNewOpen} />
      <TransferDetailDialog transferId={selected} onClose={() => setSelected(null)} />
    </>
  );
}
