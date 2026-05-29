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

export function buildDashboard(workspace, profile = {}) {
  const allLeads = workspace.leads || [];
  const leads = allLeads.filter((l) => (l.review_status || 'approved') === 'approved');
  const outreach = workspace.outreach || [];
  const kpis = workspace.kpis || {};
  const focus = String(profile.workspace_focus || '').trim();
  const goal = String(profile.workspace_goal || '').trim();
  const aiReady = Boolean(profile.ai_ready);
  const onboardingDone = profile.onboarding_completed === 'true';
  const pendingLeads = allLeads.filter(
    (l) => (l.review_status || 'approved') === 'pending'
  ).length;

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

  const focusLabel = focus || 'your ICP';
  const priorities = [];

  if (pendingLeads > 0) {
    priorities.push({
      id: 'review-leads',
      icon: 'users',
      tone: 'blue',
      title: `Review ${pendingLeads} scraped lead${pendingLeads === 1 ? '' : 's'}`,
      sub: `Approve matches for ${focusLabel} before outreach`,
      action: 'leads',
    });
  }

  if (!aiReady) {
    priorities.push({
      id: 'setup-ai',
      icon: 'sparkles',
      tone: 'amber',
      title: 'Connect your AI provider',
      sub: 'Unlock daily briefs, outreach copy, and content generation',
      action: 'settings',
    });
  }

  if (leads.length === 0) {
    priorities.push({
      id: 'fetch-leads',
      icon: 'globe',
      tone: 'green',
      title: 'Run your first lead scrape',
      sub: `Pull remote roles aligned with ${focusLabel}`,
      action: 'leads',
    });
  }

  priorities.push({
    id: 'outreach',
    icon: 'send',
    tone: 'amber',
    title: `Send ${remaining} outreach messages`,
    sub: `Daily target: ${OUTREACH_DAILY_TARGET} messages · ${outreachSent} logged so far`,
    progress: outreachProgress,
    action: 'outreach',
  });

  for (const f of followUps) {
    priorities.push({
      id: `fu-${f.id}`,
      icon: 'target',
      tone: 'blue',
      title: `Follow up: ${f.name}`,
      sub: '3-day follow-up window is open',
      action: 'outreach',
    });
  }

  priorities.push({
    id: 'content',
    icon: 'sparkles',
    tone: 'green',
    title: 'Publish 1 content piece',
    sub: 'Consistency drives inbound leads for your pipeline',
    action: 'content',
  });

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
      tagline: focus ? `Growth OS · ${focus}` : 'Growth OS · Lead Generation',
      focus,
      goal,
      headline:
        leads.length > 0
          ? `You have ${leads.length} lead${leads.length === 1 ? '' : 's'} in play`
          : onboardingDone
            ? 'Your pipeline is ready to fill'
            : 'Welcome to your growth command center',
      description:
        hotLeadCount > 0
          ? `${hotLeadCount} hot opportunit${hotLeadCount === 1 ? 'y' : 'ies'} need attention — prioritize outreach and follow-ups today.`
          : leads.length > 0
            ? `Track pipeline, outreach, and content for ${focusLabel}${goal ? ` · Goal: ${goal}` : ''}.`
            : `Scrape leads, approve your list, and log outreach for ${focusLabel}.`,
    },
    insights: [
      {
        id: 'pipeline',
        icon: 'users',
        label: 'Active leads',
        value: String(leads.length),
        sub: pendingLeads ? `${pendingLeads} pending review` : 'Approved in pipeline',
        tone: leads.length > 0 ? 'accent' : '',
      },
      {
        id: 'outreach-today',
        icon: 'send',
        label: 'Outreach logged',
        value: String(outreachSent),
        sub: `${remaining} left to daily target`,
        tone: 'blue',
      },
      {
        id: 'replies',
        icon: 'activity',
        label: 'Positive replies',
        value: String(replies),
        sub: replyRate ? `${replyRate}% reply rate` : 'Log outreach to track',
        tone: replies > 0 ? 'accent' : '',
      },
      {
        id: 'content',
        icon: 'sparkles',
        label: 'Content published',
        value: String(Number(contentKpi.actual ?? 0)),
        sub: `Target ${Number(contentKpi.target ?? 20)} this period`,
        tone: '',
      },
    ],
    setupHealth: {
      onboardingDone,
      aiReady,
      hasLeads: leads.length > 0,
      hasOutreach: outreachSent > 0,
      hasFocus: Boolean(focus),
      pendingLeads,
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
