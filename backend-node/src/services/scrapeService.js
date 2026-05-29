import { KEYWORDS, SCRAPE_UI_MAX_KEYWORDS } from '../config.js';
import { externalFetch } from '../utils/externalFetch.js';
import { parseScrapeSources } from '../data/settingsCatalog.js';
import {
  getEnabledFirecrawlJobPlatformIds,
} from '../data/firecrawlPlatforms.js';
import { mergeScrapeSourcesForRun } from '../data/scrapeSources.js';
import { searchFirecrawlJobs } from './firecrawlService.js';
import { searchGoogleMapsBusinesses } from './googleMapsScrapeService.js';
import { enrichScrapedLeads } from './jobEnrichmentService.js';
import { mergeParsedIntoLead, parseJobListingText } from '../utils/jobListingParser.js';
import {
  dedupeJobSkillsFields,
  resolveJobDisplayFields,
} from '../utils/jobLeadParse.js';
import { isListingPageLead } from '../utils/jobListingExtract.js';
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

function keywordMatchScore(text, terms) {
  const hay = (text || '').toLowerCase();
  let score = 0;
  for (const term of terms) {
    const t = String(term).toLowerCase().trim();
    if (!t) continue;
    if (hay.includes(t)) {
      score += 10;
      continue;
    }
    const words = t.split(/\s+/).filter((w) => w.length > 2);
    for (const w of words) {
      if (hay.includes(w)) score += 3;
    }
  }
  return score;
}

function normalizeMapsLead(raw) {
  const title = raw.title || raw.name || 'Business';
  const website = cleanMapsWebsite(raw.website || raw.url || '');
  const placeUrl = raw.place_url || extractMapsUrlFromNotes(raw.notes) || '';
  const listingUrl = website || placeUrl || '';
  const description = htmlToPlainText(raw.description || '', 2000);
  const category = raw.category || null;

  return {
    url: listingUrl,
    title,
    name: raw.contact_name || title,
    platform: 'Google Maps',
    company: raw.company || title,
    description,
    role: `Google Maps · ${raw.company || title}`,
    stage: 'New',
    value: 0,
    budget_value: 0,
    country: raw.country || raw.location || '',
    notes: placeUrl ? `Google Maps: ${placeUrl}` : '',
    ai_score: Number(raw.ai_score) || scoreLead(description, 0),
    category,
    urgency: null,
    skills: '',
    contact_email: raw.contact_email || '',
    contact_phone: raw.contact_phone || '',
    contact_name: raw.contact_name || title,
    pay_range: '',
    job_duration: '',
    tech_stack: '',
    proposal_sent: 'No',
    follow_up: '',
    review_status: 'pending',
  };
}

