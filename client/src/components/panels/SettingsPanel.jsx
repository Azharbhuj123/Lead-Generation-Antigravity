import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchAiHistory, fetchGoogleModels } from '../../services/api';
import { queryKeys } from '../../hooks/queryKeys';
import AlertBanner from '../ui/AlertBanner';
import CustomSelect from '../ui/CustomSelect';
import Icon from '../ui/Icon';
import PageHeader from '../ui/PageHeader';
import Spinner from '../ui/Spinner';
import { SettingsPageSkeleton } from '../ui/PageSkeleton';
import { useApp } from '../../context/AppContext';
import BackendSection from '../settings/BackendSection';
import WorkspaceSection from '../settings/WorkspaceSection';
import { normalizeAgentModels } from '../../utils/helpers';
import { TAB_PAGE_META, TAB_PAGE_TITLES } from '../../utils/pageTitle';
import {
  ALL_SCRAPE_SOURCES,
  API_SCRAPE_SOURCES,
  FIRECRAWL_SCRAPE_SOURCES,
  hasFirecrawlSourceSelected,
  parseScrapeSources,
} from '../../data/scrapeSources';
import { isSecretSaved as isSecretSavedUtil } from '../../utils/settingsSecrets';

const META = TAB_PAGE_META.settings;

const PROVIDER_LABELS = {
  anthropic: 'Anthropic (Claude)',
  openai: 'OpenAI',
  google: 'Google Gemini',
};

const DEPRECATED_GOOGLE_MODELS = new Set([
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-1.5-flash-8b',
  'gemini-1.5-flash-latest',
  'gemini-1.5-pro-latest',
]);

function normalizeGoogleModelId(modelId) {
  if (!modelId || !DEPRECATED_GOOGLE_MODELS.has(modelId)) return modelId;
  return 'gemini-2.5-flash';
}

const SECRET_FORM_KEYS = [
  'anthropic_api_key',
  'openai_api_key',
  'google_api_key',
  'firecrawl_api_key',
  'telegram_bot_token',
  'telegram_chat_id',
  'slack_webhook_url',
  'gmail_app_password',
];

const EMPTY_SETTINGS_FORM = {
  ai_provider: 'anthropic',
  ai_model: '',
  ai_max_tokens: '1200',
  scrape_ui_max_keywords: '5',
  google_sheet_id: '',
  notification_email: '',
  gmail_user: '',
  anthropic_api_key: '',
  openai_api_key: '',
  google_api_key: '',
  telegram_bot_token: '',
  telegram_chat_id: '',
  slack_webhook_url: '',
  gmail_app_password: '',
  firecrawl_api_key: '',
  scrape_sources: parseScrapeSources(null),
};

function buildSavePayload(form) {
  const payload = {
    ai_provider: form.ai_provider,
    ai_model: form.ai_model,
    ai_max_tokens: String(form.ai_max_tokens ?? ''),
    scrape_ui_max_keywords: String(form.scrape_ui_max_keywords ?? ''),
    google_sheet_id: String(form.google_sheet_id ?? ''),
    notification_email: String(form.notification_email ?? ''),
    gmail_user: String(form.gmail_user ?? ''),
    scrape_sources: JSON.stringify(form.scrape_sources || {}),
  };

  for (const key of SECRET_FORM_KEYS) {
    const value = String(form[key] ?? '').trim();
    if (!value) continue;
    if (/^•+$/.test(value) || value.startsWith('••••')) continue;
    payload[key] = value;
  }

  return payload;
}

function settingValue(settings, key) {
  const entry = settings?.[key];
  if (!entry) return '';
  return entry.value ?? '';
}

function SecretInput({ id, label, hint, saved, value, onChange, placeholder }) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="settings-field">
      <div className="settings-label-row">
        <label className="settings-label" htmlFor={id}>
          {label}
        </label>
        {saved && !value && (
          <span className="settings-saved-badge" title="A value is stored securely">
            <Icon name="check" size={12} />
            Saved
          </span>
        )}
      </div>
      {hint && <p className="settings-hint">{hint}</p>}
      <div className="settings-input-wrap">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          className="settings-input"
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete="off"
        />
        <button
          type="button"
          className="settings-input-toggle"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide value' : 'Show value'}
        >
          <Icon name={visible ? 'eye-off' : 'eye'} size={16} />
        </button>
      </div>
    </div>
  );
}

