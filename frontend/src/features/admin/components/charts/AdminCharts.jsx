import React, { useContext, useState } from 'react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { BarChart3, Table2 } from 'lucide-react';
import { ThemeContext } from '../../../../context/ThemeContext';
import { Panel, PanelHeader, Segmented, cx } from '../ui/AdminUI';
import { formatShare } from '../../utils/adminMetrics';

/*
 * Chart colours, chosen per theme from the three brand colours only (Jade,
 * Champagne, Forest; Forest is lightened to sage on dark so it stays visible).
 * Validator: adjacent CVD ΔE ≥ 8.2 light / 14.7 dark, normal-vision ΔE ≥ 17,
 * all ≥ 3:1 against the surface. Forest and Champagne are low-chroma by
 * design, so categorical charts always carry names and values in the legend
 * and offer a table view. Anything past three categories folds into a grey 'Other'.
 */
const CHART_THEME = {
  light: {
    series: ['#16a085', '#a97847', '#142d27'],
    other: '#9aa39f',
    primary: '#0f7a65',
    grid: '#e9ecea',
    axis: '#5f6964',
    surface: '#ffffff',
    cursor: 'rgba(22, 160, 133, 0.07)',
  },
  dark: {
    series: ['#16a085', '#e5c6a0', '#7e9f95'],
    other: '#4a5a54',
    primary: '#16a085',
    grid: '#1d3530',
    axis: '#9aa39f',
    surface: '#11211d',
    cursor: 'rgba(22, 160, 133, 0.1)',
  },
};

export const useChartTheme = () => {
  const { theme } = useContext(ThemeContext) || {};
  return CHART_THEME[theme === 'dark' ? 'dark' : 'light'];
};

const axisProps = (c) => ({
  axisLine: false,
  tickLine: false,
  tick: { fill: c.axis, fontSize: 11 },
});

/** Tooltip card in the admin tokens. `rows` → [{ label, value, color? }]. */
export const ChartTooltipCard = ({ title, rows }) => (
  <div className="rounded-[var(--adm-radius)] border border-[var(--adm-border)] bg-[var(--adm-surface)] shadow-[var(--adm-shadow)] px-3 py-2.5 min-w-[150px]">
    {title && <p className="text-[11px] font-semibold text-[var(--adm-muted)] mb-1.5">{title}</p>}
    <div className="space-y-1">
      {rows.map((r) => (
        <div key={r.label} className="flex items-center justify-between gap-4 text-xs">
          <span className="flex items-center gap-1.5 text-[var(--adm-text-2)]">
            {r.color && <span className="w-2 h-2 rounded-full" style={{ background: r.color }} aria-hidden="true" />}
            {r.label}
          </span>
          <span className="adm-num font-semibold text-[var(--adm-text)]">{r.value}</span>
        </div>
      ))}
    </div>
  </div>
);

/**
 * Panel that holds a chart, with an optional Chart / Table switch so every
 * figure has a readable table view.
 */
export const ChartCard = ({ title, description, icon, actions, table, children, className, bodyClassName }) => {
  const [view, setView] = useState('chart');
  return (
    <Panel className={cx('flex flex-col min-w-0', className)}>
      <PanelHeader
        title={title}
        description={description}
        icon={icon}
        actions={(
          <>
            {actions}
            {table && (
              <Segmented
                label={`${title} view`}
                value={view}
                onChange={setView}
                options={[
                  { value: 'chart', label: <><BarChart3 size={13} aria-hidden="true" /><span className="sr-only sm:not-sr-only">Chart</span></> },
                  { value: 'table', label: <><Table2 size={13} aria-hidden="true" /><span className="sr-only sm:not-sr-only">Table</span></> },
                ]}
              />
            )}
          </>
        )}
      />
      <div className={cx('px-5 pb-5 flex-1 min-h-0', bodyClassName)}>
        {view === 'table' && table ? table : children}
      </div>
    </Panel>
  );
};

