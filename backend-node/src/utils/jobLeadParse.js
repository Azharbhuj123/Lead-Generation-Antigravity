/** Parse and normalize scraped job listing fields (title, employer, display name). */

const PLATFORM_TITLE_JUNK = new Set([
  'indeed',
  'indeed.com',
  'linkedin',
  'linkedin.com',
  'upwork',
  'upwork.com',
  'glassdoor',
  'glassdoor.com',
  'web',
  'job listing',
  'job opening',
]);

export function isPlatformName(value, platform) {
  if (!value || !platform) return false;
  return String(value).trim().toLowerCase() === String(platform).trim().toLowerCase();
}

export function isPlatformOnlyTitle(value, platform) {
  const raw = String(value || '').trim();
  if (!raw) return true;
  const t = raw.toLowerCase();
  const norm = t.replace(/\s+/g, '');
  if (PLATFORM_TITLE_JUNK.has(t) || PLATFORM_TITLE_JUNK.has(norm)) return true;
  if (platform) {
    const p = String(platform).trim().toLowerCase();
    const pNorm = p.replace(/\s+/g, '');
    if (t === p || norm === pNorm || norm === `${pNorm}.com`) return true;
  }
  return /^(indeed|linkedin|upwork|glassdoor)(\.com)?$/i.test(norm);
}

export function stripJobBoardSuffix(title) {
  return String(title || '')
    .replace(
      /\s*[|\-–—]\s*(indeed(\.com)?|linkedin(\.com)?|upwork(\.com)?|glassdoor(\.com)?|simplyhired(\.com)?)\s*$/i,
      ''
    )
    .replace(/\s+on\s+indeed\.?com\s*$/i, '')
    .trim();
}

/**
 * Pull a job title from scraped markdown when metadata title is useless.
 */
export function extractTitleFromJobMarkdown(markdown, platform = '') {
  const md = String(markdown || '');
  if (!md.trim()) return '';

  const h1Lines = [...md.matchAll(/^#\s+(.+)$/gm)]
    .map((m) => stripJobBoardSuffix(m[1].trim()))
    .filter((t) => t.length > 4 && t.length < 160 && !isPlatformOnlyTitle(t, platform));

  if (h1Lines.length) return h1Lines[0];

  const lines = md
    .split('\n')
    .map((l) =>
      stripJobBoardSuffix(l.replace(/^#+\s*/, '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').trim())
    )
    .filter((l) => l.length > 8 && l.length < 160);

  for (const line of lines.slice(0, 40)) {
    if (isPlatformOnlyTitle(line, platform)) continue;
    if (/^(sign in|log in|apply now|save job|report job|indeed|home)$/i.test(line)) continue;
    if (/^\d+\s*(day|hour|week|month)s?\s+ago/i.test(line)) continue;
    if (/^https?:\/\//i.test(line)) continue;
    if (/^!\[\]/.test(line)) continue;
    if (/^(full[- ]time|part[- ]time|contract|remote|hybrid|on[- ]site)$/i.test(line)) continue;
    if (/^\$[\d,]/.test(line)) continue;
    if (/^(company|employer|location|salary|pay)\s*:/i.test(line)) continue;
    return line;
  }

  const indeedJob = md.match(
    /(?:viewjob|job details|full job description)[^\n]*\n+([^\n#]{8,140})/i
  );
  if (indeedJob?.[1] && !isPlatformOnlyTitle(indeedJob[1], platform)) {
    return indeedJob[1].trim();
  }

  return '';
}

export function pickBestJobTitle(candidates, platform) {
  for (const raw of candidates) {
    const t = stripJobBoardSuffix(String(raw || '').trim());
    if (!t || isPlatformOnlyTitle(t, platform)) continue;
    const parsed = parseTitleAndCompany(t);
    const job = parsed.jobTitle || t;
    if (job && !isPlatformOnlyTitle(job, platform)) return job;
  }
  return '';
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

  let jobTitle =
    parsed.jobTitle || String(title || '').trim() || String(name || '').trim();
  if (isPlatformOnlyTitle(jobTitle, platform)) {
    jobTitle = pickBestJobTitle([name, title], platform) || jobTitle;
  }
  let displayName = jobTitle || 'Untitled';
  if (isPlatformName(displayName, platform) || isPlatformOnlyTitle(displayName, platform)) {
    displayName = jobTitle && !isPlatformOnlyTitle(jobTitle, platform) ? jobTitle : 'Untitled';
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
