'use client';

import React from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface SearchInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  value: string;
  onChange: (value: string) => void;
  onClear?: () => void;
  onSubmitSearch?: () => void;
  showSubmitButton?: boolean;
  containerClassName?: string;
}

export const SearchInput = React.forwardRef<HTMLInputElement, SearchInputProps>(
  (
    {
      value,
      onChange,
      onClear,
      onSubmitSearch,
      showSubmitButton = false,
      containerClassName,
      className,
      placeholder = 'Search...',
      ...props
    },
    ref
  ) => {
    return (
      <div className={cn('flex items-center w-full', containerClassName)}>
        <div className="flex items-center flex-1 h-10 px-3.5 bg-[var(--bg-secondary)] border border-[var(--border-default)] focus-within:border-[var(--focus-ring)] rounded-l-full transition-colors min-w-0">
          <Search className="w-4 h-4 text-[var(--text-secondary)] mr-2.5 shrink-0" aria-hidden="true" />
          <input
            ref={ref}
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className={cn(
              'w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none min-w-0',
              className
            )}
            {...props}
          />
          {value && (
            <button
              type="button"
              onClick={() => {
                onChange('');
                onClear?.();
              }}
              aria-label="Clear search"
              className="p-1 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        {showSubmitButton && (
          <button
            type="submit"
            onClick={onSubmitSearch}
            aria-label="Submit search"
            className="h-10 px-5 bg-[var(--bg-chip)] hover:bg-[var(--bg-chip-hover)] border border-l-0 border-[var(--border-default)] rounded-r-full text-[var(--text-primary)] flex items-center justify-center cursor-pointer shrink-0 transition-colors"
          >
            <Search className="w-4 h-4" />
          </button>
        )}
      </div>
    );
  }
);
SearchInput.displayName = 'SearchInput';
