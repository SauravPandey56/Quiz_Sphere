import React from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, Inbox, Loader2, RefreshCw, Search, X } from 'lucide-react';

// Shared admin UI primitives. Every colour comes from the .adm tokens in
// styles/adminTheme.css, so light and dark themes come for free.

const cx = (...parts) => parts.filter(Boolean).join(' ');

/* ------------------------------------------------------------------ buttons */

const BUTTON_VARIANTS = {
  primary: 'bg-[var(--adm-primary)] text-[var(--adm-on-primary)] hover:bg-[var(--adm-primary-hover)] shadow-[var(--adm-shadow-sm)]',
  secondary: 'bg-[var(--adm-surface)] text-[var(--adm-text)] border border-[var(--adm-border)] hover:bg-[var(--adm-surface-2)] hover:border-[var(--adm-border-strong)]',
  ghost: 'text-[var(--adm-text-2)] hover:bg-[var(--adm-surface-3)] hover:text-[var(--adm-text)]',
  danger: 'bg-[var(--adm-danger)] text-white hover:bg-[var(--adm-danger-hover)] shadow-[var(--adm-shadow-sm)]',
  'danger-soft': 'bg-[var(--adm-danger-soft)] text-[var(--adm-danger)] hover:bg-[var(--adm-danger)] hover:text-white',
  'success-soft': 'bg-[var(--adm-success-soft)] text-[var(--adm-success)] hover:bg-[var(--adm-success)] hover:text-white',
  'warning-soft': 'bg-[var(--adm-warning-soft)] text-[var(--adm-warning)] hover:bg-[var(--adm-warning)] hover:text-white',
  'primary-soft': 'bg-[var(--adm-primary-soft)] text-[var(--adm-primary)] hover:bg-[var(--adm-primary)] hover:text-white',
};
const BUTTON_SIZES = {
  xs: 'h-7 px-2.5 text-xs gap-1.5 rounded-[var(--adm-radius-sm)]',
  sm: 'h-8 px-3 text-xs gap-1.5 rounded-[var(--adm-radius-sm)]',
  md: 'h-10 px-4 text-sm gap-2 rounded-[var(--adm-radius)]',
};

export const Button = React.forwardRef(({
  variant = 'secondary', size = 'md', icon: Icon, loading = false, className, children, disabled, type = 'button', ...props
}, ref) => (
  <button
    ref={ref}
    type={type}
    disabled={disabled || loading}
    aria-busy={loading || undefined}
    className={cx(
      'inline-flex items-center justify-center font-semibold whitespace-nowrap select-none transition-[background-color,color,border-color,box-shadow,transform] duration-150 active:scale-[0.98] disabled:opacity-55 disabled:pointer-events-none',
      BUTTON_VARIANTS[variant], BUTTON_SIZES[size], className,
    )}
    {...props}
  >
    {loading ? <Loader2 size={size === 'md' ? 16 : 14} className="animate-spin" aria-hidden="true" /> : Icon && <Icon size={size === 'md' ? 16 : 14} aria-hidden="true" />}
    {children}
  </button>
));
Button.displayName = 'Button';

export const IconButton = React.forwardRef(({ label, icon, tone = 'default', size = 'md', className, ...props }, ref) => {
  const Icon = icon;
  const tones = {
    default: 'text-[var(--adm-muted)] hover:text-[var(--adm-text)] hover:bg-[var(--adm-surface-3)]',
    danger: 'text-[var(--adm-muted)] hover:text-[var(--adm-danger)] hover:bg-[var(--adm-danger-soft)]',
    success: 'text-[var(--adm-muted)] hover:text-[var(--adm-success)] hover:bg-[var(--adm-success-soft)]',
    warning: 'text-[var(--adm-muted)] hover:text-[var(--adm-warning)] hover:bg-[var(--adm-warning-soft)]',
    primary: 'text-[var(--adm-muted)] hover:text-[var(--adm-primary)] hover:bg-[var(--adm-primary-soft)]',
  };
  const dim = size === 'sm' ? 'w-8 h-8' : 'w-9 h-9';
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      className={cx('inline-flex items-center justify-center rounded-[var(--adm-radius-sm)] transition-colors duration-150 disabled:opacity-50 disabled:pointer-events-none', dim, tones[tone], className)}
      {...props}
    >
      <Icon size={size === 'sm' ? 16 : 18} aria-hidden="true" />
    </button>
  );
});
IconButton.displayName = 'IconButton';

/* ------------------------------------------------------------------- badges */

