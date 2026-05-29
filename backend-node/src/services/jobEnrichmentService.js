import { externalFetch } from '../utils/externalFetch.js';
import {
  extractJobLinksFromMarkdown,
  isCategoryListingUrl,
  shouldScrapeJobUrl,
} from '../utils/jobUrlUtils.js';
import { mergeParsedIntoLead, parseJobListingText } from '../utils/jobListingParser.js';

const FIRECRAWL_API = 'https://api.firecrawl.dev/v1';

async function firecrawlScrapeUrl(url, apiKey) {
  const res = await externalFetch(`${FIRECRAWL_API}/scrape`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey.trim()}`,
    },
    body: JSON.stringify({
      url,
      formats: ['markdown'],
      onlyMainContent: true,
      timeout: 45000,
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || data?.message || `Scrape failed (${res.status})`);
  }
  if (data.success === false) {
    throw new Error(data.error || 'Firecrawl scrape returned success=false');
  }

  const doc = data.data ?? data;
  return {
    markdown: doc.markdown || doc.content || '',
    metadata: doc.metadata || {},
  };
}

function enrichFromText(lead) {
  const text = [lead.description, lead.notes].filter(Boolean).join('\n\n');
  const parsed = parseJobListingText(text, {
    platform: lead.platform,
    title: lead.title,
  });
  return mergeParsedIntoLead(lead, parsed);
}

async function enrichFromScrape(lead, apiKey) {
  const { markdown, metadata } = await firecrawlScrapeUrl(lead.url, apiKey);
  const title =
    metadata.title || lead.title;
  const parsed = parseJobListingText(markdown, {
    platform: lead.platform,
    title,
  });
  return mergeParsedIntoLead(
    {
      ...lead,
      title: title || lead.title,
      description: markdown.slice(0, 4000),
    },
    parsed
  );
}

async function expandCategoryToJobs(lead, apiKey, keyword) {
  const { markdown } = await firecrawlScrapeUrl(lead.url, apiKey);
  const platformKey = (lead.platform || '').toLowerCase();
  const links = extractJobLinksFromMarkdown(markdown, platformKey.includes('upwork') ? 'upwork' : null);

  return links.map(({ url, title }) => ({
    url,
    title: title || `${keyword} job`.slice(0, 120),
    company: lead.company || lead.platform,
    description: '',
    platform: lead.platform,
    category: 'job',
    skills: keyword,
    country: lead.country || 'United States',
    _needsScrape: true,
  }));
}

/**
 * Enrich scraped leads: parse descriptions, scrape job pages for full details & contacts.
 */
export async function enrichScrapedLeads(leads, apiKey, { maxScrapes = 15, maxCategoryExpands = 3 } = {}) {
  if (!leads?.length) return [];

  let queue = leads.map((l) => ({ ...l }));
  const expanded = [];
  let categoryExpands = 0;

  if (apiKey?.trim()) {
    const nextQueue = [];
    for (const lead of queue) {
      if (
        lead.url &&
        isCategoryListingUrl(lead.url) &&
        categoryExpands < maxCategoryExpands
      ) {
        try {
          const jobs = await expandCategoryToJobs(lead, apiKey, lead.skills || '');
          if (jobs.length) {
            expanded.push(...jobs);
            categoryExpands += 1;
            continue;
          }
        } catch (err) {
          console.warn(`Category expand failed ${lead.url}:`, err.message);
        }
      }
      nextQueue.push(lead);
    }
    queue = [...nextQueue, ...expanded];
  }

  const textOnly = [];
  const toScrape = [];

  for (const lead of queue) {
    const fromSearch = lead.description?.length > 80;
    if (apiKey?.trim() && lead.url && (lead._needsScrape || shouldScrapeJobUrl(lead.url))) {
      if (!isCategoryListingUrl(lead.url)) toScrape.push(lead);
      else textOnly.push(enrichFromText(lead));
    } else if (fromSearch || lead.description) {
      textOnly.push(enrichFromText(lead));
    } else {
      textOnly.push(lead);
    }
  }

  const scrapeLimit = Math.min(toScrape.length, maxScrapes);
  const scrapeBatch = toScrape.slice(0, scrapeLimit);
  const scrapeRest = toScrape.slice(scrapeLimit).map(enrichFromText);

  const scraped = [];
  for (let i = 0; i < scrapeBatch.length; i += 2) {
    const chunk = scrapeBatch.slice(i, i + 2);
    const part = await Promise.all(
      chunk.map(async (lead) => {
        try {
          return await enrichFromScrape(lead, apiKey);
        } catch (err) {
          console.warn(`Job scrape failed ${lead.url}:`, err.message);
          return enrichFromText(lead);
        }
      })
    );
    scraped.push(...part);
  }

  const rest = toScrape.slice(scrapeLimit).map(enrichFromText);

  return [...textOnly, ...scraped, ...scrapeRest, ...rest].map((l) => {
    const { _needsScrape, ...clean } = l;
    return clean;
  });
}
