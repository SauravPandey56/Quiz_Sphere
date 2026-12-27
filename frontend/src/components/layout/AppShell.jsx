import React, { useContext, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, Menu, Moon, Sun } from 'lucide-react';
import { AuthContext } from '../../context/AuthContext';
import { ThemeContext } from '../../context/ThemeContext';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { usePageTitle } from '../../hooks/usePageTitle';
import QuizSphereLogo, { LogoMark } from '../logo/QuizSphereLogo';
import { Avatar, CountBadge, Dialog, IconButton, Popover, cx } from '../ui';

export const ThemeToggle = ({ className }) => {
  const { theme, toggleTheme } = useContext(ThemeContext);
  const dark = theme === 'dark';
  return <IconButton icon={dark ? Sun : Moon} label={dark ? 'Switch to light theme' : 'Switch to dark theme'} onClick={toggleTheme} className={className} />;
};

const Unread = ({ item }) => item.badge > 0 && (
  <>
    <CountBadge count={item.badge} />
    <span className="sr-only">, {item.badge} {item.badgeLabel || 'new'}</span>
  </>
);

/** Rows for everything that has no place in the bar, then sign out. */
const MenuRows = ({ items, activeId, onSelect, onSignOut }) => (
  <ul className="py-1">
    {items.map((item) => (
      <li key={item.id}>
        <button type="button" onClick={() => onSelect(item.id)} aria-current={item.id === activeId ? 'page' : undefined} className="flex min-h-10 w-full items-center gap-3 px-4 text-left text-sm hover:bg-surface-3 focus-visible:-outline-offset-2 max-md:min-h-12 max-md:px-0">
          <span className={item.id === activeId ? 'highlight highlight-on mx-0!' : undefined}>{item.label}</span>
          <Unread item={item} />
        </button>
      </li>
    ))}
    <li className="mt-1 border-t border-line pt-1">
      <button type="button" onClick={onSignOut} className="flex min-h-10 w-full items-center px-4 text-left text-sm hover:bg-surface-3 focus-visible:-outline-offset-2 max-md:min-h-12 max-md:px-0">Sign out</button>
    </li>
  </ul>
);

/**
 * Frame for every signed-in workspace (candidate, examiner, admin).
 *
 *   md and up  one bar: sections by name, account menu on the right
 *   below md   bottom tab bar (`tabIds`, at most four) plus a sheet for the rest
 *
 * `items` → [{ id, label, shortLabel?, icon, badge?, badgeLabel?, menu? }].
 * `menu` items live in the account menu. Leave `title` out when the page
 * brings its own h1.
 */
