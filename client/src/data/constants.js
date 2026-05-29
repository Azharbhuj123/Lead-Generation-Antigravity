export const STAGE_ORDER = [
  'New',
  'Contacted',
  'Interested',
  'Demo',
  'Proposal',
  'Closed Won',
  'Closed Lost',
];

export const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: 'layout-dashboard', hint: 'Command center' },
  { id: 'leads', label: 'Leads', icon: 'users', hint: 'Pipeline & scrape', badge: true },
  { id: 'outreach', label: 'Outreach', icon: 'send', hint: 'Messages & log' },
  { id: 'content', label: 'Content AI', icon: 'sparkles', hint: 'Ideas & drafts' },
  { id: 'offers', label: 'Offers', icon: 'package', hint: 'Positioning' },
  { id: 'tracker', label: 'Tracker', icon: 'bar-chart', hint: 'KPIs & sprint' },
  { id: 'settings', label: 'Settings', icon: 'settings', hint: 'API & workspace' },
];

export const INITIAL_STATE = {
  leads: [],
  outreach: [],
  offers: [],
  kpis: {},
  weeklyNotes: [],
  customContent: [],
  aiIdeas: [],
  contentIdeas: [],
  templates: [],
};

/** @deprecated Use templates from workspace API */
export const TEMPLATES = [];
