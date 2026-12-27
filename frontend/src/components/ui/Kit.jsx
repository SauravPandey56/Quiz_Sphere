import React, { useEffect, useId, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, EyeOff, Loader2, Search, X } from 'lucide-react';

// Shared UI primitives for every QuizSphere screen. Colours, type, radii and
// shadows all come from the tokens in index.css, so both themes come for free.

export const cx = (...parts) => parts.filter(Boolean).join(' ');

/* ------------------------------------------------------------------ buttons */

const BUTTON_VARIANTS = {
  primary: 'bg-primary text-on-primary hover:bg-primary-hover',
  // The highlighter: only for the one thing to do next.
  marker: 'bg-marker text-on-marker hover:bg-marker-hover',
  secondary: 'border border-line-2 bg-surface text-ink hover:border-control hover:bg-surface-2',
  ghost: 'text-ink hover:bg-surface-3',
  soft: 'bg-surface-3 text-ink hover:bg-line-2',
  danger: 'bg-danger-solid text-white hover:bg-danger-solid-hover',
  'danger-soft': 'text-danger hover:bg-danger-soft',
  'success-soft': 'bg-success-soft text-success hover:bg-line',
  'warning-soft': 'bg-warning-soft text-warning hover:bg-marker hover:text-on-marker',
};
const BUTTON_SIZES = {
  sm: 'min-h-9 max-md:min-h-11 pointer-coarse:min-h-11 px-3 text-label gap-2',
  md: 'min-h-11 px-4 text-sm font-medium gap-2',
  lg: 'min-h-12 px-6 text-[0.9375rem] font-medium gap-2',
};
const buttonClass = (variant, size, className) => cx(
  'inline-flex items-center justify-center rounded-control text-center select-none transition-[background-color,color,border-color,transform] duration-150 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none',
  BUTTON_VARIANTS[variant], BUTTON_SIZES[size], className,
);

/** `as` renders the same look on another element, e.g. as={Link}. */
export const Button = React.forwardRef(({
  as: Tag = 'button', variant = 'secondary', size = 'md', icon: Icon, iconEnd: IconEnd, loading = false, className, children, disabled, type = 'button', ...props
}, ref) => {
  return (
    <Tag
      ref={ref}
      {...(Tag === 'button' ? { type, disabled: disabled || loading, 'aria-busy': loading || undefined } : {})}
      className={buttonClass(variant, size, className)}
      {...props}
    >
      {loading ? <Loader2 size={16} className="animate-spin shrink-0" aria-hidden="true" /> : Icon && <Icon size={16} className="shrink-0" aria-hidden="true" />}
      {children}
      {IconEnd && <IconEnd size={16} className="shrink-0" aria-hidden="true" />}
    </Tag>
  );
});
Button.displayName = 'Button';

const ICON_BUTTON_TONES = {
  default: 'text-ink-2 hover:text-ink hover:bg-surface-3',
  danger: 'text-ink-2 hover:text-danger hover:bg-danger-soft',
  success: 'text-ink-2 hover:text-success hover:bg-success-soft',
  warning: 'text-ink-2 hover:text-warning hover:bg-warning-soft',
};

export const IconButton = React.forwardRef(({ label, icon: Icon, tone = 'default', size = 'md', badge = 0, className, ...props }, ref) => (
  <button
    ref={ref}
    type="button"
    aria-label={label}
    title={label}
    className={cx('relative inline-flex shrink-0 items-center justify-center rounded-control transition-colors duration-150 disabled:opacity-40 disabled:pointer-events-none', size === 'sm' ? 'size-9 max-md:size-11 pointer-coarse:size-11' : 'size-11 md:size-10 pointer-coarse:size-11', ICON_BUTTON_TONES[tone], className)}
    {...props}
  >
    <Icon size={18} aria-hidden="true" />
    {badge > 0 && <CountBadge count={badge} className="absolute top-0.5 right-0" />}
  </button>
));
IconButton.displayName = 'IconButton';

/* ------------------------------------------------------------------- status */

const BADGE_TONES = {
  neutral: 'text-muted',
  accent: 'text-ink',
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
};

