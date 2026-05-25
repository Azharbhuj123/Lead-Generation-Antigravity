export const APP_VERSION = '3.0.0';
export const APP_NAME = 'Growth OS v3';

export const TAB_PAGE_TITLES = {
  dashboard: 'Command Center',
  leads: 'Lead Pipeline',
  outreach: 'Outreach Engine',
  content: 'Content AI',
  offers: 'Offer Positioning',
  tracker: 'Performance Tracker',
  settings: 'API Settings',
};

/** Default subtitle + icon per section (dashboard date is set in the panel). */
export const TAB_PAGE_META = {
  dashboard: { eyebrow: 'Dashboard', icon: 'calendar' },
  leads: {
    eyebrow: 'Leads',
    icon: 'users',
    subtitle: 'Approve scraped leads · pending, approved & deleted in PostgreSQL',
  },
  outreach: {
    eyebrow: 'Outreach',
    icon: 'send',
    subtitle: 'AI-crafted messages and activity tracking',
  },
  content: {
    eyebrow: 'Content',
    icon: 'sparkles',
    subtitle: 'Authority content for health tech growth',
  },
  offers: {
    eyebrow: 'Offers',
    icon: 'package',
    subtitle: 'Packages and promises that convert',
  },
  tracker: {
    eyebrow: 'Tracker',
    icon: 'bar-chart',
    subtitle: 'KPIs, sprint plan, and weekly coaching',
  },
  settings: {
    eyebrow: 'Settings',
    icon: 'settings',
    subtitle: 'AI providers, scraper limits, and notification integrations',
  },
};

export function getDocumentTitle(activeTab) {
  const page = TAB_PAGE_TITLES[activeTab] || 'Dashboard';
  return `${page} · ${APP_NAME}`;
}

export function setDocumentTitle(activeTab) {
  document.title = getDocumentTitle(activeTab);
}
