'use client';

import React from 'react';
import { cn } from '@/lib/utils';

interface CategoryChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  label: string;
}

export const CategoryChip: React.FC<CategoryChipProps> = ({
  active = false,
  label,
  className,
  type = 'button',
  ...props
}) => {
  return (
    <button
      type={type}
      aria-pressed={active}
      className={cn(
        'px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors select-none cursor-pointer',
        active
          ? 'bg-[var(--text-primary)] text-[var(--bg-main)]'
          : 'bg-[var(--bg-chip)] hover:bg-[var(--bg-chip-hover)] text-[var(--text-primary)]',
        className
      )}
      {...props}
    >
      {label}
    </button>
  );
};
