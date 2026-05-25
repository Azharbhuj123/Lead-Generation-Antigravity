export const STAGE_ORDER = [
  'New',
  'Contacted',
  'Interested',
  'Demo',
  'Proposal',
  'Closed Won',
  'Closed Lost',
];

export const PIPELINE_STAGES = [
  'New',
  'Contacted',
  'Interested',
  'Demo',
  'Proposal',
  'Closed Won',
];

export const BUILD_PLAN = [
  {
    week: 'Week 1',
    title: 'Foundation',
    focus:
      'Define ICP, build lead list of 50, sharpen 3 offers, create 5 outreach templates. Target: 10 outreach messages sent.',
    prog: 75,
  },
  {
    week: 'Week 2',
    title: 'Outreach Blitz',
    focus:
      'Send 30+ personalised messages daily. Post 3 content pieces. Book 3 demo calls. Log every interaction. Target: 3 demos booked.',
    prog: 35,
  },
  {
    week: 'Week 3',
    title: 'Convert',
    focus:
      'Run demos, send proposals, follow up at 48 hours. Publish 2 case studies. Close first deal. Target: 1 deal closed.',
    prog: 10,
  },
  {
    week: 'Week 4',
    title: 'Scale',
    focus:
      'Double down on highest reply-rate channel. Refine offer based on real objections. Close 2 more deals. Set month 2 targets.',
    prog: 0,
  },
];

export const TEMPLATES = [
  {
    title: 'Cold intro email',
    channel: 'Email',
    body: `Subject: Quick question about [clinic/product name]

Hi [Name],

I help health businesses in [city] add [outcome] without [painful thing].

I've worked with [similar company type] and helped them [specific result].

Would a 20-min call this week make sense?

— [Your name]`,
  },
  {
    title: 'LinkedIn DM (short)',
    channel: 'LinkedIn',
    body: `Hi [Name] — saw your work at [Company].

I help health teams with [specific outcome]. Would love to share how we did it for [similar client].

Worth a quick chat?`,
  },
  {
    title: 'Follow-up #1 (Day 3)',
    channel: 'Email',
    body: `Hi [Name],

Just following up on my note from [day]. Completely understand if the timing isn't right.

Happy to send a quick case study showing how we helped [similar company] with [outcome].

Worth 15 mins?`,
  },
  {
    title: 'Demo confirmation',
    channel: 'Email',
    body: `Hi [Name],

Looking forward to our call on [day] at [time].

I'll walk you through [specific feature/outcome] and answer any questions you have.

Speak soon!`,
  },
];

export const NAV_ITEMS = [
  {
    id: 'dashboard',
    icon: 'layout-dashboard',
    label: 'Dashboard',
    hint: 'Metrics & daily brief',
  },
  {
    id: 'leads',
    icon: 'users',
    label: 'Leads',
    hint: 'Pipeline & fetch',
    badge: true,
  },
  {
    id: 'outreach',
    icon: 'send',
    label: 'Outreach',
    hint: 'Messages & follow-ups',
  },
  {
    id: 'content',
    icon: 'sparkles',
    label: 'Content AI',
    hint: 'Ideas & drafts',
  },
  {
    id: 'offers',
    icon: 'package',
    label: 'Offers',
    hint: 'Packages & pricing',
  },
  {
    id: 'tracker',
    icon: 'bar-chart',
    label: 'Tracker',
    hint: 'KPIs & sprint',
  },
  {
    id: 'settings',
    icon: 'settings',
    label: 'Settings',
    hint: 'AI keys & integrations',
  },
];

export const INITIAL_STATE = {
  leads: [],
  outreach: [],
  customContent: [],
  aiIdeas: [],
  contentIdeas: [],
  offers: [],
  kpis: {},
  weeklyNotes: [],
};
