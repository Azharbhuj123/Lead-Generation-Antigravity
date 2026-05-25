const API_BASE = import.meta.env.VITE_API_URL || '/api';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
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
