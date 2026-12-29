import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export type ToastVariant = 'success' | 'error' | 'info';

export interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
}

type Listener = (items: ToastItem[]) => void;

let items: ToastItem[] = [];
const listeners = new Set<Listener>();

function emit() {
  for (const listener of listeners) {
    listener(items);
  }
}

function addToast(message: string, variant: ToastVariant, durationMs = 3200) {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  items = [...items, { id, message, variant }];
  emit();
  setTimeout(() => {
    dismissToast(id);
  }, durationMs);
}

export function dismissToast(id: string) {
  const next = items.filter((item) => item.id !== id);
  if (next.length !== items.length) {
    items = next;
    emit();
  }
}

export const toast = {
  success: (message: string, durationMs?: number) => addToast(message, 'success', durationMs),
  error: (message: string, durationMs?: number) => addToast(message, 'error', durationMs),
  info: (message: string, durationMs?: number) => addToast(message, 'info', durationMs),
};

export function ToastViewport() {
  const [list, setList] = useState<ToastItem[]>(items);

  useEffect(() => {
    listeners.add(setList);
    setList(items);
    return () => {
      listeners.delete(setList);
    };
  }, []);

  if (list.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed top-4 right-4 z-[100] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2"
    >
      {list.map((t) => {
        const isSuccess = t.variant === 'success';
        const isError = t.variant === 'error';
        return (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto flex items-start justify-between gap-3 rounded-[12px] border px-4 py-3 text-xs font-semibold shadow-lg transition-all duration-200 ${
              isSuccess
                ? 'border-[#abefc6] bg-[#ecfdf3] text-[#067647]'
                : isError
                  ? 'border-[#fecdca] bg-[#fef3f2] text-[#b42318]'
                  : 'border-[#e4e7ec] bg-white text-[#101828]'
            }`}
          >
            <div className="flex min-w-0 items-start gap-2.5">
              {isSuccess ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#12b76a]" />
              ) : isError ? (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#f04438]" />
              ) : (
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#5b3df5]" />
              )}
              <span className="line-clamp-2 break-words leading-snug">{t.message}</span>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
              className="shrink-0 rounded-[6px] p-1 opacity-70 transition hover:bg-black/5 hover:opacity-100 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
