import { Camera, CameraOff, Loader2, ScanBarcode } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

type Status = 'starting' | 'scanning' | 'error';

/** Sonido corto + vibración al leer un código */
function feedback() {
  try {
    navigator.vibrate?.(80);
    const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 1400;
    gain.gain.value = 0.15;
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.09);
    osc.onended = () => void ctx.close();
  } catch {
    /* sin sonido */
  }
}

function cameraError(e: unknown): string {
  const name = (e as { name?: string })?.name;
  if (!window.isSecureContext) return 'La cámara solo funciona en una página segura (https).';
  if (name === 'NotAllowedError') return 'No diste permiso para usar la cámara. Actívalo en la configuración del navegador.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No se encontró ninguna cámara en este dispositivo.';
  if (name === 'NotReadableError') return 'La cámara está siendo usada por otra aplicación.';
  return 'No se pudo abrir la cámara.';
}

/**
 * Ventana con la cámara para leer códigos de barras (EAN-13, Code 128…).
 * Funciona en Android (Chrome) y iPhone (Safari) en https.
 */
export function CameraScannerDialog({
  open,
  onOpenChange,
  onDetected,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onDetected: (code: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<Status>('starting');
  const [error, setError] = useState<string | null>(null);
  // Refs para no reiniciar la cámara si el padre se vuelve a dibujar
  const detectedRef = useRef(onDetected);
  const openChangeRef = useRef(onOpenChange);
  useEffect(() => {
    detectedRef.current = onDetected;
    openChangeRef.current = onOpenChange;
  });

  useEffect(() => {
    if (!open) return;
    let stopped = false;
    let controls: { stop: () => void } | null = null;
    setStatus('starting');
    setError(null);

    (async () => {
      try {
        // Se carga solo cuando se usa la cámara (no pesa en el resto de la app)
        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
          import('@zxing/browser'),
          import('@zxing/library'),
        ]);
        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
          BarcodeFormat.UPC_A,
          BarcodeFormat.UPC_E,
          BarcodeFormat.CODE_128,
          BarcodeFormat.CODE_39,
        ]);
        const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 120 });
        if (stopped || !videoRef.current) return;
        controls = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } },
          videoRef.current,
          (result) => {
            if (!result || stopped) return;
            stopped = true;
            controls?.stop();
            feedback();
            detectedRef.current(result.getText().trim());
            openChangeRef.current(false);
          },
        );
        if (stopped) controls.stop();
        else setStatus('scanning');
      } catch (e) {
        if (!stopped) {
          setStatus('error');
          setError(cameraError(e));
        }
      }
    })();

    return () => {
      stopped = true;
      controls?.stop();
    };
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md gap-3 p-4 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ScanBarcode className="size-5" /> Escanear código de barras
          </DialogTitle>
          <DialogDescription>Apunta la cámara al código. Se lee solo.</DialogDescription>
        </DialogHeader>
        <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-black">
          <video ref={videoRef} className="size-full object-cover" muted playsInline />
          {status === 'scanning' && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="relative h-1/3 w-4/5 rounded-lg border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]">
                <div className="absolute inset-x-2 top-1/2 h-0.5 animate-pulse bg-red-500" />
              </div>
            </div>
          )}
          {status === 'starting' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white">
              <Loader2 className="size-7 animate-spin" />
              <span className="text-sm">Abriendo cámara…</span>
            </div>
          )}
          {status === 'error' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-white">
              <CameraOff className="size-8" />
              <span className="text-sm">{error}</span>
            </div>
          )}
        </div>
        <Button variant="outline" onClick={() => onOpenChange(false)}>
          Cancelar
        </Button>
      </DialogContent>
    </Dialog>
  );
}

/** Botón 📷 que abre la cámara y devuelve el código leído */
export function CameraScanButton({
  onDetected,
  className,
  size = 'icon',
}: {
  onDetected: (code: string) => void;
  className?: string;
  size?: 'icon' | 'icon-sm' | 'default';
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size={size}
        onClick={() => setOpen(true)}
        className={cn('shrink-0', className)}
        title="Escanear con la cámara"
        aria-label="Escanear con la cámara"
      >
        <Camera />
        {size === 'default' && 'Escanear'}
      </Button>
      <CameraScannerDialog open={open} onOpenChange={setOpen} onDetected={onDetected} />
    </>
  );
}
