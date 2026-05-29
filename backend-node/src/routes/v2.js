import { Router } from 'express';
import { APP_VERSION } from '../config.js';
import { requireUser, requireWorkspace } from '../middleware/auth.js';
import { buildDashboard } from '../services/dashboard.js';
import { handleAiRun } from './aiRunHandler.js';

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

router.get('/templates', requireUser, requireWorkspace, async (req, res) => {
  const templates = await req.db.getAllTemplates();
  res.json({ templates });
});

router.post('/templates', requireUser, requireWorkspace, async (req, res) => {
  const { title, channel, body } = req.body || {};
  if (!title?.trim() || !channel?.trim()) {
    res.status(400).json({ detail: 'Title and channel required' });
    return;
  }
  const template = await req.db.addTemplate({ title: title.trim(), channel: channel.trim(), body });
  res.status(201).json(template);
});

router.patch('/templates/:id', requireUser, requireWorkspace, async (req, res) => {
  const template = await req.db.updateTemplate(Number(req.params.id), req.body || {});
  if (!template) {
    res.status(404).json({ detail: 'Not found' });
    return;
  }
  res.json(template);
});

router.delete('/templates/:id', requireUser, requireWorkspace, async (req, res) => {
  const ok = await req.db.deleteTemplate(Number(req.params.id));
  if (!ok) {
    res.status(404).json({ detail: 'Not found or system template' });
    return;
  }
  res.json({ ok: true });
});

router.post('/outreach', requireUser, requireWorkspace, async (req, res) => {
  const entry = await req.db.addOutreach(req.body || {});
  res.status(201).json(entry);
});

router.patch('/outreach/:id', requireUser, requireWorkspace, async (req, res) => {
  const entry = await req.db.updateOutreach(Number(req.params.id), req.body || {});
  if (!entry) {
    res.status(404).json({ detail: 'Not found' });
    return;
  }
  res.json(entry);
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

router.patch('/offers/:id', requireUser, requireWorkspace, async (req, res) => {
  const offer = await req.db.updateOffer(Number(req.params.id), req.body || {});
  if (!offer) {
    res.status(404).json({ detail: 'Not found' });
    return;
  }
  res.json(offer);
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

router.delete('/weekly-notes/:ts', requireUser, requireWorkspace, async (req, res) => {
  const ok = await req.db.deleteWeeklyNote(Number(req.params.ts));
  if (!ok) {
    res.status(404).json({ detail: 'Not found' });
    return;
  }
  res.json({ ok: true });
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

router.get('/content-drafts', requireUser, requireWorkspace, async (req, res) => {
  const drafts = await req.db.getContentDrafts();
  res.json({ drafts });
});

router.post('/content-drafts', requireUser, requireWorkspace, async (req, res) => {
  const { topic, format, tone, body } = req.body || {};
  if (!body?.trim()) {
    res.status(400).json({ detail: 'Body required' });
    return;
  }
  const draft = await req.db.addContentDraft({ topic, format, tone, body });
  res.status(201).json(draft);
});

router.delete('/content-drafts/:id', requireUser, requireWorkspace, async (req, res) => {
  const ok = await req.db.deleteContentDraft(Number(req.params.id));
  if (!ok) {
    res.status(404).json({ detail: 'Not found' });
    return;
  }
  res.json({ ok: true });
});

router.get('/ai/history', requireUser, requireWorkspace, async (req, res) => {
  const limit = Math.min(100, Number(req.query.limit) || 50);
  const runs = await req.db.getAiRuns(limit);
  res.json({ runs });
});

router.get('/scrape/history', requireUser, requireWorkspace, async (req, res) => {
  const runs = await req.db.getScrapeRuns(20);
  res.json({ runs });
});

router.post('/ai/run', requireUser, requireWorkspace, handleAiRun);

export default router;
