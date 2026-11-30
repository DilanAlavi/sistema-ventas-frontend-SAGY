import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, Pencil, Plus, Power, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { EmptyState, ErrorAlert, Field, PageHeader, StatusBadge } from '@/components/common';
import { useSuccessDialog } from '@/components/feedback/success-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useBrands, useCategories } from '@/hooks/use-catalogs';
import { api, getErrorMessage } from '@/lib/api';
import type { CatalogItem } from '@/types';

type Kind = 'categories' | 'brands';
const LABEL: Record<Kind, { one: string; title: string }> = {
  categories: { one: 'categoría', title: 'Categoría' },
  brands: { one: 'marca', title: 'Marca' },
};

function CatalogTable({ kind }: { kind: Kind }) {
  const queryClient = useQueryClient();
  const showSuccess = useSuccessDialog();
  const categories = useCategories(kind === 'categories');
  const brands = useBrands(kind === 'brands');
  const { data = [], isLoading } = kind === 'categories' ? categories : brands;

  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<CatalogItem | null>(null);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (dialogOpen) {
      setName(editing?.name ?? '');
      setError(null);
    }
  }, [dialogOpen, editing]);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['catalogs'] });

  const save = useMutation({
    mutationFn: async () => {
      const body = { name: name.trim().toUpperCase() };
      return editing
        ? (await api.patch<CatalogItem>(`/${kind}/${editing.id}`, body)).data
        : (await api.post<CatalogItem>(`/${kind}`, body)).data;
    },
    onSuccess: async (item) => {
      await invalidate();
      await queryClient.invalidateQueries({ queryKey: ['products'] });
      setDialogOpen(false);
      showSuccess({
        title: `${LABEL[kind].title} ${editing ? 'actualizada' : 'guardada correctamente'}`,
        description: item.name,
      });
    },
    onError: (e) => setError(getErrorMessage(e)),
  });

  const toggle = useMutation({
    mutationFn: async (item: CatalogItem) =>
      (await api.patch<CatalogItem>(`/${kind}/${item.id}`, { isActive: !item.isActive })).data,
    onSuccess: async (item) => {
      await invalidate();
      showSuccess({
        title: `${LABEL[kind].title} ${item.isActive ? 'activada' : 'desactivada'}`,
        description: item.isActive
          ? `${item.name} vuelve a estar disponible.`
          : `${item.name} ya no aparecerá al crear productos. Los productos existentes no cambian.`,
      });
    },
  });

  const filtered = data.filter((i) => i.name.includes(search.trim().toUpperCase()));

  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className="flex flex-col gap-2 border-b p-4 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Buscar ${LABEL[kind].one}…`}
            className="pl-9 uppercase placeholder:normal-case"
          />
        </div>
        <Button
          onClick={() => {
            setEditing(null);
            setDialogOpen(true);
          }}
        >
          <Plus /> Nueva {LABEL[kind].one}
        </Button>
      </div>
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40 hover:bg-muted/40">
            <TableHead className="pl-4">Nombre</TableHead>
            <TableHead className="text-center">Productos</TableHead>
            <TableHead className="hidden sm:table-cell">Estado</TableHead>
            <TableHead className="pr-4 text-right">Acciones</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading &&
            Array.from({ length: 5 }).map((_, i) => (
              <TableRow key={i}>
                <TableCell colSpan={4} className="px-4">
                  <Skeleton className="h-8 w-full" />
                </TableCell>
              </TableRow>
            ))}
          {filtered.map((item) => (
            <TableRow key={item.id} className={!item.isActive ? 'text-muted-foreground' : undefined}>
              <TableCell className="pl-4 font-medium">{item.name}</TableCell>
              <TableCell className="text-center tabular-nums">{item._count?.products ?? 0}</TableCell>
              <TableCell className="hidden sm:table-cell">
                <StatusBadge active={item.isActive} />
              </TableCell>
              <TableCell className="pr-4">
                <div className="flex justify-end gap-0.5">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Editar"
                    onClick={() => {
                      setEditing(item);
                      setDialogOpen(true);
                    }}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={item.isActive ? 'Desactivar' : 'Activar'}
                    disabled={toggle.isPending}
                    onClick={() => toggle.mutate(item)}
                    className={item.isActive ? 'text-red-600 hover:bg-red-50' : 'text-emerald-600 hover:bg-emerald-50'}
                  >
                    <Power />
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {!isLoading && filtered.length === 0 && <EmptyState title={`No hay ${LABEL[kind].one}s`} />}

      <Dialog open={dialogOpen} onOpenChange={(o) => !save.isPending && setDialogOpen(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editing ? `Editar ${LABEL[kind].one}` : `Nueva ${LABEL[kind].one}`}
            </DialogTitle>
            <DialogDescription>Se guarda en MAYÚSCULAS y no puede repetirse.</DialogDescription>
          </DialogHeader>
          <form
            id="catalog-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) return setError('El nombre es obligatorio');
              save.mutate();
            }}
            className="grid gap-4"
          >
            <ErrorAlert message={error} />
            <Field label="Nombre" htmlFor="catalog-name" required>
              <Input
                id="catalog-name"
                autoFocus
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="uppercase"
              />
            </Field>
          </form>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={save.isPending}>
              Cancelar
            </Button>
            <Button type="submit" form="catalog-form" disabled={save.isPending}>
              {save.isPending && <Loader2 className="animate-spin" />}
              Guardar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

export function CatalogsPage() {
  return (
    <>
      <PageHeader
        title="Categorías y marcas"
        description="Listas que se usan al crear productos. Se desactivan en vez de borrarse."
      />
      <Tabs defaultValue="categories">
        <TabsList className="mb-2">
          <TabsTrigger value="categories">Categorías</TabsTrigger>
          <TabsTrigger value="brands">Marcas</TabsTrigger>
        </TabsList>
        <TabsContent value="categories">
          <CatalogTable kind="categories" />
        </TabsContent>
        <TabsContent value="brands">
          <CatalogTable kind="brands" />
        </TabsContent>
      </Tabs>
    </>
  );
}