/** Status as plain coloured words. `dot` marks a state that is happening now. */
export const Badge = ({ tone = 'neutral', dot = false, className, children }) => (
  <span className={cx('inline-flex shrink-0 items-center gap-2 text-label whitespace-nowrap', BADGE_TONES[tone], className)}>
    {dot && <span className="size-2 rounded-full bg-current" aria-hidden="true" />}
    {children}
  </span>
);

/** Small count next to an icon or nav item. Decorative: pair with sr-only text. */
export const CountBadge = ({ count, className }) => (
  <span className={cx('inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-marker px-1 text-[11px] font-semibold leading-none text-on-marker', className)} aria-hidden="true">
    {count > 99 ? '99+' : count}
  </span>
);

/* ------------------------------------------------------------------ surfaces */

/** A white sheet: forms, tables and anything else that is worked on. */
export const Panel = ({ as: Tag = 'section', className, children, ...props }) => (
  <Tag className={cx('min-w-0 bg-surface rounded-card shadow-card *:data-state:px-5 sm:*:data-state:px-6', className)} {...props}>{children}</Tag>
);

export const PanelHeader = ({ title, description, actions, className, titleId, as: Heading = 'h2' }) => (
  <div className={cx('flex flex-wrap items-start justify-between gap-x-4 gap-y-3 px-5 sm:px-6 pt-5 pb-4', className)}>
    <div className="min-w-0">
      <Heading id={titleId} className="text-section text-ink">{title}</Heading>
      {description && <p className="mt-0.5 text-caption text-muted">{description}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

/** Printed straight on the page under a heavy rule: lists and figures to read. */
export const Section = ({ title, titleId, description, actions, className, children, ...props }) => (
  <section className={cx('min-w-0', className)} {...props}>
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b-[1.5px] border-ink pb-3">
      <div className="min-w-0">
        <h2 id={titleId} className="text-section text-ink">{title}</h2>
        {description && <p className="text-caption text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-x-4 gap-y-2">{actions}</div>}
    </div>
    {children}
  </section>
);

/* ------------------------------------------------------------------- figures */

/** Headline numbers as one line of print. Give the number that matters `lead`. */
export const StatStrip = ({ className, children }) => (
  <div className={cx('grid grid-cols-2 items-start gap-x-8 gap-y-7 sm:flex sm:items-end sm:flex-wrap sm:gap-x-14', className)}>{children}</div>
);

export const Stat = ({ label, value, footnote, lead = false, loading = false, onClick, className }) => {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag {...(onClick ? { type: 'button', onClick } : {})} className={cx('group flex min-w-0 flex-col text-left', lead && 'col-span-2 sm:mr-6', className)}>
      {loading
        ? <Skeleton className={lead ? 'h-14 w-36' : 'my-1 h-7 w-20'} />
        : <span className={cx('font-serif text-ink break-words', lead ? 'text-lead' : 'text-stat')}>{value}</span>}
      <span className={cx('mt-1 text-label text-ink', onClick && 'link group-hover:decoration-ink')}>{label}</span>
      {footnote && (loading ? <Skeleton className="mt-1.5 h-3 w-24" /> : <span className="text-caption text-muted">{footnote}</span>)}
    </Tag>
  );
};

/** Label and value pairs on ruled lines. `rows` → [[label, value]]. */
export const Facts = ({ rows, className }) => (
  <dl className={cx('divide-y divide-line', className)}>
    {rows.map(([label, value]) => (
      <div key={label} className="flex items-baseline justify-between gap-6 py-2.5 text-sm">
        <dt className="text-muted">{label}</dt>
        <dd className="min-w-0 break-words text-right font-medium text-ink">{value}</dd>
      </div>
    ))}
  </dl>
);

const BAR_FILLS = { ink: 'bg-ink', quiet: 'bg-control', danger: 'bg-danger' };

export const ProgressBar = ({ value, label, className, tone = 'ink' }) => {
  const pct = Math.min(100, Math.max(0, value || 0));
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} className={cx('h-1 overflow-hidden bg-line', className)}>
      <div className={cx('h-full w-full origin-left transition-transform duration-500 ease-soft', BAR_FILLS[tone])} style={{ transform: `scaleX(${pct / 100})` }} />
    </div>
  );
};

