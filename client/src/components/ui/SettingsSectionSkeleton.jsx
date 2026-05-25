function FieldSkeleton() {
  return (
    <div className="settings-field-skeleton">
      <div className="skeleton-line skeleton-line-short settings-skel-label" />
      <div className="skeleton-block settings-skel-input" />
    </div>
  );
}

function KeyCardSkeleton() {
  return (
    <div className="settings-key-card-skeleton">
      <div className="settings-key-card-skel-head">
        <div className="skeleton-line skeleton-line-short" style={{ width: '72%' }} />
        <div className="skeleton-block settings-skel-dot" />
      </div>
      <div className="skeleton-line skeleton-line-short settings-skel-label" />
      <div className="skeleton-block settings-skel-input" />
    </div>
  );
}

export default function SettingsSectionSkeleton({
  step,
  fields = 2,
  keyCards = 0,
  groups = [],
}) {
  return (
    <section
      className="settings-section card settings-section-skeleton"
      aria-hidden="true"
    >
      <header className="settings-section-head">
        <div className="skeleton-block settings-section-icon-skel" />
        <div className="settings-section-copy">
          {step && (
            <div
              className="skeleton-line skeleton-line-short"
              style={{ width: 56, marginBottom: 6 }}
            />
          )}
          <div className="skeleton-line skeleton-line-title settings-skel-section-title" />
          <div className="skeleton-line skeleton-line-sub settings-skel-section-desc" />
        </div>
      </header>
      <div className="settings-section-body">
        {fields > 0 && (
          <div className="settings-grid settings-grid-2">
            {Array.from({ length: fields }, (_, i) => (
              <FieldSkeleton key={i} />
            ))}
          </div>
        )}

        {keyCards > 0 && (
          <div className="settings-provider-keys-skel">
            <div className="skeleton-line skeleton-line-short settings-skel-subheading" />
            <div className="settings-keys-grid">
              {Array.from({ length: keyCards }, (_, i) => (
                <KeyCardSkeleton key={i} />
              ))}
            </div>
          </div>
        )}

        {groups.map((count, gi) => (
          <div key={gi} className="settings-notify-group-skel">
            <div className="skeleton-line skeleton-line-short settings-skel-group-label" />
            <div
              className={`settings-grid ${count === 1 ? 'settings-grid-1' : 'settings-grid-2'}`}
            >
              {Array.from({ length: count }, (_, i) => (
                <FieldSkeleton key={i} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
