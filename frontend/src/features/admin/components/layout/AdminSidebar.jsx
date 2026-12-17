import React, { useEffect, useRef } from 'react';
import { ChevronsLeft, ChevronsRight, LogOut, ShieldCheck, X } from 'lucide-react';
import { cx, initials } from '../ui/AdminUI';

/**
 * Admin navigation. Desktop (lg+): docked, collapsible to an icon rail.
 * Below lg: an off-canvas drawer opened from the header.
 * `groups` → [{ label, items: [{ id, label, icon, badge?, badgeLabel? }] }].
 */
const AdminSidebar = ({ groups, activeId, onSelect, collapsed, onToggleCollapsed, mobileOpen, onCloseMobile, user, onSignOut, isDesktop }) => {
  const drawerRef = useRef(null);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onCloseMobile(); };
    document.addEventListener('keydown', onKey);
    drawerRef.current?.querySelector('[aria-current="page"], button')?.focus({ preventScroll: true });
    return () => document.removeEventListener('keydown', onKey);
  }, [mobileOpen, onCloseMobile]);

  const rail = isDesktop && collapsed;

  const nav = (
    <nav aria-label="Admin sections" className="flex-1 overflow-y-auto adm-scroll px-3 py-4 space-y-6">
      {groups.map((group) => (
        <div key={group.label}>
          {rail
            ? <div className="mx-auto mb-2 h-px w-6 bg-[var(--adm-nav-border)]" aria-hidden="true" />
            : <p className="px-3 mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--adm-nav-text)]/70">{group.label}</p>}
          <ul className="space-y-1">
            {group.items.map((item) => {
              const active = item.id === activeId;
              const Icon = item.icon;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(item.id)}
                    aria-current={active ? 'page' : undefined}
                    title={rail ? item.label : undefined}
                    className={cx(
                      'group relative w-full flex items-center h-10 rounded-[var(--adm-radius-sm)] text-[13px] font-medium transition-colors duration-150',
                      rail ? 'justify-center px-0' : 'gap-3 px-3',
                      active
                        ? 'bg-[var(--adm-nav-active)] text-[var(--adm-nav-text-strong)]'
                        : 'text-[var(--adm-nav-text)] hover:bg-[var(--adm-nav-hover)] hover:text-[var(--adm-nav-text-strong)]',
                    )}
                  >
                    {active && <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-[#34af93]" aria-hidden="true" />}
                    <span className="relative shrink-0">
                      <Icon size={18} aria-hidden="true" className={active ? 'text-[#5fc2a9]' : ''} />
                      {rail && item.badge > 0 && <span className="absolute -top-1 -right-1.5 w-2 h-2 rounded-full bg-[var(--adm-gold-bright)] ring-2 ring-[var(--adm-nav-bg)]" aria-hidden="true" />}
                    </span>
                    {!rail && <span className="flex-1 text-left truncate">{item.label}</span>}
                    {!rail && item.badge > 0 && (
                      <span className="adm-num min-w-[22px] h-5 px-1.5 rounded-full bg-[var(--adm-gold-bright)] text-[#142d27] text-[10px] font-bold inline-flex items-center justify-center" aria-hidden="true">
                        {item.badge > 99 ? '99+' : item.badge}
                      </span>
                    )}
                    {item.badge > 0 && <span className="sr-only">, {item.badge} {item.badgeLabel || 'pending'}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  const brand = (
    <div className={cx('h-16 shrink-0 flex items-center border-b border-[var(--adm-nav-border)]', rail ? 'justify-center px-2' : 'px-5 gap-3')}>
      <img src="/logo/QuizSphereLogo.svg" alt="" className="w-8 h-8 shrink-0" />
      {!rail && (
        <div className="min-w-0">
          <p className="adm-heading text-[15px] font-bold leading-tight text-[var(--adm-nav-text-strong)]">
            Quiz<span className="text-[#5fc2a9]">Sphere</span>
          </p>
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--adm-gold-bright)] flex items-center gap-1">
            <ShieldCheck size={11} aria-hidden="true" /> Admin console
          </p>
        </div>
      )}
      {!isDesktop && (
        <button type="button" onClick={onCloseMobile} aria-label="Close navigation" className="ml-auto w-9 h-9 rounded-[var(--adm-radius-sm)] inline-flex items-center justify-center text-[var(--adm-nav-text)] hover:bg-[var(--adm-nav-hover)] hover:text-white lg:hidden">
          <X size={18} />
        </button>
      )}
    </div>
  );

  const footer = (
    <div className="shrink-0 border-t border-[var(--adm-nav-border)] p-3 space-y-1">
      <div className={cx('flex items-center rounded-[var(--adm-radius-sm)] p-2', rail ? 'justify-center' : 'gap-3')}>
        <span className="w-8 h-8 shrink-0 rounded-full bg-[rgba(229,198,160,0.16)] text-[var(--adm-gold-bright)] text-[11px] font-bold inline-flex items-center justify-center" aria-hidden="true" title={rail ? user?.name : undefined}>
          {initials(user?.name)}
        </span>
        {!rail && (
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-[var(--adm-nav-text-strong)] truncate">{user?.name}</p>
            <p className="text-[11px] text-[var(--adm-nav-text)] truncate">{user?.email}</p>
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={onSignOut}
        title={rail ? 'Sign out' : undefined}
        className={cx('w-full flex items-center h-9 rounded-[var(--adm-radius-sm)] text-[13px] font-medium text-[var(--adm-nav-text)] hover:bg-[rgba(229,198,160,0.12)] hover:text-[#e5c6a0] transition-colors', rail ? 'justify-center' : 'gap-3 px-3')}
      >
        <LogOut size={17} aria-hidden="true" />
        {rail ? <span className="sr-only">Sign out</span> : 'Sign out'}
      </button>
      <button
        type="button"
        onClick={onToggleCollapsed}
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        aria-expanded={!collapsed}
        className={cx('hidden lg:flex w-full items-center h-9 rounded-[var(--adm-radius-sm)] text-[13px] font-medium text-[var(--adm-nav-text)] hover:bg-[var(--adm-nav-hover)] hover:text-[var(--adm-nav-text-strong)] transition-colors', rail ? 'justify-center' : 'gap-3 px-3')}
      >
        {collapsed ? <ChevronsRight size={17} aria-hidden="true" /> : <><ChevronsLeft size={17} aria-hidden="true" /> Collapse</>}
      </button>
    </div>
  );

  return (
    <>
      {/* Mobile / tablet backdrop */}
      <div
        className={cx('fixed inset-0 z-40 bg-[var(--adm-overlay)] lg:hidden transition-opacity duration-200', mobileOpen ? 'opacity-100' : 'opacity-0 pointer-events-none')}
        onClick={onCloseMobile}
        aria-hidden="true"
      />
      <aside
        ref={drawerRef}
        aria-label="Admin navigation"
        inert={!isDesktop && !mobileOpen}
        className={cx(
          'adm-nav fixed lg:sticky top-0 left-0 z-50 h-[100dvh] flex flex-col shrink-0 bg-[var(--adm-nav-bg)] bg-[linear-gradient(180deg,var(--adm-nav-bg-2)_0%,var(--adm-nav-bg)_45%)] border-r border-[var(--adm-nav-border)]',
          'transition-[transform,width] duration-200 ease-[cubic-bezier(0.2,0.8,0.2,1)]',
          'w-[280px]', mobileOpen ? 'translate-x-0 shadow-[var(--adm-shadow-lg)]' : '-translate-x-full lg:translate-x-0',
          collapsed ? 'lg:w-[76px]' : 'lg:w-[264px]',
        )}
      >
        {brand}
        {nav}
        {footer}
      </aside>
    </>
  );
};

export default AdminSidebar;