function TextInput({
  id,
  label,
  hint,
  value,
  onChange,
  type = 'text',
  placeholder,
}) {
  return (
    <div className="settings-field">
      <label className="settings-label" htmlFor={id}>
        {label}
      </label>
      {hint && <p className="settings-hint">{hint}</p>}
      <input
        id={id}
        type={type}
        className="settings-input settings-input-plain"
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
    </div>
  );
}

function SettingsSection({ icon, title, description, children, step }) {
  return (
    <section className="settings-section card">
      <header className="settings-section-head">
        <span className="settings-section-icon" aria-hidden="true">
          <Icon name={icon} size={18} />
        </span>
        <div className="settings-section-copy">
          {step && <span className="settings-step">Step {step}</span>}
          <h2 className="settings-section-title">{title}</h2>
          {description && (
            <p className="settings-section-desc">{description}</p>
          )}
        </div>
      </header>
      <div className="settings-section-body">{children}</div>
    </section>
  );
}

export default function SettingsPanel() {
  const {
    settings,
    settingsLoading,
    settingsRefreshing,
    settingsSaving,
    settingsError,
    agents,
    aiProvider,
    aiModel,
    saveSettings,
    refreshSettings,
    aiReady,
  } = useApp();

  const [form, setForm] = useState(EMPTY_SETTINGS_FORM);
  const [saveMessage, setSaveMessage] = useState(null);
  const [saveError, setSaveError] = useState(null);

  const syncForm = useCallback(() => {
    if (!settings) return;
    const provider =
      settingValue(settings, 'ai_provider') || aiProvider || 'anthropic';
    let model = settingValue(settings, 'ai_model') || aiModel || '';
    if (provider === 'google') {
      model = normalizeGoogleModelId(model);
    }
    setForm({
      ...EMPTY_SETTINGS_FORM,
      ai_provider: provider,
      ai_model: model,
      ai_max_tokens: settingValue(settings, 'ai_max_tokens') || '1200',
      scrape_ui_max_keywords:
        settingValue(settings, 'scrape_ui_max_keywords') || '5',
      google_sheet_id: settingValue(settings, 'google_sheet_id') || '',
      notification_email: settingValue(settings, 'notification_email') || '',
      gmail_user: settingValue(settings, 'gmail_user') || '',
      scrape_sources: parseScrapeSources(settingValue(settings, 'scrape_sources')),
    });
  }, [settings, aiProvider, aiModel]);

  useEffect(() => {
    syncForm();
  }, [syncForm]);

  const providerOptions = useMemo(
    () =>
      (agents || []).map((a) => ({
        value: a.id,
        label: a.label,
      })),
    [agents]
  );

  const googleKeySaved = isSecretSavedUtil(settings, 'google_api_key');

  const aiHistoryQuery = useQuery({
    queryKey: queryKeys.aiHistory,
    queryFn: () => fetchAiHistory(30),
    staleTime: 60_000,
  });

  const googleModelsQuery = useQuery({
    queryKey: queryKeys.googleModels,
    queryFn: fetchGoogleModels,
    enabled: form.ai_provider === 'google' && googleKeySaved,
    staleTime: 5 * 60_000,
  });

  const googleLiveModels = googleModelsQuery.data?.models ?? [];
  const googleModelsLoading = googleModelsQuery.isLoading;
  const googleModelsError = googleModelsQuery.error?.message ?? null;
  const googleModelsWarning = googleModelsQuery.data?.warning ?? null;

  const modelOptions = useMemo(() => {
    const agent = (agents || []).find((a) => a.id === form.ai_provider);
    const catalog = normalizeAgentModels(agent?.models);
    if (!catalog.length) return [];

    if (form.ai_provider === 'google' && googleLiveModels.length > 0) {
      const seen = new Set();
      const merged = [];
      for (const m of normalizeAgentModels(googleLiveModels)) {
        if (seen.has(m.id)) continue;
        seen.add(m.id);
        merged.push({ value: m.id, label: m.label });
      }
      for (const m of catalog) {
        if (seen.has(m.id)) continue;
        seen.add(m.id);
        merged.push({ value: m.id, label: m.label });
      }
      return merged;
    }

    return catalog.map((m) => ({ value: m.id, label: m.label }));
  }, [agents, form.ai_provider, googleLiveModels]);

  const activeAgent = (agents || []).find((a) => a.id === form.ai_provider);
  const providerLabel =
    PROVIDER_LABELS[form.ai_provider] || activeAgent?.label || 'AI';
  const activeModelLabel =
    modelOptions.find((m) => m.value === form.ai_model)?.label ||
    form.ai_model ||
    'Default';

  const onField = (name, value) => {
    setForm((f) => {
      const next = { ...f, [name]: value };
      if (name === 'ai_provider') {
        const agent = (agents || []).find((a) => a.id === value);
        next.ai_model = agent?.default_model || '';
      }
      return next;
    });
  };

  const formBusy = settingsSaving || settingsLoading || settingsRefreshing;

  const handleSave = async (e) => {
    e.preventDefault();
    if (formBusy) return;

    const payload = buildSavePayload(form);
    const activeKey = activeAgent?.key_field;
    const newKey = activeKey ? String(form[activeKey] ?? '').trim() : '';
    const hasNewActiveKey =
      newKey && !/^•+$/.test(newKey) && !newKey.startsWith('••••');

    if (activeKey && hasNewActiveKey && !payload[activeKey]) {
      setSaveError(
        `Could not send ${providerLabel} API key. Paste the full key again (no spaces or bullets).`
      );
      return;
    }

    setSaveError(null);
    setSaveMessage(null);
    try {
      const res = await saveSettings(payload);
      setSaveMessage('Settings saved securely to the database.');
      setForm((f) => ({
        ...f,
        ai_provider: res.active_provider || f.ai_provider,
        ai_model: res.active_model || f.ai_model,
        anthropic_api_key: '',
        openai_api_key: '',
        google_api_key: '',
        telegram_bot_token: '',
        telegram_chat_id: '',
        slack_webhook_url: '',
        gmail_app_password: '',
        firecrawl_api_key: '',
      }));
    } catch (err) {
      setSaveError(err.message || 'Failed to save settings');
    }
  };

  const secretPlaceholder = (key, emptyText) =>
    isSecretSavedUtil(settings, key)
      ? 'Leave empty to keep current key'
      : emptyText;

  if (settingsLoading && !settings) {
    return (
      <div className="panel-inner settings-panel">
        <PageHeader
          title={TAB_PAGE_TITLES.settings}
          eyebrow={META.eyebrow}
          icon={META.icon}
          subtitle={META.subtitle}
        />
        <SettingsPageSkeleton />
      </div>
    );
  }

  return (
    <div className="panel-inner settings-panel">
      <PageHeader
        title={TAB_PAGE_TITLES.settings}
        eyebrow={META.eyebrow}
        icon={META.icon}
        subtitle={META.subtitle}
        actions={
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => refreshSettings({ initial: false })}
            disabled={formBusy}
            aria-busy={settingsRefreshing}
          >
            {settingsRefreshing ? (
              <Spinner size="sm" />
            ) : (
              <Icon name="refresh-cw" size={14} />
            )}
            {settingsRefreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        }
      />

      <div className="settings-layout">
        <BackendSection />
        <WorkspaceSection />

        {settingsError && (
          <AlertBanner type="error" message={settingsError} />
        )}
        {saveError && <AlertBanner type="error" message={saveError} />}
        {saveMessage && (
          <AlertBanner
            type="success"
            message={saveMessage}
            autoDismissMs={5000}
            onDismiss={() => setSaveMessage(null)}
          />
        )}

        <div
          className={`settings-status-card ${aiReady ? 'is-ready' : 'is-off'}`}
          role="status"
        >
          <span className="settings-status-icon" aria-hidden="true">
            <Icon name={aiReady ? 'circle-check' : 'alert-circle'} size={22} />
          </span>
          <div className="settings-status-copy">
            <p className="settings-status-title">
              {aiReady ? 'AI agent connected' : 'AI agent not configured'}
            </p>
            <p className="settings-status-sub">
              {aiReady
                ? `${providerLabel} · ${activeModelLabel}`
                : 'Add an API key for your chosen provider, then save.'}
            </p>
          </div>
          <div className="settings-status-chips">
            <span className={`settings-chip ${aiReady ? 'on' : ''}`}>
              {aiReady ? 'Ready' : 'Setup needed'}
            </span>
          </div>
        </div>

        <form
          className={`settings-form ${formBusy ? 'settings-form--busy' : ''}`}
          onSubmit={handleSave}
        >
          <fieldset className="settings-form-fieldset" disabled={formBusy}>
          <SettingsSection
            step={1}
            icon="sparkles"
            title="AI agent"
            description="Pick the provider and model used across Dashboard, Outreach, and Content AI. Keys are encrypted in PostgreSQL."
          >
            <div className="settings-grid settings-grid-2">
              <div className="settings-field">
                <span className="settings-label">Provider</span>
                <CustomSelect
                  value={form.ai_provider || 'anthropic'}
                  onChange={(v) => onField('ai_provider', v)}
                  options={providerOptions}
                />
              </div>
              <div className="settings-field">
                <span className="settings-label">Model</span>
                <CustomSelect
                  value={form.ai_model || modelOptions[0]?.value || ''}
                  onChange={(v) => onField('ai_model', v)}
                  options={modelOptions}
                  disabled={!modelOptions.length}
                  placeholder={
                    modelOptions.length ? 'Select…' : 'No models for this provider'
                  }
                />
              </div>
              <TextInput
                id="ai_max_tokens"
                label="Max tokens per request"
                hint="Typical range: 800–2000"
                value={form.ai_max_tokens ?? ''}
                onChange={(v) => onField('ai_max_tokens', v)}
                type="number"
              />
            </div>

            {form.ai_provider === 'google' && activeAgent?.free_tier_note && (
              <AlertBanner
                type="info"
                title="Gemini free API (testing)"
                message={activeAgent.free_tier_note}
              />
            )}

            {form.ai_provider === 'google' && googleModelsLoading && (
              <div
                className="settings-hint settings-hint-inline"
                role="status"
                aria-live="polite"
              >
                <Spinner
                  size="sm"
                  label="Loading models from your Google API key…"
                />
              </div>
            )}
            {form.ai_provider === 'google' && googleModelsWarning && !googleModelsError && (
              <AlertBanner
                type="warning"
                title="Using built-in Gemini models"
                message={googleModelsWarning}
              />
            )}
            {form.ai_provider === 'google' && googleModelsError && (
              <AlertBanner
                type="warning"
                title="Could not load model list"
                message={googleModelsError}
              />
            )}

            <div className="settings-agents-catalog" aria-label="All AI agents">
              <p className="settings-subheading">All AI agents &amp; models</p>
              <p className="settings-hint">
                Every panel (Dashboard brief, Lead scoring, Outreach, Content, etc.)
                uses the active provider and model below.
              </p>
              <div className="settings-agents-grid">
                {(agents || []).map((agent) => {
                  const isActive = form.ai_provider === agent.id;
                  const keySaved = isSecretSavedUtil(settings, agent.key_field);
                  return (
                    <article
                      key={agent.id}
                      className={`settings-agent-card ${isActive ? 'active' : ''}`}
                    >
                      <header className="settings-agent-card-head">
                        <h3 className="settings-agent-card-title">{agent.label}</h3>
                        <div className="settings-agent-card-badges">
                          {isActive && (
                            <span className="settings-agent-badge active">Active</span>
                          )}
                          <span
                            className={`settings-agent-badge ${keySaved ? 'on' : ''}`}
                          >
                            {keySaved ? 'Key saved' : 'No key'}
                          </span>
                        </div>
                      </header>
                      {agent.free_tier_note && (
                        <p className="settings-agent-note">{agent.free_tier_note}</p>
                      )}
                      <p className="settings-agent-default">
                        Default:{' '}
                        <code>{agent.default_model}</code>
                      </p>
                      <ul className="settings-agent-models">
                        {normalizeAgentModels(agent.models).map((m) => (
                          <li key={m.id}>
                            <span>{m.label}</span>
                            <code>{m.id}</code>
                            {form.ai_model === m.id && isActive && (
                              <span className="settings-agent-model-pick">Selected</span>
                            )}
                          </li>
                        ))}
                      </ul>
                      {isActive && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => onField('ai_model', agent.default_model)}
                        >
                          Use default model
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>
            </div>

            <div className="settings-provider-keys">
              <p className="settings-subheading">API keys by provider</p>
              <div className="settings-keys-grid">
                {(agents || []).map((agent) => {
                  const field = agent.key_field;
                  const saved = isSecretSavedUtil(settings, field);
                  const isActive = form.ai_provider === agent.id;
                  return (
                    <div
                      key={agent.id}
                      className={`settings-key-card ${isActive ? 'active' : ''}`}
                    >
                      <div className="settings-key-card-head">
                        <span className="settings-key-card-name">
                          {agent.label}
                        </span>
                        <span
                          className={`settings-key-dot ${saved ? 'saved' : ''}`}
                          title={saved ? 'Key saved' : 'No key saved'}
                        />
                      </div>
                      <SecretInput
                        id={`key-${agent.id}`}
                        label={isActive ? 'Active provider key' : 'API key'}
                        saved={saved}
                        value={form[field] || ''}
                        onChange={(v) => onField(field, v)}
                        placeholder={secretPlaceholder(
                          field,
                          `Paste ${agent.label} key`
                        )}
                        hint={
                          isActive
                            ? 'Used for all AI actions until you switch provider.'
                            : undefined
                        }
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </SettingsSection>

          <SettingsSection
            step={2}
            icon="download"
            title="Scraper"
            description="Controls how many keywords run when you fetch leads. All leads are stored in your PostgreSQL database — view and edit them in the Leads tab."
          >
            <div className="settings-scraper">
              <div className="settings-scraper-limits">
                <TextInput
                  id="scrape_ui_max_keywords"
                  label="Keywords per platform (UI scrape)"
                  hint="Use 0 to search all configured keywords"
                  value={form.scrape_ui_max_keywords ?? ''}
                  onChange={(v) => onField('scrape_ui_max_keywords', v)}
                  type="number"
                />
              </div>

              <div className="settings-scraper-firecrawl">
                <SecretInput
                  id="firecrawl_api_key"
                  label="Firecrawl API key"
                  saved={isSecretSavedUtil(settings, 'firecrawl_api_key')}
                  value={form.firecrawl_api_key}
                  onChange={(v) => onField('firecrawl_api_key', v)}
                  placeholder={secretPlaceholder('firecrawl_api_key', 'fc-...')}
                  hint={
                    <>
                      Required for LinkedIn, Upwork, Indeed, and other Firecrawl platforms. Get a
                      key at{' '}
                      <a
                        href="https://firecrawl.dev"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="settings-link"
                      >
                        firecrawl.dev
                      </a>
                      .
                    </>
                  }
                />
              </div>

              <div className="settings-scraper-sources">
                <div className="settings-scraper-sources-head">
                  <p className="settings-group-label">Scrape sources</p>
                  <p className="settings-hint settings-scraper-sources-desc">
                    Default platforms when you scrape from Leads. You can override per run in the
                    scrape modal.
                  </p>
                  <div className="settings-scraper-sources-actions">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          scrape_sources: Object.fromEntries(
                            ALL_SCRAPE_SOURCES.map((s) => [s.key, true])
                          ),
                        }))
                      }
                    >
                      Select all
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          scrape_sources: Object.fromEntries(
                            ALL_SCRAPE_SOURCES.map((s) => [s.key, false])
                          ),
                        }))
                      }
                    >
                      Clear all
                    </button>
                  </div>
                </div>
                <p className="settings-group-label settings-scraper-subgroup">Job board APIs</p>
                <div
                  className="settings-scrape-source-grid"
                  role="group"
                  aria-label="API scrape sources"
                >
                  {API_SCRAPE_SOURCES.map((src) => {
                    const checked = Boolean(form.scrape_sources?.[src.key]);
                    return (
                      <label
                        key={src.key}
                        className={`settings-scrape-source-chip${checked ? ' is-on' : ''}`}
                      >
                        <span className="settings-scrape-source-chip-head">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setForm((f) => ({
                                ...f,
                                scrape_sources: {
                                  ...f.scrape_sources,
                                  [src.key]: e.target.checked,
                                },
                              }))
                            }
                          />
                          <span className="settings-scrape-source-chip-label">
                            {src.label}
                          </span>
                        </span>
                        {src.description && (
                          <span className="settings-scrape-source-chip-desc">
                            {src.description}
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
                <p className="settings-group-label settings-scraper-subgroup">
                  US remote (Firecrawl)
                </p>
                <div
                  className="settings-scrape-source-grid"
                  role="group"
                  aria-label="Firecrawl scrape sources"
                >
                  {FIRECRAWL_SCRAPE_SOURCES.map((src) => {
                    const checked = Boolean(form.scrape_sources?.[src.key]);
                    return (
                      <label
                        key={src.key}
                        className={`settings-scrape-source-chip settings-scrape-source-firecrawl${
                          checked ? ' is-on' : ''
                        }`}
                      >
                        <span className="settings-scrape-source-chip-head">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setForm((f) => ({
                                ...f,
                                scrape_sources: {
                                  ...f.scrape_sources,
                                  [src.key]: e.target.checked,
                                },
                              }))
                            }
                          />
                          <span className="settings-scrape-source-chip-label">
                            {src.label}
                          </span>
                        </span>
                        {src.description && (
                          <span className="settings-scrape-source-chip-desc">
                            {src.description}
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
                {hasFirecrawlSourceSelected(form.scrape_sources || {}) &&
                  !isSecretSavedUtil(settings, 'firecrawl_api_key') &&
                  !String(form.firecrawl_api_key || '').trim() && (
                    <AlertBanner
                      type="warning"
                      title="Firecrawl key needed"
                      message="One or more Firecrawl platforms are enabled but no API key is saved yet."
                    />
                  )}
              </div>
            </div>
          </SettingsSection>

          <SettingsSection
            step={3}
            icon="sparkles"
            title="AI history"
            description="Recent AI runs for this workspace (last 30)."
          >
            {aiHistoryQuery.isLoading ? (
              <Spinner size="sm" />
            ) : (aiHistoryQuery.data || []).length ? (
              <ul className="settings-ai-history">
                {(aiHistoryQuery.data || []).map((run) => (
                  <li key={run.id} className="settings-ai-history-item">
                    <strong>{run.label || run.action}</strong>
                    <span className="settings-ai-history-meta">
                      {run.provider} · {new Date(run.ts).toLocaleString()}
                    </span>
                    <p>{String(run.output_text || '').slice(0, 180)}…</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="settings-hint">No AI runs logged yet.</p>
            )}
          </SettingsSection>

          <SettingsSection
            step={4}
            icon="bell"
            title="Notifications"
            description="Optional alerts when high-value leads are found. Leave secrets empty to keep existing values."
          >
            <p className="settings-group-label">Telegram</p>
            <div className="settings-grid settings-grid-2">
              <SecretInput
                id="telegram_bot_token"
                label="Bot token"
                saved={isSecretSavedUtil(settings, 'telegram_bot_token')}
                value={form.telegram_bot_token}
                onChange={(v) => onField('telegram_bot_token', v)}
                placeholder={secretPlaceholder(
                  'telegram_bot_token',
                  'From @BotFather'
                )}
              />
              <SecretInput
                id="telegram_chat_id"
                label="Chat ID"
                saved={isSecretSavedUtil(settings, 'telegram_chat_id')}
                value={form.telegram_chat_id}
                onChange={(v) => onField('telegram_chat_id', v)}
                placeholder={secretPlaceholder(
                  'telegram_chat_id',
                  'Your chat or channel ID'
                )}
              />
            </div>

            <p className="settings-group-label">Slack</p>
            <div className="settings-grid settings-grid-1">
              <SecretInput
                id="slack_webhook_url"
                label="Incoming webhook URL"
                saved={isSecretSavedUtil(settings, 'slack_webhook_url')}
                value={form.slack_webhook_url}
                onChange={(v) => onField('slack_webhook_url', v)}
                placeholder={secretPlaceholder(
                  'slack_webhook_url',
                  'https://hooks.slack.com/services/...'
                )}
              />
            </div>

            <p className="settings-group-label">Email (Gmail)</p>
            <div className="settings-grid settings-grid-2">
              <TextInput
                id="notification_email"
                label="Send alerts to"
                value={form.notification_email ?? ''}
                onChange={(v) => onField('notification_email', v)}
                type="email"
                placeholder="you@company.com"
              />
              <TextInput
                id="gmail_user"
                label="Gmail account"
                value={form.gmail_user ?? ''}
                onChange={(v) => onField('gmail_user', v)}
                type="email"
                placeholder="sender@gmail.com"
              />
              <SecretInput
                id="gmail_app_password"
                label="Gmail app password"
                saved={isSecretSavedUtil(settings, 'gmail_app_password')}
                value={form.gmail_app_password}
                onChange={(v) => onField('gmail_app_password', v)}
                placeholder={secretPlaceholder(
                  'gmail_app_password',
                  '16-character app password'
                )}
                hint="Use a Google App Password, not your login password."
              />
            </div>
          </SettingsSection>

          </fieldset>

          <div className="settings-save-bar">
            <p className="settings-save-hint">
              {settingsSaving
                ? 'Saving API keys and preferences…'
                : 'Changes apply after save. Secret fields left blank are not overwritten.'}
            </p>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={formBusy}
              aria-busy={settingsSaving}
            >
              {settingsSaving ? (
                <>
                  <Spinner size="sm" />
                  Saving…
                </>
              ) : (
                <>
                  <Icon name="save" size={16} />
                  Save settings
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
