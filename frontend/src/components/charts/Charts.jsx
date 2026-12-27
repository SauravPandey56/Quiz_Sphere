import React, { useContext, useState } from 'react';
import {
  Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { ThemeContext } from '../../context/ThemeContext';
import { Section, Segmented, cx } from '../ui';

/*
 * Chart colours per theme. Recharts needs literal values, so these mirror the
 * tokens in index.css. Every chart is one series in ink; the highlighter goes
 * on the single mark that matters (the latest score, the fullest band).
 */
const CHART_THEME = {
  light: { ink: '#1A1C1B', quiet: '#838882', grid: '#DCDED8', axis: '#616561', page: '#F2F3F0', cursor: 'rgba(26, 28, 27, 0.05)' },
  dark: { ink: '#ECEEE9', quiet: '#757B76', grid: '#2E322F', axis: '#9DA29C', page: '#121413', cursor: 'rgba(236, 238, 233, 0.06)' },
};
const MARKER = '#FFD93B';

const useChartTheme = () => {
  const { theme } = useContext(ThemeContext) || {};
  return CHART_THEME[theme === 'dark' ? 'dark' : 'light'];
};

const axisProps = (c) => ({
  axisLine: false,
  tickLine: false,
  tick: { fill: c.axis, fontSize: 12 },
});

/** Tooltip card. `rows` → [{ label, value }]. */
const ChartTooltipCard = ({ title, rows }) => (
  <div className="min-w-[160px] rounded-control bg-surface px-3 py-2.5 text-caption shadow-overlay">
    {title && <p className="mb-1 font-medium text-ink">{title}</p>}
    {rows.map((r) => (
      <p key={r.label} className="flex items-center justify-between gap-6 text-muted">{r.label}<span className="font-medium text-ink">{r.value}</span></p>
    ))}
  </div>
);

/**
 * Section that holds a chart, with an optional Chart / Table switch so every
 * figure has a readable table view.
 */
export const ChartCard = ({ title, description, actions, table, children, className }) => {
  const [view, setView] = useState('chart');
  return (
    <Section
      title={title}
      description={description}
      className={className}
      actions={(
        <>
          {actions}
          {table && <Segmented label={`${title} view`} value={view} onChange={setView} options={[{ value: 'chart', label: 'Chart' }, { value: 'table', label: 'Table' }]} />}
        </>
      )}
    >
      <div className="pt-5">{view === 'table' && table ? table : children}</div>
    </Section>
  );
};

/** Plain table used as the accessible alternative to a chart. */
export const ChartTable = ({ columns, rows, caption }) => (
  <div className="max-h-80 overflow-auto scroll-thin">
    <table className="w-full text-sm">
      <caption className="sr-only">{caption}</caption>
      <thead className="sticky top-0 bg-canvas">
        <tr>
          {columns.map((col) => (
            <th key={col.key} scope="col" className={cx('border-b border-line px-2 pb-2 text-caption text-muted first:pl-0 last:pr-0', col.align === 'right' ? 'text-right' : 'text-left')}>{col.label}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={row.key ?? i} className="border-b border-line last:border-b-0">
            {columns.map((col) => (
              <td key={col.key} className={cx('px-2 py-2.5 first:pl-0 last:pr-0', col.align === 'right' && 'text-right')}>{col.render ? col.render(row) : row[col.key]}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const pct = (v) => (v === null || v === undefined ? '—' : `${v}%`);

/** Round axis ticks (0, 500, 1000 …) for a count axis, never fractional. */
const niceCountTicks = (max, target = 4) => {
  if (!(max > 0)) return [0, 1];
  const raw = max / target;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw));
  const top = Math.ceil(max / step) * step;
  return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
};

const dailyTooltip = (row) => ({
  title: row.date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }),
  rows: [{ label: 'Average score', value: pct(row.avgPct) }, { label: 'Attempts', value: row.attempts.toLocaleString() }],
});

/**
 * Scores over time (single series, 0–100% axis). Rows → { label, avgPct };
 * `tooltip(row)` → { title, rows } for the card. Null values leave a gap.
 */
export const ScoreTrendChart = ({ data, height = 260, tooltip = dailyTooltip, ariaLabel = 'Average score per day' }) => {
  const c = useChartTheme();
  const latest = data.findLastIndex((row) => row.avgPct != null);
  return (
    <div style={{ height }} className="w-full" role="img" aria-label={ariaLabel}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 28, right: 28, bottom: 0, left: -8 }}>
          <CartesianGrid vertical={false} stroke={c.grid} />
          <XAxis dataKey="label" {...axisProps(c)} interval="preserveStartEnd" minTickGap={24} padding={{ left: 8, right: 8 }} />
          <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v) => `${v}%`} width={48} {...axisProps(c)} />
          <Tooltip
            cursor={{ stroke: c.axis, strokeWidth: 1 }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const { title, rows } = tooltip(payload[0].payload);
              return <ChartTooltipCard title={title} rows={rows} />;
            }}
          />
          <Line
            type="linear"
            dataKey="avgPct"
            stroke={c.ink}
            strokeWidth={2}
            connectNulls={false}
            // Short series mark every point. Long ones only mark days with no
            // neighbour, which would otherwise be a 1px speck. The newest score
            // is highlighted and named.
            dot={(props) => {
              const { cx: x, cy: y, index, key } = props;
              const value = data[index]?.avgPct;
              if (value == null || x == null || y == null) return <g key={key} />;
              if (index === latest) {
                return (
                  <g key={key}>
                    <circle cx={x} cy={y} r={6.5} fill={MARKER} stroke={c.ink} strokeWidth={2} />
                    <text x={x} y={y - 16} textAnchor="middle" fontSize={14} fontWeight={500} fill={c.ink}>{Math.round(value)}%</text>
                  </g>
                );
              }
              const isolated = data[index - 1]?.avgPct == null && data[index + 1]?.avgPct == null;
              if (data.length > 14 && !isolated) return <g key={key} />;
              return <circle key={key} cx={x} cy={y} r={4} fill={c.ink} stroke={c.page} strokeWidth={2} />;
            }}
            activeDot={{ r: 5, strokeWidth: 2, stroke: c.page, fill: c.ink }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};

/** Vertical bars of a single magnitude (attempts per day, score bands). The highest is in full ink. */
export const CountBarChart = ({ data, dataKey = 'count', labelKey = 'label', tickKey, showAllTicks = false, valueLabel = 'Attempts', height = 240, tooltipTitle, ariaLabel }) => {
  const c = useChartTheme();
  const max = Math.max(0, ...data.map((d) => Number(d[dataKey]) || 0));
  const ticks = niceCountTicks(max);
  return (
    <div style={{ height }} className="w-full" role="img" aria-label={ariaLabel}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke={c.grid} />
          <XAxis dataKey={tickKey || labelKey} {...axisProps(c)} interval={showAllTicks ? 0 : 'preserveStartEnd'} minTickGap={showAllTicks ? 0 : 16} />
          <YAxis allowDecimals={false} domain={[0, ticks.at(-1)]} ticks={ticks} tickFormatter={(v) => v.toLocaleString()} width={44} {...axisProps(c)} />
          <Tooltip
            cursor={{ fill: c.cursor }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const row = payload[0].payload;
              return <ChartTooltipCard title={tooltipTitle ? tooltipTitle(row) : row[labelKey]} rows={[{ label: valueLabel, value: Number(row[dataKey]).toLocaleString() }]} />;
            }}
          />
          <Bar dataKey={dataKey} radius={[2, 2, 0, 0]} maxBarSize={32} isAnimationActive={false}>
            {data.map((row, i) => <Cell key={i} fill={max > 0 && Number(row[dataKey]) === max ? c.ink : c.quiet} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};
