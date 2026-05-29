const FIRECRAWL_API = 'https://api.firecrawl.dev/v1';

/**
 * Search via Firecrawl and map job-like results to raw lead objects.
 */
export async function searchGoogleJobs(keywords, apiKey, { limit = 15 } = {}) {
  if (!apiKey?.trim()) return [];

  const query = keywords
    .slice(0, 3)
    .map((k) => `${k} remote jobs`)
    .join(' OR ');

  const res = await fetch(`${FIRECRAWL_API}/search`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey.trim()}`,
    },
    body: JSON.stringify({
      query,
      limit,
      scrapeOptions: { formats: ['markdown'] },
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || data?.message || `Firecrawl search failed (${res.status})`);
  }

  const items = data?.data || data?.results || [];
  const leads = [];

  for (const item of items) {
    const url = item.url || item.link || '';
    const title =
      item.title ||
      item.metadata?.title ||
      (typeof item.markdown === 'string' ? item.markdown.split('\n')[0].slice(0, 120) : '') ||
      'Job listing';
    const description =
      item.description ||
      item.metadata?.description ||
      (typeof item.markdown === 'string' ? item.markdown.slice(0, 2000) : '');

    if (!url && !title) continue;

    leads.push({
      url: url || `https://www.google.com/search?q=${encodeURIComponent(query)}`,
      title: String(title).trim().slice(0, 200),
      company: item.metadata?.siteName || 'Google Jobs',
      description: String(description).trim(),
      platform: 'Google Jobs',
      category: 'job',
    });
  }

  return leads;
}
