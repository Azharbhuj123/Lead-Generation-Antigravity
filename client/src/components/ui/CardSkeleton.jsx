export default function CardSkeleton({
  className = 'card',
  lines = 4,
  tall = false,
  listRows = 0,
}) {
  return (
    <section className={`${className} card-skeleton`} aria-hidden="true">
      <div className="card-skeleton-head">
        <div className="skeleton-block card-skeleton-icon" />
        <div className="card-skeleton-head-text">
          <div className="skeleton-line skeleton-line-title" />
          <div className="skeleton-line skeleton-line-sub" />
        </div>
      </div>
      <div className="card-skeleton-body">
        {Array.from({ length: lines }, (_, i) => (
          <div
            key={i}
            className={`skeleton-line field-skeleton-line${i === lines - 1 ? ' skeleton-line-short' : ''}`}
            style={{ width: i % 2 === 0 ? '100%' : '88%' }}
          />
        ))}
        {tall && <div className="skeleton-block card-skeleton-area" />}
        {listRows > 0 && (
          <ul className="page-list-skeleton">
            {Array.from({ length: listRows }, (_, i) => (
              <li key={i} className="page-list-skeleton-item">
                <div className="skeleton-block page-list-skeleton-icon" />
                <div className="page-list-skeleton-body">
                  <div className="skeleton-line skeleton-line-title" />
                  <div className="skeleton-line skeleton-line-sub" />
                </div>
                <div className="skeleton-pill" />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
