import React from 'react';
import { formatDateTime, relativeTime } from '../../admin/utils/adminMetrics';
import { DataState, EmptyState, cx } from '../../../components/ui';

const NotificationsTab = ({ notifications, status, retry }) => (
  <DataState
    status={status.notifications}
    onRetry={() => retry('notifications')}
    isEmpty={notifications.length === 0}
    empty={<EmptyState title="No notifications" description="Quiz openings, results and announcements will be listed here." />}
  >
    <ul className="max-w-4xl divide-y divide-line border-y border-line">
      {notifications.map((n) => {
        const isNew = n.isNew || !n.isRead;
        return (
          <li key={n._id} className="grid gap-x-8 gap-y-1 py-5 sm:grid-cols-[136px_minmax(0,1fr)]">
            <time dateTime={n.createdAt} title={n.createdAt && formatDateTime(n.createdAt)} className="text-caption leading-6 text-muted">{n.createdAt && relativeTime(n.createdAt)}</time>
            <div className="min-w-0">
              <h2 className="text-card"><span className={cx('break-words', isNew && 'highlight highlight-on ml-0!')}>{n.title}</span>{isNew && <span className="sr-only">, new</span>}</h2>
              <p className="mt-1 break-words text-sm text-ink-2">{n.desc}</p>
            </div>
          </li>
        );
      })}
    </ul>
  </DataState>
);

export default NotificationsTab;
