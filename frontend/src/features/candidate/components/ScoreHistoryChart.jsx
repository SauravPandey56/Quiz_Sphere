import React from 'react';
import { ScoreTrendChart } from '../../../components/charts/Charts';

const tooltip = (row) => ({
  title: row.title,
  rows: [
    { label: 'Score', value: `${row.avgPct}%` },
    { label: 'Marks', value: `${row.score} of ${row.totalMarks}` },
    { label: 'Date', value: row.at.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) },
  ],
});

/** Rows come from scoreHistory(). Kept in its own file so recharts loads on demand. */
const ScoreHistoryChart = ({ history, height }) => (
  <ScoreTrendChart data={history} height={height} tooltip={tooltip} ariaLabel={`Score per completed quiz, ${history.length} in total, most recent ${history.at(-1).avgPct}%`} />
);

export default ScoreHistoryChart;
