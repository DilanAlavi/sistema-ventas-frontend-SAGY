import { useQuery } from '@tanstack/react-query';
import { FileDown, MessageCircle, Share2 } from 'lucide-react';
import { useState } from 'react';
import { ErrorAlert } from '@/components/common';
import { Button } from '@/components/ui/button';
import { api, getErrorMessage } from '@/lib/api';
import { downloadFromApi } from '@/lib/download';
import { quoteNumber, whatsappUrl } from '@/lib/quotes';
import type { Quote } from '@/types';

const canSharePdf = () => {
  try {
    return navigator.canShare?.({ files: [new File([''], 'a.pdf', { type: 'application/pdf' })] }) ?? false;
  } catch {
    return false;
  }
};

/** Enviar la cotización: WhatsApp con el resumen, PDF y, si el equipo lo permite, compartir el PDF */
export function QuoteShare({ quote }: { quote: Pick<Quote, 'id' | 'number' | 'phone'> }) {
  const [error, setError] = useState<string | null>(null);
  const fileName = `cotizacion-${quoteNumber(quote.number)}.pdf`;
  const { data: text } = useQuery({
    queryKey: ['quotes', 'text', quote.id],
    queryFn: async () => (await api.get<{ text: string }>(`/quotes/${quote.id}/text`)).data.text,
  });
  const attempt = async (action: () => Promise<unknown>) => {
    setError(null);
    try {
      await action();
    } catch (e) {
      // Cerrar el menú de compartir no es un error
      if ((e as Error).name !== 'AbortError') setError(getErrorMessage(e, 'No se pudo preparar el PDF'));
    }
  };
  const share = async () => {
    const { data } = await api.get<Blob>(`/quotes/${quote.id}/pdf`, { responseType: 'blob' });
    await navigator.share({ files: [new File([data], fileName, { type: 'application/pdf' })], title: fileName });
  };
  return (
    <div className="grid gap-2">
      <ErrorAlert message={error} />
      <div className="grid gap-2 sm:grid-cols-2">
        <Button asChild className="bg-emerald-600 text-white hover:bg-emerald-700">
          <a
            href={text ? whatsappUrl(quote.phone, text) : undefined}
            aria-disabled={!text}
            target="_blank"
            rel="noopener noreferrer"
          >
            <MessageCircle /> WhatsApp
          </a>
        </Button>
        <Button variant="outline" onClick={() => void attempt(() => downloadFromApi(`/quotes/${quote.id}/pdf`, fileName))}>
          <FileDown /> Descargar PDF
        </Button>
        {canSharePdf() && (
          <Button variant="outline" className="sm:col-span-2" onClick={() => void attempt(share)}>
            <Share2 /> Compartir el PDF
          </Button>
        )}
      </div>
    </div>
  );
}
