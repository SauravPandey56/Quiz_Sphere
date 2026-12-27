import React, { useEffect, useMemo, useState } from 'react';
import {
  Badge, Button, DataState, Dialog, EmptyState, Pagination, Panel, SearchInput, Segmented, SelectInput, cx,
} from '../../../components/ui';
import { formatDateTime, matchesQuery, paginate, relativeTime } from '../utils/adminMetrics';

const PAGE_SIZE = 20;

const MessageBody = ({ item, onMarkRead, onDelete, isPending, compact = false }) => (
  <div className={cx('flex flex-col', !compact && 'h-full')}>
    {!compact && <h2 className="font-serif text-title break-words">{item.subject || 'No subject'}</h2>}
    <div className={cx('flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-line pb-4 text-sm', !compact && 'mt-2')}>
      <p className="min-w-0 break-words"><span className="font-medium">{item.name}</span> <a href={`mailto:${item.email}`} className="link ml-1 inline-flex min-h-6 items-center break-all text-ink-2">{item.email}</a></p>
      <p className="flex gap-4 text-caption text-muted">{formatDateTime(item.createdAt)}<Badge tone={item.isRead ? 'neutral' : 'warning'}>{item.isRead ? 'Read' : 'Unread'}</Badge></p>
    </div>
    <div className="max-w-2xl whitespace-pre-wrap break-words pt-4 text-base leading-7">{item.message}</div>
    {!compact && (
      <div className="mt-8 flex flex-wrap gap-2">
        {!item.isRead && <Button variant="primary" loading={isPending(`feedback:read:${item._id}`)} onClick={() => onMarkRead(item)}>Mark as read</Button>}
        <Button variant="danger-soft" loading={isPending(`feedback:delete:${item._id}`)} onClick={() => onDelete(item)}>Delete</Button>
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
    <>
      <Panel className="@container overflow-hidden">
        <div className="px-5 py-3 sm:px-6 flex flex-col @3xl:flex-row @3xl:items-center gap-3 border-b border-line">
          <Segmented
            className="self-start"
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
            <label className="sr-only" htmlFor="fb-sort">Sort messages</label>
            <SelectInput id="fb-sort" value={sort} onChange={(e) => setSort(e.target.value)} className="@lg:w-40">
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
            ? <EmptyState title="Inbox is empty" description="Bug reports and requests sent from the platform's feedback form appear here." />
            : <EmptyState title={filter === 'unread' && !query ? 'No unread messages' : 'No messages match'} description={filter === 'unread' && !query ? 'Every message has been read.' : 'Try a different search or filter.'} />}
        >
          <div className={split ? 'grid grid-cols-[minmax(300px,400px)_1fr] min-h-[560px]' : undefined}>
            <div className={cx('flex flex-col min-w-0', split && 'border-r border-line')}>
              <ul className="flex-1" aria-label="Messages">
                {pageData.rows.map((f) => {
                  const active = shown?._id === f._id;
                  return (
                    <li key={f._id} className="border-b border-line last:border-b-0">
                      <button
                        type="button"
                        onClick={() => setSelectedId(f._id)}
                        aria-current={split && active ? 'true' : undefined}
                        className={cx(
                          'flex w-full px-5 py-3.5 text-left transition-colors focus-visible:-outline-offset-2 sm:px-6',
                          active && split ? 'bg-marker-soft' : 'hover:bg-surface-2',
                        )}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-2">
                            {!f.isRead && <span className="mr-0.5 size-2 shrink-0 self-center rounded-full bg-ink" aria-hidden="true" />}
                            <span className={cx('min-w-0 flex-1 truncate text-sm', f.isRead ? 'text-ink-2' : 'font-medium text-ink')}>{f.name}</span>
                            <span className="text-caption text-muted whitespace-nowrap" title={formatDateTime(f.createdAt)}>{relativeTime(f.createdAt)}</span>
                          </span>
                          <span className={cx('block text-caption truncate', f.isRead ? 'text-muted' : 'text-ink')}>{f.subject || 'No subject'}</span>
                          <span className="block text-caption text-muted truncate">{f.message}</span>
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
              <section className="min-w-0 p-8" aria-label="Selected message">
                {shown
                  ? <MessageBody item={shown} onMarkRead={markFeedbackRead} onDelete={handleDelete} isPending={isPending} />
                  : <EmptyState title="Select a message" />}
              </section>
            )}
          </div>
        </DataState>
      </Panel>

      {!split && selected && (
        <Dialog
          open
          onClose={() => setSelectedId(null)}
          title={selected.subject || 'No subject'}
          description={`From ${selected.name}`}
          footer={(
            <>
              <Button variant="danger-soft" className="sm:mr-auto" loading={isPending(`feedback:delete:${selected._id}`)} onClick={() => handleDelete(selected)}>Delete</Button>
              {!selected.isRead && <Button variant="primary" loading={isPending(`feedback:read:${selected._id}`)} onClick={() => markFeedbackRead(selected)}>Mark as read</Button>}
            </>
          )}
        >
          <MessageBody item={selected} compact onMarkRead={markFeedbackRead} onDelete={handleDelete} isPending={isPending} />
        </Dialog>
      )}
    </>
  );
};

export default FeedbackSection;
