import { useMemo, useState } from 'react';
import AiResponseBox from '../AiResponseBox';
import SprintWeekList from '../SprintWeekList';
import AlertBanner from '../ui/AlertBanner';
import EmptyState from '../ui/EmptyState';
import Icon from '../ui/Icon';
import PageHeader from '../ui/PageHeader';
import { DashboardPageSkeleton } from '../ui/PageSkeleton';
import Spinner from '../ui/Spinner';
import { useApp } from '../../context/AppContext';
import { TAB_PAGE_META, TAB_PAGE_TITLES } from '../../utils/pageTitle';
import { formatTimestamp, formatTodayDate, formatValue } from '../../utils/helpers';

const DASH_META = TAB_PAGE_META.dashboard;

const OUTREACH_DAILY_TARGET = 10;

const STAGE_TONE = {
  New: 'tone-new',
  Contacted: 'tone-contacted',
  Interested: 'tone-hot',
  Demo: 'tone-demo',
  Proposal: 'tone-proposal',
  'Closed Won': 'tone-won',
};

function DashCardHeader({ icon, title, hint, action }) {
  return (
    <div className="dash-card-head">
      <div className="dash-card-head-main">
        {icon && (
          <span className="dash-card-icon" aria-hidden="true">
            <Icon name={icon} size={16} />
          </span>
        )}
        <div>
          <h2 className="dash-card-title">{title}</h2>
          {hint && <p className="dash-card-hint">{hint}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

function MetricTile({ icon, label, value, sub, tone, loading }) {
  return (
    <div className={`dash-metric ${tone ? `dash-metric--${tone}` : ''}`}>
      <div className="dash-metric-top">
        <span className="dash-metric-icon" aria-hidden="true">
          <Icon name={icon} size={18} />
        </span>
        <span className="dash-metric-label">{label}</span>
      </div>
      {loading ? (
        <div className="dash-metric-skeleton" aria-hidden="true" />
      ) : (
        <div className="dash-metric-value">{value}</div>
      )}
      <div className="dash-metric-sub">{sub}</div>
    </div>
  );
}

export default function DashboardPanel() {
  const {
    state,
    stats,
    pipelineStages,
    recentActivity,
    todayActions,
    buildPlan,
    askClaude,
    setActiveTab,
    leadsLoading,
    leadsError,
    hotLeadCount,
    triggerScraper,
    scraperRunning,
  } = useApp();

  const [brief, setBrief] = useState({ loading: false, content: '', active: false });

  const outreachSent = state.outreach.length;
  const outreachProgress = Math.min(
    100,
    Math.round((outreachSent / OUTREACH_DAILY_TARGET) * 100)
  );

  const maxStageCount = useMemo(
    () => Math.max(1, ...pipelineStages.map((s) => s.count)),
    [pipelineStages]
  );

  const metrics = useMemo(
    () => [
      {
        id: 'leads',
        icon: 'users',
        label: 'Total leads',
        value: state.leads.length,
        sub: 'Active in pipeline',
        tone: 'accent',
      },
      {
        id: 'outreach',
        icon: 'send',
        label: 'Outreach sent',
        value: outreachSent,
        sub: 'Messages logged',
        tone: 'blue',
      },
      {
        id: 'reply',
        icon: 'activity',
        label: 'Reply rate',
        value: `${stats.replyRate}%`,
        sub: `${stats.replies} positive replies`,
        tone: '',
      },
      {
        id: 'pipe',
        icon: 'dollar-sign',
        label: 'Pipeline value',
        value: `$${stats.pipeVal.toLocaleString()}`,
        sub: 'Excludes closed lost',
        tone: 'accent',
      },
    ],
    [state.leads.length, outreachSent, stats]
  );

  const priorities = useMemo(() => {
    const items = [
      {
        id: 'outreach',
        icon: 'send',
        tone: 'amber',
        title: `Send ${todayActions.remaining} outreach messages`,
        sub: `Daily target: ${OUTREACH_DAILY_TARGET} messages · ${outreachSent} logged so far`,
        progress: outreachProgress,
      },
      ...todayActions.followUps.map((f) => ({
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
    return items;
  }, [todayActions, outreachSent, outreachProgress]);

  const aiDailyBrief = async () => {
    setBrief({ loading: true, content: '', active: true });
    const prompt = `You are a senior growth advisor for a health tech business in Pakistan. Based on this data, give a sharp, actionable daily brief in 4-5 sentences. Be direct and specific.

Data:
- Total leads: ${state.leads.length}
- Hot leads (Interested/Demo/Proposal): ${hotLeadCount}
- Outreach sent: ${state.outreach.length}, replies: ${stats.replies}, reply rate: ${stats.replyRate}%
- Pipeline value: $${stats.pipeVal.toLocaleString()}
- Today's date: ${new Date().toDateString()}

Give: 1) What's the biggest opportunity right now, 2) The #1 action to take today, 3) One warning or risk to watch.`;

    try {
      const text = await askClaude(prompt);
      setBrief({ loading: false, content: text, active: true });
    } catch (e) {
      setBrief({
        loading: false,
        content: e.message || 'API error. Configure your Anthropic API key.',
        active: true,
      });
    }
  };

  return (
    <>
      <PageHeader
        className="dash-topbar"
        title={TAB_PAGE_TITLES.dashboard}
        subtitle={formatTodayDate()}
        icon={DASH_META.icon}
        eyebrow={DASH_META.eyebrow}
        actions={
          <>
            <button
              type="button"
              className="btn"
              onClick={() => setActiveTab('leads')}
            >
              <Icon name="users" size={16} />
              View leads
            </button>
            <button
              type="button"
              className="btn btn-ai"
              onClick={aiDailyBrief}
              disabled={brief.loading}
            >
              {brief.loading ? (
                <Spinner size="sm" />
              ) : (
                <Icon name="sparkles" size={16} />
              )}
              {brief.loading ? 'Generating…' : 'AI daily brief'}
            </button>
          </>
        }
      />

      <div className="content dashboard-content">
        {leadsError && (
          <AlertBanner
            type="error"
            title="Could not sync leads"
            message={leadsError}
          />
        )}

        {leadsLoading ? (
          <DashboardPageSkeleton />
        ) : (
          <>
        <section className="dash-hero" aria-label="Today at a glance">
          <div className="dash-hero-copy">
            <p className="dash-hero-eyebrow">Growth OS · HealthTech</p>
            <h1 className="dash-hero-title">
              {`You have ${state.leads.length} lead${state.leads.length === 1 ? '' : 's'} in play`}
            </h1>
            <p className="dash-hero-desc">
              {hotLeadCount > 0
                ? `${hotLeadCount} hot opportunit${hotLeadCount === 1 ? 'y' : 'ies'} need attention. Focus outreach and follow-ups today.`
                : 'Add leads or run a scrape to populate your pipeline, then log outreach to track momentum.'}
            </p>
          </div>
          <div className="dash-hero-actions">
            <button
              type="button"
              className="btn btn-accent"
              onClick={() => setActiveTab('leads')}
            >
              <Icon name="users" size={16} />
              Open pipeline
            </button>
            <button
              type="button"
              className="btn"
              onClick={triggerScraper}
              disabled={scraperRunning || leadsLoading}
            >
              {scraperRunning ? (
                <Spinner size="sm" />
              ) : (
                <Icon name="globe" size={16} />
              )}
              {scraperRunning ? 'Fetching…' : 'Fetch leads'}
            </button>
          </div>
        </section>

        <section className="dash-metrics" aria-label="Key metrics">
          {metrics.map((m) => (
            <MetricTile key={m.id} {...m} loading={false} />
          ))}
        </section>

        <section className="dash-brief-section">
          {!brief.active && !brief.loading && (
            <div className="dash-brief-placeholder">
              <Icon name="sparkles" size={20} />
              <div>
                <strong>AI daily brief</strong>
                <p>
                  Get a focused summary: top opportunity, #1 action today, and
                  one risk to watch.
                </p>
              </div>
              <button type="button" className="btn btn-ai btn-sm" onClick={aiDailyBrief}>
                Generate
              </button>
            </div>
          )}
          {(brief.active || brief.loading) && (
            <AiResponseBox
              label="AI daily brief"
              content={brief.content}
              loading={brief.loading}
              active={brief.active || brief.loading}
            />
          )}
        </section>

        <div className="dash-grid-2">
          <section className="card dash-card">
            <DashCardHeader
              icon="bar-chart"
              title="Pipeline stages"
              hint="Lead count and value per stage"
            />
            <div className="dash-pipeline">
              {pipelineStages.map(({ stage, count, value }) => (
                <div
                  key={stage}
                  className={`dash-stage ${STAGE_TONE[stage] || ''}`}
                >
                  <div className="dash-stage-head">
                    <span className="dash-stage-name">{stage}</span>
                    <span className="dash-stage-count">{count}</span>
                  </div>
                  <div className="dash-stage-bar" aria-hidden="true">
                    <div
                      className="dash-stage-fill"
                      style={{ width: `${(count / maxStageCount) * 100}%` }}
                    />
                  </div>
                  {value > 0 && (
                    <div className="dash-stage-value">{formatValue(value)}</div>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="card dash-card">
            <DashCardHeader
              icon="circle-check"
              title="Today's priorities"
              hint="Suggested actions for this sprint day"
            />
            <ul className="dash-priority-list">
              {priorities.map((item) => (
                <li key={item.id} className={`dash-priority dash-priority--${item.tone}`}>
                  <span className="dash-priority-icon" aria-hidden="true">
                    <Icon name={item.icon} size={16} />
                  </span>
                  <div className="dash-priority-body">
                    <div className="dash-priority-title">{item.title}</div>
                    <div className="dash-priority-sub">{item.sub}</div>
                    {typeof item.progress === 'number' && (
                      <div className="dash-priority-progress">
                        <div className="prog-wrap">
                          <div
                            className="prog-fill"
                            style={{ width: `${item.progress}%` }}
                          />
                        </div>
                        <span className="dash-priority-pct">
                          {item.progress}% of daily target
                        </span>
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <section className="card dash-card dash-sprint-card">
          <DashCardHeader
            icon="target"
            title="30-day sprint"
            hint="Week-by-week build plan progress"
          />
          <SprintWeekList items={buildPlan} />
        </section>

        <section className="card dash-card">
          <DashCardHeader
            icon="inbox"
            title="Recent activity"
            hint="Latest leads and outreach logged"
            action={
              recentActivity.length > 0 ? (
                <button
                  type="button"
                  className="btn btn-sm dash-link-btn"
                  onClick={() => setActiveTab('leads')}
                >
                  All leads
                  <Icon name="arrow-right" size={14} />
                </button>
              ) : null
            }
          />
          {recentActivity.length ? (
            <ul className="dash-activity-list">
              {recentActivity.map((a, i) => (
                <li key={i} className="dash-activity-item">
                  <span className={`dash-activity-dot ${a.dot}`} aria-hidden="true" />
                  <div className="dash-activity-body">
                    <div className="dash-activity-text">{a.text}</div>
                    <time className="dash-activity-time">
                      {formatTimestamp(a.ts)}
                    </time>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              iconName="users"
              title="No activity yet"
              description="Add your first lead or log outreach to see updates here."
            >
              <button
                type="button"
                className="btn btn-accent btn-sm"
                onClick={() => setActiveTab('leads')}
              >
                Go to leads
              </button>
            </EmptyState>
          )}
        </section>
          </>
        )}
      </div>
    </>
  );
}
