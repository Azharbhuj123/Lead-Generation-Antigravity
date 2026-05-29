import { Router } from 'express';
import { APP_VERSION } from '../config.js';
import { TenancyDB } from '../db/tenancy.js';
import { openTenantDb } from '../db/database.js';
import { createAccessToken, requireUser } from '../middleware/auth.js';

const router = Router();

async function authResponse(user, token = null) {
  const tenancy = await TenancyDB.open();
  try {
    const workspaces = await tenancy.listWorkspacesForUser(user.id);
    const out = {
      version: APP_VERSION,
      user,
      workspaces,
      active_workspace_id: user.active_workspace_id,
    };
    if (token) {
      out.access_token = token;
      out.token_type = 'bearer';
    }
    return out;
  } finally {
    tenancy.release();
  }
}

router.post('/signup', async (req, res) => {
  const { email, password, name, workspace_name: workspaceName } = req.body || {};
  if (!email || !password || password.length < 8) {
    res.status(400).json({ detail: 'Email and password (min 8 chars) required' });
    return;
  }
  const tenancy = await TenancyDB.open();
  try {
    const created = await tenancy.createUser(email, password, name, workspaceName);
    const wsId = created.workspace.id;
    await openTenantDb(wsId, { seed: true });
    const token = createAccessToken(created.user.id, created.user.email);
    res.json(await authResponse(created.user, token));
  } catch (e) {
    res.status(400).json({ detail: e.message });
  } finally {
    tenancy.release();
  }
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body || {};
  const tenancy = await TenancyDB.open();
  try {
    const user = await tenancy.authenticate(email, password);
    if (!user) {
      res.status(401).json({ detail: 'Invalid email or password' });
      return;
    }
    const token = createAccessToken(user.id, user.email);
    res.json(await authResponse(user, token));
  } finally {
    tenancy.release();
  }
});

router.get('/me', requireUser, async (req, res) => {
  res.json(await authResponse(req.user));
});

router.get('/workspaces', requireUser, async (req, res) => {
  const tenancy = await TenancyDB.open();
  try {
    const workspaces = await tenancy.listWorkspacesForUser(req.user.id);
    res.json({ workspaces });
  } finally {
    tenancy.release();
  }
});

router.post('/workspaces', requireUser, async (req, res) => {
  const name = (req.body?.name || '').trim();
  if (!name) {
    res.status(400).json({ detail: 'Workspace name required' });
    return;
  }
  const tenancy = await TenancyDB.open();
  try {
    const ws = await tenancy.createWorkspace(req.user.id, name);
    await openTenantDb(ws.id, { seed: true });
    const workspaces = await tenancy.listWorkspacesForUser(req.user.id);
    res.json({ workspace: ws, workspaces });
  } catch (e) {
    res.status(400).json({ detail: e.message });
  } finally {
    tenancy.release();
  }
});

router.post('/workspaces/join', requireUser, async (req, res) => {
  const code = (req.body?.invite_code || '').trim();
  if (!code) {
    res.status(400).json({ detail: 'Invite code required' });
    return;
  }
  const tenancy = await TenancyDB.open();
  try {
    const ws = await tenancy.joinWorkspace(req.user.id, code);
    const workspaces = await tenancy.listWorkspacesForUser(req.user.id);
    res.json({ workspace: ws, workspaces });
  } catch (e) {
    res.status(400).json({ detail: e.message });
  } finally {
    tenancy.release();
  }
});

router.patch('/workspaces/active', requireUser, async (req, res) => {
  const wsId = Number(req.body?.workspace_id);
  const tenancy = await TenancyDB.open();
  try {
    const user = await tenancy.setActiveWorkspace(req.user.id, wsId);
    res.json(await authResponse(user));
  } catch (e) {
    res.status(400).json({ detail: e.message });
  } finally {
    tenancy.release();
  }
});

router.get('/workspaces/:id/members', requireUser, async (req, res) => {
  const wsId = Number(req.params.id);
  const tenancy = await TenancyDB.open();
  try {
    const ok = await tenancy.userHasWorkspace(req.user.id, wsId);
    if (!ok) {
      res.status(403).json({ detail: 'Forbidden' });
      return;
    }
    const members = await tenancy.listMembers(wsId);
    res.json({ members });
  } finally {
    tenancy.release();
  }
});

router.post('/workspaces/:id/members', requireUser, async (req, res) => {
  const wsId = Number(req.params.id);
  const { email, role } = req.body || {};
  const tenancy = await TenancyDB.open();
  try {
    const ok = await tenancy.userHasWorkspace(req.user.id, wsId);
    if (!ok) {
      res.status(403).json({ detail: 'Forbidden' });
      return;
    }
    const member = await tenancy.addMember(wsId, email, role);
    res.json({ ok: true, member });
  } catch (e) {
    res.status(400).json({ detail: e.message });
  } finally {
    tenancy.release();
  }
});

router.delete('/workspaces/:id/members/:userId', requireUser, async (req, res) => {
  const wsId = Number(req.params.id);
  const memberId = Number(req.params.userId);
  const tenancy = await TenancyDB.open();
  try {
    const ok = await tenancy.userHasWorkspace(req.user.id, wsId);
    if (!ok) {
      res.status(403).json({ detail: 'Forbidden' });
      return;
    }
    const removed = await tenancy.removeMember(wsId, memberId);
    if (!removed) {
      res.status(404).json({ detail: 'Member not found' });
      return;
    }
    res.json({ ok: true });
  } finally {
    tenancy.release();
  }
});

export default router;
