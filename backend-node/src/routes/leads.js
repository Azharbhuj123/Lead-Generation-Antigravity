import { Router } from 'express';
import { KEYWORDS } from '../config.js';
import { requireUser, requireWorkspace } from '../middleware/auth.js';

const router = Router();

router.get('/health', async (_req, res) => {
  try {
    const { callPythonBridge } = await import('../services/pythonBridge.js');
    const bridge = await callPythonBridge({ action: 'health' }, { timeoutMs: 30000 });
    res.json({
      status: 'ok',
      backend: 'node',
      version: bridge.version,
      scraper_ready: bridge.scraper_ready,
      scraper_hint: bridge.scraper_hint,
      ai_ready: bridge.ai_ready,
    });
  } catch (e) {
    res.json({
      status: 'ok',
      backend: 'node',
      scraper_ready: false,
      scraper_hint: e.message,
      ai_ready: false,
    });
  }
});

router.get('/leads', requireUser, requireWorkspace, async (req, res) => {
  const { review_status: reviewStatus } = req.query;
  if (reviewStatus && !['pending', 'approved', 'deleted'].includes(reviewStatus)) {
    res.status(400).json({ detail: 'review_status must be pending, approved, or deleted' });
    return;
  }
  const leads = await req.db.getAllLeads(reviewStatus);
  res.json({ leads });
});

router.get('/scrape/keywords', (_req, res) => {
  res.json({ keywords: KEYWORDS });
});

router.post('/leads/approve', requireUser, requireWorkspace, async (req, res) => {
  const ids = req.body?.ids;
  if (!ids?.length) {
    res.status(400).json({ detail: 'No lead ids provided' });
    return;
  }
  const approved = await req.db.approveLeads(ids);
  res.json({ ok: true, approved, count: approved.length });
});

router.get('/leads/:id', requireUser, requireWorkspace, async (req, res) => {
  const lead = await req.db.getLead(Number(req.params.id));
  if (!lead) {
    res.status(404).json({ detail: 'Lead not found' });
    return;
  }
  res.json(lead);
});

router.post('/leads', requireUser, requireWorkspace, async (req, res) => {
  const body = req.body || {};
  const payload = {
    name: String(body.name || '').trim(),
    title: body.title || body.name,
    role: body.role,
    stage: body.stage,
    value: body.value,
    notes: body.notes,
    url: body.url,
    platform: body.platform || 'Manual',
    company: body.company,
    description: body.description,
    ai_score: body.ai_score,
    category: body.category,
    urgency: body.urgency,
    skills: body.skills,
    budget_value: body.budget_value ?? body.value,
    country: body.country || 'Remote',
    proposal_sent: body.proposal_sent || 'No',
    follow_up: body.follow_up || '',
  };
  if (payload.url && (await req.db.isDuplicate(payload.url, payload.title))) {
    res.status(409).json({ detail: 'Lead already exists' });
    return;
  }
  const lead = await req.db.addLead(payload);
  res.status(201).json(lead);
});

router.patch('/leads/:id', requireUser, requireWorkspace, async (req, res) => {
  const lead = await req.db.updateLead(Number(req.params.id), req.body || {});
  if (!lead) {
    res.status(404).json({ detail: 'Lead not found' });
    return;
  }
  res.json(lead);
});

router.delete('/leads/:id', requireUser, requireWorkspace, async (req, res) => {
  const permanent = req.query.permanent === 'true';
  const ok = await req.db.deleteLead(Number(req.params.id), permanent);
  if (!ok) {
    res.status(404).json({ detail: 'Lead not found' });
    return;
  }
  res.json({ ok: true, soft: !permanent });
});

router.post('/leads/:id/restore', requireUser, requireWorkspace, async (req, res) => {
  const lead = await req.db.restoreLead(Number(req.params.id));
  if (!lead) {
    res.status(404).json({ detail: 'Lead not found or not in deleted state' });
    return;
  }
  res.json(lead);
});

export default router;
