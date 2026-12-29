import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '../utils/cn.js';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  wide?: boolean;
  hideHeader?: boolean;
  children: ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  wide = false,
  hideHeader = false,
  children,
}: ModalProps) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-[#1c1d1f]/70 p-2.5 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={cn(
          'flex max-h-[90vh] w-full flex-col overflow-hidden rounded-[8px] border border-[#d1d7dc] bg-white shadow-2xl',
          wide ? 'max-w-4xl' : 'max-w-lg',
        )}
      >
        {!hideHeader ? (
          <div className="flex items-center justify-between gap-3 border-b border-[#d1d7dc] px-4 py-2.5 sm:gap-4 sm:px-6 sm:py-3">
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold tracking-[-0.01em] text-[#1c1d1f]">
                {title}
              </h3>
              {subtitle ? <p className="truncate text-[11px] text-[#6a6f73] sm:text-xs">{subtitle}</p> : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-[6px] border border-[#d1d7dc] bg-white p-1.5 text-[#2d2f31] hover:bg-[#f7f9fa] cursor-pointer"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : null}
        <div className="overflow-y-auto p-4 sm:p-6">{children}</div>
      </div>
    </div>
  );
}
