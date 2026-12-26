import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@/utils/cn';

export type ToastVariant = 'info' | 'warning' | 'success' | 'error';

export interface ToastAction {
  label: string;
  to: string;
  primary?: boolean;
}

export interface ToastOptions {
  variant?: ToastVariant;
  durationMs?: number;
  actions?: ToastAction[];
}

interface ToastState {
  id: number;
  message: string;
  variant: ToastVariant;
  actions?: ToastAction[];
}

interface ToastContextValue {
  showToast: (message: string, options?: ToastOptions) => void;
  hideToast: () => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const [closing, setClosing] = useState(false);

  const nextIdRef = useRef(1);
  const fadeTimerRef = useRef<number | null>(null);
  const removeTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (fadeTimerRef.current !== null) {
      window.clearTimeout(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
    if (removeTimerRef.current !== null) {
      window.clearTimeout(removeTimerRef.current);
      removeTimerRef.current = null;
    }
  }, []);

  const hideToast = useCallback(() => {
    clearTimers();
    setClosing(true);
    removeTimerRef.current = window.setTimeout(() => {
      setToast(null);
      setClosing(false);
    }, 220);
  }, [clearTimers]);

  const showToast = useCallback(
    (message: string, options?: ToastOptions) => {
      if (!message.trim()) return;
      clearTimers();
      nextIdRef.current += 1;
      const id = nextIdRef.current;
      const variant = options?.variant ?? 'info';
      const durationMs = options?.durationMs ?? (options?.actions?.length ? 4500 : 3400);

      setClosing(false);
      setToast({
        id,
        message,
        variant,
        actions: options?.actions,
      });

      fadeTimerRef.current = window.setTimeout(() => {
        setClosing(true);
      }, Math.max(800, durationMs - 220));

      removeTimerRef.current = window.setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
        setClosing(false);
      }, durationMs);
    },
    [clearTimers]
  );

  useEffect(() => () => clearTimers(), [clearTimers]);

  const icon =
    toast?.variant === 'success' ? (
      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500 dark:text-emerald-400" />
    ) : toast?.variant === 'error' ? (
      <AlertCircle className="h-4 w-4 shrink-0 text-rose-500 dark:text-rose-400" />
    ) : toast?.variant === 'warning' ? (
      <AlertCircle className="h-4 w-4 shrink-0 text-amber-500 dark:text-amber-400" />
    ) : (
      <Info className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
    );

  const variantClasses =
    toast?.variant === 'success'
      ? 'border-emerald-300/90 bg-white/95 text-emerald-950 dark:border-emerald-500/45 dark:bg-navy-900/95 dark:text-emerald-100'
      : toast?.variant === 'error'
        ? 'border-rose-300/90 bg-white/95 text-rose-950 dark:border-rose-500/45 dark:bg-navy-900/95 dark:text-rose-100'
        : toast?.variant === 'warning'
          ? 'border-amber-300/90 bg-white/95 text-amber-950 dark:border-amber-500/45 dark:bg-navy-900/95 dark:text-amber-100'
          : 'border-teal-300/90 bg-white/95 text-slate-900 dark:border-teal-500/45 dark:bg-navy-900/95 dark:text-slate-100';

  return (
    <ToastContext.Provider value={{ showToast, hideToast }}>
      {children}

      {toast && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed inset-x-3 top-16 z-[80] flex justify-center sm:top-20"
        >
          <div
            key={toast.id}
            role="status"
            className={cn(
              'uni-toast-enter pointer-events-auto flex w-full max-w-md flex-col gap-2.5 rounded-2xl border px-4 py-3 shadow-2xl backdrop-blur-md transition-all duration-200',
              variantClasses,
              closing ? 'pointer-events-none -translate-y-2 scale-95 opacity-0' : 'opacity-100'
            )}
          >
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5">{icon}</div>
              <p className="min-w-0 flex-1 text-xs font-bold leading-snug sm:text-[13px]">
                {toast.message}
              </p>
              <button
                type="button"
                onClick={hideToast}
                aria-label="Dismiss message"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-navy-800 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {toast.actions && toast.actions.length > 0 && (
              <div className="flex flex-wrap items-center justify-end gap-2 pl-6">
                {toast.actions.map((action) => (
                  <Link
                    key={action.to + action.label}
                    to={action.to}
                    onClick={hideToast}
                    className={
                      action.primary
                        ? 'uni-btn-primary px-3 py-1.5 text-[11px]'
                        : 'uni-btn-secondary px-3 py-1.5 text-[11px]'
                    }
                  >
                    {action.label}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
