import bcrypt from 'bcrypt';
import crypto from 'crypto';
import { getPool, withClient } from './pool.js';

const ADVISORY_LOCK_KEY = 91524001;
const TENANT_TABLES = [
  'leads',
  'outreach_entries',
  'offers',
  'kpi_metrics',
  'weekly_notes',
  'content_ideas',
  'app_settings',
  'outreach_templates',
  'ai_runs',
  'content_drafts',
  'scrape_runs',
];

let schemaReady = false;

function generateInviteCode(length = 8) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += alphabet[crypto.randomInt(alphabet.length)];
  }
  return code;
}

export async function bootstrapTenancySchema() {
  if (schemaReady) return;
  await withClient(async (client) => {
    await client.query('SELECT pg_advisory_lock($1)', [ADVISORY_LOCK_KEY]);
    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS users (
          id SERIAL PRIMARY KEY,
          email TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          name TEXT NOT NULL DEFAULT '',
          active_workspace_id INTEGER,
          created_at TIMESTAMPTZ DEFAULT NOW()
        )
      `);
      await client.query(`
        CREATE TABLE IF NOT EXISTS workspaces (
          id SERIAL PRIMARY KEY,
          name TEXT NOT NULL,
          invite_code TEXT NOT NULL UNIQUE,
          owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
          created_at TIMESTAMPTZ DEFAULT NOW()
        )
      `);
      await client.query(`
        CREATE TABLE IF NOT EXISTS workspace_members (
          workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          role TEXT NOT NULL DEFAULT 'member',
          joined_at TIMESTAMPTZ DEFAULT NOW(),
          PRIMARY KEY (workspace_id, user_id)
        )
      `);
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_workspace_members_user ON workspace_members(user_id)
      `);
      for (const table of TENANT_TABLES) {
        await client.query(
          `ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS workspace_id INTEGER`
        );
      }
      await client.query(`
        DO $$
        BEGIN
          IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'leads_url_key') THEN
            ALTER TABLE leads DROP CONSTRAINT leads_url_key;
          END IF;
        END $$
      `);
      await client.query(`
        CREATE UNIQUE INDEX IF NOT EXISTS idx_leads_workspace_url
        ON leads(workspace_id, url)
        WHERE url IS NOT NULL AND url <> ''
      `);
      await client.query(`
        CREATE UNIQUE INDEX IF NOT EXISTS idx_kpi_metrics_workspace_key
        ON kpi_metrics(workspace_id, key)
      `);
      await client.query(`
        CREATE UNIQUE INDEX IF NOT EXISTS idx_app_settings_workspace_key
        ON app_settings(workspace_id, key)
      `);
      schemaReady = true;
    } finally {
      await client.query('SELECT pg_advisory_unlock($1)', [ADVISORY_LOCK_KEY]);
    }
  });
}

export class TenancyDB {
  constructor(client) {
    this.client = client;
  }

  static async open() {
    await bootstrapTenancySchema();
    const client = await getPool().connect();
    return new TenancyDB(client);
  }

  release() {
    this.client.release();
  }

  async createUser(email, password, name, workspaceName) {
    const normalized = email.trim().toLowerCase();
    const existing = await this.client.query('SELECT id FROM users WHERE email = $1', [normalized]);
    if (existing.rows.length) throw new Error('Email already registered');

    const hash = await bcrypt.hash(password, 10);
    const wsName = (workspaceName || `${name || normalized}'s workspace`).trim() || 'My workspace';

    await this.client.query('BEGIN');
    try {
      const userRes = await this.client.query(
        `INSERT INTO users (email, password_hash, name) VALUES ($1, $2, $3) RETURNING *`,
        [normalized, hash, (name || '').trim()]
      );
      const user = userRes.rows[0];
      let invite = generateInviteCode();
      for (let i = 0; i < 5; i += 1) {
        const clash = await this.client.query('SELECT id FROM workspaces WHERE invite_code = $1', [invite]);
        if (!clash.rows.length) break;
        invite = generateInviteCode();
      }
      const wsRes = await this.client.query(
        `INSERT INTO workspaces (name, invite_code, owner_id) VALUES ($1, $2, $3) RETURNING *`,
        [wsName, invite, user.id]
      );
      const workspace = wsRes.rows[0];
      await this.client.query(
        `INSERT INTO workspace_members (workspace_id, user_id, role) VALUES ($1, $2, 'owner')`,
        [workspace.id, user.id]
      );
      await this.client.query(
        'UPDATE users SET active_workspace_id = $1 WHERE id = $2',
        [workspace.id, user.id]
      );
      await this.client.query('COMMIT');
      user.active_workspace_id = workspace.id;
      return { user: this.formatUser(user), workspace };
    } catch (e) {
      await this.client.query('ROLLBACK');
      throw e;
    }
  }

