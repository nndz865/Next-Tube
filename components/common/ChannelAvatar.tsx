'use client';

import React, { useState } from 'react';
import { cn } from '@/lib/utils';

interface ChannelAvatarProps {
  src?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_MAP = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-9 h-9 text-sm',
  lg: 'w-12 h-12 text-base',
  xl: 'w-24 h-24 sm:w-32 sm:h-32 text-3xl',
};

const BG_PALETTE = [
  'bg-red-600',
  'bg-blue-600',
  'bg-emerald-600',
  'bg-amber-600',
  'bg-indigo-600',
  'bg-rose-600',
];

export const ChannelAvatar: React.FC<ChannelAvatarProps> = ({
  src,
  name,
  size = 'md',
  className,
}) => {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = Boolean(src && failedSrc === src);

  const safeName = name?.trim() || 'Channel';
  const initial = safeName.charAt(0).toUpperCase();
  let hash = 0;
  for (let i = 0; i < safeName.length; i++) {
    hash = safeName.charCodeAt(i) + ((hash << 5) - hash);
  }
  const colorClass = BG_PALETTE[Math.abs(hash) % BG_PALETTE.length];

  const isPlaceholderUrl =
    !src ||
    src.includes('picsum.photos') ||
    src.includes('dicebear.com');

  if (failed || !src || isPlaceholderUrl) {
    return (
      <div
        aria-label={safeName}
        className={cn(
          'rounded-full flex items-center justify-center font-bold text-white shrink-0 select-none border border-[var(--border-default)]',
          colorClass,
          SIZE_MAP[size],
          className
        )}
      >
        {initial}
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={safeName}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(src)}
      className={cn(
        'rounded-full object-cover shrink-0 border border-[var(--border-default)] bg-[var(--bg-secondary)]',
        SIZE_MAP[size],
        className
      )}
    />
  );
};
