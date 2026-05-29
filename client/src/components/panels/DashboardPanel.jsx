import { useMemo } from 'react';
import SprintWeekList from '../SprintWeekList';
import AlertBanner from '../ui/AlertBanner';
import EmptyState from '../ui/EmptyState';
import Icon from '../ui/Icon';
import PageHeader from '../ui/PageHeader';
import { DashboardPageSkeleton } from '../ui/PageSkeleton';
import Spinner from '../ui/Spinner';
import { useApp } from '../../context/AppContext';
import { useDailyBriefMutation } from '../../hooks/useDashboard';
import { TAB_PAGE_META, TAB_PAGE_TITLES } from '../../utils/pageTitle';
import {
  formatTimestamp,
  formatTodayDate,
  formatValue,
  normalizeAgentModels,
} from '../../utils/helpers';

const DASH_META = TAB_PAGE_META.dashboard;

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

function MetricTile({ icon, label, value, sub, tone }) {
  return (
    <div className={`dash-metric ${tone ? `dash-metric--${tone}` : ''}`}>
      <div className="dash-metric-top">
        <span className="dash-metric-icon" aria-hidden="true">
          <Icon name={icon} size={18} />
        </span>
        <span className="dash-metric-label">{label}</span>
      </div>
      <div className="dash-metric-value">{value}</div>
      <div className="dash-metric-sub">{sub}</div>
    </div>
  );
}

