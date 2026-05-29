import { externalFetch } from '../utils/externalFetch.js';
import {
  detectPlatformFromUrl,
  isCategoryListingUrl,
  shouldScrapeJobUrl,
} from '../utils/jobUrlUtils.js';
import {
  isListingPageLead,
  parseJobsFromListingMarkdown,
} from '../utils/jobListingExtract.js';
import {
  companyFromJobUrl,
  extractTitleFromJobMarkdown,
  isPlatformOnlyTitle,
  parseTitleAndCompany,
  pickBestJobTitle,
  stripJobBoardSuffix,
} from '../utils/jobLeadParse.js';
import { mergeParsedIntoLead, parseJobListingText } from '../utils/jobListingParser.js';
import { isJunkDescription, markdownToPlainText } from '../utils/textClean.js';

const FIRECRAWL_API = 'https://api.firecrawl.dev/v1';

const PLATFORM_LABELS = {
  indeed: 'Indeed',
  linkedin: 'LinkedIn',
  upwork: 'Upwork',
  weworkremotely: 'We Work Remotely',
  flexjobs: 'FlexJobs',
};

function resolvePlatformName(lead) {
  if (lead.platform) return lead.platform;
  const id = detectPlatformFromUrl(lead.url);
  return (id && PLATFORM_LABELS[id]) || 'Web';
}

