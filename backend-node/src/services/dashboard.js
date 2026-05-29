import {
  APP_VERSION,
} from '../config.js';
import {
  BUILD_PLAN,
  HOT_STAGES,
  OUTREACH_DAILY_TARGET,
  PIPELINE_STAGES,
} from '../data/workspaceDefaults.js';

function pct(actual, target) {
  if (!target || target <= 0) return 0;
  return Math.min(100, Math.round((actual / target) * 100));
}

export function buildDashboard(workspace) {
  const allLeads = workspace.leads || [];
  const leads = allLeads.filter((l) => (l.review_status || 'approved') === 'approved');
  const outreach = workspace.outreach || [];
  const kpis = workspace.kpis || {};

  const replies = outreach.filter((o) =>
    ['Replied', 'Meeting booked'].includes(o.status)
  ).length;
  const outreachSent = outreach.length;
  const replyRate = outreachSent ? Math.round((replies / outreachSent) * 100) : 0;
  const pipeVal = leads
    .filter((l) => l.stage !== 'Closed Lost')
    .reduce((sum, l) => sum + Number(l.value || 0), 0);
  const hotLeadCount = leads.filter((l) => HOT_STAGES.includes(l.stage)).length;

  const pipelineStages = [];
  let maxCount = 1;
  for (const stage of PIPELINE_STAGES) {
    const items = leads.filter((l) => l.stage === stage);
    const count = items.length;
    const value = items.reduce((s, l) => s + Number(l.value || 0), 0);
    maxCount = Math.max(maxCount, count);
    pipelineStages.push({ stage, count, value });
  }

  const recentActivity = [];
  for (const o of outreach.slice(0, 20)) {
    recentActivity.push({
      ts: o.ts,
      text: `Outreach to ${o.name} via ${o.channel} — ${o.status}`,
      dot: 'act-blue',
    });
  }
  for (const l of leads.slice(0, 20)) {
    const val = l.value || 0;
    const valStr = val ? ` $${Number(val).toLocaleString()}` : '';
    recentActivity.push({
      ts: l.added,
      text: `Lead added: ${l.name} (${l.stage})${valStr}`,
      dot: 'act-green',
    });
  }
  recentActivity.sort((a, b) => (b.ts || 0) - (a.ts || 0));

  const followUps = outreach.filter((o) => o.status === 'Sent').slice(0, 2);
  const remaining = Math.max(0, OUTREACH_DAILY_TARGET - outreachSent);
  const outreachProgress = Math.min(
    100,
    Math.round((outreachSent / OUTREACH_DAILY_TARGET) * 100)
  );

  const priorities = [
    {
      id: 'outreach',
      icon: 'send',
      tone: 'amber',
      title: `Send ${remaining} outreach messages`,
      sub: `Daily target: ${OUTREACH_DAILY_TARGET} messages · ${outreachSent} logged so far`,
      progress: outreachProgress,
    },
    ...followUps.map((f) => ({
      id: `fu-${f.id}`,
      icon: 'target',
      tone: 'blue',
      title: `Follow up: ${f.name}`,
      sub: '3-day follow-up window is open',
    })),
    {
      id: 'content',
      icon: 'sparkles',
      tone: 'green',
      title: 'Publish 1 content piece',
      sub: 'Consistency drives inbound leads',
    },
  ];

  const leadsKpi = kpis['Leads generated'] || {};
  const outreachKpi = kpis['Outreach sent'] || {};
  const demosKpi = kpis['Demos booked'] || {};
  const dealsKpi = kpis['Deals closed'] || {};
  const contentKpi = kpis['Content published'] || {};

  const weekTargets = [
    pct(leadsKpi.actual ?? leads.length, Math.max(leadsKpi.target ?? 40, 1)),
    pct(outreachKpi.actual ?? outreachSent, Math.max(outreachKpi.target ?? 30, 1)),
    pct(demosKpi.actual ?? 0, Math.max(demosKpi.target ?? 3, 1)),
    pct(dealsKpi.actual ?? 0, Math.max(dealsKpi.target ?? 2, 1)),
  ];

  const sprintWeeks = BUILD_PLAN.map((plan, i) => ({
    ...plan,
    prog: weekTargets[i] ?? 0,
  }));

  return {
    version: APP_VERSION,
    generatedAt: new Date().toISOString(),
    metrics: [
      { id: 'leads', icon: 'users', label: 'Total leads', value: String(leads.length), sub: 'Active in pipeline', tone: 'accent' },
      { id: 'outreach', icon: 'send', label: 'Outreach sent', value: String(outreachSent), sub: 'Messages logged', tone: 'blue' },
      { id: 'reply', icon: 'activity', label: 'Reply rate', value: `${replyRate}%`, sub: `${replies} positive replies`, tone: '' },
      { id: 'pipe', icon: 'dollar-sign', label: 'Pipeline value', value: `$${pipeVal.toLocaleString()}`, sub: 'Excludes closed lost', tone: 'accent' },
    ],
    stats: {
      replies,
      pipeVal,
      replyRate,
      outreachSent,
      outreachDailyTarget: OUTREACH_DAILY_TARGET,
      outreachProgress,
      remainingOutreach: remaining,
    },
    hero: {
      leadCount: leads.length,
      hotLeadCount,
      tagline: 'Growth OS · HealthTech',
    },
    pipelineStages,
    maxStageCount: maxCount,
    recentActivity: recentActivity.slice(0, 6),
    priorities,
    sprintWeeks,
    contentPublished: Number(contentKpi.actual ?? 0),
    contentTarget: Number(contentKpi.target ?? 20),
  };
}
