import { Router } from 'express';
import { APP_VERSION } from '../config.js';
import { requireUser, requireWorkspace } from '../middleware/auth.js';
import { buildDashboard } from '../services/dashboard.js';
import { aiConfigured } from '../data/settingsCatalog.js';
import { runAiActionNative } from '../services/aiService.js';

const router = Router();

router.get('/health', (_req, res) => {
  res.json({ status: 'ok', version: APP_VERSION, backend: 'node' });
});

router.get('/workspace', requireUser, requireWorkspace, async (req, res) => {
  const snapshot = await req.db.getWorkspaceSnapshot();
  res.json({ version: APP_VERSION, ...snapshot });
});

router.get('/dashboard', requireUser, requireWorkspace, async (req, res) => {
  const workspace = await req.db.getWorkspaceSnapshot();
  res.json(buildDashboard(workspace));
});

router.post('/outreach', requireUser, requireWorkspace, async (req, res) => {
  const entry = await req.db.addOutreach(req.body || {});
  res.status(201).json(entry);
});

router.delete('/outreach/:id', requireUser, requireWorkspace, async (req, res) => {
  const ok = await req.db.deleteOutreach(Number(req.params.id));
  if (!ok) {
    res.status(404).json({ detail: 'Not found' });
    return;
  }
  res.json({ ok: true });
});

router.post('/offers', requireUser, requireWorkspace, async (req, res) => {
  const offer = await req.db.addOffer(req.body || {});
  res.status(201).json(offer);
});

router.delete('/offers/:id', requireUser, requireWorkspace, async (req, res) => {
  const ok = await req.db.deleteOffer(Number(req.params.id));
  if (!ok) {
    res.status(404).json({ detail: 'Not found' });
    return;
  }
  res.json({ ok: true });
});

router.patch('/kpis/:key', requireUser, requireWorkspace, async (req, res) => {
  const kpi = await req.db.updateKpi(req.params.key, {
    target: req.body?.target,
    actual: req.body?.actual,
  });
  res.json(kpi);
});

router.post('/weekly-notes', requireUser, requireWorkspace, async (req, res) => {
  const text = (req.body?.text || '').trim();
  if (!text) {
    res.status(400).json({ detail: 'Text required' });
    return;
  }
  const note = await req.db.addWeeklyNote(text);
  res.status(201).json(note);
});

router.post('/content-ideas', requireUser, requireWorkspace, async (req, res) => {
  const text = (req.body?.text || '').trim();
  if (!text) {
    res.status(400).json({ detail: 'Text required' });
    return;
  }
  const idea = await req.db.addContentIdea(text, req.body?.format);
  res.status(201).json(idea);
});

router.delete('/content-ideas/:id', requireUser, requireWorkspace, async (req, res) => {
  const ok = await req.db.deleteContentIdea(Number(req.params.id));
  if (!ok) {
    res.status(404).json({ detail: 'Not found' });
    return;
  }
  res.json({ ok: true });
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
