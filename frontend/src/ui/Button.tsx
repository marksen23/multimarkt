import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { Icon, type IconName } from './Icon';

type Variant = 'primary' | 'soft' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

// Regel: höchstens ein `primary` (grün gefüllt) je Ansicht, der nächste Schritt
// der ganzen Seite. Aktionen in Listenzeilen und Karten sind `soft`.
// Dialoge zählen als eigene Ansicht. Geprüft in e2e/tests/tap-targets.spec.ts.
//
// Hover-Farben laufen über die Opacity-Ebene von .tw-press (--tw-hover-fill),
// nicht über eine Hintergrund-Transition. Jede Variante hat einen 1px-Border,
// damit Varianten- und Zustandswechsel die Box nie verändern.
const VARIANT: Record<Variant, string> = {
  primary: 'bg-accent text-accent-ink border-hairline [--tw-hover-fill:var(--color-accent-hover)]',
  soft: 'bg-accent-soft text-accent border-transparent [--tw-hover-fill:var(--color-overlay-hover)]',
  secondary: 'bg-surface text-ink border-line hover:border-ink-faint/40 [--tw-hover-fill:var(--color-surface-hover)]',
  ghost: 'border-transparent text-ink-muted hover:text-ink [--tw-hover-fill:var(--color-surface-hover)]',
  danger: 'bg-danger text-danger-ink border-hairline [--tw-hover-fill:var(--color-overlay-hover)]',
};

// Tippziele am Handy sind mindestens 44 px hoch. Mit der Maus reicht `sm` weniger.
const SIZE: Record<Size, string> = {
  sm: 'h-11 sm:h-8 px-3 text-label gap-1.5 rounded-control',
  md: 'h-11 px-4 text-body font-semibold gap-2 rounded-control',
  lg: 'h-13 px-5 text-base font-bold gap-2 rounded-card',
};

export function buttonClass(variant: Variant = 'primary', size: Size = 'md', block = false) {
  return [
    'tw-press inline-flex items-center justify-center border outline-none',
    'focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg',
    // Busy (loading) bleibt disabled, behält aber seine Farbe: der Zustand wechselt sofort, ohne Grau-Sprung.
    'disabled:pointer-events-none [&:disabled:not([data-busy])]:bg-line [&:disabled:not([data-busy])]:text-ink-faint [&:disabled:not([data-busy])]:border-transparent',
    VARIANT[variant],
    SIZE[size],
    block ? 'w-full' : '',
  ].join(' ');
}

interface CommonProps {
  variant?: Variant;
  size?: Size;
  block?: boolean;
  icon?: IconName;
  children?: ReactNode;
}

export function Button({
  variant,
  size,
  block,
  icon,
  loading,
  children,
  className,
  type = 'button',
  disabled,
  ...rest
}: CommonProps & ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean }) {
  const iconSize = size === 'sm' ? 15 : 18;
  // Mit Icon ersetzt der Spinner das Icon im selben Slot. Ohne Icon behält das
  // Label seine Box (unsichtbar) und der Spinner liegt darüber – die Breite
  // bleibt in beiden Fällen gleich.
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      data-busy={loading ? '' : undefined}
      className={`${buttonClass(variant, size, block)} ${children == null ? 'shrink-0 max-sm:min-w-11' : ''} ${className ?? ''}`}
      {...rest}
    >
      {icon ? (
        <>
          <span className="inline-grid place-items-center shrink-0" style={{ width: iconSize, height: iconSize }}>
            {loading ? <Spinner /> : <Icon name={icon} size={iconSize} />}
          </span>
          {children}
        </>
      ) : (
        <>
          <span className="tw-busy-label inline-flex items-center gap-[inherit]">{children}</span>
          {loading && <Spinner className="tw-busy-spinner" />}
        </>
      )}
    </button>
  );
}

export function ButtonLink({
  variant,
  size,
  block,
  icon,
  children,
  className,
  ...rest
}: CommonProps & LinkProps) {
  return (
    <Link className={`${buttonClass(variant, size, block)} ${className ?? ''}`} {...rest}>
      {icon && <Icon name={icon} size={size === 'sm' ? 15 : 18} />}
      {children}
    </Link>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={`w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin shrink-0 ${className ?? ''}`}
      aria-hidden="true"
    />
  );
}
