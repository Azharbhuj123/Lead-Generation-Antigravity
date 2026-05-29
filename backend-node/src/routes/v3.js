import { Router } from 'express';
import { APP_VERSION } from '../config.js';
import { requireUser, requireWorkspace } from '../middleware/auth.js';
import { buildDashboard } from '../services/dashboard.js';
import { AI_AGENTS, aiConfigured } from '../data/settingsCatalog.js';
import { runAiActionNative } from '../services/aiService.js';

const router = Router();

router.get('/health', (_req, res) => {
  res.json({ status: 'ok', version: APP_VERSION, backend: 'node' });
});

router.get('/agents', (_req, res) => {
  const agents = Object.entries(AI_AGENTS).map(([id, meta]) => ({
    id,
    label: meta.label,
    default_model: meta.default_model,
    models: meta.models,
    key_field: meta.key_field,
    free_tier_note: meta.free_tier_note,
  }));
  res.json({ agents });
});

router.get('/google/models', requireUser, requireWorkspace, async (req, res) => {
  const settings = await req.db.getRuntimeSettings();
  const apiKey = (settings.google_api_key || '').trim();
  if (!apiKey) {
    res.status(400).json({ detail: 'Save a Google API key in Settings first.' });
    return;
  }
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`;
    const r = await fetch(url);
    const data = await r.json();
    if (!r.ok) {
      res.status(502).json({ detail: data.error?.message || 'Google API error' });
      return;
    }
    const models = (data.models || [])
      .filter((m) => m.name?.includes('gemini'))
      .map((m) => ({
        id: m.name.replace('models/', ''),
        label: m.displayName || m.name,
      }));
    res.json({ models, source: 'google_api' });
  } catch (e) {
    res.status(502).json({ detail: e.message });
  }
});

router.get('/settings', requireUser, requireWorkspace, async (req, res) => {
  const publicView = await req.db.getSettingsPublicView();
  const settings = await req.db.getRuntimeSettings();
  const provider = settings.ai_provider || 'anthropic';
  res.json({
    version: APP_VERSION,
    settings: publicView,
    ai_ready: aiConfigured(settings, provider),
    active_provider: provider,
    active_model: settings.ai_model || '',
  });
});

router.put('/settings', requireUser, requireWorkspace, async (req, res) => {
  try {
    const publicView = await req.db.updateSettingsBulk(req.body || {});
    const settings = await req.db.getRuntimeSettings();
    const provider = settings.ai_provider || 'anthropic';
    res.json({
      ok: true,
      settings: publicView,
      ai_ready: aiConfigured(settings, provider),
      active_provider: provider,
      active_model: settings.ai_model || '',
    });
  } catch (e) {
    res.status(500).json({ detail: e.message });
  }
});

router.get('/workspace', requireUser, requireWorkspace, async (req, res) => {
  const snapshot = await req.db.getWorkspaceSnapshot();
  res.json({ version: APP_VERSION, ...snapshot });
});

router.get('/dashboard', requireUser, requireWorkspace, async (req, res) => {
  const workspace = await req.db.getWorkspaceSnapshot();
  res.json(buildDashboard(workspace));
});

router.post('/ai/run', requireUser, requireWorkspace, async (req, res) => {
  const settings = await req.db.getRuntimeSettings();
  const provider = req.body?.provider || settings.ai_provider || 'anthropic';
  if (!aiConfigured(settings, provider)) {
    res.status(503).json({
      detail: `AI agent not configured for ${provider}. Add your API key in Settings.`,
    });
    return;
  }
  try {
    const workspace = await req.db.getWorkspaceSnapshot();
    const result = await runAiActionNative({
      action: req.body?.action,
      payload: req.body?.payload || {},
      workspace,
      settings,
      provider: req.body?.provider,
      model: req.body?.model,
    });
    if (req.body?.action === 'content_ideas' && result.type === 'json') {
      const created = await req.db.addContentIdeasBatch(result.content, 'ai');
      res.json({
        action: req.body?.action,
        type: 'json',
        content: created,
        persisted: true,
        provider: result.provider,
        model: result.model,
      });
      return;
    }
    res.json({
      action: req.body?.action,
      type: result.type,
      content: result.content,
      persisted: false,
      provider: result.provider,
      model: result.model,
    });
  } catch (e) {
    res.status(502).json({ detail: e.message });
  }
});

export default router;
