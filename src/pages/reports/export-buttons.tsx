import { FileDown, FileSpreadsheet, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type FileFormat = 'xlsx' | 'pdf';

export function ExportButtons({ disabled, pending, onExport }: { disabled: boolean; pending: FileFormat | null; onExport: (format: FileFormat) => void }) {
  return (['xlsx', 'pdf'] as const).map((format) => {
    const busy = pending === format;
    const Icon = busy ? Loader2 : format === 'xlsx' ? FileSpreadsheet : FileDown;
    return (
      <Button key={format} variant="outline" size="sm" disabled={disabled || pending !== null} onClick={() => onExport(format)}>
        <Icon className={cn(busy && 'animate-spin')} /> {format === 'xlsx' ? 'Excel' : 'PDF'}
      </Button>
    );
  });
}
