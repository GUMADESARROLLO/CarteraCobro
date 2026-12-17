import { useState, useEffect, useCallback, createContext, useContext } from 'react';

interface Toast {
  id: number;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface ToastContextValue {
  addToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const ToastContext = createContext<ToastContextValue>({
  addToast: () => {},
});

let toastId = 0;
const listeners = new Set<(toast: Toast) => void>();

export function addToast(message: string, type: 'success' | 'error' | 'info' = 'info') {
  const toast: Toast = { id: ++toastId, message, type };
  listeners.forEach((fn) => fn(toast));
}

export function useToast() {
  return useContext(ToastContext);
}

export default function ToastContainer() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const handleToast = useCallback((toast: Toast) => {
    setToasts((prev) => [...prev, toast]);
    // Los errores se quedan más tiempo: hay que leerlos y decidir qué hacer
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== toast.id));
    }, toast.type === 'error' ? 7000 : 4000);
  }, []);

  useEffect(() => {
    listeners.add(handleToast);
    return () => { listeners.delete(handleToast); };
  }, [handleToast]);

  const addToastFn = useCallback(
    (message: string, type: 'success' | 'error' | 'info' = 'info') => {
      const toast: Toast = { id: ++toastId, message, type };
      handleToast(toast);
    },
    [handleToast]
  );

  const styles: Record<Toast['type'], { border: string; icon: string; path: string }> = {
    success: { border: 'border-l-success', icon: 'text-success', path: 'M5 12.5l4.5 4.5L19 7.5' },
    error: { border: 'border-l-danger', icon: 'text-danger', path: 'M12 8v5m0 3.5v.01M10.3 3.9L2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z' },
    info: { border: 'border-l-cyan', icon: 'text-cyan-ink', path: 'M12 11v5m0-8.5v.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z' },
  };

  const dismiss = (id: number) => setToasts((prev) => prev.filter((t) => t.id !== id));

  return (
    <ToastContext.Provider value={{ addToast: addToastFn }}>
      <div
        className="pointer-events-none fixed inset-x-4 top-4 z-[60] flex flex-col items-end gap-2 sm:left-auto sm:right-6 sm:top-20"
        role="status"
        aria-live="polite"
      >
        {toasts.map((toast) => {
          const st = styles[toast.type];
          return (
            <div
              key={toast.id}
              role={toast.type === 'error' ? 'alert' : undefined}
              className={`toast-in pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border border-l-4 border-line bg-paper py-3 pl-4 pr-2 text-sm text-ink shadow-[0_24px_48px_-24px_rgb(9_16_56/0.45)] ${st.border}`}
            >
              <svg className={`mt-0.5 h-5 w-5 shrink-0 ${st.icon}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={st.path} />
              </svg>
              <p className="min-w-0 flex-1 py-0.5 font-medium leading-snug">{toast.message}</p>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                className="-my-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-ink-soft transition-colors hover:bg-mist hover:text-ink"
                aria-label="Cerrar notificación"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
                  <path d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          );
        })}
      </div>
      <style>{`
        @keyframes toast-in {
          from { transform: translateX(24px); opacity: 0; }
          to   { transform: translateX(0); opacity: 1; }
        }
        .toast-in { animation: toast-in 320ms var(--ease-fluid) both; }
        @media (prefers-reduced-motion: reduce) {
          .toast-in { animation: none; }
        }
      `}</style>
    </ToastContext.Provider>
  );
}
