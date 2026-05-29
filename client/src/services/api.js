import { formatAiErrorMessage } from '../utils/aiErrors';
import { getApiBaseUrl } from './apiConfig';

function apiBase() {
  return getApiBaseUrl();
}

function v2Base() {
  return `${apiBase()}/v2`;
}

function v3Base() {
  return `${apiBase()}/v3`;
}

let authToken = null;
let workspaceId = null;

export function setApiAuth(token, wsId) {
  authToken = token || null;
  workspaceId = wsId != null ? Number(wsId) : null;
}

export function clearApiAuth() {
  authToken = null;
  workspaceId = null;
}

function buildHeaders(extra = {}) {
  const headers = { 'Content-Type': 'application/json', ...extra };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  if (workspaceId) headers['X-Workspace-Id'] = String(workspaceId);
  return headers;
}

async function request(path, options = {}, base = apiBase()) {
  const res = await fetch(`${base}${path}`, {
    headers: buildHeaders(options.headers),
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
    let message =
      data?.detail || data?.message || `Request failed (${res.status})`;
    if (typeof message !== 'string') message = JSON.stringify(message);
    throw new Error(formatAiErrorMessage(message));
  }

  return data;
}

function v2(path, options) {
  return request(path, options, v2Base());
}

function v3(path, options) {
  return request(path, options, v3Base());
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

export async function fetchScrapeKeywords() {
  const data = await request('/scrape/keywords');
  return data.keywords ?? [];
}

export async function runScraper({ keywords, maxKeywords } = {}) {
  if (keywords?.length) {
    return request('/scrape/run', {
      method: 'POST',
      body: JSON.stringify({ keywords }),
    });
  }
  const query =
    maxKeywords !== undefined && maxKeywords !== null
      ? `?max_keywords=${maxKeywords}`
      : '';
  return request(`/scrape/run${query}`, { method: 'POST' });
}

export async function approveLeads(ids) {
  return request('/leads/approve', {
    method: 'POST',
    body: JSON.stringify({ ids }),
  });
}

export async function restoreLead(id) {
  return request(`/leads/${id}/restore`, { method: 'POST' });
}

export async function getScraperStatus() {
  return request('/scrape/status');
}

export async function checkHealth() {
  return request('/health');
}

// —— v3 settings & agents ——

export async function fetchAgents() {
  const data = await v3('/agents');
  return data.agents ?? [];
}

/** Models your saved Google key can call (generateContent). */
export async function fetchGoogleModels() {
  const data = await v3('/google/models');
  return data.models ?? [];
}

export async function fetchSettings() {
  return v3('/settings');
}

export async function updateSettings(payload) {
  return v3('/settings', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function v3Health() {
  return v3('/health');
}

// —— v3 workspace (preferred) ——

export async function fetchWorkspace() {
  const data = await v3('/workspace');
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
  return v3('/dashboard');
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

export async function runAiAction(action, payload = {}, { provider, model } = {}) {
  const result = await v3('/ai/run', {
    method: 'POST',
    body: JSON.stringify({
      action,
      payload,
      ...(provider ? { provider } : {}),
      ...(model ? { model } : {}),
    }),
  });
  return result;
}

export const APP_VERSION = '3.0.0';
