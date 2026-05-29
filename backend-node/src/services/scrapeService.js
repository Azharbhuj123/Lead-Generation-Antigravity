import { KEYWORDS, SCRAPE_UI_MAX_KEYWORDS } from '../config.js';
import { externalFetch } from '../utils/externalFetch.js';
import { parseScrapeSources } from '../data/settingsCatalog.js';
import { getEnabledFirecrawlPlatformIds } from '../data/firecrawlPlatforms.js';
import { mergeScrapeSourcesForRun } from '../data/scrapeSources.js';
import { searchFirecrawlJobs } from './firecrawlService.js';
import { enrichScrapedLeads } from './jobEnrichmentService.js';
import { mergeParsedIntoLead, parseJobListingText } from '../utils/jobListingParser.js';
import { htmlToPlainText } from '../utils/textClean.js';

const REMOTEOK_URL = 'https://remoteok.com/api';
const REMOTIVE_URL = 'https://remotive.com/api/remote-jobs';
const ARBEITNOW_URL = 'https://www.arbeitnow.com/api/job-board-api';
const JOBICY_URL = 'https://jobicy.com/api/v2/remote-jobs';

const HTTP_HEADERS = {
  'User-Agent': 'Growth-OS-Node-Scraper/1.0',
  Accept: 'application/json',
};

function scoreLead(text = '', budgetValue = 0) {
  const body = text.toLowerCase();
  let score = 45;
  for (const kw of ['ai', 'automation', 'workflow', 'crm', 'erp', 'dashboard', 'healthcare']) {
    if (body.includes(kw)) score += 8;
  }
  if (budgetValue >= 1000) score += 10;
  return Math.max(1, Math.min(99, score));
}

