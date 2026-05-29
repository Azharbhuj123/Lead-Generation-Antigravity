import { toPlainText } from './plainText';
import { isGoogleMapsLead } from './mapsLead';

export function isScrapedJobLead(lead) {
  if (!lead || isGoogleMapsLead(lead)) return false;
  const platforms = [
    'Indeed',
    'LinkedIn',
    'Upwork',
    'RemoteOK',
    'Remotive',
    'Arbeitnow',
    'Jobicy',
    'We Work Remotely',
    'FlexJobs',
    'Google Jobs',
  ];
  return platforms.includes(lead.platform);
}

export function getLeadHeadline(lead) {
  if (!lead) return 'Untitled';
  if (isGoogleMapsLead(lead)) return lead.name || lead.title || 'Business';

  const title = String(lead.title || '').trim();
  const name = String(lead.name || '').trim();
  const platform = String(lead.platform || '').trim();

  if (title && (!name || isPlatformName(name, platform))) return title;
  if (title && name && name !== title) return title;
  return title || name || 'Untitled';
}

export function isPlatformName(value, platform) {
  if (!value || !platform) return false;
  return String(value).trim().toLowerCase() === String(platform).trim().toLowerCase();
}

export function getLeadEmployer(lead) {
  if (!lead) return '';
  const company = String(lead.company || '').trim();
  if (!company || isPlatformName(company, lead.platform)) return '';
  return company;
}

export function getLeadSubtitle(lead) {
  if (!lead) return '';
  const employer = getLeadEmployer(lead);
  const platform = lead.platform || 'Manual';
  if (employer) return `${employer} · ${platform}`;
  return platform;
}

export function isRedundantRole(role) {
  const r = String(role || '').trim();
  if (!r) return true;
  const parts = r.split('·').map((p) => p.trim().toLowerCase());
  return parts.length === 2 && parts[0] === parts[1];
}

export function getJobSkillsDisplay(lead) {
  const skills = String(lead?.skills || '').trim();
  const tech = String(lead?.tech_stack || '').trim();
  if (skills && tech && skills.toLowerCase() !== tech.toLowerCase()) {
    return { label: 'Skills & tech', value: `${skills} · ${tech}` };
  }
  const single = skills || tech;
  if (!single) return null;
  return { label: 'Skills', value: single };
}

export function getJobNotesDisplay(lead) {
  const notes = toPlainText(lead?.notes || '').trim();
  if (!notes) return '';
  const skills = getJobSkillsDisplay(lead);
  if (skills && (notes === skills.value || notes === `Tech: ${skills.value}`)) {
    return '';
  }
  return notes;
}

export function leadInitialsFromHeadline(headline) {
  if (!headline) return '?';
  const parts = headline.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return headline.slice(0, 2).toUpperCase();
}
