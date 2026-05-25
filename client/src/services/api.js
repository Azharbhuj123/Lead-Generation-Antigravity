const API_BASE = import.meta.env.VITE_API_URL || '/api';
const V2_BASE = `${API_BASE}/v2`;

async function request(path, options = {}, base = API_BASE) {
  const res = await fetch(`${base}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  });

  let data = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { detail: text };
    }
  }

  if (!res.ok) {
    const message =
      data?.detail || data?.message || `Request failed (${res.status})`;
    throw new Error(
      typeof message === 'string' ? message : JSON.stringify(message)
    );
  }

  return data;
}

function v2(path, options) {
  return request(path, options, V2_BASE);
}

// —— v1 leads & scraper (unchanged paths) ——

export async function fetchLeads() {
  const data = await request('/leads');
  return data.leads ?? [];
}

export async function fetchLead(id) {
  return request(`/leads/${id}`);
}

export async function createLead(lead) {
  return request('/leads', {
    method: 'POST',
    body: JSON.stringify(lead),
  });
}

export async function updateLead(id, updates) {
  return request(`/leads/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
}

export async function deleteLead(id) {
  return request(`/leads/${id}`, { method: 'DELETE' });
}

export async function runScraper(maxKeywords) {
  const query =
    maxKeywords !== undefined && maxKeywords !== null
      ? `?max_keywords=${maxKeywords}`
      : '';
  return request(`/scrape/run${query}`, { method: 'POST' });
}

export async function getScraperStatus() {
  return request('/scrape/status');
}

export async function checkHealth() {
  return request('/health');
}

// —— v2 workspace ——

export async function fetchWorkspace() {
  const data = await v2('/workspace');
  return {
    version: data.version,
    leads: data.leads ?? [],
    outreach: data.outreach ?? [],
    offers: data.offers ?? [],
    kpis: data.kpis ?? {},
    weeklyNotes: data.weeklyNotes ?? [],
    customContent: data.customContent ?? [],
    aiIdeas: data.aiIdeas ?? [],
    contentIdeas: data.contentIdeas ?? [],
  };
}

export async function fetchDashboard() {
  return v2('/dashboard');
}

export async function createOutreach(entry) {
  return v2('/outreach', {
    method: 'POST',
    body: JSON.stringify(entry),
  });
}

export async function deleteOutreach(id) {
  return v2(`/outreach/${id}`, { method: 'DELETE' });
}

export async function createOffer(offer) {
  return v2('/offers', {
    method: 'POST',
    body: JSON.stringify(offer),
  });
}

export async function deleteOffer(id) {
  return v2(`/offers/${id}`, { method: 'DELETE' });
}

export async function updateKpiApi(key, { target, actual }) {
  return v2(`/kpis/${encodeURIComponent(key)}`, {
    method: 'PATCH',
    body: JSON.stringify({ target, actual }),
  });
}

export async function createWeeklyNote(text) {
  return v2('/weekly-notes', {
    method: 'POST',
    body: JSON.stringify({ text }),
  });
}

export async function createContentIdea(text, format = 'LinkedIn post') {
  return v2('/content-ideas', {
    method: 'POST',
    body: JSON.stringify({ text, format }),
  });
}

export async function deleteContentIdea(id) {
  return v2(`/content-ideas/${id}`, { method: 'DELETE' });
}

export async function runAiAction(action, payload = {}) {
  const result = await v2('/ai/run', {
    method: 'POST',
    body: JSON.stringify({ action, payload }),
  });
  return result;
}

export const APP_VERSION = '2.0.0';
