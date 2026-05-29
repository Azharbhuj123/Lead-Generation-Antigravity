import { useMemo, useState } from 'react';
import CustomSelect from '../ui/CustomSelect';
import Icon from '../ui/Icon';
import Spinner from '../ui/Spinner';
import { useApp } from '../../context/AppContext';
import { useOnboarding } from '../../hooks/useOnboarding';
import { normalizeAgentModels } from '../../utils/helpers';

const STEPS = [
  { id: 'welcome', title: 'Welcome' },
  { id: 'focus', title: 'Your market' },
  { id: 'ai', title: 'AI agent' },
  { id: 'launch', title: 'Launch' },
];

const FOCUS_PRESETS = [
  'HealthTech SaaS',
  'Digital health startups',
  'Medtech & devices',
  'Healthcare agencies',
  'B2B services',
];

export default function OnboardingScreen() {
  const { agents, settingsSaving } = useApp();
  const { completeOnboarding, skipOnboarding, workspaceFocus, workspaceGoal } =
    useOnboarding();

  const [step, setStep] = useState(0);
  const [focus, setFocus] = useState(workspaceFocus || 'HealthTech SaaS');
  const [goal, setGoal] = useState(workspaceGoal || 'Book 5 qualified demos per month');
  const [provider, setProvider] = useState('anthropic');
  const [model, setModel] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [error, setError] = useState('');

  const agent = useMemo(
    () => (agents || []).find((a) => a.id === provider),
    [agents, provider]
  );

  const modelOptions = useMemo(() => {
    return normalizeAgentModels(agent?.models).map((m) => ({
      value: m.id,
      label: m.label,
    }));
  }, [agent]);

  const activeModel = model || modelOptions[0]?.value || agent?.default_model || '';

  const providerOptions = useMemo(
    () =>
      (agents || []).map((a) => ({
        value: a.id,
        label: a.label,
      })),
    [agents]
  );

  const busy = settingsSaving;
  const stepMeta = STEPS[step];
  const progress = ((step + 1) / STEPS.length) * 100;

  const goNext = () => setStep((s) => Math.min(s + 1, STEPS.length - 1));
  const goBack = () => setStep((s) => Math.max(s - 1, 0));

  const finish = async () => {
    setError('');
    try {
      const payload = {
        workspace_focus: focus.trim(),
        workspace_goal: goal.trim(),
        ai_provider: provider,
        ai_model: activeModel,
      };
      if (apiKey.trim()) {
        const keyField =
          provider === 'google'
            ? 'google_api_key'
            : provider === 'openai'
              ? 'openai_api_key'
              : 'anthropic_api_key';
        payload[keyField] = apiKey.trim();
      }
      await completeOnboarding(payload);
    } catch (e) {
      setError(e.message || 'Could not save setup');
    }
  };

  return (
    <div className="onboarding-shell">
      <div className="onboarding-card">
        <header className="onboarding-head">
          <div className="onboarding-brand">
            <span className="onboarding-logo" aria-hidden="true">
              <Icon name="sparkles" size={22} />
            </span>
            <div>
              <p className="onboarding-eyebrow">Growth OS</p>
              <h1 className="onboarding-title">Set up your lead engine</h1>
            </div>
          </div>
          <div className="onboarding-progress" aria-hidden="true">
            <div
              className="onboarding-progress-fill"
              style={{ width: `${progress}%` }}
            />
          </div>
          <ol className="onboarding-steps" aria-label="Setup progress">
            {STEPS.map((s, i) => (
              <li
                key={s.id}
                className={[
                  'onboarding-step-pill',
                  i === step && 'is-active',
                  i < step && 'is-done',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <span className="onboarding-step-num">{i + 1}</span>
                <span>{s.title}</span>
              </li>
            ))}
          </ol>
        </header>

        <div className="onboarding-body">
          {stepMeta.id === 'welcome' && (
            <>
              <h2 className="onboarding-step-title">
                Your command center for lead generation
              </h2>
              <p className="onboarding-step-desc">
                Growth OS helps you scrape prospects, approve a pipeline, run
                AI-powered outreach, publish authority content, and track KPIs —
                all in one workspace.
              </p>
              <ul className="onboarding-feature-list">
                <li>
                  <Icon name="globe" size={18} />
                  <div>
                    <strong>Scrape & approve leads</strong>
                    <span>RemoteOK, Remotive, Google Jobs, and more</span>
                  </div>
                </li>
                <li>
                  <Icon name="send" size={18} />
                  <div>
                    <strong>Outreach engine</strong>
                    <span>Templates, AI messages, and status tracking</span>
                  </div>
                </li>
                <li>
                  <Icon name="bar-chart" size={18} />
                  <div>
                    <strong>Live dashboard</strong>
                    <span>Pipeline, priorities, and sprint progress</span>
                  </div>
                </li>
              </ul>
            </>
          )}

          {stepMeta.id === 'focus' && (
            <>
              <h2 className="onboarding-step-title">Who are you selling to?</h2>
              <p className="onboarding-step-desc">
                We personalize your dashboard copy, priorities, and AI context
                around your niche.
              </p>
              <label className="onboarding-field">
                <span className="onboarding-label">Market focus</span>
                <input
                  className="onboarding-input"
                  value={focus}
                  onChange={(e) => setFocus(e.target.value)}
                  placeholder="e.g. HealthTech SaaS founders"
                />
              </label>
              <div className="onboarding-presets">
                {FOCUS_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`onboarding-preset${focus === preset ? ' is-active' : ''}`}
                    onClick={() => setFocus(preset)}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <label className="onboarding-field">
                <span className="onboarding-label">Monthly goal (optional)</span>
                <input
                  className="onboarding-input"
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  placeholder="e.g. 10 demos booked"
                />
              </label>
            </>
          )}

          {stepMeta.id === 'ai' && (
            <>
              <h2 className="onboarding-step-title">Connect your AI agent</h2>
              <p className="onboarding-step-desc">
                Powers daily briefs, outreach drafts, and content generation. You
                can add or change keys anytime in Settings.
              </p>
              <div className="onboarding-grid-2">
                <label className="onboarding-field">
                  <span className="onboarding-label">Provider</span>
                  <CustomSelect
                    value={provider}
                    onChange={(v) => {
                      setProvider(v);
                      setModel('');
                      setApiKey('');
                    }}
                    options={providerOptions}
                  />
                </label>
                <label className="onboarding-field">
                  <span className="onboarding-label">Model</span>
                  <CustomSelect
                    value={activeModel}
                    onChange={setModel}
                    options={modelOptions}
                    disabled={!modelOptions.length}
                  />
                </label>
              </div>
              <label className="onboarding-field">
                <span className="onboarding-label">API key (optional now)</span>
                <input
                  type="password"
                  className="onboarding-input"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="Paste key to enable AI on day one"
                  autoComplete="off"
                />
              </label>
            </>
          )}

          {stepMeta.id === 'launch' && (
            <>
              <h2 className="onboarding-step-title">You&apos;re ready to grow</h2>
              <p className="onboarding-step-desc">
                Your dashboard will show live pipeline analytics, personalized
                priorities, and next actions for{' '}
                <strong>{focus.trim() || 'your market'}</strong>.
              </p>
              <ul className="onboarding-checklist">
                <li>
                  <Icon name="check" size={16} />
                  Market focus saved
                </li>
                <li>
                  <Icon name="check" size={16} />
                  AI agent: {agent?.label || provider}
                  {activeModel ? ` · ${activeModel}` : ''}
                </li>
                <li>
                  <Icon name="check" size={16} />
                  Open Leads to run your first scrape
                </li>
              </ul>
            </>
          )}

          {error && <p className="onboarding-error">{error}</p>}
        </div>

        <footer className="onboarding-foot">
          <div className="onboarding-foot-left">
            {step > 0 ? (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={goBack}
                disabled={busy}
              >
                Back
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={skipOnboarding}
                disabled={busy}
              >
                Skip for now
              </button>
            )}
          </div>
          <div className="onboarding-foot-right">
            {step < STEPS.length - 1 ? (
              <button
                type="button"
                className="btn btn-accent"
                onClick={goNext}
                disabled={busy || (stepMeta.id === 'focus' && !focus.trim())}
              >
                Continue
                <Icon name="arrow-right" size={16} />
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-accent"
                onClick={finish}
                disabled={busy}
              >
                {busy ? <Spinner size="sm" /> : <Icon name="sparkles" size={16} />}
                {busy ? 'Saving…' : 'Open dashboard'}
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
