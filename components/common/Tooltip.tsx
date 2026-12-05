'use client';

import React, { useState } from 'react';
import { cn } from '@/lib/utils';

interface TooltipProps {
  content: string;
  children: React.ReactNode;
  side?: 'top' | 'bottom';
  className?: string;
}

export const Tooltip: React.FC<TooltipProps> = ({ content, children, side = 'bottom', className }) => {
  const [visible, setVisible] = useState(false);

  return (
    <div
      className={cn('relative inline-flex items-center', className)}
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
    >
      {children}
      {visible && content && (
        <span
          role="tooltip"
          className={cn(
            'pointer-events-none absolute left-1/2 -translate-x-1/2 z-50 whitespace-nowrap rounded-md bg-neutral-900 dark:bg-neutral-800 px-2.5 py-1 text-[11px] font-medium text-white shadow-md border border-white/10',
            side === 'bottom' ? 'top-full mt-1.5' : 'bottom-full mb-1.5'
          )}
        >
          {content}
        </span>
      )}
    </div>
  );
};
