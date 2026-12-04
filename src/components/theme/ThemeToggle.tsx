'use client';

import { Moon, Sun } from 'lucide-react';
import { useTheme } from '@/components/theme/ThemeProvider';

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, mounted, toggleTheme } = useTheme();

  if (!mounted) {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] ${className}`}
      />
    );
  }

  const isDark = theme === 'dark';
  const label = isDark ? 'Switch to light mode' : 'Switch to dark mode';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className={`inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-text)] shadow-sm transition-colors hover:border-[var(--cg-accent-text)] hover:text-[var(--cg-accent-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-secondary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--cg-bg)] ${className}`}
    >
      {isDark ? (
        <Sun className="h-4 w-4 text-[#F5B942]" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4 text-[#1F6FD6]" aria-hidden="true" />
      )}
    </button>
  );
}