/** Plain table used as the accessible alternative to a chart. */
export const ChartTable = ({ columns, rows, caption }) => (
  <div className="overflow-auto adm-scroll max-h-72 rounded-[var(--adm-radius)] border border-[var(--adm-border)]">
    <table className="w-full text-xs">
      <caption className="sr-only">{caption}</caption>
      <thead className="sticky top-0 bg-[var(--adm-surface-2)]">
        <tr>
          {columns.map((col) => (
            <th key={col.key} scope="col" className={cx('px-3 py-2 font-semibold text-[var(--adm-muted)] border-b border-[var(--adm-border)]', col.align === 'right' ? 'text-right' : 'text-left')}>{col.label}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={row.key ?? i} className="border-b border-[var(--adm-border)] last:border-b-0">
            {columns.map((col) => (
              <td key={col.key} className={cx('px-3 py-2 text-[var(--adm-text-2)]', col.align === 'right' && 'text-right adm-num')}>{col.render ? col.render(row) : row[col.key]}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const pct = (v) => (v === null || v === undefined ? '—' : `${v}%`);

/** Round axis ticks (0, 500, 1000 …) for a count axis, never fractional. */
export const niceCountTicks = (max, target = 4) => {
  if (!(max > 0)) return [0, 1];
  const raw = max / target;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw));
  const top = Math.ceil(max / step) * step;
  return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
};

/** Average score per day (single series, 0–100% axis). Gaps = no attempts. */
export const ScoreTrendChart = ({ data, height = 260 }) => {
  const c = useChartTheme();
  const gradientId = 'adm-score-fill';
  return (
    <div style={{ height }} className="w-full" role="img" aria-label="Average score per day">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={c.primary} stopOpacity={0.22} />
              <stop offset="100%" stopColor={c.primary} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={c.grid} />
          <XAxis dataKey="label" {...axisProps(c)} interval="preserveStartEnd" minTickGap={24} />
          <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v) => `${v}%`} width={48} {...axisProps(c)} />
          <Tooltip
            cursor={{ stroke: c.axis, strokeDasharray: '3 3' }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const row = payload[0].payload;
              return (
                <ChartTooltipCard
                  title={row.date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
                  rows={[
                    { label: 'Average score', value: pct(row.avgPct), color: c.primary },
                    { label: 'Attempts', value: row.attempts.toLocaleString() },
                  ]}
                />
              );
            }}
          />
          <Area
            type="monotone"
            dataKey="avgPct"
            stroke={c.primary}
            strokeWidth={2}
            fill={`url(#${gradientId})`}
            connectNulls={false}
            // Only days with no neighbour on either side get a marker, so a
            // single day of data is still visible instead of a 1px speck.
            dot={(props) => {
              const { cx: x, cy: y, index, key } = props;
              const isolated = data[index]?.avgPct != null && data[index - 1]?.avgPct == null && data[index + 1]?.avgPct == null;
              if (!isolated || x == null || y == null) return <g key={key} />;
              return <circle key={key} cx={x} cy={y} r={4} fill={c.primary} stroke={c.surface} strokeWidth={2} />;
            }}
            activeDot={{ r: 5, strokeWidth: 2, stroke: c.surface, fill: c.primary }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

/** Vertical bars of a single magnitude (attempts per day, score bands). */
export const CountBarChart = ({ data, dataKey = 'count', labelKey = 'label', tickKey, showAllTicks = false, valueLabel = 'Attempts', height = 240, tooltipTitle, ariaLabel }) => {
  const c = useChartTheme();
  const ticks = niceCountTicks(Math.max(0, ...data.map((d) => Number(d[dataKey]) || 0)));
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
              return <ChartTooltipCard title={tooltipTitle ? tooltipTitle(row) : row[labelKey]} rows={[{ label: valueLabel, value: Number(row[dataKey]).toLocaleString(), color: c.primary }]} />;
            }}
          />
          <Bar dataKey={dataKey} fill={c.primary} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

/** Horizontal bars: average score per quiz (0–100%). */
export const QuizScoreBars = ({ data }) => {
  const c = useChartTheme();
  const height = Math.max(160, data.length * 40 + 24);
  return (
    <div style={{ height }} className="w-full" role="img" aria-label="Average score by quiz">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 40, bottom: 0, left: 0 }} barCategoryGap="28%">
          <CartesianGrid horizontal={false} stroke={c.grid} />
          <XAxis type="number" domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v) => `${v}%`} {...axisProps(c)} />
          <YAxis
            type="category"
            dataKey="title"
            width={140}
            {...axisProps(c)}
            tick={{ fill: c.axis, fontSize: 11 }}
            tickFormatter={(v) => (v.length > 20 ? `${v.slice(0, 19)}…` : v)}
          />
          <Tooltip
            cursor={{ fill: c.cursor }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const row = payload[0].payload;
              return (
                <ChartTooltipCard
                  title={row.title}
                  rows={[
                    { label: 'Average score', value: pct(row.avgPct), color: c.primary },
                    { label: 'Attempts', value: row.attempts.toLocaleString() },
                  ]}
                />
              );
            }}
          />
          <Bar
            dataKey="avgPct"
            fill={c.primary}
            radius={[0, 4, 4, 0]}
            maxBarSize={22}
            isAnimationActive={false}
            label={{ position: 'right', fill: c.axis, fontSize: 11, formatter: (v) => (v === null || v === undefined ? '' : `${v}%`) }}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

/** Donut with a legend that names every slice with its count and share. */
export const DistributionDonut = ({ slices, total, centerLabel = 'Total' }) => {
  const c = useChartTheme();
  const colorOf = (slice, i) => (slice.isOther ? c.other : c.series[i % c.series.length]);
  return (
    <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-5">
      <div className="relative w-[176px] h-[176px] shrink-0" role="img" aria-label={`${centerLabel}: ${total}. ${slices.map((s) => `${s.name} ${s.value}`).join(', ')}`}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={slices}
              dataKey="value"
              nameKey="name"
              innerRadius={58}
              outerRadius={84}
              stroke={c.surface}
              strokeWidth={2}
              startAngle={90}
              endAngle={-270}
              isAnimationActive={false}
            >
              {slices.map((s, i) => <Cell key={s.id} fill={colorOf(s, i)} />)}
            </Pie>
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const s = payload[0].payload;
                const i = slices.findIndex((x) => x.id === s.id);
                return <ChartTooltipCard title={s.name} rows={[{ label: 'Quizzes', value: s.value, color: colorOf(s, i) }, { label: 'Share', value: formatShare(s.share) }]} />;
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="adm-heading adm-num text-2xl font-bold text-[var(--adm-text)]">{total}</span>
          <span className="text-[11px] text-[var(--adm-muted)]">{centerLabel}</span>
        </div>
      </div>
      <ul className="w-full min-w-0 space-y-2" aria-label="Legend">
        {slices.map((s, i) => (
          <li key={s.id} className="flex items-center gap-2.5 text-xs min-w-0">
            <span className="w-2.5 h-2.5 rounded-[3px] shrink-0" style={{ background: colorOf(s, i) }} aria-hidden="true" />
            <span className="flex-1 min-w-0 truncate text-[var(--adm-text-2)]" title={s.name}>{s.name}</span>
            <span className="adm-num font-semibold text-[var(--adm-text)]">{s.value}</span>
            <span className="adm-num w-10 text-right text-[var(--adm-muted)]">{formatShare(s.share)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};
