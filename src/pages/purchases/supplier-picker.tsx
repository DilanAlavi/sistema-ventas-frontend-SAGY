import { useQuery } from '@tanstack/react-query';
import { Search, Store, UserPlus, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useDebounce } from '@/hooks/use-debounce';
import { api } from '@/lib/api';
import type { Paginated, Supplier } from '@/types';
import { SupplierFormDialog } from './supplier-form-dialog';

const describe = (s: Supplier) =>
  [s.documentNumber && `NIT/CI ${s.documentNumber}`, s.phone, s.city].filter(Boolean).join(' · ') || 'Sin más datos';

/** Buscar proveedor o crear uno ahí mismo */
export function SupplierPicker({ supplier, onChange }: { supplier: Supplier | null; onChange: (s: Supplier | null) => void }) {
  const [term, setTerm] = useState('');
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const debounced = useDebounce(term, 250);
  const { data } = useQuery({
    queryKey: ['suppliers', 'picker', debounced],
    queryFn: async () =>
      (await api.get<Paginated<Supplier>>('/suppliers', { params: { search: debounced, status: 'active', pageSize: 8 } })).data,
    enabled: open,
  });

  if (supplier)
    return (
      <div className="flex items-center gap-3 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-sky-500 text-white">
          <Store className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{supplier.name}</p>
          <p className="truncate text-xs text-muted-foreground">{describe(supplier)}</p>
        </div>
        <Button variant="ghost" size="icon-sm" onClick={() => onChange(null)} aria-label="Quitar proveedor">
          <X />
        </Button>
      </div>
    );

  const choose = (s: Supplier) => {
    onChange(s);
    setTerm('');
    setOpen(false);
  };
  return (
    <div className="flex gap-2">
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={term}
          onChange={(e) => {
            setTerm(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder="Buscar proveedor…"
          aria-label="Buscar proveedor"
          className="pl-9"
        />
        {open && data && (
          <div className="absolute z-50 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border bg-popover shadow-lg">
            {data.data.length === 0 ? (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setCreating(true)}
                className="flex w-full items-center gap-2 p-3 text-left text-sm hover:bg-muted"
              >
                <UserPlus className="size-4 shrink-0 text-primary" />
                {term.trim() ? `No existe. Crear proveedor “${term.toUpperCase()}”` : 'Todavía no hay proveedores. Crear el primero'}
              </button>
            ) : (
              data.data.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(s)}
                  className="block w-full px-3 py-2 text-left hover:bg-muted"
                >
                  <span className="block truncate text-sm font-medium">{s.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{describe(s)}</span>
                </button>
              ))
            )}
          </div>
        )}
      </div>
      <Button variant="outline" onClick={() => setCreating(true)}>
        <UserPlus /> <span className="hidden sm:inline">Nuevo proveedor</span>
      </Button>
      <SupplierFormDialog open={creating} onOpenChange={setCreating} initialName={term} onSaved={choose} />
    </div>
  );
}
