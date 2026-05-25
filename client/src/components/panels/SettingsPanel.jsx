import { useCallback, useEffect, useMemo, useState } from 'react';
import AlertBanner from '../ui/AlertBanner';
import CustomSelect from '../ui/CustomSelect';
import Icon from '../ui/Icon';
import PageHeader from '../ui/PageHeader';
import Spinner from '../ui/Spinner';
import { useApp } from '../../context/AppContext';
import { TAB_PAGE_META, TAB_PAGE_TITLES } from '../../utils/pageTitle';

const META = TAB_PAGE_META.settings;

const PROVIDER_LABELS = {
  anthropic: 'Anthropic (Claude)',
  openai: 'OpenAI',
  google: 'Google Gemini',
};

function settingValue(settings, key) {
  const entry = settings?.[key];
  if (!entry) return '';
  return entry.value ?? '';
}

function isSecretSaved(settings, key) {
  return Boolean(settings?.[key]?.has_value);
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
          value={value}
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
        value={value}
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
    settingsError,
    agents,
    aiProvider,
    aiModel,
    saveSettings,
    refreshSettings,
    aiReady,
  } = useApp();

  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState(null);
  const [saveError, setSaveError] = useState(null);

  const syncForm = useCallback(() => {
    if (!settings) return;
    setForm({
      ai_provider: settingValue(settings, 'ai_provider') || aiProvider || 'anthropic',
      ai_model: settingValue(settings, 'ai_model') || aiModel || '',
      ai_max_tokens: settingValue(settings, 'ai_max_tokens') || '1200',
      scrape_ui_max_keywords:
        settingValue(settings, 'scrape_ui_max_keywords') || '5',
      google_sheet_id: settingValue(settings, 'google_sheet_id'),
      notification_email: settingValue(settings, 'notification_email'),
      anthropic_api_key: '',
      openai_api_key: '',
      google_api_key: '',
      telegram_bot_token: '',
      telegram_chat_id: '',
      slack_webhook_url: '',
      gmail_user: settingValue(settings, 'gmail_user'),
      gmail_app_password: '',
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

  const modelOptions = useMemo(() => {
    const agent = (agents || []).find((a) => a.id === form.ai_provider);
    if (!agent?.models?.length) return [];
    return agent.models.map((m) => ({
      value: m.id,
      label: m.label,
    }));
  }, [agents, form.ai_provider]);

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

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaveMessage(null);
    try {
      await saveSettings({ ...form });
      setSaveMessage('Settings saved securely to the database.');
      setForm((f) => ({
        ...f,
        anthropic_api_key: '',
        openai_api_key: '',
        google_api_key: '',
        telegram_bot_token: '',
        telegram_chat_id: '',
        slack_webhook_url: '',
        gmail_app_password: '',
      }));
    } catch (err) {
      setSaveError(err.message || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const secretPlaceholder = (key, emptyText) =>
    isSecretSaved(settings, key)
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
        <div className="settings-loading">
          <Spinner />
          <p>Loading settings…</p>
        </div>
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
            onClick={() => refreshSettings()}
          >
            <Icon name="refresh-cw" size={14} />
            Refresh
          </button>
        }
      />

      <div className="settings-layout">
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

        <form className="settings-form" onSubmit={handleSave}>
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
                />
              </div>
              <TextInput
                id="ai_max_tokens"
                label="Max tokens per request"
                hint="Typical range: 800–2000"
                value={form.ai_max_tokens}
                onChange={(v) => onField('ai_max_tokens', v)}
                type="number"
              />
            </div>

            <div className="settings-provider-keys">
              <p className="settings-subheading">API keys by provider</p>
              <div className="settings-keys-grid">
                {(agents || []).map((agent) => {
                  const field = agent.key_field;
                  const saved = isSecretSaved(settings, field);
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
            title="Scraper & Google Sheets"
            description="Controls how many keywords run when you fetch leads from the UI, and where exports go."
          >
            <div className="settings-grid settings-grid-2">
              <TextInput
                id="scrape_ui_max_keywords"
                label="Keywords per platform (UI scrape)"
                hint="Use 0 to search all configured keywords"
                value={form.scrape_ui_max_keywords}
                onChange={(v) => onField('scrape_ui_max_keywords', v)}
                type="number"
              />
              <TextInput
                id="google_sheet_id"
                label="Google Sheet ID"
                hint="From the spreadsheet URL between /d/ and /edit"
                value={form.google_sheet_id}
                onChange={(v) => onField('google_sheet_id', v)}
                placeholder="e.g. 1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgVE2upms"
              />
            </div>
          </SettingsSection>

          <SettingsSection
            step={3}
            icon="bell"
            title="Notifications"
            description="Optional alerts when high-value leads are found. Leave secrets empty to keep existing values."
          >
            <p className="settings-group-label">Telegram</p>
            <div className="settings-grid settings-grid-2">
              <SecretInput
                id="telegram_bot_token"
                label="Bot token"
                saved={isSecretSaved(settings, 'telegram_bot_token')}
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
                saved={isSecretSaved(settings, 'telegram_chat_id')}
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
                saved={isSecretSaved(settings, 'slack_webhook_url')}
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
                value={form.notification_email}
                onChange={(v) => onField('notification_email', v)}
                type="email"
                placeholder="you@company.com"
              />
              <TextInput
                id="gmail_user"
                label="Gmail account"
                value={form.gmail_user}
                onChange={(v) => onField('gmail_user', v)}
                type="email"
                placeholder="sender@gmail.com"
              />
              <SecretInput
                id="gmail_app_password"
                label="Gmail app password"
                saved={isSecretSaved(settings, 'gmail_app_password')}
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

          <div className="settings-save-bar">
            <p className="settings-save-hint">
              Changes apply after save. Secret fields left blank are not overwritten.
            </p>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={saving}
            >
              {saving ? (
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
