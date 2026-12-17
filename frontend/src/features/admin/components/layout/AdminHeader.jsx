import React, { useEffect, useId, useRef, useState } from 'react';
import { Bell, ChevronDown, ChevronRight, ClipboardCheck, FilePen, LogOut, Menu, MessageSquare, Moon, Radio, RefreshCw, Sun } from 'lucide-react';
import { Badge, IconButton, cx, initials } from '../ui/AdminUI';
import { relativeTime } from '../../utils/adminMetrics';

/**
 * Header popover. Closes on outside click, on Escape (focus returns to the
 * trigger) and when an item calls `close`. Refs stay inside this component.
 */
const HeaderMenu = ({ label, panelClassName, renderTrigger, children }) => {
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
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <div className="relative" ref={wrapRef}>
      {renderTrigger({
        ref: triggerRef,
        onClick: () => setOpen((o) => !o),
        'aria-haspopup': 'menu',
        'aria-expanded': open,
        'aria-controls': open ? panelId : undefined,
      })}
      {open && (
        <div id={panelId} role="menu" aria-label={label} className={cx('adm-menu-in absolute right-0 top-full mt-2 z-40 rounded-[var(--adm-radius-lg)] border border-[var(--adm-border)] bg-[var(--adm-surface)] shadow-[var(--adm-shadow-lg)] overflow-hidden', panelClassName)}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
};

const NOTIFICATION_TONES = {
  gold: 'bg-[var(--adm-gold-soft)] text-[var(--adm-gold)]',
  primary: 'bg-[var(--adm-primary-soft)] text-[var(--adm-primary)]',
  success: 'bg-[var(--adm-success-soft)] text-[var(--adm-success)]',
  info: 'bg-[var(--adm-info-soft)] text-[var(--adm-info)]',
};

const NotificationRow = ({ icon, tone, title, detail, meta, onClick }) => {
  const Icon = icon;
  return (
    <button type="button" role="menuitem" onClick={onClick} className="w-full flex items-start gap-3 px-4 py-3 text-left hover:bg-[var(--adm-surface-2)] focus-visible:bg-[var(--adm-surface-2)] transition-colors">
      <span className={cx('w-8 h-8 shrink-0 rounded-full flex items-center justify-center', NOTIFICATION_TONES[tone])}><Icon size={15} aria-hidden="true" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-semibold text-[var(--adm-text)]">{title}</span>
        {detail && <span className="block text-xs text-[var(--adm-muted)] truncate">{detail}</span>}
      </span>
      {meta && <span className="text-[11px] text-[var(--adm-faint)] whitespace-nowrap pt-0.5">{meta}</span>}
    </button>
  );
};

const plural = (n, one, many) => (n === 1 ? one : many);

/**
 * Sticky top bar: section title and breadcrumb, refresh, theme switch,
 * notifications (built only from loaded admin data) and the account menu.
 */
const AdminHeader = ({
  title, groupLabel, onOpenNav, navLabel = 'Open navigation', navExpanded, theme, onToggleTheme, onRefresh, refreshing, lastUpdated,
  attention, user, onNavigate, onSignOut,
}) => {
  const { reviewCount, permissionCount, liveCount, unreadCount, latestUnread } = attention;
  const total = reviewCount + permissionCount + unreadCount;
  const moreUnread = unreadCount - latestUnread.length;

  return (
    <header className="adm-themed sticky top-0 z-30 h-16 shrink-0 flex items-center gap-2 sm:gap-3 px-4 sm:px-6 bg-[color-mix(in_srgb,var(--adm-surface)_88%,transparent)] backdrop-blur-md border-b border-[var(--adm-border)]">
      <IconButton icon={Menu} label={navLabel} aria-expanded={navExpanded} onClick={onOpenNav} className="-ml-1.5" />

      <div className="min-w-0 flex-1">
        <nav aria-label="Breadcrumb" className="hidden sm:block">
          <ol className="flex items-center gap-1 text-[11px] text-[var(--adm-muted)]">
            <li>Admin</li>
            <li aria-hidden="true"><ChevronRight size={12} /></li>
            <li>{groupLabel}</li>
          </ol>
        </nav>
        <p className="adm-heading text-[15px] sm:text-base font-bold text-[var(--adm-text)] truncate leading-tight">{title}</p>
      </div>

      <div className="flex items-center gap-1 sm:gap-1.5">
        <IconButton
          icon={RefreshCw}
          label={lastUpdated ? `Refresh data (updated ${relativeTime(lastUpdated)})` : 'Refresh data'}
          onClick={onRefresh}
          disabled={refreshing}
          className={cx('hidden sm:inline-flex', refreshing && '[&_svg]:animate-spin')}
        />
        <IconButton icon={theme === 'dark' ? Sun : Moon} label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} onClick={onToggleTheme} />

        <HeaderMenu
          label="Notifications"
          panelClassName="w-[min(360px,calc(100vw-2rem))] -right-12 sm:right-0"
          renderTrigger={(props) => (
            <button
              {...props}
              type="button"
              aria-label={total > 0 ? `Notifications, ${total} need attention` : 'Notifications'}
              className="relative w-9 h-9 inline-flex items-center justify-center rounded-[var(--adm-radius-sm)] text-[var(--adm-muted)] hover:text-[var(--adm-text)] hover:bg-[var(--adm-surface-3)] transition-colors"
            >
              <Bell size={18} aria-hidden="true" />
              {total > 0 && (
                <span className="adm-num absolute top-1 right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[var(--adm-gold-bright)] text-[#142d27] text-[9px] font-bold inline-flex items-center justify-center ring-2 ring-[var(--adm-surface)]" aria-hidden="true">
                  {total > 99 ? '99+' : total}
                </span>
              )}
            </button>
          )}
        >
          {(close) => {
            const go = (tab, preset) => { close(); onNavigate(tab, preset); };
            return (
              <>
                <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--adm-border)]">
                  <p className="text-sm font-bold text-[var(--adm-text)]">Needs attention</p>
                  {total > 0 && <Badge tone="gold">{total} open</Badge>}
                </div>
                <div className="max-h-[60vh] overflow-y-auto adm-scroll divide-y divide-[var(--adm-border)]">
                  {reviewCount > 0 && (
                    <NotificationRow icon={ClipboardCheck} tone="primary" title={`${reviewCount} ${plural(reviewCount, 'quiz', 'quizzes')} awaiting approval`} detail="Submitted by examiners for review" onClick={() => go('quizzes', { status: 'REVIEW' })} />
                  )}
                  {permissionCount > 0 && (
                    <NotificationRow icon={FilePen} tone="gold" title={`${permissionCount} edit ${plural(permissionCount, 'request', 'requests')}`} detail="Examiners asking to change approved quizzes" onClick={() => go('quizzes', { requests: true })} />
                  )}
                  {latestUnread.map((f) => (
                    <NotificationRow key={f._id} icon={MessageSquare} tone="info" title={f.subject || 'New message'} detail={`From ${f.name}`} meta={relativeTime(f.createdAt)} onClick={() => go('feedback')} />
                  ))}
                  {moreUnread > 0 && (
                    <NotificationRow icon={MessageSquare} tone="info" title={`${moreUnread} more unread ${plural(moreUnread, 'message', 'messages')}`} onClick={() => go('feedback')} />
                  )}
                  {liveCount > 0 && (
                    <NotificationRow icon={Radio} tone="success" title={`${liveCount} ${plural(liveCount, 'exam is', 'exams are')} live or starting soon`} detail="Exam controls are on the Quizzes page" onClick={() => go('quizzes', { state: 'ACTIVE' })} />
                  )}
                  {total === 0 && liveCount === 0 && (
                    <p className="px-4 py-8 text-center text-xs text-[var(--adm-muted)]">You're all caught up.</p>
                  )}
                </div>
              </>
            );
          }}
        </HeaderMenu>

        <HeaderMenu
          label="Account"
          panelClassName="w-[260px]"
          renderTrigger={(props) => (
            <button
              {...props}
              type="button"
              aria-label="Account menu"
              className="flex items-center gap-2 h-10 pl-1 pr-1 sm:pr-2 rounded-full sm:rounded-[var(--adm-radius)] hover:bg-[var(--adm-surface-3)] transition-colors"
            >
              <span className="w-8 h-8 rounded-full bg-[var(--adm-gold-soft)] text-[var(--adm-gold)] text-[11px] font-bold inline-flex items-center justify-center ring-1 ring-[var(--adm-gold-bright)]/40" aria-hidden="true">
                {initials(user?.name)}
              </span>
              <span className="hidden md:flex flex-col items-start leading-tight">
                <span className="text-[13px] font-semibold text-[var(--adm-text)] max-w-[160px] truncate">{user?.name}</span>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--adm-gold)]">Administrator</span>
              </span>
              <ChevronDown size={14} className="hidden md:block text-[var(--adm-muted)]" aria-hidden="true" />
            </button>
          )}
        >
          {(close) => (
            <>
              <div className="px-4 py-3.5 border-b border-[var(--adm-border)]">
                <p className="text-sm font-semibold text-[var(--adm-text)] truncate">{user?.name}</p>
                <p className="text-xs text-[var(--adm-muted)] truncate">{user?.email}</p>
                <Badge tone="gold" className="mt-2">Administrator</Badge>
              </div>
              <div className="p-1.5">
                <button type="button" role="menuitem" onClick={() => { close(); onToggleTheme(); }} className="w-full flex items-center gap-2.5 h-9 px-2.5 rounded-[var(--adm-radius-sm)] text-[13px] text-[var(--adm-text-2)] hover:bg-[var(--adm-surface-3)] hover:text-[var(--adm-text)]">
                  {theme === 'dark' ? <Sun size={15} aria-hidden="true" /> : <Moon size={15} aria-hidden="true" />}
                  {theme === 'dark' ? 'Light theme' : 'Dark theme'}
                </button>
                <button type="button" role="menuitem" onClick={() => { close(); onSignOut(); }} className="w-full flex items-center gap-2.5 h-9 px-2.5 rounded-[var(--adm-radius-sm)] text-[13px] text-[var(--adm-danger)] hover:bg-[var(--adm-danger-soft)]">
                  <LogOut size={15} aria-hidden="true" /> Sign out
                </button>
              </div>
            </>
          )}
        </HeaderMenu>
      </div>
    </header>
  );
};

export default AdminHeader;
