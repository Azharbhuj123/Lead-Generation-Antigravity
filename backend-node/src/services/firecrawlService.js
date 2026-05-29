const FIRECRAWL_API = 'https://api.firecrawl.dev/v1';

function normalizeSearchItems(data) {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  if (Array.isArray(data.web)) return data.web;
  if (Array.isArray(data.results)) return data.results;
  return [];
}

function mapItemToLead(item, keyword) {
  const url = item.url || item.link || item.sourceURL || '';
  const title =
    item.title ||
    item.metadata?.title ||
    (typeof item.markdown === 'string'
      ? item.markdown.split('\n').find((l) => l.trim())?.slice(0, 120)
      : '') ||
    'Job listing';
  const description =
    item.description ||
    item.metadata?.description ||
    (typeof item.markdown === 'string' ? item.markdown.slice(0, 4000) : '');

  if (!url && !title) return null;

  return {
    url: url || `https://www.google.com/search?q=${encodeURIComponent(`${keyword} remote jobs`)}`,
    title: String(title).trim().slice(0, 200),
    company: item.metadata?.siteName || item.metadata?.ogSiteName || 'Web',
    description: String(description).trim(),
    platform: 'Google Jobs',
    category: 'job',
    skills: keyword,
  };
}

async function firecrawlSearch(query, apiKey, limit = 12) {
  const res = await fetch(`${FIRECRAWL_API}/search`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey.trim()}`,
    },
    body: JSON.stringify({
      query,
      limit,
      lang: 'en',
      country: 'us',
      scrapeOptions: { formats: ['markdown'] },
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    const msg = data?.error || data?.message || `Firecrawl search failed (${res.status})`;
    throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
  }

  if (data.success === false) {
    throw new Error(data.error || 'Firecrawl search returned success=false');
  }

  return normalizeSearchItems(data.data ?? data);
}

/**
 * Search job listings via Firecrawl (Google-style queries per keyword).
 */
export async function searchGoogleJobs(keywords, apiKey, { limit = 12 } = {}) {
  if (!apiKey?.trim()) return [];

  const terms = (keywords || []).map((k) => String(k).trim()).filter(Boolean).slice(0, 8);
  if (!terms.length) return [];

  const perTerm = Math.max(5, Math.ceil(limit / terms.length));
  const tasks = terms.map((keyword) =>
    firecrawlSearch(`${keyword} remote job hiring`, apiKey, perTerm)
      .then((items) =>
        items
          .map((item) => mapItemToLead(item, keyword))
          .filter(Boolean)
      )
      .catch((err) => {
        console.warn(`Firecrawl search failed for "${keyword}":`, err.message);
        return [];
      })
  );

  const batches = await Promise.all(tasks);
  const seen = new Set();
  const leads = [];

  for (const batch of batches) {
    for (const lead of batch) {
      const key = `${lead.url}::${lead.title.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      leads.push(lead);
    }
  }

  return leads.slice(0, limit * 2);
}
