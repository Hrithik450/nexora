import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../utils/cn.js';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-[6px] border font-semibold transition disabled:pointer-events-none disabled:opacity-50 cursor-pointer whitespace-nowrap',
        size === 'sm' ? 'px-3.5 py-2 text-xs' : 'px-4.5 py-2.5 text-sm',
        variant === 'primary' && 'border-transparent bg-[#6d28d2] text-white hover:bg-[#5022c3]',
        variant === 'secondary' &&
          'bg-white text-[#2d2f31] hover:bg-[#f7f9fa] border-[#2d2f31]',
        variant === 'ghost' && 'border-transparent bg-transparent text-[#2d2f31] hover:bg-[#e4e8eb]/60',
        variant === 'danger' &&
          'bg-[#fff5f5] text-[#b32d0f] border-[#f5c2b8] hover:bg-[#fde8e8]',
        className,
      )}
      {...props}
    />
  );
}
