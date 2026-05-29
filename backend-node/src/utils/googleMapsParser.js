const PLACE_URL_RE =
  /https?:\/\/(?:www\.)?google\.com\/maps\/place\/[^\s)\]"'<>]+/gi;
const PHONE_RE =
  /(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/g;
const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const RATING_RE = /\b(\d(?:\.\d)?)\s*(?:\((\d[\d,]*)\)|stars?)/i;

const BLOCKED_DOMAINS = new Set([
  'google.com',
  'googleusercontent.com',
  'gstatic.com',
  'goo.gl',
  'maps.app.goo.gl',
  'facebook.com',
  'instagram.com',
  'yelp.com',
  'tripadvisor.com',
  'example.com',
]);

const JUNK_WEBSITE_PATTERNS = [
  /storelocations?\./i,
  /\/store-?locations?\//i,
  /\/find-a-store/i,
  /\/stores?\//i,
  /locator\./i,
  /menuhub\./i,
  /order\./i,
  /google\.com\/maps/i,
  /g\.page\//i,
  /bit\.ly\//i,
];

function decodeMapsNameFromUrl(url) {
  try {
    const path = url.split('/place/')[1] || '';
    const slug = path.split('/')[0] || '';
    return decodeURIComponent(slug.replace(/\+/g, ' '))
      .replace(/@.*$/, '')
      .trim();
  } catch {
    return '';
  }
}

function isJunkWebsiteUrl(url) {
  if (!url) return true;
  return JUNK_WEBSITE_PATTERNS.some((re) => re.test(url));
}

function cleanWebsite(url) {
  if (!url) return '';
  let u = String(url).trim().replace(/[),.;]+$/, '');
  if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
  if (isJunkWebsiteUrl(u)) return '';
  try {
    const host = new URL(u).hostname.replace(/^www\./, '');
    if (BLOCKED_DOMAINS.has(host)) return '';
    if (host.endsWith('.google.com')) return '';
    return u;
  } catch {
    return '';
  }
}

function extractWebsite(text) {
  const mdLinks = [
    ...text.matchAll(/\[(?:Website|Visit website|Open website|Site|Homepage)\]\((https?:\/\/[^)]+)\)/gi),
    ...text.matchAll(/(?:website|site)\s*[:|]\s*(https?:\/\/[^\s)\]"'<>]+)/gi),
  ];
  for (const m of mdLinks) {
    const site = cleanWebsite(m[1]);
    if (site) return site;
  }

  const raw = [...text.matchAll(/https?:\/\/[^\s)\]"'<>]+/gi)];
  for (const m of raw) {
    const site = cleanWebsite(m[0]);
    if (site) return site;
  }

  const bare = [...text.matchAll(
    /(?:^|\s)((?:www\.)?[a-z0-9][-a-z0-9]*\.[a-z]{2,}(?:\/[^\s)\]]*)?)/gi
  )];
  for (const m of bare) {
    const site = cleanWebsite(m[1]);
    if (site) return site;
  }
  return '';
}

function extractPhone(text) {
  const m = text.match(PHONE_RE);
  return m ? m[0].trim() : '';
}

function extractEmail(text) {
  const m = text.match(EMAIL_RE);
  if (!m) return '';
  const e = m[0].toLowerCase();
  if (e.includes('noreply') || e.includes('example.com')) return '';
  return e;
}

function extractRating(text) {
  const m = text.match(RATING_RE);
  if (!m) return '';
  const reviews = m[2] ? ` (${m[2]} reviews)` : '';
  return `${m[1]}★${reviews}`;
}

function extractAddress(lines) {
  for (const line of lines) {
    const t = line.trim();
    if (!t || t.length < 8) continue;
    if (/\d+\s+[\w\s]+(?:st|street|ave|avenue|rd|road|blvd|drive|dr|lane|ln|way)\b/i.test(t)) {
      return t.replace(/^·\s*/, '');
    }
    if (/\b\d{5}(?:-\d{4})?\b/.test(t) && /,/.test(t)) {
      return t.replace(/^·\s*/, '');
    }
  }
  return '';
}

