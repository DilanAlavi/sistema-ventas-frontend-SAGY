import { useQuery } from '@tanstack/react-query';
import { Search, UserPlus, UserRound, X } from 'lucide-react';
import { useState } from 'react';
import { Tag } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useDebounce } from '@/hooks/use-debounce';
import { api } from '@/lib/api';
import type { Customer, Paginated } from '@/types';
import { CustomerFormDialog } from './customer-form-dialog';

/** Buscar cliente o crear uno nuevo ahí mismo. Sin cliente = CLIENTE GENERAL */
export function CustomerPicker({
  customer,
  onChange,
  defaultListName,
}: {
  customer: Customer | null;
  onChange: (c: Customer | null) => void;
  defaultListName: string;
}) {
  const [term, setTerm] = useState('');
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const debounced = useDebounce(term, 250);

  const { data } = useQuery({
    queryKey: ['customers', 'picker', debounced],
    queryFn: async () =>
      (
        await api.get<Paginated<Customer>>('/customers', {
          params: { search: debounced, status: 'active', pageSize: 8 },
        })
      ).data,
    enabled: open && debounced.trim().length > 0,
  });

  if (customer) {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-sky-500 text-white">
          <UserRound className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{customer.name}</p>
          <p className="text-xs text-muted-foreground">
            {customer.documentNumber ? `CI/NIT ${customer.documentNumber}` : 'Sin CI/NIT'}
            {customer.phone ? ` · ${customer.phone}` : ''}
          </p>
        </div>
        <Tag className="border-sky-300 bg-white text-sky-700">{customer.priceList.name}</Tag>
        {customer.priceList.isWholesale && (customer.plusGroups?.length ?? 0) > 0 && (
          <Tag className="border-amber-300 bg-amber-50 text-amber-700">
            ★ PLUS
          </Tag>
        )}
        <Button variant="ghost" size="icon-sm" onClick={() => onChange(null)} aria-label="Quitar cliente">
          <X />
        </Button>
      </div>
    );
  }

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
          placeholder={`Buscar cliente (nombre, CI/NIT, celular)… · sin cliente: CLIENTE GENERAL (${defaultListName})`}
          className="pl-9"
        />
        {open && debounced.trim() && (
          <div className="absolute z-50 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border bg-popover shadow-lg">
            {data?.data.length === 0 ? (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setCreating(true)}
                className="flex w-full items-center gap-2 p-3 text-left text-sm hover:bg-muted"
              >
                <UserPlus className="size-4 text-primary" /> No existe. Crear cliente “{term.toUpperCase()}”
              </button>
            ) : (
              data?.data.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onChange(c);
                    setTerm('');
                    setOpen(false);
                  }}
                  className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-muted"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{c.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {c.documentNumber ?? 'Sin CI/NIT'}
                      {c.phone ? ` · ${c.phone}` : ''}
                    </span>
                  </span>
                  <Tag className="border-sky-200 bg-sky-50 text-sky-700">{c.priceList.name}</Tag>
                </button>
              ))
            )}
          </div>
        )}
      </div>
      <Button variant="outline" onClick={() => setCreating(true)}>
        <UserPlus /> <span className="hidden sm:inline">Nuevo cliente</span>
      </Button>
      <CustomerFormDialog
        open={creating}
        onOpenChange={setCreating}
        initialName={term}
        onSaved={(c) => {
          onChange(c);
          setTerm('');
        }}
      />
    </div>
  );
}
