import { ImageIcon } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';

/** Foto pequeña de un producto; sin foto (o si no carga) muestra un recuadro gris */
export function ProductThumb({ url, className }: { url?: string | null; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <span className={cn('flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-white text-muted-foreground/40', className)}>
      {url && failed !== url ? (
        <img src={url} alt="" loading="lazy" onError={() => setFailed(url)} className="size-full object-contain" />
      ) : (
        <ImageIcon className="size-4" />
      )}
    </span>
  );
}
