import React, { useEffect, useId, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Check, CircleAlert, Info, X } from 'lucide-react';
import { Button, IconButton, cx } from './Kit';

// Open dialogs, newest last: only the top one reacts to Escape / Tab.
const dialogStack = [];

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const WIDTHS = { sm: 'sm:max-w-md', md: 'sm:max-w-lg', lg: 'sm:max-w-2xl', xl: 'sm:max-w-4xl' };

/**
 * Accessible modal dialog: portal to <body>, focus moves in and is trapped,
 * Escape and the backdrop close it unless `busy`, and focus returns to the
 * opener on close. On small screens it docks to the bottom as a sheet.
 */
export const Dialog = ({
  open, onClose, title, description, children, footer, size = 'md', busy = false, initialFocusRef, closeLabel = 'Close',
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

  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-end sm:items-center justify-center sm:p-6">
      <div className="animate-fade absolute inset-0 bg-overlay" onClick={() => { if (!busy) onClose?.(); }} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={cx(
          'animate-sheet sm:animate-dialog relative w-full flex flex-col max-h-[92dvh] bg-surface text-ink shadow-overlay rounded-t-dialog sm:rounded-dialog',
          WIDTHS[size],
        )}
      >
        <div className="flex items-start gap-4 px-5 sm:px-6 pt-5 pb-4 shrink-0">
          <div className="flex-1 min-w-0">
            <h2 id={titleId} className="font-serif text-title break-words">{title}</h2>
            {description && <p id={descId} className="text-sm text-muted mt-1">{description}</p>}
          </div>
          <IconButton icon={X} label={closeLabel} size="sm" onClick={onClose} disabled={busy} className="-mr-2 -mt-1" />
        </div>
        <div className="px-5 sm:px-6 pb-5 overflow-y-auto scroll-thin flex-1 min-h-0">{children}</div>
        {footer && (
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 px-5 sm:px-6 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5 border-t border-line shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
};

const ConfirmDialog = ({ state, onResolve }) => {
  const confirmRef = useRef(null);
  const cancelRef = useRef(null);
  // Destructive confirmations start on Cancel so Enter does not delete by accident.
  const initialFocusRef = state?.tone === 'danger' ? cancelRef : confirmRef;
  return (
    <Dialog
      open={Boolean(state)}
      onClose={() => onResolve(false)}
      title={state?.title}
      size="sm"
      initialFocusRef={initialFocusRef}
      footer={(
        <>
          <Button ref={cancelRef} onClick={() => onResolve(false)}>{state?.cancelLabel || 'Cancel'}</Button>
          <Button ref={confirmRef} variant={state?.tone === 'danger' ? 'danger' : 'primary'} onClick={() => onResolve(true)}>{state?.confirmLabel || 'Confirm'}</Button>
        </>
      )}
    >
      <p className="text-sm text-ink-2 leading-relaxed">{state?.message}</p>
    </Dialog>
  );
};

const TOAST_TONES = {
  success: { icon: Check, cls: 'text-success' },
  error: { icon: CircleAlert, cls: 'text-danger' },
  info: { icon: Info, cls: 'text-ink' },
};

const announce = (list) => list.map((t) => `${t.title}. ${t.message || ''}`).join(' ');

/**
 * Renders the confirmation dialog and toast stack of one useNotices() result.
 * Toasts sit bottom-right, or above the tab bar on phones.
 */
export const Notices = ({ notices: { toasts, dismissToast, confirmState, resolveConfirm } }) => (
  <>
    <ConfirmDialog state={confirmState} onResolve={resolveConfirm} />
    {createPortal(
      <div className="fixed z-[1100] inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] md:left-auto md:right-6 md:bottom-6 md:w-[380px] flex flex-col gap-2 pointer-events-none">
        <div role="status" aria-live="polite" className="sr-only">{announce(toasts.filter((t) => t.tone !== 'error'))}</div>
        <div role="alert" aria-live="assertive" className="sr-only">{announce(toasts.filter((t) => t.tone === 'error'))}</div>
        {toasts.map((t) => {
          const tone = TOAST_TONES[t.tone] || TOAST_TONES.info;
          const Icon = tone.icon;
          return (
            <div key={t.id} className="animate-enter pointer-events-auto flex items-start gap-3 py-3 pl-4 pr-2 rounded-dialog bg-surface shadow-overlay">
              <Icon size={18} className={cx('shrink-0 mt-0.5', tone.cls)} aria-hidden="true" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-ink">{t.title}</p>
                {t.message && <p className="text-caption text-muted mt-0.5 break-words">{t.message}</p>}
              </div>
              <IconButton icon={X} size="sm" label="Dismiss notification" onClick={() => dismissToast(t.id)} />
            </div>
          );
        })}
      </div>,
      document.body,
    )}
  </>
);
