import React, { useEffect, useMemo, useState } from 'react';
import { CheckCheck, Inbox, Mail, MailOpen, MessageSquare, Trash2 } from 'lucide-react';
import {
  Avatar, Badge, Button, DataState, EmptyState, Pagination, Panel, SearchInput, Segmented, SelectInput, cx,
} from '../components/ui/AdminUI';
import { AdminDialog } from '../components/ui/AdminDialog';
import { formatDateTime, matchesQuery, paginate, relativeTime } from '../utils/adminMetrics';

const PAGE_SIZE = 20;

const MessageBody = ({ item, onMarkRead, onDelete, isPending, compact = false }) => (
  <div className={cx('flex flex-col', !compact && 'h-full')}>
    <div className="flex items-start gap-3">
      <Avatar name={item.name} size={44} tone="neutral" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-[var(--adm-text)] break-words">{item.name}</p>
        <a href={`mailto:${item.email}`} className="text-xs text-[var(--adm-primary)] hover:underline break-all inline-flex items-center gap-1"><Mail size={12} aria-hidden="true" />{item.email}</a>
        <p className="text-[11px] text-[var(--adm-muted)] mt-0.5">{formatDateTime(item.createdAt)}</p>
      </div>
      {item.isRead ? <Badge tone="neutral" icon={MailOpen}>Read</Badge> : <Badge tone="gold" dot>Unread</Badge>}
    </div>
    {!compact && <h3 className="adm-heading text-lg font-bold text-[var(--adm-text)] mt-5 break-words">{item.subject || 'No subject'}</h3>}
    <div className="mt-3 text-sm leading-relaxed text-[var(--adm-text-2)] whitespace-pre-wrap break-words rounded-[var(--adm-radius)] bg-[var(--adm-surface-2)] border border-[var(--adm-border)] p-4">
      {item.message}
    </div>
    {!compact && (
      <div className="flex flex-wrap gap-2 mt-5">
        {!item.isRead && <Button variant="primary" icon={CheckCheck} loading={isPending(`feedback:read:${item._id}`)} onClick={() => onMarkRead(item)}>Mark as read</Button>}
        <Button variant="ghost" icon={Trash2} className="text-[var(--adm-danger)] hover:text-[var(--adm-danger)] hover:bg-[var(--adm-danger-soft)]" loading={isPending(`feedback:delete:${item._id}`)} onClick={() => onDelete(item)}>Delete</Button>
      </div>
    )}
  </div>
);