/** Ranked rows with a thin bar each. `rows` → [{ key, label, note?, value, share }], share is 0–100. */
export const RankedBars = ({ rows, label, className }) => (
  <ul aria-label={label} className={cx('space-y-4', className)}>
    {rows.map((row) => (
      <li key={row.key}>
        <div className="mb-1.5 flex items-baseline justify-between gap-4 text-sm">
          <span className="min-w-0 break-words">{row.label}{row.note && <span className="ml-2 text-caption text-muted">{row.note}</span>}</span>
          <span className="shrink-0 font-medium">{row.value}</span>
        </div>
        <ProgressBar value={row.share} label={row.label} />
      </li>
    ))}
  </ul>
);

/** Right / wrong / blank as one bar, each part named with its count. */
export const AnswerSplit = ({ correct, incorrect, unanswered = 0 }) => {
  const parts = [
    { key: 'correct', label: 'right', value: correct, fill: 'bg-ink' },
    { key: 'incorrect', label: 'wrong', value: incorrect, fill: 'bg-danger' },
    { key: 'unanswered', label: 'left blank', value: unanswered, fill: 'bg-line-2' },
  ].filter((part) => part.key !== 'unanswered' || part.value > 0);
  const total = correct + incorrect + unanswered;
  return (
    <div>
      <div className="flex h-2.5 gap-0.5" aria-hidden="true">
        {parts.filter((part) => part.value > 0).map((part) => <span key={part.key} className={part.fill} style={{ width: `${(part.value / total) * 100}%` }} />)}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        {parts.map((part) => (
          <li key={part.key} className="flex items-center gap-2">
            <span className={cx('size-2.5', part.fill)} aria-hidden="true" />
            <span><span className="font-medium">{part.value}</span> <span className="text-muted">{part.label}</span></span>
          </li>
        ))}
      </ul>
    </div>
  );
};

/* ------------------------------------------------------------------- inputs */

export const fieldClass = 'w-full min-h-11 px-3.5 text-base sm:text-sm rounded-control bg-surface text-ink border border-control/70 transition-[border-color] duration-150 hover:border-control focus:border-ink disabled:opacity-60 disabled:bg-surface-3 aria-invalid:border-danger';

/**
 * Label, control, hint and error as one unit. The child control receives the
 * id and the aria attributes that tie the four together.
 */
export const Field = ({ label, hint, error, required, children, className, labelEnd }) => {
  const autoId = useId();
  const id = children.props.id || autoId;
  const noteId = `${id}-note`;
  return (
    <div className={cx('min-w-0', className)}>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-label text-ink">
          {label}{required && <span className="text-danger ml-0.5" aria-hidden="true">*</span>}
        </label>
        {labelEnd}
      </div>
      {React.cloneElement(children, {
        id,
        required: children.props.required ?? required,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': error || hint ? noteId : undefined,
      })}
      {error
        ? <p id={noteId} role="alert" className="mt-1.5 text-caption text-danger">{error}</p>
        : hint && <p id={noteId} className="mt-1.5 text-caption text-muted">{hint}</p>}
    </div>
  );
};

export const TextInput = React.forwardRef(({ className, icon: Icon, ...props }, ref) => {
  const input = <input ref={ref} className={cx(fieldClass, Icon && 'pl-11', className)} {...props} />;
  if (!Icon) return input;
  return (
    <span className="relative block">
      <Icon size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-faint pointer-events-none" aria-hidden="true" />
      {input}
    </span>
  );
});
TextInput.displayName = 'TextInput';

