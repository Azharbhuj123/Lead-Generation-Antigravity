import CardSkeleton from './CardSkeleton';
import LeadSkeletonList from './LeadSkeletonList';
import StatsBarSkeleton from './StatsBarSkeleton';

export function DashboardPageSkeleton() {
  return (
    <div className="page-skeleton page-skeleton--dashboard" aria-busy="true">
      <section className="dash-hero dash-hero-skeleton" aria-hidden="true">
        <div className="skeleton-line skeleton-line-short dash-hero-skel-eyebrow" />
        <div className="skeleton-line skeleton-line-title dash-hero-skel-title" />
        <div className="skeleton-line skeleton-line-sub dash-hero-skel-desc" />
        <div className="dash-hero-skel-actions">
          <div className="skeleton-block skeleton-btn" />
          <div className="skeleton-block skeleton-btn" />
        </div>
      </section>

      <section className="dash-metrics" aria-hidden="true">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="dash-metric">
            <div className="skeleton-line skeleton-line-short" />
            <div className="dash-metric-skeleton" />
            <div className="skeleton-line skeleton-line-short" />
          </div>
        ))}
      </section>

      <div className="skeleton-block dash-brief-skeleton" aria-hidden="true" />

      <div className="dash-grid-2">
        <CardSkeleton className="card dash-card" lines={6} tall />
        <CardSkeleton className="card dash-card" lines={5} listRows={3} />
      </div>

      <CardSkeleton className="card dash-card dash-sprint-card" lines={4} listRows={4} />

      <CardSkeleton className="card dash-card" lines={2} listRows={4} />
    </div>
  );
}

export function OutreachPageSkeleton() {
  return (
    <div className="page-skeleton page-skeleton--outreach" aria-busy="true">
      <StatsBarSkeleton className="outreach-stats" count={4} />
      <div className="outreach-grid-2">
        <CardSkeleton className="card outreach-card" lines={5} tall />
        <CardSkeleton className="card outreach-card" lines={4} />
      </div>
      <CardSkeleton className="card outreach-card" lines={1} listRows={4} />
      <CardSkeleton className="card outreach-card" lines={2} listRows={3} />
    </div>
  );
}

export function ContentPageSkeleton() {
  return (
    <div className="page-skeleton page-skeleton--content" aria-busy="true">
      <StatsBarSkeleton className="content-stats" count={4} />
      <CardSkeleton className="card content-card content-generator-card" lines={4} tall />
      <div className="content-grid-2">
        <CardSkeleton className="card content-card" lines={1} listRows={5} />
        <CardSkeleton className="card content-card" lines={3} />
      </div>
    </div>
  );
}

export function OffersPageSkeleton() {
  return (
    <div className="page-skeleton page-skeleton--offers" aria-busy="true">
      <StatsBarSkeleton className="offers-stats" count={4} wideLast={false} />
      <CardSkeleton className="card offers-card" lines={2} listRows={3} />
      <div className="offers-grid-2">
        <CardSkeleton className="card offers-card offers-form-card" lines={5} />
        <CardSkeleton className="card offers-card" lines={2} tall />
      </div>
    </div>
  );
}

export function TrackerPageSkeleton() {
  return (
    <div className="page-skeleton page-skeleton--tracker" aria-busy="true">
      <StatsBarSkeleton className="tracker-stats" count={4} />
      <CardSkeleton className="card tracker-card" lines={2} listRows={6} />
      <div className="tracker-grid-2">
        <CardSkeleton className="card tracker-card" lines={2} listRows={4} />
        <CardSkeleton className="card tracker-card tracker-reflect-card" lines={4} tall />
      </div>
    </div>
  );
}

export function LeadsPageSkeleton() {
  return (
    <div className="page-skeleton page-skeleton--leads" aria-busy="true">
      <div className="leads-stats-bar leads-stats-bar-skeleton" aria-hidden="true">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="leads-stat leads-stat-skeleton">
            <div className="skeleton-line skeleton-line-short" />
            <div className="skeleton-line skeleton-line-value" />
          </div>
        ))}
      </div>
      <section className="card leads-list-card">
        <div className="leads-toolbar-skeleton" aria-hidden="true">
          <div className="skeleton-block skeleton-search" />
          <div className="skeleton-block skeleton-filter" />
          <div className="skeleton-block skeleton-filter" />
          <div className="skeleton-block skeleton-filter" />
        </div>
        <div className="leads-list-header" aria-hidden="true">
          <div className="skeleton-line skeleton-line-title" style={{ width: 120 }} />
        </div>
        <LeadSkeletonList count={6} />
      </section>
    </div>
  );
}
