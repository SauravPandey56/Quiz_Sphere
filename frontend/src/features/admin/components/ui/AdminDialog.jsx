import React, { useEffect, useId, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, Info, ShieldAlert, X, XCircle } from 'lucide-react';
import { Button, IconButton, cx } from './AdminUI';

// Open dialogs, newest last: only the top one reacts to Escape / Tab.
const dialogStack = [];

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Accessible modal dialog for the admin panel: portal to <body> (so it sits
 * above the sidebar), focus moves in and is trapped, Escape and the backdrop
 * close it unless `busy`, and focus returns to the opener on close.
 * On small screens it docks to the bottom as a sheet.
 */
export const AdminDialog = ({
  open, onClose, title, description, icon: Icon, iconTone = 'primary', children, footer, size = 'md', busy = false, initialFocusRef, labelledBy,
}) => {
  const panelRef = useRef(null);
  const titleId = useId();
  const descId = useId();
  const onCloseRef = useRef(onClose);
  const busyRef = useRef(busy);
  useLayoutEffect(() => {
    onCloseRef.current = onClose;
    busyRef.current = busy;
  });

  useEffect(() => {
    if (!open) return undefined;
    const token = {};
    dialogStack.push(token);
    const opener = document.activeElement;
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';

    const focusTarget = initialFocusRef?.current || panelRef.current?.querySelector('[data-autofocus]') || panelRef.current?.querySelector(FOCUSABLE) || panelRef.current;
    focusTarget?.focus({ preventScroll: true });

    const onKey = (e) => {
      if (dialogStack[dialogStack.length - 1] !== token) return;
      if (e.key === 'Escape') {
        if (!busyRef.current) { e.stopPropagation(); onCloseRef.current?.(); }
        return;
      }
      if (e.key !== 'Tab' || !panelRef.current) return;
      const items = [...panelRef.current.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (items.length === 0) { e.preventDefault(); return; }
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      const at = dialogStack.indexOf(token);
      if (at !== -1) dialogStack.splice(at, 1);
      document.body.style.overflow = overflow;
      if (opener && typeof opener.focus === 'function' && document.contains(opener)) opener.focus({ preventScroll: true });
    };
  }, [open, initialFocusRef]);

  if (!open) return null;

  const widths = { sm: 'sm:max-w-md', md: 'sm:max-w-lg', lg: 'sm:max-w-2xl' };
  const iconTones = {
    primary: 'bg-[var(--adm-primary-soft)] text-[var(--adm-primary)]',
    danger: 'bg-[var(--adm-danger-soft)] text-[var(--adm-danger)]',
    warning: 'bg-[var(--adm-warning-soft)] text-[var(--adm-warning)]',
    success: 'bg-[var(--adm-success-soft)] text-[var(--adm-success)]',
    gold: 'bg-[var(--adm-gold-soft)] text-[var(--adm-gold)]',
  };

  return createPortal(
    <div className="adm adm-portal fixed inset-0 z-[1000] flex items-end sm:items-center justify-center sm:p-6">
      <div className="adm-overlay-in absolute inset-0 bg-[var(--adm-overlay)] backdrop-blur-[2px]" onClick={() => { if (!busy) onClose?.(); }} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy || titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={cx(
          'adm-dialog-in relative w-full flex flex-col max-h-[92dvh] bg-[var(--adm-surface)] text-[var(--adm-text)] border border-[var(--adm-border)] shadow-[var(--adm-shadow-lg)] rounded-t-[var(--adm-radius-lg)] sm:rounded-[var(--adm-radius-lg)] outline-none',
          widths[size],
        )}
      >
        <div className="flex items-start gap-3 px-5 sm:px-6 pt-5 pb-4 border-b border-[var(--adm-border)] shrink-0">
          {Icon && (
            <span className={cx('w-10 h-10 shrink-0 rounded-[var(--adm-radius)] flex items-center justify-center', iconTones[iconTone])}>
              <Icon size={20} aria-hidden="true" />
            </span>
          )}
          <div className="flex-1 min-w-0 pt-0.5">
            <h2 id={titleId} className="adm-heading text-base font-bold leading-snug">{title}</h2>
            {description && <p id={descId} className="text-xs text-[var(--adm-muted)] mt-1">{description}</p>}
          </div>
          <IconButton icon={X} label="Close dialog" size="sm" onClick={onClose} disabled={busy} className="-mr-1.5 -mt-1" />
        </div>
        <div className="px-5 sm:px-6 py-5 overflow-y-auto adm-scroll flex-1 min-h-0">{children}</div>
        {footer && (
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 px-5 sm:px-6 py-4 border-t border-[var(--adm-border)] bg-[var(--adm-surface-2)] rounded-b-[var(--adm-radius-lg)] shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
};

const CONFIRM_TONES = {
  danger: { icon: AlertTriangle, button: 'danger' },
  warning: { icon: ShieldAlert, button: 'primary' },
  success: { icon: CheckCircle2, button: 'primary' },
  primary: { icon: Info, button: 'primary' },
};

/** Renders the hook's pending confirmation (useAdminDashboard().confirmState). */
export const ConfirmDialog = ({ state, onResolve }) => {
  const confirmRef = useRef(null);
  const cancelRef = useRef(null);
  const tone = CONFIRM_TONES[state?.tone] || CONFIRM_TONES.primary;
  // Destructive confirmations start on Cancel so Enter does not delete by accident.
  const initialFocusRef = state?.tone === 'danger' ? cancelRef : confirmRef;
  return (
    <AdminDialog
      open={Boolean(state)}
      onClose={() => onResolve(false)}
      title={state?.title}
      icon={tone.icon}
      iconTone={state?.tone === 'primary' ? 'primary' : state?.tone}
      size="sm"
      initialFocusRef={initialFocusRef}
      footer={(
        <>
          <Button ref={cancelRef} onClick={() => onResolve(false)}>Cancel</Button>
          <Button ref={confirmRef} variant={tone.button} onClick={() => onResolve(true)}>{state?.confirmLabel || 'Confirm'}</Button>
        </>
      )}
    >
      <p className="text-sm text-[var(--adm-text-2)] leading-relaxed">{state?.message}</p>
    </AdminDialog>
  );
};

const TOAST_TONES = {
  success: { icon: CheckCircle2, cls: 'text-[var(--adm-success)]' },
  error: { icon: XCircle, cls: 'text-[var(--adm-danger)]' },
  info: { icon: Info, cls: 'text-[var(--adm-info)]' },
};

/** Stack of short-lived status messages (bottom-right; full width on phones). */
export const ToastRegion = ({ toasts, onDismiss }) => createPortal(
  <div className="adm adm-portal fixed z-[1100] bottom-4 inset-x-4 sm:left-auto sm:right-6 sm:bottom-6 sm:w-[380px] flex flex-col gap-2 pointer-events-none">
    <div role="status" aria-live="polite" className="sr-only">
      {toasts.filter((t) => t.tone !== 'error').map((t) => `${t.title}. ${t.message || ''}`).join(' ')}
    </div>
    <div role="alert" aria-live="assertive" className="sr-only">
      {toasts.filter((t) => t.tone === 'error').map((t) => `${t.title}. ${t.message || ''}`).join(' ')}
    </div>
    {toasts.map((t) => {
      const tone = TOAST_TONES[t.tone] || TOAST_TONES.info;
      const Icon = tone.icon;
      return (
        <div key={t.id} className="adm-toast-in pointer-events-auto flex items-start gap-3 p-3.5 pr-2 rounded-[var(--adm-radius)] bg-[var(--adm-surface)] border border-[var(--adm-border)] shadow-[var(--adm-shadow-lg)]">
          <Icon size={18} className={cx('shrink-0 mt-0.5', tone.cls)} aria-hidden="true" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-[var(--adm-text)]">{t.title}</p>
            {t.message && <p className="text-xs text-[var(--adm-muted)] mt-0.5 break-words">{t.message}</p>}
          </div>
          <IconButton icon={X} size="sm" label="Dismiss notification" onClick={() => onDismiss(t.id)} />
        </div>
      );
    })}
  </div>,
  document.body,
);