export const PasswordInput = React.forwardRef(({ className, ...props }, ref) => {
  const [visible, setVisible] = useState(false);
  return (
    <span className="relative block">
      <input ref={ref} type={visible ? 'text' : 'password'} className={cx(fieldClass, 'pr-12', className)} {...props} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        className="absolute right-0 top-1/2 -translate-y-1/2 inline-flex size-11 items-center justify-center rounded-control text-muted hover:text-ink"
      >
        {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
      </button>
    </span>
  );
});
PasswordInput.displayName = 'PasswordInput';

export const TextArea = React.forwardRef(({ className, ...props }, ref) => (
  <textarea ref={ref} className={cx(fieldClass, 'py-2.5 leading-relaxed resize-y min-h-28', className)} {...props} />
));
TextArea.displayName = 'TextArea';

export const SelectInput = React.forwardRef(({ className, children, ...props }, ref) => (
  <select ref={ref} className={cx(fieldClass, 'pr-8', className)} {...props}>{children}</select>
));
SelectInput.displayName = 'SelectInput';

export const SearchInput = ({ value, onChange, placeholder = 'Search', label = 'Search', className }) => (
  <div className={cx('relative min-w-0', className)}>
    <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-faint pointer-events-none" aria-hidden="true" />
    <input
      type="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={label}
      className={cx(fieldClass, 'pl-10.5 pr-11 [&::-webkit-search-cancel-button]:hidden')}
    />
    {value && (
      <button type="button" onClick={() => onChange('')} aria-label="Clear search" className="absolute right-0 top-1/2 -translate-y-1/2 inline-flex size-11 items-center justify-center rounded-control text-muted hover:text-ink">
        <X size={16} aria-hidden="true" />
      </button>
    )}
  </div>
);

/** Single-choice filter (All / Live / Upcoming …) with optional counts. The choice is underlined. */
export const Segmented = ({ options, value, onChange, label, className }) => (
  <div role="group" aria-label={label} className={cx('flex max-w-full flex-wrap gap-x-5', className)}>
    {options.map((opt) => {
      const active = opt.value === value;
      return (
        <button
          key={opt.value}
          type="button"
          aria-pressed={active}
          onClick={() => onChange(opt.value)}
          className={cx(
            'inline-flex min-h-9 max-md:min-h-11 pointer-coarse:min-h-11 min-w-6 items-center gap-1.5 border-b-2 text-sm transition-colors duration-150',
            active ? 'border-ink font-medium text-ink' : 'border-transparent text-muted hover:text-ink',
          )}
        >
          {opt.label}
          {opt.count !== undefined && <span className="text-caption text-muted">{opt.count}</span>}
        </button>
      );
    })}
  </div>
);

/* ----------------------------------------- notices, empty, loading, error */

const ALERT_TONES = {
  accent: 'bg-surface-3 text-ink',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
};

/** Inline message inside a page or form. Errors are announced immediately. */
export const Alert = ({ tone = 'accent', title, children, action, className }) => (
  <div role={tone === 'danger' ? 'alert' : 'status'} className={cx('flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card px-4 py-3 text-sm', ALERT_TONES[tone], className)}>
    <div className="min-w-0 flex-1 basis-48 break-words">
      {title && <p className="font-medium">{title}</p>}
      {children && <div className={title ? 'text-ink-2' : undefined}>{children}</div>}
    </div>
    {action}
  </div>
);

export const EmptyState = ({ title, description, action, compact = false }) => (
  <div data-state="empty" className={compact ? 'py-6' : 'py-12'}>
    <p className={compact ? 'text-card text-ink' : 'font-serif text-title text-ink'}>{title}</p>
    {description && <p className="mt-1 max-w-md text-sm text-muted">{description}</p>}
    {action && <div className="mt-5">{action}</div>}
  </div>
);

export const ErrorState = ({ title = 'We couldn’t load this', description = 'Check your connection and try again', onRetry, compact = false }) => (
  <div role="alert" data-state="error" className={compact ? 'py-6' : 'py-12'}>
    <p className={cx('text-danger', compact ? 'text-card' : 'font-serif text-title')}>{title}</p>
    <p className="mt-1 max-w-md text-sm text-muted">{description}</p>
    {onRetry && <Button size="sm" className="mt-4" onClick={onRetry}>Try again</Button>}
  </div>
);

export const Skeleton = ({ className, style }) => <div className={cx('skeleton', className)} style={style} aria-hidden="true" />;

export const SkeletonRows = ({ rows = 5 }) => (
  <div data-state="loading" className="space-y-5 py-5" role="status" aria-label="Loading">
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="flex items-center gap-4">
        <div className="flex-1 space-y-2.5"><Skeleton className="h-3.5 w-2/5" /><Skeleton className="h-3 w-3/5" /></div>
        <Skeleton className="h-8 w-20" />
      </div>
    ))}
  </div>
);

/** Renders loading / error / empty / content for one dataset. status: 'loading' | 'error' | 'ready'. */
export const DataState = ({ status, onRetry, isEmpty, empty, loading, children }) => {
  if (status === 'loading') return loading || <SkeletonRows />;
  if (status === 'error') return <ErrorState onRetry={onRetry} />;
  if (isEmpty) return empty;
  return children;
};

