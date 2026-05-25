export const APP_NAME = 'Growth OS';

export const TAB_PAGE_TITLES = {
  dashboard: 'Command Center',
  leads: 'Lead Pipeline',
  outreach: 'Outreach Engine',
  content: 'Content AI',
  offers: 'Offer Positioning',
  tracker: 'Performance Tracker',
};

export function getDocumentTitle(activeTab) {
  const page = TAB_PAGE_TITLES[activeTab] || 'Dashboard';
  return `${page} · ${APP_NAME}`;
}

export function setDocumentTitle(activeTab) {
  document.title = getDocumentTitle(activeTab);
}
