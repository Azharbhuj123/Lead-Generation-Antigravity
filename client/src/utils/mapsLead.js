/** Helpers for Google Maps business leads (website vs listing URL). */

export function isGoogleMapsLead(lead) {
  return lead?.platform === 'Google Maps';
}

export function parseMapsUrlFromNotes(notes) {
  const m = String(notes || '').match(/Google Maps:\s*(https?:\/\/\S+)/i);
  return m ? m[1].trim() : '';
}

/** Business website when present (not a Maps listing URL). */
export function getLeadWebsiteUrl(lead) {
  if (!lead) return '';
  const url = String(lead.url || '').trim();
  if (url && !url.includes('google.com/maps')) return url;
  const fromNotes = String(lead.notes || '').match(/Website:\s*(https?:\/\/\S+)/i);
  if (fromNotes) return fromNotes[1].trim();
  return '';
}

/** Google Maps place URL for the listing. */
export function getLeadMapsUrl(lead) {
  const fromNotes = parseMapsUrlFromNotes(lead?.notes);
  if (fromNotes) return fromNotes;
  const legacy = String(lead?.notes || '').match(/Maps:\s*(https?:\/\/\S+)/i);
  if (legacy) return legacy[1].trim();
  if (lead?.url?.includes('google.com/maps')) return lead.url;
  return '';
}

export function formatWebsiteHost(url) {
  if (!url) return '';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}
