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

export async function runScraper({ keywords, maxKeywords } = {}) {
  if (keywords?.length) {
    return apiV1.post('/scrape/run', { keywords });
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
  return data.models ?? [];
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

export async function createOffer(offer) {
  return apiV2.post('/offers', offer);
}

export async function deleteOffer(id) {
  return apiV2.delete(`/offers/${id}`);
}

export async function updateKpiApi(key, { target, actual }) {
  return apiV2.patch(`/kpis/${encodeURIComponent(key)}`, { target, actual });
}

export async function createWeeklyNote(text) {
  return apiV2.post('/weekly-notes', { text });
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
