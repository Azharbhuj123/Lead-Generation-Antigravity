export const LEAD_STAGES = [
  'New',
  'Contacted',
  'Interested',
  'Demo',
  'Proposal',
  'Closed Won',
  'Closed Lost',
];

export const EMPTY_LEAD_FORM = {
  name: '',
  title: '',
  role: '',
  stage: 'New',
  value: '',
  notes: '',
  url: '',
  platform: 'Manual',
  company: '',
  description: '',
  ai_score: '',
  category: '',
  urgency: 'Normal',
  skills: '',
};

export function leadToForm(lead) {
  if (!lead) return { ...EMPTY_LEAD_FORM };
  return {
    name: lead.name || '',
    title: lead.title || lead.name || '',
    role: lead.role || '',
    stage: lead.stage || 'New',
    value: lead.value != null && lead.value !== '' ? String(lead.value) : '',
    notes: lead.notes || '',
    url: lead.url || '',
    platform: lead.platform || 'Manual',
    company: lead.company || '',
    description: lead.description || '',
    ai_score:
      lead.ai_score != null && lead.ai_score !== ''
        ? String(lead.ai_score)
        : '',
    category: lead.category || '',
    urgency: lead.urgency || 'Normal',
    skills: lead.skills || '',
  };
}

export function formToCreatePayload(form) {
  const name = form.name.trim();
  return {
    name,
    title: form.title.trim() || name,
    role: form.role.trim(),
    stage: form.stage,
    value: Number(form.value) || 0,
    notes: form.notes.trim(),
    url: form.url.trim() || null,
    platform: form.platform.trim() || 'Manual',
    company: form.company.trim() || null,
    description: form.description.trim() || null,
    ai_score: Number(form.ai_score) || 0,
    category: form.category.trim() || null,
    urgency: form.urgency.trim() || null,
    skills: form.skills.trim() || null,
  };
}

export function formToUpdatePayload(form) {
  const payload = formToCreatePayload(form);
  return payload;
}

export function filterAndSortLeads(leads, { search, stage, platform, sort }) {
  let result = [...leads];
  const q = search.trim().toLowerCase();

  if (q) {
    result = result.filter((l) => {
      const haystack = [
        l.name,
        l.title,
        l.role,
        l.notes,
        l.platform,
        l.company,
        l.description,
        l.category,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }

  if (stage && stage !== 'All') {
    result = result.filter((l) => l.stage === stage);
  }

  if (platform && platform !== 'All') {
    result = result.filter((l) => (l.platform || 'Manual') === platform);
  }

  switch (sort) {
    case 'oldest':
      result.sort((a, b) => (a.added || 0) - (b.added || 0));
      break;
    case 'value-high':
      result.sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0));
      break;
    case 'value-low':
      result.sort((a, b) => (Number(a.value) || 0) - (Number(b.value) || 0));
      break;
    case 'score-high':
      result.sort((a, b) => (b.ai_score || 0) - (a.ai_score || 0));
      break;
    case 'name':
      result.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
      break;
    case 'newest':
    default:
      result.sort((a, b) => (b.added || 0) - (a.added || 0));
      break;
  }

  return result;
}
