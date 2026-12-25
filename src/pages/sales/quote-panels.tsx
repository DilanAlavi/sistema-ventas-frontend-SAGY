import { CheckCircle2, FileText, Loader2 } from 'lucide-react';
import { Field } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { formatDay } from '@/lib/format';
import { formatBs } from '@/lib/pricing';
import { quoteNumber } from '@/lib/quotes';
import type { Quote } from '@/types';
import { QuoteShare } from '../quotes/quote-share';

export interface QuoteForm {
  name: string;
  phone: string;
  days: string;
  note: string;
}

/** Lo que va en lugar del cobro cuando se arma una cotización */
export function QuoteFields({
  form,
  onChange,
  totalCents,
  saving,
  disabled,
  onSave,
}: {
  form: QuoteForm;
  onChange: (patch: Partial<QuoteForm>) => void;
  totalCents: number;
  saving: boolean;
  disabled: boolean;
  onSave: () => void;
}) {
  return (
    <>
      <Field label="Celular del cliente" htmlFor="quote-phone" hint="Para enviarla por WhatsApp (opcional)">
        <Input
          id="quote-phone"
          inputMode="numeric"
          value={form.phone}
          onChange={(e) => onChange({ phone: e.target.value.replace(/\D/g, '').slice(0, 8) })}
          placeholder="71234567"
        />
      </Field>
      <Field label="Vigencia (días)" htmlFor="quote-days">
        <div className="flex gap-1.5">
          <Input
            id="quote-days"
            inputMode="numeric"
            value={form.days}
            onChange={(e) => onChange({ days: e.target.value.replace(/\D/g, '').slice(0, 2) })}
            className="w-16 text-center"
          />
          {['3', '7', '15', '30'].map((d) => (
            <Button key={d} size="sm" className="h-9 flex-1" variant={form.days === d ? 'default' : 'outline'} onClick={() => onChange({ days: d })}>
              {d}
            </Button>
          ))}
        </div>
      </Field>
      <Field label="Nota" htmlFor="quote-note">
        <Input id="quote-note" value={form.note} maxLength={250} onChange={(e) => onChange({ note: e.target.value })} placeholder="Opcional" className="uppercase" />
      </Field>
      <Button size="lg" className="h-12 text-base" onClick={onSave} disabled={saving || disabled}>
        {saving ? <Loader2 className="animate-spin" /> : <FileText />} Guardar cotización {totalCents > 0 && formatBs(totalCents / 100)}
      </Button>
      <p className="text-center text-[11px] text-muted-foreground">No mueve caja ni stock · los precios no se pueden modificar</p>
    </>
  );
}

export interface PriceChange {
  key: string;
  label: string;
  quoted: number;
  today: number;
}

/** Aviso al convertir: de qué cotización viene y si cambió algún precio */
export function QuoteSourceCard({
  quote,
  sameCustomer,
  changes,
  keep,
  onKeep,
  totals,
}: {
  quote: Quote;
  sameCustomer: boolean;
  changes: PriceChange[];
  keep: boolean;
  onKeep: (keep: boolean) => void;
  totals: { quoted: number; today: number };
}) {
  const canKeep = quote.state === 'VALID' && sameCustomer;
  return (
    <Card className="mb-4 gap-3 border-sky-200 bg-sky-50/60 p-4 text-sm">
      <p>
        <b>Cobrando la cotización {quoteNumber(quote.number)}</b> · {quote.customerName} ·{' '}
        {quote.state === 'EXPIRED' ? (
          <span className="font-medium text-amber-800">venció el {formatDay(quote.validUntil)}: van los precios de hoy</span>
        ) : (
          `vigente hasta el ${formatDay(quote.validUntil)}`
        )}
      </p>
      {!sameCustomer && <p className="text-amber-800">Cambiaste el cliente: van los precios de hoy.</p>}
      {changes.length === 0 ? (
        <p className="text-muted-foreground">Los precios cotizados siguen iguales.</p>
      ) : (
        <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900">
          <p className="font-semibold">{changes.length === 1 ? 'Cambió 1 precio' : `Cambiaron ${changes.length} precios`} desde la cotización</p>
          <ul className="space-y-0.5">
            {changes.map((c) => (
              <li key={c.key} className="flex flex-wrap justify-between gap-x-3">
                <span>{c.label}</span>
                <span className="tabular-nums">
                  cotizado {(c.quoted / 100).toFixed(2)} → hoy <b>{(c.today / 100).toFixed(2)}</b>
                </span>
              </li>
            ))}
          </ul>
          {canKeep && (
            <div className="grid gap-2 pt-1 sm:grid-cols-2" role="group" aria-label="Qué precio cobrar">
              <Button variant={keep ? 'default' : 'outline'} aria-pressed={keep} onClick={() => onKeep(true)}>
                Respetar cotizado · {formatBs(totals.quoted / 100)}
              </Button>
              <Button variant={keep ? 'outline' : 'default'} aria-pressed={!keep} onClick={() => onKeep(false)}>
                Precio de hoy · {formatBs(totals.today / 100)}
              </Button>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

export function QuoteSavedDialog({ quote, onClose }: { quote: Quote | null; onClose: () => void }) {
  return (
    <Dialog open={!!quote} onOpenChange={(o) => !o && onClose()}>
      <DialogContent showCloseButton={false} className="sm:max-w-sm">
        <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-success/15">
          <CheckCircle2 className="size-9 text-success" />
        </div>
        <DialogTitle className="text-center text-xl">Cotización guardada</DialogTitle>
        {quote && (
          <>
            <DialogDescription asChild>
              <div className="space-y-1 text-center">
                <p className="font-mono text-base font-semibold text-foreground">{quoteNumber(quote.number)}</p>
                <p>{quote.customerName}</p>
                <p className="text-2xl font-bold text-foreground">{formatBs(quote.total)}</p>
                <p>Válida hasta el {formatDay(quote.validUntil)}</p>
              </div>
            </DialogDescription>
            <QuoteShare quote={quote} />
            <Button size="lg" variant="outline" onClick={onClose}>
              Nueva cotización
            </Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
