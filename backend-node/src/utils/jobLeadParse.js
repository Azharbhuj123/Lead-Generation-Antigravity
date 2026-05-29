/** Parse and normalize scraped job listing fields (title, employer, display name). */

export function isPlatformName(value, platform) {
  if (!value || !platform) return false;
  return String(value).trim().toLowerCase() === String(platform).trim().toLowerCase();
}

export function parseTitleAndCompany(title) {
  const raw = String(title || '').trim();
  if (!raw) return { jobTitle: '', company: '' };

  const atMatch = raw.match(/^(.+?)\s+at\s+(.+)$/i);
  if (atMatch) {
    return { jobTitle: atMatch[1].trim(), company: atMatch[2].trim() };
  }

  const dashMatch = raw.match(/^(.+?)\s*[–—-]\s*(.+)$/);
  if (dashMatch) {
    const left = dashMatch[1].trim();
    const right = dashMatch[2].trim();
    if (right.length < 60 && !/\b(remote|usa|united states|full[- ]time)\b/i.test(right)) {
      return { jobTitle: right, company: left };
    }
  }

  return { jobTitle: raw, company: '' };
}

export function companyFromJobUrl(url, platformName) {
  if (!url) return '';
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    if (platformName === 'Indeed' || host.includes('indeed.')) {
      const cmp = u.pathname.match(/\/cmp\/([^/]+)/i);
      if (cmp) {
        return decodeURIComponent(cmp[1])
          .replace(/-/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase());
      }
    }
    if (platformName === 'LinkedIn' || host.includes('linkedin.')) {
      const co = u.pathname.match(/\/company\/([^/]+)/i);
      if (co) {
        return decodeURIComponent(co[1]).replace(/-/g, ' ');
      }
    }
  } catch {
    /* ignore */
  }
  return '';
}

export function resolveJobDisplayFields({
  title = '',
  name = '',
  company = '',
  platform = 'Web',
  contact_name = '',
  url = '',
}) {
  const parsed = parseTitleAndCompany(title);
  let employer = String(company || '').trim();
  if (isPlatformName(employer, platform)) employer = '';
  if (!employer) employer = companyFromJobUrl(url, platform);
  if (!employer) employer = parsed.company;
  if (isPlatformName(employer, platform)) employer = '';

  const jobTitle = parsed.jobTitle || String(title || '').trim() || String(name || '').trim();
  let displayName = jobTitle || 'Untitled';
  if (isPlatformName(displayName, platform) && jobTitle) {
    displayName = jobTitle;
  }

  const role = employer ? `${platform} · ${employer}` : platform;

  return {
    displayName,
    jobTitle: jobTitle || displayName,
    employer,
    role,
    contact_name: contact_name || displayName,
  };
}

export function dedupeJobSkillsFields(skills = '', tech_stack = '', notes = '') {
  const s = String(skills || '').trim();
  const t = String(tech_stack || '').trim();
  const tech = t && t.toLowerCase() !== s.toLowerCase() ? t : '';

  let notesOut = String(notes || '').trim();
  if (!notesOut) return { skills: s, tech_stack: tech, notes: '' };
  if (s && (notesOut === s || notesOut === `Tech: ${s}`)) notesOut = '';
  if (tech && (notesOut === tech || notesOut === `Tech: ${tech}`)) notesOut = '';

  return { skills: s, tech_stack: tech, notes: notesOut };
}
