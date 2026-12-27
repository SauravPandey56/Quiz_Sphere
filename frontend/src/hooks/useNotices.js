import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * In-app replacements for alert() and confirm(), plus a double-submit guard.
 * Render the result once per page with <Notices notices={notices} />.
 *
 *   notify('success' | 'error' | 'info', title, message?)
 *   await requestConfirm({ title, message, confirmLabel, tone }) → boolean
 *   runOnce(key, fn) runs fn unless the same key is already running
 */
export const useNotices = () => {
  const [toasts, setToasts] = useState([]);
  const [confirmState, setConfirmState] = useState(null);
  const [pending, setPending] = useState({});
  const pendingRef = useRef(new Set());
  const toastId = useRef(0);
  const mounted = useRef(true);

  // Set in the effect (not only at init) so React StrictMode's mount →
  // unmount → mount in development leaves it true.
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const dismissToast = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const notify = useCallback((tone, title, message) => {
    toastId.current += 1;
    const id = toastId.current;
    setToasts((list) => [...list.slice(-3), { id, tone, title, message }]);
    setTimeout(() => { if (mounted.current) dismissToast(id); }, tone === 'error' ? 7000 : 4500);
  }, [dismissToast]);

  /** Opens the confirmation dialog; resolves true when the user confirms. */
  const requestConfirm = useCallback((options) => new Promise((resolve) => {
    setConfirmState({ ...options, resolve });
  }), []);

  const resolveConfirm = useCallback((answer) => {
    setConfirmState((current) => {
      current?.resolve(answer);
      return null;
    });
  }, []);

  /** Runs an action at most once at a time per key (double-click safe). */
  const runOnce = useCallback(async (key, fn) => {
    if (pendingRef.current.has(key)) return undefined;
    pendingRef.current.add(key);
    setPending((p) => ({ ...p, [key]: true }));
    try {
      return await fn();
    } finally {
      pendingRef.current.delete(key);
      if (mounted.current) setPending((p) => { const next = { ...p }; delete next[key]; return next; });
    }
  }, []);

  const isPending = useCallback((key) => Boolean(pending[key]), [pending]);

  return { toasts, dismissToast, notify, confirmState, requestConfirm, resolveConfirm, runOnce, isPending };
};
