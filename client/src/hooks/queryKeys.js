export const queryKeys = {
  workspace: ['workspace'],
  dashboard: ['dashboard'],
  settingsBundle: ['settings', 'bundle'],
  scraperStatus: ['scraper', 'status'],
  lead: (id) => ['lead', id],
  googleModels: ['google', 'models'],
  authMe: (token) => ['auth', 'me', token],
};
