const STAGE_BADGE_MAP = {
  New: 'badge-gray',
  Contacted: 'badge-blue',
  Interested: 'badge-amber',
  Demo: 'badge-blue',
  Proposal: 'badge-amber',
  'Closed Won': 'badge-green',
  'Closed Lost': 'badge-red',
};

const STATUS_BADGE_MAP = {
  Sent: 'badge-gray',
  Replied: 'badge-green',
  'Meeting booked': 'badge-green',
  'No response': 'badge-red',
};

export function getStageBadgeClass(stage) {
  return STAGE_BADGE_MAP[stage] || 'badge-gray';
}

export function getStatusBadgeClass(status) {
  return STATUS_BADGE_MAP[status] || 'badge-gray';
}

/** Agent catalog models may be strings or { id, label } from the API. */
export function normalizeAgentModel(entry) {
  if (!entry) return { id: '', label: '' };
  if (typeof entry === 'string') {
    return { id: entry, label: entry };
  }
  const id = entry.id ?? entry.value ?? '';
  const label = entry.label ?? entry.name ?? id;
  return { id: String(id), label: String(label || id) };
}

export function normalizeAgentModels(models) {
  return (models || [])
    .map(normalizeAgentModel)
    .filter((m) => m.id);
}

export function formatValue(value) {
  return value ? `$${Number(value).toLocaleString()}` : '—';
}

export function formatTimestamp(ts) {
  return new Date(ts).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
  });
}

export function formatTodayDate() {
  return new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export function formatNoteDate(ts) {
  return new Date(ts).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

export function progressColor(prog) {
  if (prog >= 70) return 'var(--accent)';
  if (prog >= 30) return 'var(--accent2)';
  return 'var(--text3)';
}

export function kpiBarColor(pct) {
  if (pct >= 100) return 'var(--accent)';
  if (pct >= 50) return 'var(--accent2)';
  return '#ffb400';
}