const AppShell = ({ workspace, items, tabIds, activeId, onSelect, title, description, actions, barActions, children }) => {
  const { user, logout, adminPortalPath } = useContext(AuthContext);
  const navigate = useNavigate();
  const isPhone = !useMediaQuery('(min-width: 768px)');
  const [sheetOpen, setSheetOpen] = useState(false);
  const mainRef = useRef(null);
  const active = items.find((item) => item.id === activeId);

  usePageTitle(active?.label || title);

  const select = (id) => {
    setSheetOpen(false);
    onSelect(id);
    window.scrollTo({ top: 0 });
    // Hand focus to the new section so keyboard and screen reader users land there.
    requestAnimationFrame(() => mainRef.current?.focus({ preventScroll: true }));
  };

  // Admins return to the admin portal sign-in, everyone else to /login.
  const signOut = () => {
    const next = user?.isAdminSession && adminPortalPath ? adminPortalPath : '/login';
    logout();
    navigate(next);
  };

  const barItems = items.filter((item) => !item.menu);
  const menuItems = items.filter((item) => item.menu);
  const tabs = tabIds.map((id) => items.find((item) => item.id === id));
  const rest = items.filter((item) => !tabIds.includes(item.id));
  const more = { id: 'more', label: 'More', icon: Menu, badge: rest.reduce((sum, item) => sum + (item.badge || 0), 0) };
  const inMore = !tabIds.includes(activeId);

  return (
    <div className="flex min-h-dvh w-full flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[1200] focus:rounded-control focus:bg-primary focus:px-4 focus:py-2.5 focus:text-sm focus:font-medium focus:text-on-primary">
        Skip to content
      </a>

      <header className="sticky top-0 z-30 border-b border-line bg-canvas">
        <div className="mx-auto flex h-14 w-full max-w-[1360px] items-center gap-2 px-4 sm:px-6 md:h-16 lg:px-10">
          <LogoMark size={24} className="mr-1 shrink-0 md:max-lg:mr-3 lg:hidden" />
          <QuizSphereLogo className="mr-7 max-lg:hidden" />
          <span className="sr-only">{workspace}</span>
          <p className="min-w-0 flex-1 truncate text-section md:hidden" aria-hidden="true">{active?.label}</p>
          <nav aria-label={workspace} className="flex min-w-0 flex-1 items-center max-md:hidden">
            {barItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => select(item.id)}
                aria-current={item.id === activeId ? 'page' : undefined}
                className={cx('inline-flex min-h-11 items-center gap-1.5 px-2 text-sm lg:px-3', item.id === activeId ? 'font-medium' : 'text-ink-2 hover:text-ink')}
              >
                <span className={cx('highlight mx-0!', item.id === activeId && 'highlight-on')}>{item.label}</span>
                <Unread item={item} />
              </button>
            ))}
          </nav>
          <div className="-mr-2 flex shrink-0 items-center gap-1 md:mr-0">
            {barActions}
            <ThemeToggle />
            {!isPhone && (
              <Popover
                label="Account"
                className="w-64"
                renderTrigger={(trigger) => (
                  <button type="button" {...trigger} className="inline-flex min-h-11 items-center gap-2 rounded-control px-2 text-sm hover:bg-surface-3">
                    <Avatar name={user?.name} src={user?.profileImage} size={28} />
                    <span className="max-w-36 truncate max-xl:sr-only">{user?.name}</span>
                    <ChevronDown size={16} className="text-muted" aria-hidden="true" />
                  </button>
                )}
              >
                {(close) => (
                  <>
                    <div className="border-b border-line px-4 py-3">
                      <p className="truncate text-card">{user?.name}</p>
                      <p className="truncate text-caption text-muted">{user?.email}</p>
                    </div>
                    <MenuRows items={menuItems} activeId={activeId} onSelect={(id) => { close(); select(id); }} onSignOut={signOut} />
                  </>
                )}
              </Popover>
            )}
          </div>
        </div>
      </header>

      <main id="main" ref={mainRef} tabIndex={-1} className="mx-auto w-full max-w-[1360px] flex-1 px-4 pb-28 pt-6 sm:px-6 md:pb-20 md:pt-12 lg:px-10">
        <div key={activeId} className="animate-enter">
          {title && (
            <div className="mb-6 flex flex-wrap items-end justify-between gap-x-8 gap-y-4 md:mb-10">
              <div className="min-w-0">
                <h1 className="font-serif text-headline max-md:sr-only">{title}</h1>
                {description && <p className="max-w-2xl text-muted md:mt-2">{description}</p>}
              </div>
              {actions}
            </div>
          )}
          {children}
        </div>
      </main>

      <nav aria-label="Quick navigation" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
        <ul className="flex">
          {[...tabs, more].map((item) => {
            const isMore = item === more;
            const isActive = isMore ? inMore : item.id === activeId;
            const Icon = item.icon;
            return (
              <li key={item.id} className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => (isMore ? setSheetOpen(true) : select(item.id))}
                  aria-current={isActive && !isMore ? 'page' : undefined}
                  aria-haspopup={isMore ? 'dialog' : undefined}
                  className={cx('relative flex h-16 w-full flex-col items-center justify-center gap-1.5 text-xs focus-visible:-outline-offset-2', isActive ? 'font-medium text-ink' : 'text-muted')}
                >
                  <span className="relative">
                    <Icon size={20} aria-hidden="true" />
                    {item.badge > 0 && <CountBadge count={item.badge} className="absolute -right-3 -top-2" />}
                  </span>
                  <span className={cx('highlight mx-0! max-w-full truncate leading-none', isActive && 'highlight-on')}>{item.shortLabel || item.label}</span>
                  {item.badge > 0 && <span className="sr-only">, {item.badge} {item.badgeLabel || 'new'}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <Dialog open={sheetOpen && isPhone} onClose={() => setSheetOpen(false)} title={user?.name} description={user?.email} closeLabel="Close menu">
        <MenuRows items={rest} activeId={activeId} onSelect={select} onSignOut={signOut} />
      </Dialog>
    </div>
  );
};

export default AppShell;
