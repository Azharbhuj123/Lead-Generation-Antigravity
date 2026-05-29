import {
  apiV1,
  apiV2,
  apiV3,
  clearApiAuth,
  setApiAuth,
  syncApiClients,
} from './httpClient';

export { setApiAuth, clearApiAuth };

export function refreshApiBaseUrls() {
  syncApiClients();
}

// —— v1 leads & scraper ——

export async function fetchLeads() {
  const data = await apiV1.get('/leads');
  return data.leads ?? [];
}

export async function fetchLead(id) {
  return apiV1.get(`/leads/${id}`);
}

export async function createLead(lead) {
  return apiV1.post('/leads', lead);
}

export async function updateLead(id, updates) {
  return apiV1.patch(`/leads/${id}`, updates);
}

export async function deleteLead(id) {
  return apiV1.delete(`/leads/${id}`);
}

export async function fetchScrapeKeywords() {
  const data = await apiV1.get('/scrape/keywords');
  return data.keywords ?? [];
}

export async function runScraper({
  keywords,
  platforms,
  maxKeywords,
  location,
  scrapeMode,
} = {}) {
  if (keywords?.length) {
    return apiV1.post('/scrape/run', {
      keywords,
      ...(platforms?.length ? { platforms } : {}),
      ...(location ? { location } : {}),
      ...(scrapeMode ? { scrape_mode: scrapeMode } : {}),
    });
  }
  const params =
    maxKeywords !== undefined && maxKeywords !== null
      ? { max_keywords: maxKeywords }
      : undefined;
  return apiV1.post('/scrape/run', null, { params });
}

export async function approveLeads(ids) {
  return apiV1.post('/leads/approve', { ids });
}

export async function restoreLead(id) {
  return apiV1.post(`/leads/${id}/restore`);
}

export async function scrapeLeadPosting(id) {
  const data = await apiV1.post(`/leads/${id}/scrape-posting`);
  return data.lead;
}

export async function getScraperStatus() {
  return apiV1.get('/scrape/status');
}

export async function checkHealth() {
  return apiV1.get('/health');
}

// —— v3 settings & agents ——

export async function fetchAgents() {
  const data = await apiV3.get('/agents');
  return data.agents ?? [];
}

export async function fetchGoogleModels() {
  const data = await apiV3.get('/google/models');
  return {
    models: data.models ?? [],
    warning: data.warning ?? null,
    source: data.source ?? null,
  };
}

export async function fetchSettings() {
  return apiV3.get('/settings');
}

export async function updateSettings(payload) {
  return apiV3.put('/settings', payload);
}

export async function v3Health() {
  return apiV3.get('/health');
}

// —— v3 workspace ——

export async function fetchWorkspace() {
  const data = await apiV3.get('/workspace');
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
    templates: data.templates ?? [],
    contentDrafts: data.contentDrafts ?? [],
  };
}

export async function fetchDashboard() {
  return apiV3.get('/dashboard');
}

export async function createOutreach(entry) {
  return apiV2.post('/outreach', entry);
}

export async function deleteOutreach(id) {
  return apiV2.delete(`/outreach/${id}`);
}

export async function updateOutreach(id, updates) {
  return apiV2.patch(`/outreach/${id}`, updates);
}

export async function fetchTemplates() {
  const data = await apiV2.get('/templates');
  return data.templates ?? [];
}

export async function createTemplate(template) {
  return apiV2.post('/templates', template);
}

export async function updateTemplate(id, updates) {
  return apiV2.patch(`/templates/${id}`, updates);
}

export async function deleteTemplate(id) {
  return apiV2.delete(`/templates/${id}`);
}

export async function createOffer(offer) {
  return apiV2.post('/offers', offer);
}

export async function deleteOffer(id) {
  return apiV2.delete(`/offers/${id}`);
}

export async function updateOffer(id, updates) {
  return apiV2.patch(`/offers/${id}`, updates);
}

export async function updateKpiApi(key, { target, actual }) {
  return apiV2.patch(`/kpis/${encodeURIComponent(key)}`, { target, actual });
}

export async function createWeeklyNote(text) {
  return apiV2.post('/weekly-notes', { text });
}

export async function deleteWeeklyNote(ts) {
  return apiV2.delete(`/weekly-notes/${ts}`);
}

export async function fetchContentDrafts() {
  const data = await apiV2.get('/content-drafts');
  return data.drafts ?? [];
}

export async function createContentDraft(draft) {
  return apiV2.post('/content-drafts', draft);
}

export async function deleteContentDraft(id) {
  return apiV2.delete(`/content-drafts/${id}`);
}

export async function fetchAiHistory(limit = 50) {
  const data = await apiV2.get('/ai/history', { params: { limit } });
  return data.runs ?? [];
}

export async function fetchScrapeHistory() {
  const data = await apiV2.get('/scrape/history');
  return data.runs ?? [];
}

export async function createContentIdea(text, format = 'LinkedIn post') {
  return apiV2.post('/content-ideas', { text, format });
}

export async function deleteContentIdea(id) {
  return apiV2.delete(`/content-ideas/${id}`);
}

export async function runAiAction(action, payload = {}, { provider, model } = {}) {
  return apiV3.post('/ai/run', {
    action,
    payload,
    ...(provider ? { provider } : {}),
    ...(model ? { model } : {}),
  });
}

export const APP_VERSION = '3.0.0';
