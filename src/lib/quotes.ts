import type { Quote, QuoteState } from '@/types';

export const quoteNumber = (n: number) => `COT-${String(n).padStart(6, '0')}`;

export const QUOTE_STATE_META: Record<QuoteState, { label: string; className: string }> = {
  VALID: { label: 'Vigente', className: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  EXPIRED: { label: 'Vencida', className: 'border-amber-200 bg-amber-50 text-amber-800' },
  CONVERTED: { label: 'Convertida', className: 'border-sky-200 bg-sky-50 text-sky-700' },
  CANCELLED: { label: 'Anulada', className: 'border-slate-200 bg-slate-100 text-slate-600' },
};

/** Celular boliviano → chat directo. Sin celular, WhatsApp deja elegir el contacto */
export function whatsappUrl(phone: string | null, text: string) {
  const to = phone && /^[67]\d{7}$/.test(phone) ? `591${phone}` : '';
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}

interface MixItem {
  productId: string;
  presentationId: string;
  quantity: number;
}

export const lineKey = (i: Pick<MixItem, 'productId' | 'presentationId'>) => `${i.productId}|${i.presentationId}`;

/** Misma regla que el backend (src/quotes/quote-math.ts): si cambia lo que se lleva de un producto, va al precio de hoy */
export function quotedPrices(quote: Pick<Quote, 'items'>, items: MixItem[]) {
  const mix = (rows: MixItem[]) => {
    const quantities = new Map<string, number>();
    for (const i of rows) quantities.set(lineKey(i), (quantities.get(lineKey(i)) ?? 0) + i.quantity);
    const byProduct = new Map<string, string[]>();
    for (const [key, quantity] of quantities) {
      const id = key.split('|')[0];
      byProduct.set(id, [...(byProduct.get(id) ?? []), `${key}:${quantity}`]);
    }
    return new Map([...byProduct].map(([id, parts]) => [id, parts.sort().join()]));
  };
  const quoted = quote.items ?? [];
  const before = mix(quoted);
  const now = mix(items);
  return new Map(
    quoted
      .filter((q) => before.get(q.productId) === now.get(q.productId))
      .map((q) => [lineKey(q), Math.round(Number(q.unitPrice) * 100)]),
  );
}
