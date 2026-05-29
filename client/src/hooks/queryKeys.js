export const queryKeys = {
  workspace: ['workspace'],
  dashboard: ['dashboard'],
  settingsBundle: ['settings', 'bundle'],
  scraperStatus: ['scraper', 'status'],
  scrapeKeywords: ['scrape', 'keywords'],
  health: ['health'],
  lead: (id) => ['lead', id],
  googleModels: ['google', 'models'],
  authMe: (token) => ['auth', 'me', token],
};
