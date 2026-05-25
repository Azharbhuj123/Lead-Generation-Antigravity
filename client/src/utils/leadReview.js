export const REVIEW_APPROVED = 'approved';
export const REVIEW_PENDING = 'pending';
export const REVIEW_DELETED = 'deleted';

export function leadReviewStatus(lead) {
  return lead?.review_status || REVIEW_APPROVED;
}

export function splitLeadsByReview(leads) {
  const approved = [];
  const pending = [];
  const deleted = [];
  for (const l of leads || []) {
    const status = leadReviewStatus(l);
    if (status === REVIEW_PENDING) pending.push(l);
    else if (status === REVIEW_DELETED) deleted.push(l);
    else approved.push(l);
  }
  return { approved, pending, deleted };
}

export function deletedPurgeHint(lead) {
  if (!lead?.deleted_at) {
    return 'Permanently removed after 24 hours in deleted state.';
  }
  const deletedMs = new Date(lead.deleted_at).getTime();
  const purgeMs = deletedMs + 24 * 60 * 60 * 1000;
  const remaining = purgeMs - Date.now();
  if (remaining <= 0) return 'Scheduled for permanent removal.';
  const hours = Math.ceil(remaining / (60 * 60 * 1000));
  return `Permanently removed in ~${hours} hour${hours === 1 ? '' : 's'}.`;
}
