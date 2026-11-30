import { IdCard, Mail, MapPin, Pencil, Phone, Building2, Clock } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useCurrentUser } from '@/auth/auth-context';
import { PageHeader, Tag } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  LOCATION_TYPE_LABELS,
  ROLE_BADGE_CLASS,
  ROLE_LABELS,
  formatCi,
  formatDateTime,
  fullName,
  initials,
} from '@/lib/format';
import { isManager } from '@/lib/permissions';
import { UserFormSheet } from './users/user-form-sheet';

function Item({ icon, label, value }: { icon: ReactNode; label: string; value: ReactNode }) {
  return (
    <div className="flex gap-3">
      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="font-medium break-words">{value}</p>
      </div>
    </div>
  );
}

export function ProfilePage() {
  const user = useCurrentUser();
  const [editing, setEditing] = useState(false);
  const canEdit = isManager(user.role);

  return (
    <>
      <PageHeader
        title="Mi perfil"
        description="Tu información registrada en el sistema."
        actions={
          canEdit && (
            <Button onClick={() => setEditing(true)}>
              <Pencil /> Editar mis datos
            </Button>
          )
        }
      />

      <Card className="max-w-3xl overflow-hidden p-0">
        <div className="h-24 bg-gradient-to-r from-sidebar to-primary" />
        <div className="px-6 pb-6">
          <div className="-mt-10 flex flex-col gap-4 sm:flex-row sm:items-end">
            <div className="flex size-20 items-center justify-center rounded-2xl border-4 border-card bg-primary text-2xl font-semibold text-primary-foreground shadow">
              {initials(user)}
            </div>
            <div className="pb-1">
              <h2 className="text-xl font-semibold">{fullName(user)}</h2>
              <p className="text-sm text-muted-foreground">@{user.username}</p>
            </div>
            <Tag className={`sm:mb-2 sm:ml-auto ${ROLE_BADGE_CLASS[user.role]}`}>
              {ROLE_LABELS[user.role]}
            </Tag>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2">
            <Item icon={<IdCard className="size-4" />} label="Carnet de identidad" value={formatCi(user)} />
            <Item icon={<Mail className="size-4" />} label="Correo" value={user.email} />
            <Item icon={<Phone className="size-4" />} label="Celular" value={user.phone} />
            <Item icon={<MapPin className="size-4" />} label="Dirección" value={user.address} />
            <Item
              icon={<Building2 className="size-4" />}
              label="Sede"
              value={`${user.location.name} · ${LOCATION_TYPE_LABELS[user.location.type]}`}
            />
            <Item
              icon={<Clock className="size-4" />}
              label="Último ingreso"
              value={formatDateTime(user.lastLoginAt)}
            />
          </div>

          {!canEdit && (
            <p className="mt-8 rounded-lg bg-muted px-4 py-3 text-sm text-muted-foreground">
              Si algún dato es incorrecto, pide a tu administrador que lo actualice.
            </p>
          )}
        </div>
      </Card>

      {canEdit && <UserFormSheet open={editing} onOpenChange={setEditing} user={user} />}
    </>
  );
}
