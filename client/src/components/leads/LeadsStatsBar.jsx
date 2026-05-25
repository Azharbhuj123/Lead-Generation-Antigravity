import { formatValue } from '../../utils/helpers';

export default function LeadsStatsBar({ leads, filteredCount, loading }) {
  const pipelineValue = leads
    .filter((l) => l.stage !== 'Closed Lost')
    .reduce((sum, l) => sum + (Number(l.value) || 0), 0);

  const hot = leads.filter((l) =>
    ['Interested', 'Demo', 'Proposal'].includes(l.stage)
  ).length;

  const scraped = leads.filter(
    (l) => l.platform && l.platform !== 'Manual'
  ).length;

  const stats = [
    { label: 'Total leads', value: loading ? '—' : leads.length, accent: true },
    { label: 'Showing', value: loading ? '—' : filteredCount },
    { label: 'Hot pipeline', value: loading ? '—' : hot },
    { label: 'Pipeline value', value: loading ? '—' : formatValue(pipelineValue) },
    { label: 'From scrapers', value: loading ? '—' : scraped },
  ];

  return (
    <div className="leads-stats-bar">
      {stats.map((s) => (
        <div key={s.label} className="leads-stat">
          <span className="leads-stat-label">{s.label}</span>
          {loading ? (
            <span
              className="leads-stat-value-skeleton skeleton-line skeleton-line-value"
              aria-hidden="true"
            />
          ) : (
            <span className={`leads-stat-value ${s.accent ? 'accent' : ''}`}>
              {s.value}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
