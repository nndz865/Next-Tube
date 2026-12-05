'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export interface SurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  muted?: boolean;
}

/** Shared bordered surface for feature panels and grouped content. */
export const Surface = React.forwardRef<HTMLDivElement, SurfaceProps>(
  ({ className, muted = false, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        'rounded-[var(--radius-card)] border border-[var(--border-default)]',
        muted ? 'bg-[var(--bg-secondary)]' : 'bg-[var(--bg-elevated)]',
        className
      )}
      {...props}
    />
  )
);
Surface.displayName = 'Surface';
