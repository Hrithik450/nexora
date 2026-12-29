import type { HTMLAttributes } from 'react';
import { cn } from '../utils/cn.js';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'indigo' | 'success' | 'warning' | 'danger';
}

export function Badge({ variant = 'default', className, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-[4px] px-2.5 py-0.5 text-xs font-semibold border whitespace-nowrap',
        variant === 'default' && 'bg-[#f7f9fa] text-[#2d2f31] border-[#d1d7dc]',
        variant === 'indigo' && 'bg-[#ede5f9] text-[#5022c3] border-[#d8c4f6]',
        variant === 'success' && 'bg-[#e6f4f1] text-[#1e6055] border-[#acd2cc]',
        variant === 'warning' && 'bg-[#eceb98] text-[#3d3c0a] border-[#dfd970]',
        variant === 'danger' && 'bg-[#fde8e8] text-[#b32d0f] border-[#f5c2b8]',
        className,
      )}
      {...props}
    />
  );
}
