import { detectPlatformFromUrl, extractJobLinksFromMarkdown, isCategoryListingUrl } from './jobUrlUtils.js';

/** Titles from job search SERPs, not single postings. */
export function isSearchListingTitle(title) {
  const t = String(title || '').trim();
  if (!t) return false;
  if (/\bjobs?\s+in\b/i.test(t)) return true;
  if (/\bjobs?\s*[-–|]\s*(LinkedIn|Indeed|Upwork|Glassdoor)/i.test(t)) return true;
  if (/\b\d+\+?\s*(jobs?|results?)\b/i.test(t)) return true;
  if (/\b(search results?|job search)\b/i.test(t)) return true;
  if (/\bhire\s+in\b/i.test(t)) return true;
  return false;
}

export function isListingPageLead(lead) {
  if (!lead) return false;
  if (lead.category === 'listing') return true;
  if (lead.url && isCategoryListingUrl(lead.url)) return true;
  if (isSearchListingTitle(lead.title)) return true;
  return false;
}

function platformIdFromName(platformName) {
  const p = String(platformName || '').toLowerCase();
  if (p.includes('linkedin')) return 'linkedin';
  if (p.includes('upwork')) return 'upwork';
  if (p.includes('indeed')) return 'indeed';
  if (p.includes('we work')) return 'weworkremotely';
  if (p.includes('flex')) return 'flexjobs';
  return null;
}

function inferTitleFromContext(markdown, url, index) {
  const idx = markdown.indexOf(url);
  if (idx < 0) return '';
  const before = markdown.slice(Math.max(0, idx - 280), idx);
  const lines = before
    .split('\n')
    .map((l) => l.replace(/^#+\s*/, '').trim())
    .filter((l) => l.length > 4 && l.length < 120);
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i];
    if (/^\d+\s*(day|hour|week|month)s?\s+ago/i.test(line)) continue;
    if (/^(remote|hybrid|on-site|united states|usa)/i.test(line)) continue;
    if (/verified|applicants|alumni/i.test(line)) continue;
    return line;
  }
  return '';
}

/**
 * Split a search-results / category page markdown blob into individual job stubs.
 */
export function parseJobsFromListingMarkdown(
  markdown,
  { platform = 'Web', keyword = '', searchUrl = '' } = {}
) {
  if (!markdown || typeof markdown !== 'string') return [];

  const platformId =
    detectPlatformFromUrl(searchUrl) || platformIdFromName(platform);
  const links = extractJobLinksFromMarkdown(markdown, platformId);
  const seen = new Set();
  const jobs = [];

  for (const { url, title: linkTitle } of links) {
    const key = url.split('?')[0].toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const title =
      (linkTitle && linkTitle.length > 4 && !isSearchListingTitle(linkTitle)
        ? linkTitle
        : inferTitleFromContext(markdown, url, jobs.length)) || 'Job opening';

    jobs.push({
      url,
      title: title.slice(0, 200),
      name: title.slice(0, 200),
      company: '',
      description: '',
      platform,
      category: 'job',
      search_keyword: keyword,
      country: 'United States',
      _needsScrape: true,
    });
  }

  return jobs;
}
