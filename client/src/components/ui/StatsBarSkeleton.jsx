export default function StatsBarSkeleton({
  className,
  count = 4,
  wideLast = true,
}) {
  return (
    <section
      className={className}
      aria-busy="true"
      aria-label="Loading statistics"
    >
      {Array.from({ length: count }, (_, i) => {
        const isWide = wideLast && i === count - 1;
        return (
          <div
            key={i}
            className={`page-stat-skeleton${isWide ? ' page-stat-skeleton--wide' : ''}`}
          >
            <div className="skeleton-block page-stat-skeleton-icon" />
            <div className="page-stat-skeleton-body">
              <div className="skeleton-line skeleton-line-short" />
              <div className="skeleton-line skeleton-line-value" />
              {isWide && <div className="skeleton-line page-stat-skeleton-bar" />}
            </div>
          </div>
        );
      })}
    </section>
  );
}
