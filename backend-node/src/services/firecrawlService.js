import {
  FIRECRAWL_PLATFORMS,
  getEnabledFirecrawlPlatformIds,
} from '../data/firecrawlPlatforms.js';

import { externalFetch } from '../utils/externalFetch.js';
import { isCategoryListingUrl } from '../utils/jobUrlUtils.js';
import { enrichScrapedLeads } from './jobEnrichmentService.js';

const FIRECRAWL_API = 'https://api.firecrawl.dev/v1';

function normalizeSearchItems(data) {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  if (Array.isArray(data.web)) return data.web;
  if (Array.isArray(data.results)) return data.results;
  return [];
}

function mapItemToLead(item, keyword, platformName) {
  const url = item.url || item.link || item.sourceURL || '';
  const title =
    item.title ||
    item.metadata?.title ||
    (typeof item.markdown === 'string'
      ? item.markdown.split('\n').find((l) => l.trim())?.slice(0, 120)
      : '') ||
    'Job listing';
  const description =
    item.description ||
    item.metadata?.description ||
    (typeof item.markdown === 'string' ? item.markdown.slice(0, 4000) : '');

  if (!url && !title) return null;

  const finalUrl =
    url ||
    `https://www.google.com/search?q=${encodeURIComponent(`${keyword} remote jobs USA`)}`;

  return {
    url: finalUrl,
    title: String(title).trim().slice(0, 200),
    company: item.metadata?.siteName || item.metadata?.ogSiteName || platformName,
    description: String(description).trim(),
    platform: platformName,
    category: isCategoryListingUrl(finalUrl) ? 'listing' : 'job',
    skills: keyword,
    country: 'United States',
    _needsScrape: Boolean(url && !isCategoryListingUrl(url)),
  };
}

async function firecrawlSearch(query, apiKey, limit = 10, country = 'us') {
  const res = await externalFetch(`${FIRECRAWL_API}/search`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey.trim()}`,
    },
    body: JSON.stringify({
      query,
      limit,
      lang: 'en',
      country,
      scrapeOptions: { formats: ['markdown'] },
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    const msg = data?.error || data?.message || `Firecrawl search failed (${res.status})`;
    throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
  }

  if (data.success === false) {
    throw new Error(data.error || 'Firecrawl search returned success=false');
  }

  return normalizeSearchItems(data.data ?? data);
}

function dedupeLeads(leads, maxTotal) {
  const seen = new Set();
  const out = [];
  for (const lead of leads) {
    const key = `${lead.url}::${lead.title.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(lead);
    if (out.length >= maxTotal) break;
  }
  return out;
}

/**
 * Search US remote job listings on selected platforms via Firecrawl.
 * @param {string[]} keywords
 * @param {string} apiKey
 * @param {string[]} platformIds - keys from FIRECRAWL_PLATFORMS
 */
export async function searchFirecrawlJobs(
  keywords,
  apiKey,
  platformIds,
  { limitPerQuery = 8, maxTotal = 48, enrich = true, maxScrapes = 15 } = {}
) {
  if (!apiKey?.trim()) return [];

  const platforms = (platformIds || [])
    .map((id) => FIRECRAWL_PLATFORMS[id] && { id, ...FIRECRAWL_PLATFORMS[id] })
    .filter(Boolean);
  if (!platforms.length) return [];

  const terms = (keywords || []).map((k) => String(k).trim()).filter(Boolean).slice(0, 8);
  if (!terms.length) return [];

  const perQuery = Math.max(4, Math.min(limitPerQuery, 12));
  const jobs = [];

  for (const { id, platformName, buildQuery, country } of platforms) {
    for (const keyword of terms) {
      jobs.push({ id, keyword, platformName, query: buildQuery(keyword), country: country || 'us' });
    }
  }

  const results = await Promise.all(
    jobs.map(async ({ id, keyword, platformName, query, country }) => {
      try {
        const items = await firecrawlSearch(query, apiKey, perQuery, country);
        return items
          .map((item) => mapItemToLead(item, keyword, platformName))
          .filter(Boolean);
      } catch (err) {
        console.warn(`Firecrawl [${id}] "${keyword}":`, err.message);
        return [];
      }
    })
  );

  let leads = dedupeLeads(results.flat(), maxTotal);

  if (enrich && apiKey?.trim() && leads.length) {
    leads = await enrichScrapedLeads(leads, apiKey, { maxScrapes, maxCategoryExpands: 2 });
    leads = dedupeLeads(leads, maxTotal + 24);
  }

  return leads.map(({ _needsScrape, ...rest }) => rest);
}

/** @deprecated Use searchFirecrawlJobs with platformIds from sources */
export async function searchGoogleJobs(keywords, apiKey, options = {}) {
  return searchFirecrawlJobs(keywords, apiKey, ['google_jobs'], options);
}

export { getEnabledFirecrawlPlatformIds };