function uniqueByUrlAndTitle(leads) {
  const seen = new Set();
  const out = [];
  for (const lead of leads) {
    const key = `${lead.url || ''}::${(lead.title || '').toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(lead);
  }
  return out;
}

function matchesKeyword(text, terms) {
  const hay = (text || '').toLowerCase();
  return terms.some((k) => hay.includes(String(k).toLowerCase()));
}

function normalizeLead(raw) {
  const title = raw.title || 'Untitled';
  const description = htmlToPlainText(raw.description || '', 4000);
  const budgetValue = Number(raw.budget_value || 0);
  const parsed =
    raw.contact_email || raw.tech_stack
      ? raw
      : parseJobListingText(description, { platform: raw.platform, title });
  const merged = mergeParsedIntoLead(
    {
      url: raw.url || '',
      title,
      name: raw.contact_name || raw.company || title,
      platform: raw.platform || 'Web',
      company: raw.company || '',
      description,
      skills: raw.skills || '',
      country: raw.country || 'Remote',
      notes: raw.notes || '',
    },
    parsed
  );

  const finalBudget = Number(merged.budget_value || budgetValue) || budgetValue;

  return {
    url: merged.url || '',
    title: merged.title || title,
    name: merged.contact_name || merged.company || title,
    platform: raw.platform || 'Web',
    company: merged.company || raw.company || '',
    description: merged.description || description,
    role: `${raw.platform || 'Web'} · ${merged.company || merged.contact_name || 'Lead'}`,
    stage: 'New',
    value: finalBudget,
    budget_value: finalBudget,
    country: raw.country || 'Remote',
    notes: merged.notes || htmlToPlainText(description, 500),
    ai_score: scoreLead(`${title} ${merged.description || description}`, finalBudget),
    category: raw.category || null,
    urgency: raw.urgency || null,
    skills: merged.tech_stack || merged.skills || raw.skills || '',
    contact_email: merged.contact_email || '',
    contact_phone: merged.contact_phone || '',
    contact_name: merged.contact_name || '',
    pay_range: merged.pay_range || '',
    job_duration: merged.job_duration || '',
    tech_stack: merged.tech_stack || '',
    proposal_sent: 'No',
    follow_up: '',
    review_status: 'pending',
  };
}

async function fetchJson(url) {
  const res = await externalFetch(url, { headers: HTTP_HEADERS });
  if (!res.ok) {
    throw new Error(`Request failed (${res.status}) ${url}`);
  }
  return res.json();
}

async function scrapeRemoteOk() {
  const data = await fetchJson(REMOTEOK_URL);
  const rows = Array.isArray(data) ? data.slice(1) : [];
  return rows.map((x) => ({
    url: x.url || x.apply_url || '',
    title: x.position || x.title || 'RemoteOK Job',
    description: x.description || '',
    company: x.company || '',
    country: x.location || 'Remote',
    platform: 'RemoteOK',
    skills: Array.isArray(x.tags) ? x.tags.join(', ') : '',
  }));
}

async function scrapeRemotive() {
  const data = await fetchJson(REMOTIVE_URL);
  const rows = data.jobs || [];
  return rows.map((x) => ({
    url: x.url || '',
    title: x.title || 'Remotive Job',
    description: x.description || '',
    company: x.company_name || '',
    country: x.candidate_required_location || 'Remote',
    platform: 'Remotive',
    category: x.category || null,
    skills: Array.isArray(x.tags) ? x.tags.join(', ') : '',
  }));
}

async function scrapeArbeitnow() {
  const data = await fetchJson(ARBEITNOW_URL);
  const rows = data.data || [];
  return rows.map((x) => ({
    url: x.url || '',
    title: x.title || 'Arbeitnow Job',
    description: x.description || '',
    company: x.company_name || '',
    country: x.location || 'Remote',
    platform: 'Arbeitnow',
    category: x.job_types?.[0] || null,
    skills: Array.isArray(x.tags) ? x.tags.join(', ') : '',
  }));
}

async function scrapeJobicy() {
  const data = await fetchJson(JOBICY_URL);
  const rows = data.jobs || [];
  return rows.map((x) => ({
    url: x.url || '',
    title: x.jobTitle || x.title || 'Jobicy Job',
    description: x.jobExcerpt || x.jobDescription || '',
    company: x.companyName || '',
    country: x.jobGeo || 'Remote',
    platform: 'Jobicy',
    category: x.jobCategory || null,
    skills: Array.isArray(x.jobTags) ? x.jobTags.join(', ') : '',
  }));
}

export async function runScrapeWorkflow(
  db,
  { keywords, maxKeywords, settings, platforms } = {}
) {
  const terms = Array.isArray(keywords) && keywords.length
    ? keywords.map((k) => String(k).trim()).filter(Boolean)
    : KEYWORDS.slice(0, maxKeywords > 0 ? maxKeywords : (maxKeywords === 0 ? KEYWORDS.length : SCRAPE_UI_MAX_KEYWORDS));

  const sources = mergeScrapeSourcesForRun(
    parseScrapeSources(settings?.scrape_sources),
    platforms
  );
  const scrapeTasks = [];
  const errors = [];

  if (sources.remoteok) scrapeTasks.push(scrapeRemoteOk());
  if (sources.remotive) scrapeTasks.push(scrapeRemotive());
  if (sources.arbeitnow) scrapeTasks.push(scrapeArbeitnow());
  if (sources.jobicy) scrapeTasks.push(scrapeJobicy());

  const fcKey = String(settings?.firecrawl_api_key || process.env.FIRECRAWL_API_KEY || '').trim();
  const fcPlatforms = getEnabledFirecrawlPlatformIds(sources);
  if (fcPlatforms.length && fcKey) {
    scrapeTasks.push(
      searchFirecrawlJobs(terms, fcKey, fcPlatforms, {
        limitPerQuery: 8,
        maxTotal: 48,
        enrich: false,
      })
    );
  } else if (fcPlatforms.length && !fcKey) {
    errors.push(
      `Firecrawl platforms skipped (${fcPlatforms.join(', ')}) — add Firecrawl API key in Settings or .env`
    );
  }

  if (!scrapeTasks.length) {
    errors.push('No platforms selected — enable at least one source in the scrape modal.');
  }

  const jobs = await Promise.allSettled(scrapeTasks.length ? scrapeTasks : [Promise.resolve([])]);

  const all = [];
  for (const j of jobs) {
    if (j.status === 'fulfilled') all.push(...j.value);
    else errors.push(j.reason?.message || 'Unknown scrape error');
  }

  let filtered = uniqueByUrlAndTitle(all).filter((lead) => {
    const hay = `${lead.title} ${lead.description} ${lead.company} ${lead.skills || ''} ${lead.tech_stack || ''}`;
    return matchesKeyword(hay, terms);
  });

  if (filtered.length) {
    filtered = await enrichScrapedLeads(filtered, fcKey || '', {
      maxScrapes: fcKey ? 18 : 0,
      maxCategoryExpands: fcKey ? 3 : 0,
    });
    filtered = uniqueByUrlAndTitle(filtered).filter((lead) => {
      const hay = `${lead.title} ${lead.description} ${lead.company} ${lead.skills || ''} ${lead.tech_stack || ''}`;
      return matchesKeyword(hay, terms);
    });
  }

  let newLeads = 0;
  const pendingLeadIds = [];
  const pendingLeads = [];
  for (const raw of filtered) {
    const payload = normalizeLead(raw);
    if (await db.isDuplicate(payload.url, payload.title)) continue;
    const created = await db.addLead(payload);
    newLeads += 1;
    pendingLeadIds.push(created.id);
    pendingLeads.push(created);
  }

  return {
    new_leads: newLeads,
    listings_seen: filtered.length,
    keywords_used: terms.length,
    platforms_used: Object.entries(sources)
      .filter(([, on]) => on)
      .map(([k]) => k),
    pending_lead_ids: pendingLeadIds,
    pending_leads: pendingLeads,
    errors,
  };
}
