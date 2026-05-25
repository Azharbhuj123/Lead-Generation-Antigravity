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
  { id: 'dashboard', icon: '⬛', label: 'Dashboard' },
  { id: 'leads', icon: '◎', label: 'Leads', badge: true },
  { id: 'outreach', icon: '↗', label: 'Outreach' },
  { id: 'content', icon: '✦', label: 'Content AI' },
  { id: 'offers', icon: '◈', label: 'Offers' },
  { id: 'tracker', icon: '▦', label: 'Tracker' },
];

export const INITIAL_STATE = {
  leads: [
    {
      id: 1,
      name: 'Dr. Khalid Clinic',
      role: 'Private clinic owner',
      stage: 'Interested',
      value: 3000,
      notes: 'Wants patient booking system',
      added: Date.now() - 86400000 * 3,
    },
    {
      id: 2,
      name: 'TeleHealth PK',
      role: 'Digital health startup',
      stage: 'Demo',
      value: 8000,
      notes: 'Meeting Friday',
      added: Date.now() - 86400000 * 2,
    },
    {
      id: 3,
      name: 'NutriCare App',
      role: 'Wellness app co-founder',
      stage: 'Contacted',
      value: 2000,
      notes: '',
      added: Date.now() - 86400000,
    },
    {
      id: 4,
      name: 'MedSupply Co.',
      role: 'Supply chain manager',
      stage: 'New',
      value: 5000,
      notes: '',
      added: Date.now(),
    },
  ],
  outreach: [
    {
      id: 1,
      name: 'Dr. Khalid',
      channel: 'Email',
      status: 'Replied',
      note: 'Wants a demo Thursday',
      ts: Date.now() - 86400000 * 2,
    },
    {
      id: 2,
      name: 'TeleHealth PK',
      channel: 'LinkedIn DM',
      status: 'Meeting booked',
      note: 'Zoom set for Friday',
      ts: Date.now() - 86400000,
    },
    {
      id: 3,
      name: 'NutriCare App',
      channel: 'WhatsApp',
      status: 'Sent',
      note: '',
      ts: Date.now() - 3600000 * 5,
    },
  ],
  customContent: [],
  aiIdeas: [],
  offers: [
    {
      id: 1,
      name: 'Clinic Growth Sprint',
      who: 'Private clinic owners (5-20 staff)',
      outcome: 'Book 30 more patients/month using our digital intake system',
      price: 1500,
      type: 'One-time',
      featured: true,
    },
    {
      id: 2,
      name: 'HealthTech SaaS Audit',
      who: 'Early-stage health tech founders',
      outcome: 'Full PMF analysis + 3 quick-win optimisations delivered in 72hrs',
      price: 750,
      type: 'One-time',
      featured: false,
    },
    {
      id: 3,
      name: 'Growth Retainer',
      who: 'Health businesses ready to scale',
      outcome:
        'Monthly pipeline management, content & outreach execution — done for you',
      price: 2500,
      type: 'Monthly retainer',
      featured: false,
    },
  ],
  kpis: {
    'Leads generated': { target: 40, actual: 4 },
    'Outreach sent': { target: 100, actual: 3 },
    'Replies received': { target: 30, actual: 2 },
    'Demos booked': { target: 10, actual: 1 },
    'Deals closed': { target: 3, actual: 0 },
    'Revenue ($)': { target: 10000, actual: 0 },
    'Content published': { target: 20, actual: 1 },
  },
  weeklyNotes: [],
  nextId: 10,
};
