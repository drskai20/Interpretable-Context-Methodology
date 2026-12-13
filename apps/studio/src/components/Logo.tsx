import { cx } from '../lib/format';

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={cx('h-9 w-9', className)} aria-hidden="true">
      <rect x="7" y="7" width="45" height="50" rx="5" fill="currentColor" opacity="0.04" />
      <rect x="7" y="7" width="45" height="50" rx="5" stroke="currentColor" strokeWidth="3" />
      <path d="M52 7v18H34" fill="#FA8F21" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
      <path d="M20 26v17M20 26h14M20 34h9" stroke="#B5562A" strokeWidth="3" strokeLinecap="round" />
      <path d="M38 34.5 55 42l-7.2 2.3L45 52z" fill="#F7F2E8" stroke="currentColor" strokeWidth="2.5" />
      <path d="M38 34.5 55 42l-7.2 2.3L45 52z" fill="currentColor" opacity=".08" />
    </svg>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark className={compact ? 'h-7 w-7' : 'h-9 w-9'} />
      <span className="flex flex-col leading-none">
        <span className={cx('font-display tracking-[-0.03em]', compact ? 'text-xl' : 'text-2xl')}>
          Fold<span className="text-marigold">.</span>
        </span>
        {!compact && (
          <span className="mt-1 font-mono text-[8.5px] uppercase tracking-[0.28em] opacity-45">
            Clerk’s desk
          </span>
        )}
      </span>
    </span>
  );
}
