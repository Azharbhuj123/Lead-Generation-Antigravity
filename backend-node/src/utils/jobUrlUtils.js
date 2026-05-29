const PLATFORM_HOSTS = {
  upwork: 'upwork.com',
  linkedin: 'linkedin.com',
  indeed: 'indeed.com',
  weworkremotely: 'weworkremotely.com',
  flexjobs: 'flexjobs.com',
};

const JOB_PATH_PATTERNS = {
  upwork: [
    /\/jobs\/~[a-z0-9]+/i,
    /\/nx\/jobs\/view\//i,
    /\/ab\/jobs\/[^/]+\/details\//i,
  ],
  linkedin: [
    /\/jobs\/view\/\d+/i,
    /\/jobs\/view\/[^/?#]+/i,
    /currentJobId=\d+/i,
    /\/jobs\/collections\/[^/]+\/jobs\/\d+/i,
  ],
  indeed: [/\/viewjob\?/i, /\/rc\/clk\?/i, /\/job\//i],
  weworkremotely: [/\/remote-jobs\/.+\/.+/i, /\/list\/.+-job/i],
  flexjobs: [/\/job\//i, /\/remote-jobs\//i],
};

const CATEGORY_PATH_PATTERNS = {
  upwork: [
    /\/freelance-jobs\/?$/i,
    /\/freelance-jobs\/[^/~]+$/i,
    /\/nx\/search\/jobs/i,
    /\/cat\//i,
  ],
  linkedin: [
    /\/jobs\/search/i,
    /\/jobs\/[^/]+-jobs/i,
    /\/jobs\/[^/]+-jobs-/i,
    /\/jobs\/collections/i,
  ],
  indeed: [/\/jobs\?/i, /\/q-/i],
};

export function detectPlatformFromUrl(url) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    for (const [id, h] of Object.entries(PLATFORM_HOSTS)) {
      if (host.includes(h)) return id;
    }
  } catch {
    /* ignore */
  }
  return null;
}

export function isCategoryListingUrl(url) {
  if (!url) return false;
  const platform = detectPlatformFromUrl(url);
  if (!platform) return false;
  const patterns = CATEGORY_PATH_PATTERNS[platform] || [];
  return patterns.some((re) => re.test(url));
}

export function isJobDetailUrl(url) {
  if (!url) return false;
  const platform = detectPlatformFromUrl(url);
  if (platform) {
    const patterns = JOB_PATH_PATTERNS[platform] || [];
    if (patterns.some((re) => re.test(url))) return true;
    if (isCategoryListingUrl(url)) return false;
  }
  return /\/jobs?\//i.test(url) && !/\/jobs?\/?$/i.test(url) && !/search/i.test(url);
}

export function shouldScrapeJobUrl(url) {
  if (!url || !/^https?:\/\//i.test(url)) return false;
  if (isCategoryListingUrl(url)) return false;
  return isJobDetailUrl(url);
}

export function extractUrlsFromMarkdown(markdown) {
  const found = new Map();
  if (!markdown) return [];

  const mdRe = /\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/gi;
  let m;
  while ((m = mdRe.exec(markdown)) !== null) {
    const title = (m[1] || '').trim();
    const url = m[2].replace(/[.,;]+$/, '');
    if (!found.has(url)) found.set(url, title);
  }

  const plainRe = /https?:\/\/[^\s)\]"'<>]+/gi;
  while ((m = plainRe.exec(markdown)) !== null) {
    const url = m[0].replace(/[.,;]+$/, '');
    if (!found.has(url)) found.set(url, '');
  }

  return [...found.entries()].map(([url, title]) => ({ url, title }));
}

export function extractJobLinksFromMarkdown(markdown, platformHint) {
  return extractUrlsFromMarkdown(markdown)
    .filter(({ url }) => {
      const platform = detectPlatformFromUrl(url);
      if (platformHint && platform && platform !== platformHint) return false;
      return isJobDetailUrl(url);
    })
    .slice(0, 24);
}
