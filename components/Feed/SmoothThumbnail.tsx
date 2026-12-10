'use client';

import React, { useState } from 'react';

interface SmoothThumbnailProps {
  src?: string;
  fallbackSrc?: string;
  alt: string;
  className?: string;
  aspectRatioClass?: string;
  youtubeId?: string;
  priority?: boolean;
}

export const SmoothThumbnail: React.FC<SmoothThumbnailProps> = ({
  src,
  fallbackSrc,
  alt,
  className = '',
  aspectRatioClass = 'aspect-video',
  youtubeId,
  priority = false,
}) => {
  const initialSrc = src || fallbackSrc || '';
  const [imgState, setImgState] = useState<{
    src: string;
    errorStep: number;
    isLoaded: boolean;
  }>({
    src: initialSrc,
    errorStep: 0,
    isLoaded: false,
  });

  const errorStep = imgState.src === initialSrc ? imgState.errorStep : 0;
  const isLoaded = imgState.src === initialSrc ? imgState.isLoaded : false;

  let displaySrc: string | null = initialSrc;
  if (errorStep === 1) {
    displaySrc = youtubeId
      ? `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`
      : fallbackSrc || null;
  } else if (errorStep === 2) {
    displaySrc = fallbackSrc && fallbackSrc !== initialSrc ? fallbackSrc : null;
  } else if (errorStep >= 3) {
    displaySrc = null;
  }

  const handleError = () => {
    setImgState((prev) => {
      const currentStep = prev.src === initialSrc ? prev.errorStep : 0;
      return {
        src: initialSrc,
        errorStep: currentStep < 3 ? currentStep + 1 : 3,
        isLoaded: false,
      };
    });
  };

  return (
    <div className={`relative w-full h-full overflow-hidden bg-gray-200 dark:bg-[#1a1a1a] ${aspectRatioClass}`}>
      {/* Animated Shimmer Skeleton Placeholder */}
      <div
        className={`absolute inset-0 bg-gradient-to-r from-gray-200 via-gray-100 to-gray-200 dark:from-[#181818] dark:via-[#252525] dark:to-[#181818] bg-[length:200%_100%] animate-[shimmer_1.5s_infinite] transition-opacity duration-700 ${
          isLoaded || !displaySrc ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      />

      {/* Smooth Image with progressive fade-in and bounded error fallback */}
      {displaySrc ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={displaySrc}
          alt={alt}
          onLoad={() =>
            setImgState((prev) => ({
              src: initialSrc,
              errorStep: prev.src === initialSrc ? prev.errorStep : 0,
              isLoaded: true,
            }))
          }
          onError={handleError}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          fetchPriority={priority ? 'high' : 'auto'}
          referrerPolicy="no-referrer"
          className={`w-full h-full object-cover transition-all duration-500 ease-out ${
            isLoaded
              ? 'opacity-100 blur-0 scale-100'
              : 'opacity-0 blur-xs scale-98'
          } ${className}`}
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center bg-neutral-900 text-neutral-500 text-xs font-medium px-3 text-center">
          <span className="line-clamp-2">{alt || 'Thumbnail unavailable'}</span>
        </div>
      )}
    </div>
  );
};
