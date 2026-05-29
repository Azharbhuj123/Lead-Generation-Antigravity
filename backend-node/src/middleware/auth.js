import jwt from 'jsonwebtoken';
import { JWT_ALGORITHM, JWT_EXPIRE_HOURS, JWT_SECRET } from '../config.js';
import { TenancyDB } from '../db/tenancy.js';
import { openTenantDb } from '../db/database.js';

export function createAccessToken(userId, email) {
  return jwt.sign(
    { sub: String(userId), email },
    JWT_SECRET,
    { algorithm: JWT_ALGORITHM, expiresIn: `${JWT_EXPIRE_HOURS}h` }
  );
}

export async function requireUser(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    res.status(401).json({ detail: 'Not authenticated' });
    return;
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET, { algorithms: [JWT_ALGORITHM] });
    const userId = Number(payload.sub);
    const tenancy = await TenancyDB.open();
    try {
      const user = await tenancy.getUserById(userId);
      if (!user) {
        res.status(401).json({ detail: 'User not found' });
        return;
      }
      req.user = user;
      next();
    } finally {
      tenancy.release();
    }
  } catch {
    res.status(401).json({ detail: 'Invalid or expired token' });
  }
}

export async function requireWorkspace(req, res, next) {
  const headerWs = req.headers['x-workspace-id'];
  const wsId = headerWs ? Number(headerWs) : req.user.active_workspace_id;
  if (!wsId) {
    res.status(400).json({ detail: 'No workspace selected' });
    return;
  }
  const tenancy = await TenancyDB.open();
  try {
    const ok = await tenancy.userHasWorkspace(req.user.id, wsId);
    if (!ok) {
      res.status(403).json({ detail: 'Not a member of this workspace' });
      return;
    }
    req.workspaceId = wsId;
    req.db = await openTenantDb(wsId);
    next();
  } finally {
    tenancy.release();
  }
}

export function releaseTenantDb(req, res, next) {
  res.on('finish', () => {
    if (req.db?.pool) {
      // pool is shared; no per-request close needed
    }
  });
  next();
}
