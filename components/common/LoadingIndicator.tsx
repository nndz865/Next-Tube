'use client';

import React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface LoadingIndicatorProps {
  label?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const LoadingIndicator: React.FC<LoadingIndicatorProps> = ({
  label = 'Loading...',
  size = 'md',
  className,
}) => {
  const iconSize = {
    sm: 'w-4 h-4',
    md: 'w-6 h-6',
    lg: 'w-8 h-8',
  }[size];

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn('inline-flex items-center justify-center gap-2 text-[var(--text-secondary)]', className)}
    >
      <Loader2 className={cn('animate-spin text-[#FF0033]', iconSize)} />
      {label && <span className="text-xs sm:text-sm font-medium">{label}</span>}
    </div>
  );
};