const BADGE_TONES = {
  neutral: 'bg-[var(--adm-neutral-soft)] text-[var(--adm-text-2)]',
  primary: 'bg-[var(--adm-primary-soft)] text-[var(--adm-primary)]',
  success: 'bg-[var(--adm-success-soft)] text-[var(--adm-success)]',
  warning: 'bg-[var(--adm-warning-soft)] text-[var(--adm-warning)]',
  danger: 'bg-[var(--adm-danger-soft)] text-[var(--adm-danger)]',
  info: 'bg-[var(--adm-info-soft)] text-[var(--adm-info)]',
  gold: 'bg-[var(--adm-gold-soft)] text-[var(--adm-gold)]',
};

export const Badge = ({ tone = 'neutral', icon: Icon, dot = false, className, children }) => (
  <span className={cx('inline-flex items-center gap-1 h-6 px-2 rounded-full text-[11px] font-semibold whitespace-nowrap', BADGE_TONES[tone], className)}>
    {dot && <span className="w-1.5 h-1.5 rounded-full bg-current" aria-hidden="true" />}
    {Icon && <Icon size={12} aria-hidden="true" />}
    {children}
  </span>
);

/* ------------------------------------------------------------------- panels */

export const Panel = ({ as = 'section', className, children, ...props }) => {
  const Tag = as;
  return (
  <Tag className={cx('adm-themed bg-[var(--adm-surface)] border border-[var(--adm-border)] rounded-[var(--adm-radius-lg)] shadow-[var(--adm-shadow-sm)]', className)} {...props}>
    {children}
  </Tag>
  );
};

export const PanelHeader = ({ title, description, icon: Icon, actions, className, titleId }) => (
  <div className={cx('flex flex-wrap items-start justify-between gap-3 px-5 pt-5 pb-4', className)}>
    <div className="flex items-start gap-3 min-w-0">
      {Icon && (
        <span className="w-9 h-9 shrink-0 rounded-[var(--adm-radius)] bg-[var(--adm-primary-soft)] text-[var(--adm-primary)] flex items-center justify-center">
          <Icon size={18} aria-hidden="true" />
        </span>
      )}
      <div className="min-w-0">
        <h3 id={titleId} className="adm-heading text-[15px] font-bold text-[var(--adm-text)] leading-tight">{title}</h3>
        {description && <p className="text-xs text-[var(--adm-muted)] mt-1">{description}</p>}
      </div>
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

export const SectionHeader = ({ title, description, actions }) => (
  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
    <div className="min-w-0">
      <h1 className="adm-heading text-2xl font-bold text-[var(--adm-text)]">{title}</h1>
      {description && <p className="text-sm text-[var(--adm-muted)] mt-1 max-w-2xl">{description}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

/* --------------------------------------------------------------- stat cards */

const STAT_ACCENTS = {
  primary: 'bg-[var(--adm-primary-soft)] text-[var(--adm-primary)]',
  gold: 'bg-[var(--adm-gold-soft)] text-[var(--adm-gold)]',
  success: 'bg-[var(--adm-success-soft)] text-[var(--adm-success)]',
  info: 'bg-[var(--adm-info-soft)] text-[var(--adm-info)]',
  warning: 'bg-[var(--adm-warning-soft)] text-[var(--adm-warning)]',
};

export const StatCard = ({ label, value, icon: Icon, accent = 'primary', footnote, loading = false, highlight = false, onClick }) => {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cx(
        'adm-themed adm-lift relative text-left w-full bg-[var(--adm-surface)] border border-[var(--adm-border)] rounded-[var(--adm-radius-lg)] p-5 shadow-[var(--adm-shadow-sm)] overflow-hidden',
        onClick && 'cursor-pointer',
      )}
    >
      {highlight && <span className="absolute inset-x-0 top-0 h-0.5 bg-[var(--adm-gold-bright)]" aria-hidden="true" />}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[var(--adm-muted)]">{label}</p>
          {loading
            ? <div className="adm-skeleton h-8 w-20 mt-2" aria-hidden="true" />
            : <p className="adm-heading adm-num text-[28px] leading-none font-bold text-[var(--adm-text)] mt-2.5">{value}</p>}
        </div>
        {Icon && (
          <span className={cx('w-10 h-10 shrink-0 rounded-[var(--adm-radius)] flex items-center justify-center', STAT_ACCENTS[accent])}>
            <Icon size={20} aria-hidden="true" />
          </span>
        )}
      </div>
      {footnote && <div className="mt-4 text-xs text-[var(--adm-muted)] min-h-[16px]">{loading ? <span className="adm-skeleton inline-block h-3 w-28" /> : footnote}</div>}
    </Tag>
  );
};

/* ------------------------------------------------------------------- inputs */

const FIELD_BASE = 'w-full h-10 px-3 text-sm rounded-[var(--adm-radius)] bg-[var(--adm-surface)] text-[var(--adm-text)] border border-[var(--adm-border)] placeholder:text-[var(--adm-faint)] transition-[border-color,box-shadow] duration-150 hover:border-[var(--adm-border-strong)] focus:outline-none focus:border-[var(--adm-primary)] focus:ring-4 focus:ring-[var(--adm-primary-soft)] disabled:opacity-60';

export const fieldClass = FIELD_BASE;

export const Field = ({ label, hint, error, htmlFor, required, children, className }) => (
  <div className={cx('min-w-0', className)}>
    {label && (
      <label htmlFor={htmlFor} className="block text-xs font-semibold text-[var(--adm-text-2)] mb-1.5">
        {label}{required && <span className="text-[var(--adm-danger)] ml-0.5" aria-hidden="true">*</span>}
      </label>
    )}
    {children}
    {error ? <p className="text-xs text-[var(--adm-danger)] mt-1.5" role="alert">{error}</p>
      : hint ? <p className="text-xs text-[var(--adm-muted)] mt-1.5">{hint}</p> : null}
  </div>
);

export const TextInput = React.forwardRef(({ className, invalid, ...props }, ref) => (
  <input ref={ref} aria-invalid={invalid || undefined} className={cx(FIELD_BASE, invalid && 'border-[var(--adm-danger)]', className)} {...props} />
));
TextInput.displayName = 'TextInput';

export const TextArea = React.forwardRef(({ className, ...props }, ref) => (
  <textarea ref={ref} className={cx(FIELD_BASE, 'h-auto py-2.5 resize-y min-h-[88px]', className)} {...props} />
));
TextArea.displayName = 'TextArea';

export const SelectInput = React.forwardRef(({ className, children, ...props }, ref) => (
  <select ref={ref} className={cx(FIELD_BASE, 'pr-8 cursor-pointer', className)} {...props}>{children}</select>
));
SelectInput.displayName = 'SelectInput';

export const SearchInput = ({ value, onChange, placeholder = 'Search', label = 'Search', className }) => (
  <div className={cx('relative min-w-0', className)}>
    <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--adm-faint)] pointer-events-none" aria-hidden="true" />
    <input
      type="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={label}
      className={cx(FIELD_BASE, 'pl-9 pr-9 [&::-webkit-search-cancel-button]:hidden')}
    />
    {value && (
      <button type="button" onClick={() => onChange('')} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md flex items-center justify-center text-[var(--adm-faint)] hover:text-[var(--adm-text)] hover:bg-[var(--adm-surface-3)]">
        <X size={14} />
      </button>
    )}
  </div>
);

