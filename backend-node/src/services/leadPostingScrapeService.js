import {
  dedupeJobSkillsFields,
  pickBestJobTitle,
  resolveJobDisplayFields,
} from '../utils/jobLeadParse.js';
import { isJunkDescription, markdownToPlainText } from '../utils/textClean.js';
import { isCategoryListingUrl, shouldScrapeJobUrl } from '../utils/jobUrlUtils.js';
import { isListingPageLead } from '../utils/jobListingExtract.js';
import { enrichFromScrapeExport, enrichFromTextExport } from './jobEnrichmentService.js';

/**
 * Scrape a single job posting URL and return DB update fields.
 */
export async function scrapeLeadPostingDetails(lead, apiKey) {
  if (!apiKey?.trim()) {
    throw new Error('Add your Firecrawl API key in Settings → Scraper.');
  }
  const url = String(lead?.url || '').trim();
  if (!url) {
    throw new Error('This lead has no job posting URL. Add a listing link first.');
  }
  if (lead.platform === 'Google Maps') {
    throw new Error('Use Google Maps scrape for local businesses. This action is for job postings.');
  }
  if (isListingPageLead(lead) || isCategoryListingUrl(url)) {
    throw new Error(
      'This link looks like a search results page. Edit the lead and paste a single job posting URL.'
    );
  }

  let enriched;
  if (shouldScrapeJobUrl(url)) {
    enriched = await enrichFromScrapeExport(lead, apiKey);
  } else {
    enriched = enrichFromTextExport(lead);
  }

  const display = resolveJobDisplayFields({
    title: enriched.title,
    name: enriched.name,
    company: enriched.company,
    platform: enriched.platform || lead.platform,
    contact_name: enriched.contact_name,
    url: enriched.url || url,
  });
  const fields = dedupeJobSkillsFields(
    enriched.skills,
    enriched.tech_stack,
    enriched.notes
  );

  const budget = Number(enriched.budget_value) || 0;

  const title =
    pickBestJobTitle(
      [display.jobTitle, enriched.title, lead.title, lead.name],
      lead.platform || enriched.platform
    ) || display.jobTitle;

  let description = markdownToPlainText(enriched.description || '', 4000);
  if (isJunkDescription(description)) {
    description = !isJunkDescription(lead.description)
      ? markdownToPlainText(lead.description, 4000)
      : '';
  }

  const displayFinal = resolveJobDisplayFields({
    title,
    name: title,
    company: display.employer || enriched.company,
    platform: lead.platform || enriched.platform,
    contact_name: enriched.contact_name,
    url: enriched.url || url,
  });

  return {
    title: displayFinal.jobTitle,
    name: displayFinal.displayName,
    company: displayFinal.employer,
    role: displayFinal.role,
    description,
    notes: fields.notes,
    skills: fields.skills,
    tech_stack: fields.tech_stack,
    contact_email: enriched.contact_email || '',
    contact_phone: enriched.contact_phone || '',
    contact_name: enriched.contact_name || displayFinal.contact_name,
    pay_range: enriched.pay_range || '',
    job_duration: enriched.job_duration || '',
    budget_value: budget,
    value: budget || lead.value || 0,
    ai_score: enriched.ai_score ?? lead.ai_score ?? 0,
    category: enriched.category === 'listing' ? 'job' : enriched.category || lead.category,
    url: enriched.url || url,
  };
}