function contextAroundIndex(text, index, radius = 420) {
  const start = Math.max(0, index - radius);
  const end = Math.min(text.length, index + radius);
  return text.slice(start, end);
}

/**
 * Parse businesses from a Google Maps search or place page markdown blob.
 */
export function parseGoogleMapsMarkdown(markdown, { keyword = '', location = '' } = {}) {
  if (!markdown || typeof markdown !== 'string') return [];

  const text = markdown.replace(/\r\n/g, '\n');
  const seen = new Set();
  const out = [];

  const linkPattern =
    /\[([^\]]{2,120})\]\((https?:\/\/(?:www\.)?google\.com\/maps\/place\/[^)]+)\)/gi;
  let match;
  while ((match = linkPattern.exec(text)) !== null) {
    const name = match[1].trim();
    const placeUrl = match[2].split('?')[0];
    const key = placeUrl.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const ctx = contextAroundIndex(text, match.index);
    const lines = ctx.split('\n').map((l) => l.trim()).filter(Boolean);
    out.push({
      name: name || decodeMapsNameFromUrl(placeUrl) || 'Business',
      placeUrl,
      website: extractWebsite(ctx),
      phone: extractPhone(ctx),
      email: extractEmail(ctx),
      address: extractAddress(lines),
      rating: extractRating(ctx),
      category: keyword || '',
      location,
      hours: lines.find((l) => /open|closes|hours/i.test(l)) || '',
    });
  }

  const bareUrls = text.match(PLACE_URL_RE) || [];
  for (const placeUrl of bareUrls) {
    const cleanUrl = placeUrl.split('?')[0];
    const key = cleanUrl.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const idx = text.indexOf(placeUrl);
    const ctx = contextAroundIndex(text, idx >= 0 ? idx : 0);
    const name = decodeMapsNameFromUrl(cleanUrl) || 'Business';
    const lines = ctx.split('\n').map((l) => l.trim()).filter(Boolean);
    out.push({
      name,
      placeUrl: cleanUrl,
      website: extractWebsite(ctx),
      phone: extractPhone(ctx),
      email: extractEmail(ctx),
      address: extractAddress(lines),
      rating: extractRating(ctx),
      category: keyword || '',
      location,
      hours: lines.find((l) => /open|closes|hours/i.test(l)) || '',
    });
  }

  return out;
}

/** Merge extra contact/website fields from a place detail page scrape. */
export function enrichBusinessFromPlaceMarkdown(business, markdown) {
  if (!business || !markdown) return business;
  const text = String(markdown);
  if (!business.website) business.website = extractWebsite(text);
  if (!business.phone) business.phone = extractPhone(text);
  if (!business.email) business.email = extractEmail(text);
  if (!business.rating) business.rating = extractRating(text);
  if (!business.address) {
    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
    business.address = extractAddress(lines);
  }
  const titleMatch = text.match(/^#\s+(.+)$/m);
  if (titleMatch && business.name === 'Business') {
    business.name = titleMatch[1].trim();
  }
  return business;
}

function scoreMapsBusiness(business) {
  let score = 35;
  if (business.phone) score += 22;
  if (business.website) score += 28;
  if (business.email) score += 15;
  if (business.address) score += 10;
  return Math.max(1, Math.min(99, score));
}

export function businessToLeadRow(business, keyword) {
  const name = business.name || 'Business';
  const searchCategory = business.category || keyword || 'Local business';
  const descParts = [business.address, business.rating, business.hours].filter(Boolean);

  return {
    url: business.website || '',
    place_url: business.placeUrl || '',
    website: business.website || '',
    title: name,
    name,
    company: name,
    description: descParts.join(' · '),
    platform: 'Google Maps',
    country: business.location || '',
    category: searchCategory,
    contact_phone: business.phone || '',
    contact_email: business.email || '',
    contact_name: name,
    notes: business.placeUrl ? `Google Maps: ${business.placeUrl}` : '',
    skills: '',
    tech_stack: '',
    ai_score: scoreMapsBusiness(business),
  };
}