/** Compact segmented filter (e.g. All / Active / Blocked) with counts. */
export const Segmented = ({ options, value, onChange, label }) => (
  <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap gap-1 p-1 rounded-[var(--adm-radius)] bg-[var(--adm-surface-3)] max-w-full">
    {options.map((opt) => {
      const active = opt.value === value;
      return (
        <button
          key={opt.value}
          type="button"
          role="radio"
          aria-checked={active}
          onClick={() => onChange(opt.value)}
          className={cx(
            'h-8 px-3 rounded-[var(--adm-radius-sm)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors duration-150',
            active ? 'bg-[var(--adm-surface)] text-[var(--adm-text)] shadow-[var(--adm-shadow-sm)]' : 'text-[var(--adm-muted)] hover:text-[var(--adm-text)]',
          )}
        >
          {opt.label}
          {opt.count !== undefined && (
            <span className={cx('adm-num min-w-[20px] h-5 px-1.5 rounded-full text-[10px] inline-flex items-center justify-center', active ? 'bg-[var(--adm-primary-soft)] text-[var(--adm-primary)]' : 'bg-[var(--adm-surface)] text-[var(--adm-muted)]')}>
              {opt.count}
            </span>
          )}
        </button>
      );
    })}
  </div>
);

/* ------------------------------------------------- empty / loading / error */

