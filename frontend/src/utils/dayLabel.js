const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

export const clockTime = (value) => new Date(value).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/** Today, Yesterday, Tomorrow or a short date; the year only when it is another one. */
export const dayLabel = (value, now = new Date()) => {
  const date = new Date(value);
  const days = Math.round((startOfDay(date) - startOfDay(now)) / 86400000);
  if (days === 0) return 'Today';
  if (days === -1) return 'Yesterday';
  if (days === 1) return 'Tomorrow';
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(date.getFullYear() !== now.getFullYear() && { year: 'numeric' }) });
};

/** The time alone when it is today, otherwise the day with it. */
export const shortWhen = (value, now = new Date()) => {
  const day = dayLabel(value, now);
  return day === 'Today' ? clockTime(value) : `${day}, ${clockTime(value)}`;
};