async function firecrawlScrapeUrl(url, apiKey) {
  let host = '';
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    /* ignore */
  }
  const isIndeed = host.includes('indeed.');

  const res = await externalFetch(`${FIRECRAWL_API}/scrape`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey.trim()}`,
    },
    body: JSON.stringify({
      url,
      formats: ['markdown'],
      onlyMainContent: !isIndeed,
      timeout: 55000,
      ...(isIndeed ? { waitFor: 3000 } : {}),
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
  const text = [lead.description, lead.source_markdown].filter(Boolean).join('\n\n');
  const parsed = parseJobListingText(text, {
    platform: lead.platform,
    title: lead.title,
  });
  return mergeParsedIntoLead(lead, parsed);
}

export function enrichFromTextExport(lead) {
  return enrichFromText(lead);
}

export async function enrichFromScrapeExport(lead, apiKey) {
  return enrichFromScrape(lead, apiKey);
}

function resolveScrapedTitle(metadata, markdown, fallback, platform) {
  const metaCandidates = [metadata?.title, metadata?.ogTitle]
    .map((t) => stripJobBoardSuffix(t))
    .filter(Boolean);

  for (const metaTitle of metaCandidates) {
    if (isListingPageLead({ title: metaTitle }) || isPlatformOnlyTitle(metaTitle, platform)) {
      continue;
    }
    const parsed = parseTitleAndCompany(metaTitle);
    const job = parsed.jobTitle || metaTitle;
    if (job && !isPlatformOnlyTitle(job, platform)) return job;
  }

  const fromMd = extractTitleFromJobMarkdown(markdown, platform);
  if (fromMd) return fromMd;

  const picked = pickBestJobTitle([fallback, leadTitleFromMarkdownH1(markdown)], platform);
  if (picked) return picked;

  const fb = stripJobBoardSuffix(fallback);
  if (fb && !isPlatformOnlyTitle(fb, platform) && !isListingPageLead({ title: fb })) return fb;
  return '';
}

function leadTitleFromMarkdownH1(markdown) {
  const h1 = markdown.match(/^#\s+(.+)$/m);
  if (h1?.[1] && !isListingPageLead({ title: h1[1] })) {
    return stripJobBoardSuffix(h1[1].trim());
  }
  return '';
}

async function enrichFromScrape(lead, apiKey) {
  const platform = resolvePlatformName(lead);

  const { markdown, metadata } = await firecrawlScrapeUrl(lead.url, apiKey);
  const rawTitle = resolveScrapedTitle(metadata, markdown, lead.title, platform);
  const parsed = parseTitleAndCompany(rawTitle || lead.title || '');
  const company =
    companyFromJobUrl(lead.url, platform) ||
    parsed.company ||
    lead.company ||
    '';

  const jobTitle =
    pickBestJobTitle(
      [parsed.jobTitle, rawTitle, extractTitleFromJobMarkdown(markdown, platform), lead.title],
      platform
    ) || 'Job opening';

  const parsedFields = parseJobListingText(markdown, {
    platform,
    title: jobTitle,
  });

  let description = markdownToPlainText(markdown, 4000);
  if (isJunkDescription(description)) {
    const fromParsed = markdownToPlainText(parsedFields.description, 4000);
    description = !isJunkDescription(fromParsed)
      ? fromParsed
      : !isJunkDescription(lead.description)
        ? markdownToPlainText(lead.description, 4000)
        : '';
  }

  return mergeParsedIntoLead(
    {
      ...lead,
      title: jobTitle.slice(0, 200),
      name: jobTitle.slice(0, 200),
      company: company.slice(0, 120),
      description,
      category: 'job',
      source_markdown: undefined,
    },
    parsedFields
  );
}

async function expandListingToJobs(lead, apiKey, keyword) {
  const platformId = detectPlatformFromUrl(lead.url);
  let markdown = lead.source_markdown || '';

  if (apiKey?.trim() && lead.url && isCategoryListingUrl(lead.url)) {
    try {
      const scraped = await firecrawlScrapeUrl(lead.url, apiKey);
      markdown = scraped.markdown || markdown;
    } catch (err) {
      console.warn(`Listing page scrape failed ${lead.url}:`, err.message);
    }
  }

  if (!markdown && lead.description) {
    markdown = lead.description;
  }

  return parseJobsFromListingMarkdown(markdown, {
    platform: lead.platform,
    keyword: keyword || lead.search_keyword || lead.skills || '',
    searchUrl: lead.url,
  });
}

/**
 * Enrich scraped leads: expand search pages → individual jobs, scrape each job page for pay & contact.
 */
export async function enrichScrapedLeads(
  leads,
  apiKey,
  { maxScrapes = 24, maxCategoryExpands = 8 } = {}
) {
  if (!leads?.length) return [];

  let queue = leads.map((l) => ({ ...l }));
  const expanded = [];
  let categoryExpands = 0;

  const nextQueue = [];
  for (const lead of queue) {
    const keyword = lead.search_keyword || lead.skills || '';
    const listing =
      isListingPageLead(lead) || (lead.url && isCategoryListingUrl(lead.url));

    if (listing && categoryExpands < maxCategoryExpands) {
      let jobs = [];

      if (lead.source_markdown && !lead.url) {
        jobs = parseJobsFromListingMarkdown(lead.source_markdown, {
          platform: lead.platform,
          keyword,
          searchUrl: '',
        });
      }

      if (!jobs.length) {
        try {
          jobs = await expandListingToJobs(lead, apiKey, keyword);
        } catch (err) {
          console.warn(`Listing expand failed:`, err.message);
        }
      }

      if (!jobs.length && lead.source_markdown) {
        jobs = parseJobsFromListingMarkdown(
          [lead.source_markdown, lead.description].filter(Boolean).join('\n'),
          { platform: lead.platform, keyword, searchUrl: lead.url }
        );
      }

      if (jobs.length) {
        expanded.push(...jobs);
        categoryExpands += 1;
        continue;
      }
    }

    if (!isListingPageLead(lead)) {
      nextQueue.push(lead);
    }
  }
  queue = [...nextQueue, ...expanded];

  const textOnly = [];
  const toScrape = [];

  for (const lead of queue) {
    if (isListingPageLead(lead)) continue;

    const richText =
      lead.source_markdown?.length > 80 || lead.description?.length > 80;

    if (apiKey?.trim() && lead.url && shouldScrapeJobUrl(lead.url)) {
      toScrape.push(lead);
    } else if (richText) {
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

  const rest = scrapeRest;

  return [...textOnly, ...scraped, ...rest]
    .filter((l) => !isListingPageLead(l))
    .map((l) => {
      const { _needsScrape, source_markdown, ...clean } = l;
      return clean;
    });
}