export default function DashboardPanel() {
  const {
    setActiveTab,
    setAiModalState,
    dashboard,
    insights,
    setupHealth,
    buildPlan,
    hotLeadCount,
    pipelineStages,
    recentActivity,
    agents,
    aiProvider,
    aiModel,
    aiReady,
    workspaceLoading,
    refreshWorkspace,
    settingsLoading,
  } = useApp();

  const hero = dashboard?.hero ?? null;
  const metrics = dashboard?.metrics ?? [];
  const dashInsights = insights?.length ? insights : dashboard?.insights ?? [];
  const priorities = dashboard?.priorities ?? [];
  const health = setupHealth ?? dashboard?.setupHealth ?? null;
  const maxStageCount = useMemo(
    () =>
      Math.max(
        1,
        ...(pipelineStages || []).map((s) => s.count ?? 0)
      ),
    [pipelineStages]
  );
  const isLoading = workspaceLoading || settingsLoading;
  const isFetching = false;
  const error = null;
  const refetchAll = refreshWorkspace;

  const dailyBrief = useDailyBriefMutation({
    aiProvider,
    aiModel,
    onModalUpdate: setAiModalState,
  });

  const activeAgentMeta = useMemo(
    () => (agents || []).find((a) => a.id === aiProvider),
    [agents, aiProvider]
  );
  const activeModelLabel = useMemo(() => {
    const models = normalizeAgentModels(activeAgentMeta?.models);
    const match = models.find((m) => m.id === aiModel);
    return match?.label || aiModel || activeAgentMeta?.default_model || '—';
  }, [activeAgentMeta, aiModel]);
  const activeProviderLabel =
    activeAgentMeta?.label ||
    (aiProvider === 'google'
      ? 'Google Gemini'
      : aiProvider === 'openai'
        ? 'OpenAI'
        : 'Anthropic');

  const aiDailyBrief = () => {
    dailyBrief.mutate();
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
              className="btn btn-ghost btn-sm"
              onClick={() => refetchAll()}
              disabled={isFetching}
              aria-busy={isFetching}
            >
              {isFetching ? (
                <Spinner size="sm" />
              ) : (
                <Icon name="refresh-cw" size={14} />
              )}
              {isFetching ? 'Refreshing…' : 'Refresh'}
            </button>
            <button
              type="button"
              className="btn btn-ai"
              onClick={aiDailyBrief}
              disabled={dailyBrief.isPending}
            >
              {dailyBrief.isPending ? (
                <Spinner size="sm" />
              ) : (
                <Icon name="sparkles" size={16} />
              )}
              {dailyBrief.isPending ? 'Generating…' : 'AI daily brief'}
            </button>
          </>
        }
      />

      <div className="content dashboard-content">
        {error && (
          <AlertBanner
            type="error"
            title="Could not load dashboard"
            message={error}
          />
        )}

        {isLoading ? (
          <DashboardPageSkeleton />
        ) : (
          <>
            {health && (
              <section className="dash-setup-health" aria-label="Workspace setup">
                <div className="dash-setup-health-chips">
                  <span
                    className={`dash-setup-chip${health.hasFocus ? ' is-ok' : ''}`}
                  >
                    <Icon name={health.hasFocus ? 'check' : 'target'} size={14} />
                    Market focus
                  </span>
                  <span
                    className={`dash-setup-chip${health.aiReady ? ' is-ok' : ''}`}
                  >
                    <Icon name={health.aiReady ? 'check' : 'sparkles'} size={14} />
                    AI connected
                  </span>
                  <span
                    className={`dash-setup-chip${health.hasLeads ? ' is-ok' : ''}`}
                  >
                    <Icon name={health.hasLeads ? 'check' : 'users'} size={14} />
                    Leads in pipeline
                  </span>
                  <span
                    className={`dash-setup-chip${health.hasOutreach ? ' is-ok' : ''}`}
                  >
                    <Icon name={health.hasOutreach ? 'check' : 'send'} size={14} />
                    Outreach logged
                  </span>
                </div>
                {!health.aiReady && (
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost dash-setup-cta"
                    onClick={() => setActiveTab('settings')}
                  >
                    Connect AI in Settings
                  </button>
                )}
              </section>
            )}

            <section className="dash-hero" aria-label="Today at a glance">
              <div className="dash-hero-copy">
                <p className="dash-hero-eyebrow">
                  {hero?.tagline ?? 'Growth OS · Lead Generation'}
                </p>
                <h1 className="dash-hero-title">
                  {hero?.headline ??
                    `You have ${hero?.leadCount ?? 0} lead${hero?.leadCount === 1 ? '' : 's'} in play`}
                </h1>
                <p className="dash-hero-desc">
                  {hero?.description ??
                    (hotLeadCount > 0
                      ? `${hotLeadCount} hot opportunit${hotLeadCount === 1 ? 'y' : 'ies'} need attention. Focus outreach and follow-ups today.`
                      : 'Add leads or run a scrape to populate your pipeline, then log outreach to track momentum.')}
                </p>
                {hero?.goal && (
                  <p className="dash-hero-goal">
                    <Icon name="target" size={14} />
                    Goal: {hero.goal}
                  </p>
                )}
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
                  className="btn btn-ai"
                  onClick={() => setActiveTab('leads')}
                >
                  <Icon name="globe" size={16} />
                  Fetch leads
                </button>
              </div>
            </section>

            <section className="dash-metrics" aria-label="Key metrics">
              {metrics.map((m) => (
                <MetricTile key={m.id} {...m} />
              ))}
            </section>

            {dashInsights.length > 0 && (
              <section className="dash-insights" aria-label="Workspace insights">
                {dashInsights.map((item) => (
                  <div
                    key={item.id}
                    className={`dash-insight${item.tone ? ` dash-insight--${item.tone}` : ''}`}
                  >
                    <span className="dash-insight-icon" aria-hidden="true">
                      <Icon name={item.icon} size={16} />
                    </span>
                    <div className="dash-insight-body">
                      <span className="dash-insight-label">{item.label}</span>
                      <span className="dash-insight-value">{item.value}</span>
                      <span className="dash-insight-sub">{item.sub}</span>
                    </div>
                  </div>
                ))}
              </section>
            )}

            <section className="dash-brief-section">
              <div className="dash-ai-agent-bar" role="status">
                <span className="dash-ai-agent-label">AI agent</span>
                <span
                  className={`dash-ai-agent-pill ${aiReady ? 'ready' : 'off'}`}
                  title={
                    aiReady
                      ? `${activeProviderLabel} · ${activeModelLabel}`
                      : 'Configure API key in Settings'
                  }
                >
                  {aiReady ? (
                    <>
                      <Icon name="sparkles" size={14} />
                      {activeProviderLabel} · <code>{aiModel || activeAgentMeta?.default_model}</code>
                    </>
                  ) : (
                    <>
                      <Icon name="alert-circle" size={14} />
                      Not configured — open Settings
                    </>
                  )}
                </span>
              </div>
              <div className="dash-brief-placeholder">
                <Icon name="sparkles" size={20} />
                <div>
                  <strong>AI daily brief</strong>
                  <p>
                    Uses <strong>{activeProviderLabel}</strong>
                    {aiModel ? (
                      <>
                        {' '}
                        (<code>{aiModel}</code>)
                      </>
                    ) : null}
                    . Opens in a modal when ready — live data from your pipeline
                    and outreach log.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-ai btn-sm"
                  onClick={aiDailyBrief}
                  disabled={dailyBrief.isPending}
                >
                  {dailyBrief.isPending ? 'Generating…' : 'Generate'}
                </button>
              </div>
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
                          style={{
                            width: `${(count / maxStageCount) * 100}%`,
                          }}
                        />
                      </div>
                      {value > 0 && (
                        <div className="dash-stage-value">
                          {formatValue(value)}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>

              <section className="card dash-card">
                <DashCardHeader
                  icon="circle-check"
                  title="Today's priorities"
                  hint="Suggested actions from live workspace data"
                />
                <ul className="dash-priority-list">
                  {priorities.map((item) => (
                    <li
                      key={item.id}
                      className={`dash-priority dash-priority--${item.tone}${item.action ? ' is-clickable' : ''}`}
                    >
                      {item.action ? (
                        <button
                          type="button"
                          className="dash-priority-btn"
                          onClick={() => setActiveTab(item.action)}
                        >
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
                          <Icon name="chevron-right" size={16} className="dash-priority-go" />
                        </button>
                      ) : (
                        <>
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
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            </div>

            <section className="card dash-card dash-sprint-card">
              <DashCardHeader
                icon="target"
                title="30-day sprint"
                hint="Progress tied to your KPI actuals"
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
                      <span
                        className={`dash-activity-dot ${a.dot}`}
                        aria-hidden="true"
                      />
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
