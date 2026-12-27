import React from 'react';
import { ChartCard, ChartTable } from '../../../components/charts/Charts';
import ScoreHistoryChart from './ScoreHistoryChart';

const AnalyticsCharts = ({ history }) => (
  <ChartCard
    title="Score trend"
    description="Each point is one completed quiz"
    table={(
      <ChartTable
        caption="Score per completed quiz"
        columns={[
          { key: 'title', label: 'Quiz' },
          { key: 'label', label: 'Date' },
          { key: 'avgPct', label: 'Score', align: 'right', render: (r) => `${r.avgPct}%` },
        ]}
        rows={history.map((r) => ({ ...r, key: r.id })).reverse()}
      />
    )}
  >
    <ScoreHistoryChart history={history} height={320} />
  </ChartCard>
);

export default AnalyticsCharts;
