import { AI_AGENTS } from '../data/settingsCatalog.js';
import { externalFetch } from '../utils/externalFetch.js';

const GOOGLE_MODELS_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const FETCH_TIMEOUT_MS = 20_000;

function normalizeCatalogModel(entry) {
  if (typeof entry === 'string') {
    return { id: entry, label: entry };
  }
  const id = entry?.id ?? entry?.value ?? '';
  const label = entry?.label ?? entry?.name ?? id;
  return { id: String(id), label: String(label || id) };
}

export function getCatalogGoogleModels() {
  return (AI_AGENTS.google?.models || []).map(normalizeCatalogModel);
}

function formatFetchError(err) {
  if (!err) return 'Network error';
  if (err.name === 'AbortError') return 'Request timed out reaching Google';
  const cause = err.cause;
  if (cause?.code) {
    return cause.message ? `${cause.code}: ${cause.message}` : String(cause.code);
  }
  return err.message || 'Network error';
}

/**
 * List Gemini models from Google Generative Language API.
 * @throws {Error} when the API responds with an error payload
 */
export async function fetchLiveGoogleModels(apiKey) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const url = `${GOOGLE_MODELS_URL}?key=${encodeURIComponent(apiKey.trim())}`;
    const r = await externalFetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });

    let data = {};
    try {
      data = await r.json();
    } catch {
      data = {};
    }

    if (!r.ok) {
      const msg =
        data?.error?.message ||
        data?.error?.status ||
        `Google API error (${r.status})`;
      throw new Error(msg);
    }

    return (data.models || [])
      .filter((m) => m.name?.includes('gemini'))
      .map((m) => ({
        id: m.name.replace('models/', ''),
        label: m.displayName || m.name.replace('models/', ''),
      }));
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Live list when reachable; otherwise built-in catalog (Settings stays usable offline).
 */
export async function resolveGoogleModels(apiKey) {
  const catalog = getCatalogGoogleModels();
  if (!apiKey?.trim()) {
    return {
      models: catalog,
      source: 'catalog',
      warning: 'Save a Google API key in Settings to refresh the live model list.',
    };
  }

  try {
    const live = await fetchLiveGoogleModels(apiKey);
    if (!live.length) {
      return {
        models: catalog,
        source: 'catalog',
        warning: 'Google returned no Gemini models. Using built-in list.',
      };
    }
    return { models: live, source: 'google_api', warning: null };
  } catch (err) {
    return {
      models: catalog,
      source: 'catalog',
      warning: `Could not reach Google (${formatFetchError(err)}). Using built-in Gemini models.`,
    };
  }
}
