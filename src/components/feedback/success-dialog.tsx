import { CheckCircle2 } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';

interface SuccessMessage {
  title: string;
  description?: string;
}

const SuccessContext = createContext<((msg: SuccessMessage) => void) | null>(null);

/** Popup global de éxito: "Usuario guardado correctamente" + botón "Listo" */
export function SuccessDialogProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<SuccessMessage | null>(null);
  const [open, setOpen] = useState(false);

  const showSuccess = useCallback((msg: SuccessMessage) => {
    setMessage(msg);
    setOpen(true);
  }, []);

  return (
    <SuccessContext.Provider value={showSuccess}>
      {children}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent showCloseButton={false} className="max-w-sm text-center sm:max-w-sm">
          <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-success/15 animate-in zoom-in-50 duration-300">
            <CheckCircle2 className="size-9 text-success" />
          </div>
          <DialogTitle className="text-center text-xl">{message?.title}</DialogTitle>
          {message?.description ? (
            <DialogDescription className="text-center">
              {message.description}
            </DialogDescription>
          ) : (
            <DialogDescription className="sr-only">Operación exitosa</DialogDescription>
          )}
          <Button className="mt-2 w-full" size="lg" onClick={() => setOpen(false)} autoFocus>
            Listo
          </Button>
        </DialogContent>
      </Dialog>
    </SuccessContext.Provider>
  );
}

export function useSuccessDialog() {
  const ctx = useContext(SuccessContext);
  if (!ctx) throw new Error('useSuccessDialog debe usarse dentro de <SuccessDialogProvider>');
  return ctx;
}