const FeedbackSection = ({ feedbacks, status, retry, isPending, markFeedbackRead, deleteFeedback, split }) => {
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(null);

  const counts = useMemo(() => {
    const unread = feedbacks.filter((f) => !f.isRead).length;
    return { all: feedbacks.length, unread, read: feedbacks.length - unread };
  }, [feedbacks]);

  const filtered = useMemo(() => {
    const rows = feedbacks.filter((f) => (filter === 'all' || (filter === 'unread' ? !f.isRead : f.isRead))
      && matchesQuery(query, f.name, f.email, f.subject, f.message));
    const t = (f) => new Date(f.createdAt || 0).getTime();
    return rows.sort((a, b) => (sort === 'newest' ? t(b) - t(a) : t(a) - t(b)));
  }, [feedbacks, filter, query, sort]);

  useEffect(() => { setPage(1); }, [filter, query, sort]);
  const pageData = paginate(filtered, page, PAGE_SIZE);

  // Desktop keeps a message open beside the list; default to the first one.
  const selected = feedbacks.find((f) => f._id === selectedId) || null;
  const shown = split ? (selected || pageData.rows[0] || null) : selected;

  const handleDelete = async (item) => {
    const deleted = await deleteFeedback(item);
    if (deleted && item._id === selectedId) setSelectedId(null);
  };

  return (
    <div className="adm-enter">
      <Panel className="overflow-hidden">
        <div className="@container p-4 sm:p-5 flex flex-col @3xl:flex-row @3xl:items-center gap-3 border-b border-[var(--adm-border)]">
          <Segmented
            label="Read status"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'All', count: counts.all },
              { value: 'unread', label: 'Unread', count: counts.unread },
              { value: 'read', label: 'Read', count: counts.read },
            ]}
          />
          <div className="flex flex-col @lg:flex-row gap-2 @3xl:ml-auto w-full @3xl:w-auto">
            <SearchInput value={query} onChange={setQuery} placeholder="Search name, email or text" label="Search messages" className="flex-1 @3xl:min-w-[260px]" />
            <label className="sr-only" htmlFor="adm-fb-sort">Sort messages</label>
            <SelectInput id="adm-fb-sort" value={sort} onChange={(e) => setSort(e.target.value)} className="@lg:w-40">
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </SelectInput>
          </div>
        </div>

        <DataState
          status={status.feedbacks}
          onRetry={() => retry('feedbacks')}
          isEmpty={filtered.length === 0}
          empty={feedbacks.length === 0
            ? <EmptyState icon={Inbox} title="Inbox is empty" description="Bug reports and requests sent from the platform's feedback form appear here." />
            : <EmptyState icon={Inbox} title={filter === 'unread' && !query ? 'No unread messages' : 'No messages match'} description={filter === 'unread' && !query ? 'You’re all caught up.' : 'Try a different search or filter.'} />}
        >
          <div className={split ? 'grid grid-cols-[minmax(300px,400px)_1fr] min-h-[560px]' : undefined}>
            <div className={cx('flex flex-col min-w-0', split && 'border-r border-[var(--adm-border)]')}>
              <ul className="flex-1" aria-label="Messages">
                {pageData.rows.map((f) => {
                  const active = shown?._id === f._id;
                  return (
                    <li key={f._id} className="border-b border-[var(--adm-border)] last:border-b-0">
                      <button
                        type="button"
                        onClick={() => setSelectedId(f._id)}
                        aria-current={split && active ? 'true' : undefined}
                        className={cx(
                          'relative w-full text-left flex gap-3 px-4 sm:px-5 py-3.5 transition-colors',
                          active && split ? 'bg-[var(--adm-primary-soft)]' : 'hover:bg-[var(--adm-surface-2)]',
                        )}
                      >
                        {active && split && <span className="absolute left-0 top-0 bottom-0 w-[3px] bg-[var(--adm-primary)]" aria-hidden="true" />}
                        <span className="relative">
                          <Avatar name={f.name} size={36} tone={f.isRead ? 'neutral' : 'primary'} />
                          {!f.isRead && <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[var(--adm-gold-bright)] ring-2 ring-[var(--adm-surface)]" aria-hidden="true" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-2">
                            <span className={cx('text-[13px] truncate', f.isRead ? 'text-[var(--adm-text-2)]' : 'font-bold text-[var(--adm-text)]')}>{f.name}</span>
                            <span className="text-[11px] text-[var(--adm-faint)] whitespace-nowrap" title={formatDateTime(f.createdAt)}>{relativeTime(f.createdAt)}</span>
                          </span>
                          <span className={cx('block text-xs truncate', f.isRead ? 'text-[var(--adm-muted)]' : 'font-semibold text-[var(--adm-text)]')}>{f.subject || 'No subject'}</span>
                          <span className="block text-xs text-[var(--adm-muted)] truncate">{f.message}</span>
                          <span className="sr-only">{f.isRead ? 'Read' : 'Unread'}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <Pagination page={pageData.page} pageCount={pageData.pageCount} total={pageData.total} pageSize={PAGE_SIZE} onPage={setPage} itemLabel="messages" />
            </div>

            {split && (
              <section className="p-6 min-w-0" aria-label="Selected message">
                {shown
                  ? <MessageBody item={shown} onMarkRead={markFeedbackRead} onDelete={handleDelete} isPending={isPending} />
                  : <EmptyState icon={MessageSquare} title="Select a message" />}
              </section>
            )}
          </div>
        </DataState>
      </Panel>

      {!split && selected && (
        <AdminDialog
          open
          onClose={() => setSelectedId(null)}
          title={selected.subject || 'No subject'}
          description={`From ${selected.name}`}
          footer={(
            <>
              <Button variant="ghost" icon={Trash2} className="sm:mr-auto text-[var(--adm-danger)] hover:text-[var(--adm-danger)] hover:bg-[var(--adm-danger-soft)]" loading={isPending(`feedback:delete:${selected._id}`)} onClick={() => handleDelete(selected)}>Delete</Button>
              {!selected.isRead && <Button variant="primary" icon={CheckCheck} loading={isPending(`feedback:read:${selected._id}`)} onClick={() => markFeedbackRead(selected)}>Mark as read</Button>}
            </>
          )}
        >
          <MessageBody item={selected} compact onMarkRead={markFeedbackRead} onDelete={handleDelete} isPending={isPending} />
        </AdminDialog>
      )}
    </div>
  );
};

export default FeedbackSection;