/** Full-screen wait, used while a route's code or session is loading. */
export const PageLoader = ({ label = 'Loading QuizSphere' }) => (
  <div role="status" className="flex min-h-dvh w-full flex-col items-center justify-center gap-4 text-muted">
    <Loader2 size={24} className="animate-spin" aria-hidden="true" />
    <span className="text-sm">{label}</span>
  </div>
);

/* --------------------------------------------------------------- pagination */

export const Pagination = ({ page, pageCount, total, pageSize, onPage, itemLabel = 'items' }) => {
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-caption text-muted sm:px-6">
      <p className="tabular-nums" aria-live="polite">Showing <strong className="font-medium text-ink">{from.toLocaleString()}–{to.toLocaleString()}</strong> of <strong className="font-medium text-ink">{total.toLocaleString()}</strong> {itemLabel}</p>
      {pageCount > 1 && (
        <nav className="flex items-center gap-1" aria-label="Pagination">
          <IconButton size="sm" icon={ChevronLeft} label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)} />
          <span className="px-2 text-ink">Page {page} of {pageCount}</span>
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

/** Photo when there is a working one, initials otherwise. Decorative. */
export const Avatar = ({ name, src, size = 36, className }) => {
  const [failedSrc, setFailedSrc] = useState(null);
  const showImage = typeof src === 'string' && src.trim() !== '' && failedSrc !== src;
  return (
    <span
      className={cx('shrink-0 overflow-hidden rounded-full inline-flex items-center justify-center font-medium bg-surface-3 text-ink-2', className)}
      style={{ width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.35)) }}
      aria-hidden="true"
    >
      {showImage ? <img src={src} alt="" className="size-full object-cover" onError={() => setFailedSrc(src)} /> : initials(name)}
    </span>
  );
};

/* ----------------------------------------------------------------- dropdown */

/**
 * Popover opened by a button. Closes on outside click, on Escape (focus goes
 * back to the trigger) and when an item calls `close`.
 */
export const Popover = ({ label, renderTrigger, children, className }) => {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const triggerRef = useRef(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!wrapRef.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => {
      if (e.key === 'Escape') { setOpen(false); triggerRef.current?.focus(); }
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <div className="relative" ref={wrapRef}>
      {renderTrigger({ ref: triggerRef, onClick: () => setOpen((o) => !o), 'aria-expanded': open, 'aria-controls': open ? panelId : undefined })}
      {open && (
        <div id={panelId} role="region" aria-label={label} className={cx('animate-menu origin-top-right absolute right-0 top-full mt-2 z-40 overflow-hidden rounded-dialog bg-surface shadow-overlay', className)}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
};

/* ------------------------------------------------------------------- tables */

export const Table = ({ children, caption, className }) => (
  <div className={cx('relative overflow-x-auto scroll-thin', className)}>
    <table className="w-full text-sm border-collapse">
      {caption && <caption className="sr-only">{caption}</caption>}
      {children}
    </table>
  </div>
);

export const Th = ({ children, align = 'left', className, ...props }) => (
  <th
    scope="col"
    className={cx('px-3 first:pl-5 last:pr-5 sm:first:pl-6 sm:last:pr-6 pb-2.5 pt-4 text-caption text-muted border-b-[1.5px] border-ink whitespace-nowrap', align === 'right' ? 'text-right' : 'text-left', className)}
    {...props}
  >
    {children}
  </th>
);

export const Td = ({ children, align = 'left', className }) => (
  <td className={cx('px-3 first:pl-5 last:pr-5 sm:first:pl-6 sm:last:pr-6 py-3 align-middle', align === 'right' && 'text-right', className)}>{children}</td>
);

export const Tr = ({ children, className, highlight }) => (
  <tr className={cx('border-b border-line last:border-b-0 transition-colors duration-150', highlight ? 'bg-marker-soft' : 'hover:bg-surface-2', className)}>
    {children}
  </tr>
);

/** Mobile list item used where a table would overflow on small screens. */
export const MobileCard = ({ children, className, highlight }) => (
  <li className={cx('p-4 sm:px-6 border-b border-line last:border-b-0', highlight && 'bg-marker-soft', className)}>{children}</li>
);
