import {
  FIRECRAWL_PLATFORMS,
  getEnabledFirecrawlPlatformIds,
} from '../data/firecrawlPlatforms.js';

import { externalFetch } from '../utils/externalFetch.js';
import { isCategoryListingUrl, isJobDetailUrl } from '../utils/jobUrlUtils.js';
import { isSearchListingTitle } from '../utils/jobListingExtract.js';
import {
  companyFromJobUrl,
  isPlatformName,
  isPlatformOnlyTitle,
  parseTitleAndCompany,
  pickBestJobTitle,
  stripJobBoardSuffix,
} from '../utils/jobLeadParse.js';
import { markdownToPlainText } from '../utils/textClean.js';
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
  const rawTitle =
    item.title ||
    item.metadata?.title ||
    item.metadata?.ogTitle ||
    (typeof item.markdown === 'string'
      ? item.markdown.split('\n').find((l) => l.trim())?.slice(0, 120)
      : '') ||
    'Job listing';
  const description =
    item.description ||
    item.metadata?.description ||
    item.metadata?.ogDescription ||
    (typeof item.markdown === 'string' ? item.markdown.slice(0, 4000) : '');

  if (!url && !rawTitle) return null;

  const finalUrl =
    url ||
    `https://www.google.com/search?q=${encodeURIComponent(`${keyword} remote jobs USA`)}`;

  const cleanedTitle = stripJobBoardSuffix(String(rawTitle).trim());
  const parsed = parseTitleAndCompany(cleanedTitle);
  let company =
    companyFromJobUrl(finalUrl, platformName) ||
    item.metadata?.company ||
    parsed.company ||
    '';
  const metaSite = item.metadata?.siteName || item.metadata?.ogSiteName || '';
  if (!company && metaSite && !isPlatformName(metaSite, platformName)) {
    company = metaSite;
  }
  if (isPlatformName(company, platformName)) company = '';

  const jobTitle =
    pickBestJobTitle([parsed.jobTitle, cleanedTitle], platformName) ||
    parsed.jobTitle ||
    cleanedTitle;
  if (isPlatformOnlyTitle(jobTitle, platformName)) {
    return null;
  }
  const listing =
    isCategoryListingUrl(finalUrl) ||
    isSearchListingTitle(jobTitle) ||
    isSearchListingTitle(rawTitle);
  const markdown =
    typeof item.markdown === 'string' ? item.markdown : '';

  return {
    url: finalUrl,
    title: jobTitle.slice(0, 200),
    name: jobTitle.slice(0, 200),
    company: company.slice(0, 120),
    description: markdownToPlainText(String(description).trim(), 4000),
    platform: platformName,
    category: listing ? 'listing' : 'job',
    skills: '',
    search_keyword: keyword,
    country: 'United States',
    source_markdown: markdown.slice(0, 12000),
    _needsScrape: Boolean(
      url && !listing && (isJobDetailUrl(finalUrl) || markdown.length < 200)
    ),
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
  { limitPerQuery = 10, maxTotal = 56, enrich = true, maxScrapes = 24 } = {}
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
    leads = await enrichScrapedLeads(leads, apiKey, {
      maxScrapes,
      maxCategoryExpands: 8,
    });
    leads = dedupeLeads(leads, maxTotal + 32);
  }

  return leads.map(({ _needsScrape, ...rest }) => rest);
}

/** @deprecated Use searchFirecrawlJobs with platformIds from sources */
export async function searchGoogleJobs(keywords, apiKey, options = {}) {
  return searchFirecrawlJobs(keywords, apiKey, ['google_jobs'], options);
}

export { getEnabledFirecrawlPlatformIds };
