'use client';

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#DDE4E5] bg-[#F5F7F7]">
        <svg
          width="18"
          height="18"
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path
            d="M16 3L5.5 7.2v8.1c0 6.6 4.5 12.4 10.5 13.9 6-1.5 10.5-7.3 10.5-13.9V7.2L16 3Z"
            stroke="#1F5C66"
            strokeWidth="2.2"
            fill="#E7F3F4"
          />
          <path
            d="M15.5 21.5c-3.8-.7-5.8-3.4-5.5-7 3.2.2 5.4 2.1 5.5 7Z"
            fill="#1F5C66"
          />
          <path
            d="M18 11v9.5M18 15.8l4-2.3M18 15.8l4 2.3"
            stroke="#3E667D"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </div>

      {!compact && (
        <div className="min-w-0">
          <div className="text-sm font-semibold tracking-tight text-[#1B2326]">
            ChillGuard
          </div>
          <p className="text-[10px] font-medium tracking-wide text-[#627075]">
            Cold-Chain Decision Platform
          </p>
        </div>
      )}
    </div>
  );
}
