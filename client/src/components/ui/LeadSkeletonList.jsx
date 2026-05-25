export default function LeadSkeletonList({ count = 5 }) {
  return (
    <div className="lead-skeleton-list" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="lead-card lead-card-skeleton">
          <div className="lead-card-avatar skeleton-block" />
          <div className="lead-card-body">
            <div className="skeleton-line skeleton-line-title" />
            <div className="skeleton-line skeleton-line-sub" />
            <div className="skeleton-line skeleton-line-short" />
          </div>
          <div className="lead-card-meta">
            <div className="skeleton-pill" />
            <div className="skeleton-line skeleton-line-value" />
          </div>
        </div>
      ))}
    </div>
  );
}
