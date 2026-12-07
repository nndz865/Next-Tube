'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'ghost' | 'filled' | 'overlay';
  active?: boolean;
}

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ label, size = 'md', variant = 'ghost', active = false, className, type = 'button', children, ...props }, ref) => {
    const sizeClasses = {
      sm: 'w-8 h-8',
      md: 'w-10 h-10',
      lg: 'w-11 h-11',
    };

    const variantClasses = {
      ghost: active
        ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]',
      filled: active
        ? 'bg-[var(--text-primary)] text-[var(--bg-main)]'
        : 'bg-[var(--bg-chip)] text-[var(--text-primary)] hover:bg-[var(--bg-chip-hover)]',
      overlay:
        'bg-black/65 hover:bg-black/85 text-white border border-white/15 backdrop-blur-sm',
    };

    return (
      <button
        ref={ref}
        type={type}
        aria-label={label}
        title={props.title || label}
        className={cn(
          'inline-flex items-center justify-center rounded-full transition-colors cursor-pointer shrink-0 disabled:opacity-40 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]',
          sizeClasses[size],
          variantClasses[variant],
          className
        )}
        {...props}
      >
        {children}
      </button>
    );
  }
);
IconButton.displayName = 'IconButton';
