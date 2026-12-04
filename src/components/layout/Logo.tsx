'use client';

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3 select-none">
      <div className="cg-theme-transition relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] shadow-sm">
        <svg
          width="24"
          height="24"
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          {/* Shield */}
          <path
            d="M16 2.5L5 7v8.2c0 6.8 4.7 12.8 11 14.3 6.3-1.5 11-7.5 11-14.3V7L16 2.5Z"
            stroke="#0B7F72"
            strokeWidth="2"
            fill="rgba(40, 215, 192, 0.14)"
          />
          {/* Leaf */}
          <path
            d="M15.5 21.5c-3.8-.7-5.8-3.4-5.5-7 3.2.2 5.4 2.1 5.5 7Z"
            fill="#28D7C0"
          />
          {/* Snowflake spokes */}
          <path
            d="M18 10.5v10M18 15.5l4.2-2.4M18 15.5l4.2 2.4M20.2 11.7l.6 1.5M20.2 19.3l.6-1.5"
            stroke="#1F6FD6"
            strokeWidth="1.85"
            strokeLinecap="round"
          />
        </svg>
      </div>

      {!compact && (
        <div className="min-w-0">
          <span className="font-display text-base font-bold tracking-tight text-[var(--cg-text)]">
            ChillGuard
          </span>
          <p className="text-[9.5px] font-semibold uppercase tracking-wide text-[var(--cg-accent-text)]">
            Predict • Simulate • Preserve
          </p>
        </div>
      )}
    </div>
  );
}
