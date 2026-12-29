import type { HTMLAttributes } from 'react';
import { cn } from '../utils/cn.js';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {}

export function Card({ className, ...props }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-[8px] border border-[#e4e7ec] bg-white p-4 shadow-[0_2px_10px_rgba(16,24,40,0.03)]',
        className,
      )}
      {...props}
    />
  );
}
