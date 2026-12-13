import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Check,
  Copy,
  Info,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { cx } from '../lib/format';

export function CompletenessRing({
  value,
  size = 64,
  stroke = 5,
  className,
  showLabel = true,
}: {
  value: number;
  size?: number;
  stroke?: number;
  className?: string;
  showLabel?: boolean;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const radius = (size - stroke * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;
  return (
    <span
      className={cx('relative inline-grid place-items-center', className)}
      style={{ width: size, height: size }}
      aria-label={`${clamped}% complete`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.12"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-700 ease-out"
        />
      </svg>
      {showLabel && (
        <span className="absolute inset-0 grid place-items-center">
          <span className="font-mono text-[10px] font-medium tracking-tight">{clamped}%</span>
        </span>
      )}
    </span>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cx('h-4 w-4 animate-spin', className)} aria-hidden="true" />;
}

export function StatusDot({ status }: { status: 'pending' | 'running' | 'done' | 'error' | 'waiting' }) {
  const style =
    status === 'done'
      ? 'bg-teal'
      : status === 'running'
        ? 'bg-marigold'
        : status === 'error'
          ? 'bg-rust'
          : 'bg-espresso/25';
  return (
    <span className="relative flex h-2 w-2">
      {status === 'running' && (
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-marigold opacity-60" />
      )}
      <span className={cx('relative inline-flex h-2 w-2 rounded-full', style)} />
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  size = 'lg',
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'wide';
  footer?: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  const width = {
    sm: 'max-w-md',
    md: 'max-w-xl',
    lg: 'max-w-3xl',
    xl: 'max-w-5xl',
    wide: 'max-w-6xl',
  }[size];

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center">
      <button
        type="button"
        aria-label="Close"
        className="absolute inset-0 bg-espresso/45 backdrop-blur-[3px]"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        className={cx(
          'relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl border-[1.5px] border-espresso bg-bone shadow-offsetXl animate-fade-up sm:rounded-2xl',
          width,
        )}
      >
        {(title || subtitle) && (
          <header className="flex items-start justify-between gap-4 border-b border-espresso/12 px-5 py-4 sm:px-7 sm:py-5">
            <div>
              {title && <h2 className="display text-2xl leading-tight sm:text-[28px]">{title}</h2>}
              {subtitle && <p className="mt-1.5 max-w-xl text-[13px] leading-relaxed text-muted">{subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="btn-ghost -mr-1 h-9 w-9 rounded-full p-0"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </header>
        )}
        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-7">{children}</div>
        {footer && (
          <footer className="border-t border-espresso/12 bg-cream/60 px-5 py-4 sm:px-7">{footer}</footer>
        )}
      </div>
    </div>,
    document.body,
  );
}

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  width = 'max-w-2xl',
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[75]">
      <button
        type="button"
        aria-label="Close"
        className="absolute inset-0 bg-espresso/40 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <aside
        role="dialog"
        aria-modal="true"
        className={cx(
          'absolute inset-y-0 right-0 flex w-full flex-col border-l-[1.5px] border-espresso bg-bone shadow-lift',
          width,
        )}
      >
        <header className="flex items-start justify-between gap-4 border-b border-espresso/12 px-5 py-4">
          <div className="min-w-0">
            {title && <h2 className="display truncate text-2xl leading-tight">{title}</h2>}
            {subtitle && <div className="mt-1 text-[12px] text-muted">{subtitle}</div>}
          </div>
          <button type="button" onClick={onClose} className="btn-ghost h-9 w-9 rounded-full p-0" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </header>
        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-5 py-5">{children}</div>
        {footer && <footer className="border-t border-espresso/12 bg-cream/60 px-5 py-4 safe-bottom">{footer}</footer>}
      </aside>
    </div>,
    document.body,
  );
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon?: ReactNode;
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-espresso/20 px-6 py-12 text-center">
      <div className="mb-4 grid h-11 w-11 place-items-center rounded-full border border-espresso/15 bg-bone text-rust">
        {icon ?? <Sparkles className="h-5 w-5" />}
      </div>
      <h3 className="display text-xl">{title}</h3>
      {body && <p className="mt-2 max-w-sm text-[13px] leading-relaxed text-muted">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function CopyButton({
  value,
  label = 'Copy',
  className,
  compact = false,
}: {
  value: string;
  label?: string;
  className?: string;
  compact?: boolean;
}) {
  const { toast } = useApp();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast({ tone: 'error', title: 'Could not copy', message: 'Select the text and copy it manually.' });
    }
  };

  return (
    <button
      type="button"
      onClick={copy}
      className={cx(
        'inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-muted transition-colors hover:text-espresso',
        className,
      )}
      aria-label={label}
    >
      {copied ? <Check className="h-3.5 w-3.5 text-teal" /> : <Copy className="h-3.5 w-3.5" />}
      {!compact && <span>{copied ? 'Copied' : label}</span>}
    </button>
  );
}

export function SectionTitle({
  kicker,
  title,
  note,
  className,
  action,
}: {
  kicker?: string;
  title: ReactNode;
  note?: ReactNode;
  className?: string;
  action?: ReactNode;
}) {
  return (
    <div className={cx('flex flex-wrap items-end justify-between gap-4', className)}>
      <div>
        {kicker && <p className="eyebrow mb-2">{kicker}</p>}
        <h2 className="display text-3xl leading-[1.05] sm:text-[34px]">{title}</h2>
        {note && <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-muted">{note}</p>}
      </div>
      {action}
    </div>
  );
}

export function Toasts() {
  const { toasts, dismissToast } = useApp();
  return (
    <div className="pointer-events-none fixed bottom-24 right-4 z-[90] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2 sm:bottom-6 sm:right-6">
      {toasts.map((toast) => {
        const Icon = toast.tone === 'success' ? Check : toast.tone === 'error' ? AlertTriangle : Info;
        return (
          <div
            key={toast.id}
            className={cx(
              'pointer-events-auto flex items-start gap-3 rounded-xl border-[1.5px] px-4 py-3 shadow-lift animate-fade-up',
              toast.tone === 'success'
                ? 'border-teal/40 bg-cream text-espresso'
                : toast.tone === 'error'
                  ? 'border-rust/40 bg-cream text-espresso'
                  : 'border-espresso/25 bg-cream text-espresso',
            )}
          >
            <span
              className={cx(
                'mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full',
                toast.tone === 'success'
                  ? 'bg-teal text-bone'
                  : toast.tone === 'error'
                    ? 'bg-rust text-bone'
                    : 'bg-espresso text-bone',
              )}
            >
              <Icon className="h-3 w-3" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium leading-snug">{toast.title}</p>
              {toast.message && <p className="mt-0.5 text-[12px] leading-snug text-muted">{toast.message}</p>}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="-mr-1 mt-0.5 text-espresso/40 hover:text-espresso"
              aria-label="Dismiss"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
