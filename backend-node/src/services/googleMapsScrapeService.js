import { externalFetch } from '../utils/externalFetch.js';
import {
  businessToLeadRow,
  enrichBusinessFromPlaceMarkdown,
  parseGoogleMapsMarkdown,
} from '../utils/googleMapsParser.js';

const FIRECRAWL_API = 'https://api.firecrawl.dev/v1';

async function firecrawlScrapeUrl(url, apiKey) {
  const res = await externalFetch(`${FIRECRAWL_API}/scrape`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey.trim()}`,
    },
    body: JSON.stringify({
      url,
      formats: ['markdown'],
      onlyMainContent: true,
      timeout: 60000,
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || data?.message || `Firecrawl scrape failed (${res.status})`);
  }
  if (data.success === false) {
    throw new Error(data.error || 'Firecrawl scrape returned success=false');
  }

  const doc = data.data ?? data;
  return {
    markdown: doc.markdown || doc.content || '',
    metadata: doc.metadata || {},
  };
}

async function firecrawlSearch(query, apiKey, limit = 10) {
  const res = await externalFetch(`${FIRECRAWL_API}/search`, {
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
    throw new Error(data?.error || data?.message || `Firecrawl search failed (${res.status})`);
  }
  if (data.success === false) {
    throw new Error(data.error || 'Firecrawl search returned success=false');
  }

  const items = data.data?.web || data.data?.results || data.data || [];
  return Array.isArray(items) ? items : [];
}

function dedupeBusinesses(list) {
  const seen = new Set();
  const out = [];
  for (const b of list) {
    const key = (b.placeUrl || `${b.name}::${b.address}`).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(b);
  }
  return out;
}

function mapsSearchUrl(keyword, location) {
  const q = `${keyword} in ${location}`.trim();
  return `https://www.google.com/maps/search/${encodeURIComponent(q)}`;
}

/**
 * Discover local businesses on Google Maps via Firecrawl (search page + place pages).
 * @param {string[]} keywords - business types / niches (e.g. "plumber", "dental clinic")
 * @param {string} location - city, region, or address
 * @param {string} apiKey - Firecrawl API key
 */
export async function searchGoogleMapsBusinesses(
  keywords,
  location,
  apiKey,
  { maxPerKeyword = 18, maxPlaceScrapes = 14 } = {}
) {
  if (!apiKey?.trim()) return [];
  const loc = String(location || '').trim();
  if (!loc) {
    throw new Error('Location is required for Google Maps business scrape.');
  }

  const terms = (keywords || []).map((k) => String(k).trim()).filter(Boolean).slice(0, 6);
  if (!terms.length) return [];

  const collected = [];

  for (const keyword of terms) {
    const searchUrl = mapsSearchUrl(keyword, loc);
    let markdown = '';

    try {
      const scraped = await firecrawlScrapeUrl(searchUrl, apiKey);
      markdown = scraped.markdown || '';
    } catch (err) {
      console.warn(`Google Maps scrape page "${keyword}":`, err.message);
    }

    let found = parseGoogleMapsMarkdown(markdown, { keyword, location: loc });

    if (found.length < 3) {
      try {
        const query = `"${keyword}" "${loc}" site:google.com/maps`;
        const items = await firecrawlSearch(query, apiKey, 8);
        for (const item of items) {
          const itemMd = item.markdown || item.description || '';
          const fromItem = parseGoogleMapsMarkdown(itemMd, { keyword, location: loc });
          if (fromItem.length) {
            found.push(...fromItem);
          } else if (item.url?.includes('google.com/maps')) {
            found.push({
              name: item.title || decodeURIComponent(item.url.split('/place/')[1] || keyword),
              placeUrl: item.url.split('?')[0],
              website: '',
              phone: '',
              email: '',
              address: loc,
              rating: '',
              category: keyword,
              location: loc,
              hours: '',
            });
          }
        }
      } catch (err) {
        console.warn(`Google Maps search fallback "${keyword}":`, err.message);
      }
    }

    collected.push(...found.slice(0, maxPerKeyword));
  }

  let businesses = dedupeBusinesses(collected).slice(0, maxPerKeyword * terms.length);

  const enrichLimit = Math.min(maxPlaceScrapes, businesses.length);
  for (let i = 0; i < enrichLimit; i += 1) {
    const biz = businesses[i];
    if (!biz.placeUrl) continue;
    try {
      const { markdown: placeMd } = await firecrawlScrapeUrl(biz.placeUrl, apiKey);
      enrichBusinessFromPlaceMarkdown(biz, placeMd);
      if (!biz.website && placeMd) {
        const siteMatch = placeMd.match(/\[(?:Website|Visit website)\]\((https?:\/\/[^)]+)\)/i);
        if (siteMatch) biz.website = siteMatch[1];
      }
    } catch (err) {
      console.warn(`Place enrich ${biz.name}:`, err.message);
    }
  }

  return businesses.map((b) => businessToLeadRow(b, b.category));
}