function cleanMapsWebsite(url) {
  const u = String(url || '').trim();
  if (!u || u.includes('google.com/maps')) return '';
  if (/storelocations?\.|\/store-?locations?\//i.test(u)) return '';
  return u;
}

function extractMapsUrlFromNotes(notes) {
  const m = String(notes || '').match(/Google Maps:\s*(https?:\/\/\S+)/i);
  return m ? m[1].trim() : '';
}

function normalizeLead(raw) {
  if (raw.platform === 'Google Maps') {
    return normalizeMapsLead(raw);
  }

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
  const platform = raw.platform || 'Web';
  const display = resolveJobDisplayFields({
    title: merged.title || title,
    name: raw.name,
    company: merged.company || raw.company,
    platform,
    contact_name: merged.contact_name,
    url: merged.url || raw.url,
  });
  const fields = dedupeJobSkillsFields(
    merged.skills || raw.skills || '',
    merged.tech_stack || '',
    merged.notes || raw.notes || ''
  );

  let notes = fields.notes;
  if (!notes && description) {
    const snippet = htmlToPlainText(description, 500);
    if (snippet.length > 24) notes = snippet;
  }

  return {
    url: merged.url || '',
    title: display.jobTitle,
    name: display.displayName,
    platform,
    company: display.employer,
    description: merged.description || description,
    role: display.role,
    stage: 'New',
    value: finalBudget,
    budget_value: finalBudget,
    country: raw.country || 'Remote',
    notes,
    ai_score: scoreLead(`${display.jobTitle} ${merged.description || description}`, finalBudget),
    category: raw.category || null,
    urgency: raw.urgency || null,
    skills: fields.skills,
    contact_email: merged.contact_email || '',
    contact_phone: merged.contact_phone || '',
    contact_name: merged.contact_name || display.contact_name,
    pay_range: merged.pay_range || '',
    job_duration: merged.job_duration || '',
    tech_stack: fields.tech_stack,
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
  { keywords, maxKeywords, settings, platforms, location, scrapeMode } = {}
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
  const mapsOnly = scrapeMode === 'maps' || scrapeMode === 'google_maps';
  const useGoogleMaps = mapsOnly || Boolean(sources.google_maps);
  const fcJobPlatforms = getEnabledFirecrawlJobPlatformIds(sources);

  if (useGoogleMaps && fcKey) {
    const loc = String(location || '').trim();
    if (!loc) {
      errors.push('Google Maps scrape requires a location (city, state, or region).');
    } else {
      scrapeTasks.push(
        searchGoogleMapsBusinesses(terms, loc, fcKey, {
          maxPerKeyword: 18,
          maxPlaceScrapes: 14,
        })
      );
    }
  } else if (useGoogleMaps && !fcKey) {
    errors.push('Google Maps requires a Firecrawl API key in Settings or .env');
  }

  if (!mapsOnly && fcJobPlatforms.length && fcKey) {
    scrapeTasks.push(
      searchFirecrawlJobs(terms, fcKey, fcJobPlatforms, {
        limitPerQuery: 10,
        maxTotal: 56,
        enrich: false,
      })
    );
  } else if (!mapsOnly && fcJobPlatforms.length && !fcKey) {
    errors.push(
      `Firecrawl job platforms skipped (${fcJobPlatforms.join(', ')}) — add Firecrawl API key in Settings or .env`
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

  const businessLeads = uniqueByUrlAndTitle(
    all.filter((l) => l.platform === 'Google Maps')
  );
  const jobPool = uniqueByUrlAndTitle(
    all.filter((l) => l.platform !== 'Google Maps')
  );

  const listingsRaw = businessLeads.length + jobPool.length;
  let filtered = [...businessLeads];

  let jobFiltered = jobPool.filter((lead) => {
    const hay = `${lead.title} ${lead.description} ${lead.company} ${lead.skills || ''} ${lead.tech_stack || ''}`;
    return matchesKeyword(hay, terms);
  });

  if (!jobFiltered.length && jobPool.length > 0 && terms.length) {
    jobFiltered = jobPool
      .map((lead) => {
        const hay = `${lead.title} ${lead.description} ${lead.company} ${lead.skills || ''} ${lead.tech_stack || ''}`;
        return { lead, score: keywordMatchScore(hay, terms) };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 30)
      .map((x) => x.lead);
  }

  filtered = uniqueByUrlAndTitle([...filtered, ...jobFiltered]);

  const listingsMatched = filtered.length;

  if (filtered.length) {
    const toEnrich = filtered.filter((l) => l.platform !== 'Google Maps');
    const mapsLeads = filtered.filter((l) => l.platform === 'Google Maps');
    let enrichedJobs = toEnrich;
    if (toEnrich.length && fcKey) {
      enrichedJobs = await enrichScrapedLeads(toEnrich, fcKey, {
        maxScrapes: 28,
        maxCategoryExpands: 8,
      });
      enrichedJobs = enrichedJobs.filter((lead) => {
        const hay = `${lead.title} ${lead.description} ${lead.company} ${lead.skills || ''} ${lead.tech_stack || ''}`;
        return matchesKeyword(hay, terms);
      });
    }
    filtered = uniqueByUrlAndTitle([...mapsLeads, ...enrichedJobs]);
  }

  filtered = filtered.filter((l) => !isListingPageLead(l));

  let newLeads = 0;
  let skippedDuplicates = 0;
  const pendingLeadIds = [];
  const pendingLeads = [];
  for (const raw of filtered) {
    const payload = normalizeLead(raw);
    if (await db.isDuplicate(payload.url, payload.title)) {
      skippedDuplicates += 1;
      continue;
    }
    const created = await db.addLead(payload);
    newLeads += 1;
    pendingLeadIds.push(created.id);
    pendingLeads.push(created);
  }

  return {
    new_leads: newLeads,
    listings_seen: filtered.length,
    listings_raw: listingsRaw,
    listings_matched: listingsMatched,
    skipped_duplicates: skippedDuplicates,
    keywords_used: terms.length,
    platforms_used: Object.entries(sources)
      .filter(([, on]) => on)
      .map(([k]) => k),
    pending_lead_ids: pendingLeadIds,
    pending_leads: pendingLeads,
    errors,
  };
}