  formatUser(row) {
    return {
      id: row.id,
      email: row.email,
      name: row.name || '',
      active_workspace_id: row.active_workspace_id,
      created_at: row.created_at,
    };
  }

  async authenticate(email, password) {
    const res = await this.client.query('SELECT * FROM users WHERE email = $1', [
      email.trim().toLowerCase(),
    ]);
    const row = res.rows[0];
    if (!row) return null;
    const ok = await bcrypt.compare(password, row.password_hash);
    return ok ? this.formatUser(row) : null;
  }

  async getUserById(userId) {
    const res = await this.client.query('SELECT * FROM users WHERE id = $1', [userId]);
    return res.rows[0] ? this.formatUser(res.rows[0]) : null;
  }

  async listWorkspacesForUser(userId) {
    const res = await this.client.query(
      `
      SELECT w.id, w.name, w.invite_code, wm.role
      FROM workspaces w
      JOIN workspace_members wm ON wm.workspace_id = w.id
      WHERE wm.user_id = $1
      ORDER BY w.name
      `,
      [userId]
    );
    return res.rows.map((r) => ({
      id: r.id,
      name: r.name,
      invite_code: r.invite_code,
      role: r.role,
    }));
  }

  async userHasWorkspace(userId, workspaceId) {
    const res = await this.client.query(
      'SELECT 1 FROM workspace_members WHERE user_id = $1 AND workspace_id = $2',
      [userId, workspaceId]
    );
    return res.rows.length > 0;
  }

  async setActiveWorkspace(userId, workspaceId) {
    const ok = await this.userHasWorkspace(userId, workspaceId);
    if (!ok) throw new Error('Not a member of this workspace');
    await this.client.query('UPDATE users SET active_workspace_id = $1 WHERE id = $2', [
      workspaceId,
      userId,
    ]);
    return this.getUserById(userId);
  }

  async createWorkspace(userId, name) {
    const invite = generateInviteCode();
    const res = await this.client.query(
      `INSERT INTO workspaces (name, invite_code, owner_id) VALUES ($1, $2, $3) RETURNING *`,
      [name.trim(), invite, userId]
    );
    const ws = res.rows[0];
    await this.client.query(
      `INSERT INTO workspace_members (workspace_id, user_id, role) VALUES ($1, $2, 'owner')`,
      [ws.id, userId]
    );
    return ws;
  }

  async joinWorkspace(userId, inviteCode) {
    const res = await this.client.query('SELECT * FROM workspaces WHERE invite_code = $1', [
      inviteCode.trim().toUpperCase(),
    ]);
    const ws = res.rows[0];
    if (!ws) throw new Error('Invalid invite code');
    await this.client.query(
      `INSERT INTO workspace_members (workspace_id, user_id, role)
       VALUES ($1, $2, 'member') ON CONFLICT DO NOTHING`,
      [ws.id, userId]
    );
    return ws;
  }

  async listMembers(workspaceId) {
    const res = await this.client.query(
      `
      SELECT u.id, u.email, u.name, wm.role, wm.joined_at
      FROM workspace_members wm
      JOIN users u ON u.id = wm.user_id
      WHERE wm.workspace_id = $1
      ORDER BY wm.joined_at
      `,
      [workspaceId]
    );
    return res.rows.map((r) => ({
      id: r.id,
      email: r.email,
      name: r.name,
      role: r.role,
      joined_at: r.joined_at,
    }));
  }

  async addMember(workspaceId, email, role = 'member') {
    const res = await this.client.query('SELECT id FROM users WHERE email = $1', [
      email.trim().toLowerCase(),
    ]);
    const user = res.rows[0];
    if (!user) throw new Error('User not found — they must sign up first');
    await this.client.query(
      `INSERT INTO workspace_members (workspace_id, user_id, role)
       VALUES ($1, $2, $3) ON CONFLICT (workspace_id, user_id) DO UPDATE SET role = EXCLUDED.role`,
      [workspaceId, user.id, role]
    );
    return { id: user.id, email, role };
  }

  async removeMember(workspaceId, memberUserId) {
    const res = await this.client.query(
      `DELETE FROM workspace_members WHERE workspace_id = $1 AND user_id = $2 RETURNING user_id`,
      [workspaceId, memberUserId]
    );
    return res.rows.length > 0;
  }
}