export const EmptyState = ({ icon = Inbox, title, description, action, compact = false }) => {
  const Icon = icon;
  return (
  <div className={cx('flex flex-col items-center justify-center text-center px-6', compact ? 'py-8' : 'py-14')}>
    <span className="w-12 h-12 rounded-full bg-[var(--adm-surface-3)] text-[var(--adm-muted)] flex items-center justify-center mb-3">
      <Icon size={22} aria-hidden="true" />
    </span>
    <p className="text-sm font-semibold text-[var(--adm-text)]">{title}</p>
    {description && <p className="text-xs text-[var(--adm-muted)] mt-1 max-w-sm">{description}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
  );
};

export const ErrorState = ({ title = 'Could not load this data', description = 'Check your connection and try again.', onRetry, compact = false }) => (
  <div role="alert" className={cx('flex flex-col items-center justify-center text-center px-6', compact ? 'py-8' : 'py-14')}>
    <span className="w-12 h-12 rounded-full bg-[var(--adm-danger-soft)] text-[var(--adm-danger)] flex items-center justify-center mb-3">
      <AlertTriangle size={22} aria-hidden="true" />
    </span>
    <p className="text-sm font-semibold text-[var(--adm-text)]">{title}</p>
    <p className="text-xs text-[var(--adm-muted)] mt-1 max-w-sm">{description}</p>
    {onRetry && <Button size="sm" className="mt-4" icon={RefreshCw} onClick={onRetry}>Try again</Button>}
  </div>
);

export const Skeleton = ({ className, style }) => <div className={cx('adm-skeleton', className)} style={style} aria-hidden="true" />;

export const SkeletonRows = ({ rows = 6 }) => (
  <div className="p-5 space-y-3" aria-busy="true" aria-label="Loading">
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="flex items-center gap-3">
        <Skeleton className="w-9 h-9 rounded-full shrink-0" />
        <div className="flex-1 space-y-2"><Skeleton className="h-3 w-1/3" /><Skeleton className="h-3 w-1/2" /></div>
        <Skeleton className="h-6 w-16 rounded-full" />
      </div>
    ))}
  </div>
);

/**
 * Renders loading / error / empty / content for one dataset.
 * status: 'loading' | 'error' | 'ready' (from useAdminDashboard).
 */
export const DataState = ({ status, onRetry, isEmpty, empty, loading, children }) => {
  if (status === 'loading') return loading || <SkeletonRows />;
  if (status === 'error') return <ErrorState onRetry={onRetry} />;
  if (isEmpty) return empty;
  return children;
};

/* --------------------------------------------------------------- pagination */

export const Pagination = ({ page, pageCount, total, pageSize, onPage, itemLabel = 'items' }) => {
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-3 border-t border-[var(--adm-border)] text-xs text-[var(--adm-muted)]">
      <p className="adm-num" aria-live="polite">Showing <strong className="text-[var(--adm-text)]">{from.toLocaleString()}–{to.toLocaleString()}</strong> of <strong className="text-[var(--adm-text)]">{total.toLocaleString()}</strong> {itemLabel}</p>
      {pageCount > 1 && (
        <nav className="flex items-center gap-1" aria-label="Pagination">
          <IconButton size="sm" icon={ChevronLeft} label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)} />
          <span className="adm-num px-2 font-semibold text-[var(--adm-text-2)]">Page {page} of {pageCount}</span>
          <IconButton size="sm" icon={ChevronRight} label="Next page" disabled={page >= pageCount} onClick={() => onPage(page + 1)} />
        </nav>
      )}
    </div>
  );
};

/* ------------------------------------------------------------------- avatar */

export const initials = (name) => {
  if (!name) return '?';
  const parts = String(name).trim().split(/\s+/);
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : parts[0].slice(0, 2)).toUpperCase();
};

export const Avatar = ({ name, size = 36, tone = 'primary' }) => {
  const tones = {
    primary: 'bg-[var(--adm-primary-soft)] text-[var(--adm-primary)]',
    gold: 'bg-[var(--adm-gold-soft)] text-[var(--adm-gold)]',
    neutral: 'bg-[var(--adm-surface-3)] text-[var(--adm-text-2)]',
  };
  return (
    <span
      className={cx('shrink-0 rounded-full inline-flex items-center justify-center font-bold', tones[tone])}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.34) }}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
};

/* ------------------------------------------------------------------- tables */

export const Table = ({ children, caption, className }) => (
  <div className={cx('overflow-x-auto adm-scroll', className)}>
    <table className="w-full text-sm border-collapse">
      {caption && <caption className="sr-only">{caption}</caption>}
      {children}
    </table>
  </div>
);

export const Th = ({ children, align = 'left', className, ...props }) => (
  <th
    scope="col"
    className={cx('px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--adm-muted)] bg-[var(--adm-surface-2)] border-y border-[var(--adm-border)] whitespace-nowrap', align === 'right' ? 'text-right' : 'text-left', className)}
    {...props}
  >
    {children}
  </th>
);

export const Td = ({ children, align = 'left', className }) => (
  <td className={cx('px-5 py-3.5 align-middle', align === 'right' ? 'text-right' : 'text-left', className)}>{children}</td>
);

export const Tr = ({ children, className, highlight }) => (
  <tr className={cx('border-b border-[var(--adm-border)] last:border-b-0 transition-colors duration-150 hover:bg-[var(--adm-surface-2)]', highlight && 'bg-[var(--adm-gold-soft)]', className)}>
    {children}
  </tr>
);

/** Mobile list item used where a table would overflow on small screens. */
export const MobileCard = ({ children, className, highlight }) => (
  <li className={cx('p-4 border-b border-[var(--adm-border)] last:border-b-0', highlight && 'bg-[var(--adm-gold-soft)]', className)}>{children}</li>
);

export { cx };
