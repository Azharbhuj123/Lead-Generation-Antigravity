import { markdownToPlainText } from './textClean.js';
const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const PHONE_RE =
  /(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/g;

const PAY_PATTERNS = [
  /\$[\d,]+(?:\.\d{2})?\s*[-–]\s*\$[\d,]+(?:\.\d{2})?\s*(?:a year|per year|an hour|per hour|\/yr|\/hr)/gi,
  /\$[\d,]+(?:\.\d{2})?\s*(?:\/\s*hr|\/hr|per hour|hourly|an hour)/gi,
  /\$[\d,]+(?:\.\d{2})?\s*(?:\/\s*mo|\/month|per month|a month)/gi,
  /\$[\d,]+(?:\.\d{2})?\s*(?:k|K)\b/g,
  /(?:from|up to)\s+\$[\d,]+(?:\.\d{2})?[^.\n]*/gi,
  /(?:budget|pay|rate|compensation|salary)[:\s]*\$[\d,]+(?:\.\d{2})?[^.\n]*/gi,
  /(?:hourly|fixed)[- ]?price[:\s]*\$[\d,]+[^.\n]*/gi,
  /(?:estimated pay|pay estimate)[:\s]*[^\n$]{0,30}\$[\d,]+[^.\n]*/gi,
];

const DURATION_PATTERNS = [
  /(?:duration|length|project length|timeline)[:\s]*([^\n.]{4,80})/i,
  /\b(\d+\s*[-–]?\s*\d*\s*(?:months?|weeks?|days?))\b/gi,
  /\b(?:less than|more than)?\s*\d+\s*months?\b/gi,
  /\bongoing\b/gi,
  /\blong[- ]term\b/gi,
];

const TECH_KEYWORDS = [
  'python', 'javascript', 'typescript', 'react', 'node.js', 'nodejs', 'vue',
  'angular', 'next.js', 'django', 'flask', 'fastapi', 'java', 'kotlin', 'go',
  'golang', 'rust', 'c#', '.net', 'php', 'laravel', 'ruby', 'rails', 'sql',
  'postgresql', 'mysql', 'mongodb', 'redis', 'aws', 'azure', 'gcp', 'docker',
  'kubernetes', 'terraform', 'power bi', 'tableau', 'salesforce', 'hubspot',
  'zapier', 'make.com', 'n8n', 'openai', 'gpt', 'llm', 'machine learning',
  'automation', 'rpa', 'selenium', 'playwright', 'api', 'rest', 'graphql',
  'figma', 'wordpress', 'shopify', 'stripe', 'excel', 'vba',
];

const JUNK_EMAIL_DOMAINS = new Set([
  'example.com', 'email.com', 'domain.com', 'sentry.io', 'wixpress.com',
  'upwork.com', 'linkedin.com', 'indeed.com', 'google.com', 'facebook.com',
]);

function cleanEmail(email) {
  const e = String(email).toLowerCase().trim();
  const domain = e.split('@')[1];
  if (!domain || JUNK_EMAIL_DOMAINS.has(domain)) return null;
  if (e.includes('noreply') || e.includes('no-reply')) return null;
  return e;
}

function uniqueStrings(arr, max = 8) {
  const seen = new Set();
  const out = [];
  for (const item of arr) {
    const key = String(item).toLowerCase().trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(String(item).trim());
    if (out.length >= max) break;
  }
  return out;
}

function extractEmails(text) {
  const matches = text.match(EMAIL_RE) || [];
  return uniqueStrings(matches.map(cleanEmail).filter(Boolean), 3);
}

function extractPhones(text) {
  const matches = text.match(PHONE_RE) || [];
  return uniqueStrings(matches, 2);
}

function extractPay(text) {
  const hits = [];
  for (const re of PAY_PATTERNS) {
    const m = text.match(re);
    if (m) hits.push(...m.slice(0, 2));
  }
  return uniqueStrings(hits, 2).join(' · ') || '';
}

function extractDuration(text) {
  for (const re of DURATION_PATTERNS) {
    const m = text.match(re);
    if (m) {
      const val = m[1] || m[0];
      if (val && String(val).trim().length < 80) return String(val).trim();
    }
  }
  return '';
}

function extractTechStack(text) {
  const lower = text.toLowerCase();
  const found = TECH_KEYWORDS.filter((kw) => lower.includes(kw));
  const skillsSection = text.match(
    /(?:skills?|technologies|tech stack|requirements)[:\s]*([^\n#]{10,400})/i
  );
  if (skillsSection) {
    const chunk = skillsSection[1].toLowerCase();
    for (const kw of TECH_KEYWORDS) {
      if (chunk.includes(kw) && !found.includes(kw)) found.push(kw);
    }
  }
  return uniqueStrings(
    found.map((k) => k.replace(/\b\w/g, (c) => c.toUpperCase())),
    12
  ).join(', ');
}

function extractBudgetNumber(text) {
  const hourly = text.match(/\$\s*([\d,]+(?:\.\d{2})?)\s*(?:\/\s*hr|\/hr|per hour)/i);
  if (hourly) return Number(hourly[1].replace(/,/g, '')) * 160;
  const fixed = text.match(/\$\s*([\d,]+(?:\.\d{2})?)\s*(?:k|K)\b/i);
  if (fixed) return Number(fixed[1].replace(/,/g, '')) * 1000;
  const plain = text.match(/\$\s*([\d,]{3,}(?:\.\d{2})?)/);
  if (plain) return Number(plain[1].replace(/,/g, ''));
  return 0;
}

function extractClientName(text, platform) {
  const patterns = [
    /(?:posted by|client|company|employer)[:\s]*([A-Z][^\n,.]{2,60})/i,
    /(?:about the client)[^\n]*\n+([A-Z][^\n]{2,50})/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m?.[1]) return m[1].trim().slice(0, 80);
  }
  if (platform === 'Upwork') {
    const m = text.match(/Payment verified[^\n]*\n+([^\n]+)/i);
    if (m?.[1] && m[1].length < 60) return m[1].trim();
  }
  return '';
}

/**
 * Parse job listing text (markdown or plain) into outreach-ready fields.
 */
export function parseJobListingText(text, { platform = '', title = '' } = {}) {
  const body = String(text || '').trim();
  if (!body) {
    return {
      contact_email: '',
      contact_phone: '',
      contact_name: '',
      pay_range: '',
      job_duration: '',
      tech_stack: '',
      budget_value: 0,
    };
  }

  const emails = extractEmails(body);
  const phones = extractPhones(body);
  const pay_range = extractPay(body);
  const job_duration = extractDuration(body);
  const tech_stack = extractTechStack(body);
  const budget_value = extractBudgetNumber(body);
  const contact_name = extractClientName(body, platform);

  return {
    contact_email: emails[0] || '',
    contact_emails: emails.join(', '),
    contact_phone: phones[0] || '',
    contact_name,
    pay_range,
    job_duration,
    tech_stack,
    budget_value,
    description: markdownToPlainText(body, 4000),
  };
}

export function mergeParsedIntoLead(lead, parsed) {
  const notesParts = [];
  if (parsed.contact_email) notesParts.push(`Email: ${parsed.contact_email}`);
  if (parsed.contact_emails && parsed.contact_emails !== parsed.contact_email) {
    notesParts.push(`Emails: ${parsed.contact_emails}`);
  }
  if (parsed.contact_phone) notesParts.push(`Phone: ${parsed.contact_phone}`);
  if (parsed.contact_name) notesParts.push(`Contact: ${parsed.contact_name}`);
  if (parsed.pay_range) notesParts.push(`Pay: ${parsed.pay_range}`);
  if (parsed.job_duration) notesParts.push(`Duration: ${parsed.job_duration}`);
  if (parsed.tech_stack) notesParts.push(`Tech: ${parsed.tech_stack}`);

  const isMaps = lead.platform === 'Google Maps';
  const keepNotes =
    lead.notes &&
    !String(lead.notes).startsWith('Google Maps:') &&
    !/^Duration:/m.test(lead.notes);
  const notes = notesParts.length
    ? notesParts.join('\n').slice(0, 2000)
    : isMaps
      ? lead.notes || ''
      : keepNotes
        ? String(lead.notes).slice(0, 2000)
        : '';

  const company =
    parsed.contact_name && parsed.contact_name !== lead.title
      ? parsed.contact_name
      : lead.company || '';

  return {
    ...lead,
    contact_email: parsed.contact_email || lead.contact_email || '',
    contact_phone: parsed.contact_phone || lead.contact_phone || '',
    contact_name: parsed.contact_name || lead.contact_name || '',
    pay_range: parsed.pay_range || lead.pay_range || '',
    job_duration: parsed.job_duration || lead.job_duration || '',
    tech_stack: parsed.tech_stack || lead.tech_stack || '',
    skills: parsed.tech_stack || lead.skills || '',
    budget_value: parsed.budget_value || lead.budget_value || 0,
    description:
      markdownToPlainText(parsed.description || lead.description || '', 4000) ||
      lead.description ||
      '',
    company,
    notes,
  };
}
