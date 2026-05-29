import { getPool } from './pool.js';
import { bootstrapTenancySchema } from './tenancy.js';
import { htmlToPlainText } from '../utils/textClean.js';
import { encryptValue, decryptValue, maskSecret } from '../utils/secureStore.js';
import {
  ALL_SETTING_KEYS,
  DEFAULT_SETTINGS,
  ENV_FALLBACK,
  SECRET_KEYS,
} from '../data/settingsCatalog.js';
import {
  DEFAULT_KPIS,
  DEFAULT_OFFERS,
  DEFAULT_OUTREACH,
  DEFAULT_TEMPLATES,
} from '../data/workspaceDefaults.js';

const REVIEW_PENDING = 'pending';
const REVIEW_APPROVED = 'approved';
const REVIEW_DELETED = 'deleted';

function tsMs(dt) {
  if (!dt) return Date.now();
  const d = dt instanceof Date ? dt : new Date(dt);
  return d.getTime();
}

function rowToApi(row) {
  const dateAdded = row.date_added;
  const addedMs = dateAdded ? tsMs(dateAdded) : Date.now();
  return {
    id: row.id,
    name: row.name || row.title || 'Untitled',
    role: row.role || row.platform || '—',
    stage: row.stage || 'New',
    value: Number(row.value || 0),
    notes: htmlToPlainText(row.notes, 2000),
    added: addedMs,
    url: row.url,
    platform: row.platform,
    title: row.title,
    company: row.company,
    description: htmlToPlainText(row.description, 4000),
    ai_score: row.ai_score || 0,
    category: row.category,
    urgency: row.urgency,
    skills: row.skills,
    budget_value: Number(row.budget_value || row.value || 0),
    country: row.country || 'Remote',
    proposal_sent: row.proposal_sent || 'No',
    follow_up: row.follow_up || '',
    date_added: dateAdded ? new Date(dateAdded).toISOString() : null,
    review_status: row.review_status || 'approved',
    deleted_at: row.deleted_at ? new Date(row.deleted_at).toISOString() : null,
  };
}

function looksLikePlaceholder(value) {
  const lower = String(value || '').trim().toLowerCase();
  if (!lower) return true;
  return ['your_', '_here', 'example.com', 'placeholder', 'changeme'].some((m) =>
    lower.includes(m)
  );
}

export class TenantDatabase {
  constructor(workspaceId, { seed = false } = {}) {
    this.workspaceId = Number(workspaceId);
    this.pool = getPool();
    this._ready = this.init(seed);
  }

  async ready() {
    return this._ready;
  }

  async init(seed) {
    await bootstrapTenancySchema();
    await this.createTables();
    if (seed) {
      await this.seedWorkspaceIfEmpty();
      await this.seedSettingsFromEnv();
    }
  }

  async query(text, params) {
    return this.pool.query(text, params);
  }

  async createTables() {
    await this.query(`
      CREATE TABLE IF NOT EXISTS leads (
        id SERIAL PRIMARY KEY,
        workspace_id INTEGER,
        url TEXT,
        title TEXT NOT NULL,
        name TEXT,
        platform TEXT,
        company TEXT,
        description TEXT,
        role TEXT DEFAULT '',
        stage TEXT DEFAULT 'New',
        value NUMERIC DEFAULT 0,
        notes TEXT DEFAULT '',
        ai_score INTEGER DEFAULT 0,
        category TEXT,
        urgency TEXT,
        skills TEXT,
        date_added TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);
    const cols = [
      ['budget_value', 'NUMERIC DEFAULT 0'],
      ['country', "TEXT DEFAULT 'Remote'"],
      ['proposal_sent', "TEXT DEFAULT 'No'"],
      ['follow_up', "TEXT DEFAULT ''"],
      ['review_status', "TEXT DEFAULT 'approved'"],
      ['deleted_at', 'TIMESTAMPTZ'],
    ];
    for (const [name, typedef] of cols) {
      await this.query(`ALTER TABLE leads ADD COLUMN IF NOT EXISTS ${name} ${typedef}`);
    }
    await this.createWorkspaceTables();
    await this.query(`
      CREATE TABLE IF NOT EXISTS app_settings (
        workspace_id INTEGER,
        key TEXT NOT NULL,
        value TEXT NOT NULL DEFAULT '',
        is_secret BOOLEAN NOT NULL DEFAULT FALSE,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);
    await this.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_app_settings_workspace_key
      ON app_settings(workspace_id, key)
    `);
    await this.purgeExpiredDeleted();
  }

  async createWorkspaceTables() {
    await this.query(`
      CREATE TABLE IF NOT EXISTS outreach_entries (
        id SERIAL PRIMARY KEY,
        workspace_id INTEGER,
        name TEXT NOT NULL,
        channel TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'Sent',
        note TEXT DEFAULT '',
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);
    await this.query(`
      CREATE TABLE IF NOT EXISTS offers (
        id SERIAL PRIMARY KEY,
        workspace_id INTEGER,
        name TEXT NOT NULL,
        who TEXT DEFAULT '',
        outcome TEXT DEFAULT '',
        price NUMERIC DEFAULT 0,
        type TEXT DEFAULT 'One-time',
        featured BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);
    await this.query(`
      CREATE TABLE IF NOT EXISTS kpi_metrics (
        workspace_id INTEGER,
        key TEXT NOT NULL,
        target NUMERIC DEFAULT 0,
        actual NUMERIC DEFAULT 0,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);
    await this.query(`
      CREATE TABLE IF NOT EXISTS weekly_notes (
        id SERIAL PRIMARY KEY,
        workspace_id INTEGER,
        text TEXT NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);
    await this.query(`
      CREATE TABLE IF NOT EXISTS content_ideas (
        id SERIAL PRIMARY KEY,
        workspace_id INTEGER,
        text TEXT NOT NULL,
        format TEXT DEFAULT 'LinkedIn post',
        source TEXT DEFAULT 'custom',
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);
    await this.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_kpi_metrics_workspace_key
      ON kpi_metrics(workspace_id, key)
    `);
    await this.query(`
      CREATE TABLE IF NOT EXISTS outreach_templates (
        id SERIAL PRIMARY KEY,
        workspace_id INTEGER,
        title TEXT NOT NULL,
        channel TEXT NOT NULL,
        body TEXT NOT NULL DEFAULT '',
        is_system BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);
    await this.query(`
      CREATE TABLE IF NOT EXISTS ai_runs (
        id SERIAL PRIMARY KEY,
        workspace_id INTEGER,
        action TEXT NOT NULL,
        label TEXT DEFAULT '',
        input_json TEXT DEFAULT '{}',
        output_text TEXT DEFAULT '',
        provider TEXT DEFAULT '',
        model TEXT DEFAULT '',
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);
    await this.query(`
      CREATE TABLE IF NOT EXISTS content_drafts (
        id SERIAL PRIMARY KEY,
        workspace_id INTEGER,
        topic TEXT DEFAULT '',
        format TEXT DEFAULT 'LinkedIn post',
        tone TEXT DEFAULT '',
        body TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);
    await this.query(`
      CREATE TABLE IF NOT EXISTS scrape_runs (
        id SERIAL PRIMARY KEY,
        workspace_id INTEGER,
        keywords TEXT DEFAULT '[]',
        sources TEXT DEFAULT '{}',
        status TEXT DEFAULT 'running',
        leads_found INTEGER DEFAULT 0,
        leads_saved INTEGER DEFAULT 0,
        error TEXT DEFAULT '',
        started_at TIMESTAMPTZ DEFAULT NOW(),
        finished_at TIMESTAMPTZ
      )
    `);
    await this.query(`
      ALTER TABLE outreach_entries ADD COLUMN IF NOT EXISTS lead_id INTEGER
    `);
  }

  async purgeExpiredDeleted() {
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const res = await this.query(
      `DELETE FROM leads
       WHERE workspace_id = $1 AND review_status = $2
         AND deleted_at IS NOT NULL AND deleted_at < $3
       RETURNING id`,
      [this.workspaceId, REVIEW_DELETED, cutoff]
    );
    if (res.rowCount) await this.syncKpiLeadsCount();
  }

  async seedWorkspaceIfEmpty() {
    const ws = this.workspaceId;
    const o = await this.query(
      'SELECT COUNT(*)::int AS c FROM outreach_entries WHERE workspace_id = $1',
      [ws]
    );
    if (o.rows[0].c === 0) {
      for (const row of DEFAULT_OUTREACH) {
        await this.query(
          `INSERT INTO outreach_entries (workspace_id, name, channel, status, note) VALUES ($1,$2,$3,$4,$5)`,
          [ws, row.name, row.channel, row.status, row.note || '']
        );
      }
    }
    const off = await this.query('SELECT COUNT(*)::int AS c FROM offers WHERE workspace_id = $1', [ws]);
    if (off.rows[0].c === 0) {
      for (const row of DEFAULT_OFFERS) {
        await this.query(
          `INSERT INTO offers (workspace_id, name, who, outcome, price, type, featured)
           VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [ws, row.name, row.who, row.outcome, row.price, row.type, row.featured]
        );
      }
    }
    const k = await this.query('SELECT COUNT(*)::int AS c FROM kpi_metrics WHERE workspace_id = $1', [ws]);
    if (k.rows[0].c === 0) {
      for (const [key, vals] of Object.entries(DEFAULT_KPIS)) {
        await this.query(
          `INSERT INTO kpi_metrics (workspace_id, key, target, actual) VALUES ($1,$2,$3,$4)
           ON CONFLICT DO NOTHING`,
          [ws, key, vals.target, vals.actual]
        );
      }
    }
    const t = await this.query(
      'SELECT COUNT(*)::int AS c FROM outreach_templates WHERE workspace_id = $1',
      [ws]
    );
    if (t.rows[0].c === 0) {
      for (const row of DEFAULT_TEMPLATES) {
        await this.query(
          `INSERT INTO outreach_templates (workspace_id, title, channel, body, is_system)
           VALUES ($1,$2,$3,$4,TRUE)`,
          [ws, row.title, row.channel, row.body]
        );
      }
    }
    await this.syncKpiLeadsCount();
  }

  async syncKpiLeadsCount() {
    const ws = this.workspaceId;
    const c = await this.query(
      `SELECT COUNT(*)::int AS c FROM leads WHERE workspace_id = $1 AND review_status = 'approved'`,
      [ws]
    );
    await this.query(
      `INSERT INTO kpi_metrics (workspace_id, key, target, actual)
       VALUES ($1, 'Leads generated', 40, $2)
       ON CONFLICT (workspace_id, key) DO UPDATE SET actual = EXCLUDED.actual, updated_at = NOW()`,
      [ws, c.rows[0].c]
    );
  }

  async getAllLeads(reviewStatus) {
    await this.purgeExpiredDeleted();
    let sql = 'SELECT * FROM leads WHERE workspace_id = $1';
    const params = [this.workspaceId];
    if (reviewStatus) {
      sql += ' AND review_status = $2';
      params.push(reviewStatus);
    }
    sql += ' ORDER BY date_added DESC';
    const res = await this.query(sql, params);
    return res.rows.map(rowToApi);
  }

  async getLead(id) {
    const res = await this.query('SELECT * FROM leads WHERE workspace_id = $1 AND id = $2', [
      this.workspaceId,
      id,
    ]);
    return res.rows[0] ? rowToApi(res.rows[0]) : null;
  }

  async isDuplicate(url, title) {
    const active = [REVIEW_PENDING, REVIEW_APPROVED];
    if (url) {
      const r = await this.query(
        `SELECT id FROM leads WHERE workspace_id = $1 AND url = $2 AND review_status = ANY($3)`,
        [this.workspaceId, url, active]
      );
      if (r.rows.length) return true;
    }
    if (title) {
      const r = await this.query(
        `SELECT id FROM leads WHERE workspace_id = $1 AND title = $2 AND review_status = ANY($3)`,
        [this.workspaceId, title, active]
      );
      if (r.rows.length) return true;
    }
    return false;
  }

  async addLead(data) {
    const res = await this.query(
      `INSERT INTO leads (
        workspace_id, url, title, name, platform, company, description,
        role, stage, value, notes, ai_score, category, urgency, skills,
        budget_value, country, proposal_sent, follow_up, review_status
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
      RETURNING *`,
      [
        this.workspaceId,
        data.url,
        data.title || data.name || 'Untitled',
        data.name || data.company || data.title,
        data.platform,
        data.company,
        data.description,
        data.role || '',
        data.stage || 'New',
        data.value ?? data.budget_value ?? 0,
        data.notes || '',
        data.ai_score || 0,
        data.category,
        data.urgency,
        data.skills,
        data.budget_value ?? data.value ?? 0,
        data.country || 'Remote',
        data.proposal_sent || 'No',
        data.follow_up || '',
        data.review_status || REVIEW_APPROVED,
      ]
    );
    await this.syncKpiLeadsCount();
    return rowToApi(res.rows[0]);
  }

  async approveLeads(ids) {
    if (!ids?.length) return [];
    const res = await this.query(
      `UPDATE leads SET review_status = $1, deleted_at = NULL, updated_at = NOW()
       WHERE workspace_id = $2 AND id = ANY($3) AND review_status = $4
       RETURNING *`,
      [REVIEW_APPROVED, this.workspaceId, ids, REVIEW_PENDING]
    );
    if (res.rows.length) await this.syncKpiLeadsCount();
    return res.rows.map(rowToApi);
  }

  async updateLead(id, updates) {
    const allowed = new Set([
      'name', 'role', 'stage', 'value', 'notes', 'title', 'platform', 'company',
      'description', 'ai_score', 'category', 'urgency', 'skills', 'url',
      'budget_value', 'country', 'proposal_sent', 'follow_up',
    ]);
    const fields = Object.entries(updates).filter(([k]) => allowed.has(k));
    if (!fields.length) return this.getLead(id);
    const setParts = fields.map(([k], i) => `${k} = $${i + 1}`);
    const values = fields.map(([, v]) => v);
    values.push(this.workspaceId, id);
    const res = await this.query(
      `UPDATE leads SET ${setParts.join(', ')}, updated_at = NOW()
       WHERE workspace_id = $${fields.length + 1} AND id = $${fields.length + 2}
       RETURNING *`,
      values
    );
    if (res.rows[0]) await this.syncKpiLeadsCount();
    return res.rows[0] ? rowToApi(res.rows[0]) : null;
  }

  async deleteLead(id, permanent = false) {
    if (permanent) {
      const res = await this.query(
        'DELETE FROM leads WHERE workspace_id = $1 AND id = $2 RETURNING id',
        [this.workspaceId, id]
      );
      if (res.rows.length) await this.syncKpiLeadsCount();
      return res.rows.length > 0;
    }
    const res = await this.query(
      `UPDATE leads SET review_status = $1, deleted_at = NOW(), updated_at = NOW()
       WHERE workspace_id = $2 AND id = $3 AND review_status != $1 RETURNING id`,
      [REVIEW_DELETED, this.workspaceId, id]
    );
    if (res.rows.length) await this.syncKpiLeadsCount();
    return res.rows.length > 0;
  }

  async restoreLead(id) {
    const res = await this.query(
      `UPDATE leads SET review_status = $1, deleted_at = NULL, updated_at = NOW()
       WHERE workspace_id = $2 AND id = $3 AND review_status = $4 RETURNING *`,
      [REVIEW_APPROVED, this.workspaceId, id, REVIEW_DELETED]
    );
    if (res.rows[0]) await this.syncKpiLeadsCount();
    return res.rows[0] ? rowToApi(res.rows[0]) : null;
  }

  async getSettingValue(key, defaultVal = '') {
    if (!ALL_SETTING_KEYS.has(key)) return defaultVal;
    const res = await this.query(
      'SELECT value, is_secret FROM app_settings WHERE workspace_id = $1 AND key = $2',
      [this.workspaceId, key]
    );
    if (res.rows[0]) {
      const raw = res.rows[0].value || '';
      return res.rows[0].is_secret && raw ? decryptValue(raw) : raw;
    }
    const envName = ENV_FALLBACK[key];
    if (envName) {
      const envVal = (process.env[envName] || defaultVal).trim();
      if (envVal && !looksLikePlaceholder(envVal)) return envVal;
    }
    return DEFAULT_SETTINGS[key] ?? defaultVal;
  }

  async getSettingInt(key, defaultVal = 0) {
    const v = await this.getSettingValue(key, String(defaultVal));
    const n = parseInt(v, 10);
    return Number.isNaN(n) ? defaultVal : n;
  }

  async setSettingValue(key, value) {
    if (!ALL_SETTING_KEYS.has(key)) throw new Error(`Unknown setting key: ${key}`);
    const isSecret = SECRET_KEYS.has(key);
    const stored = isSecret && value ? encryptValue(value) : value || '';
    await this.query(
      `INSERT INTO app_settings (workspace_id, key, value, is_secret, updated_at)
       VALUES ($1,$2,$3,$4,NOW())
       ON CONFLICT (workspace_id, key) DO UPDATE SET
         value = EXCLUDED.value, is_secret = EXCLUDED.is_secret, updated_at = NOW()`,
      [this.workspaceId, key, stored, isSecret]
    );
  }

  async seedSettingsFromEnv() {
    const c = await this.query(
      'SELECT COUNT(*)::int AS c FROM app_settings WHERE workspace_id = $1',
      [this.workspaceId]
    );
    if (c.rows[0].c > 0) return;
    for (const key of ALL_SETTING_KEYS) {
      const envName = ENV_FALLBACK[key];
      let val = envName ? process.env[envName] : DEFAULT_SETTINGS[key];
      const text = String(val || '').trim();
      if (text && !looksLikePlaceholder(text)) await this.setSettingValue(key, text);
    }
  }

  async getSettingsPublicView() {
    const out = {};
    for (const key of [...ALL_SETTING_KEYS].sort()) {
      const val = await this.getSettingValue(key, '');
      if (SECRET_KEYS.has(key)) {
        out[key] = { value: val ? maskSecret(val) : '', has_value: Boolean(val), masked: true };
      } else {
        out[key] = { value: val, has_value: Boolean(String(val).trim()), masked: false };
      }
    }
    return out;
  }

  async getRuntimeSettings() {
    const out = {};
    for (const key of ALL_SETTING_KEYS) {
      out[key] = await this.getSettingValue(key, '');
    }
    return out;
  }

  async updateSettingsBulk(updates) {
    for (const [key, value] of Object.entries(updates)) {
      if (!ALL_SETTING_KEYS.has(key) || value == null) continue;
      const text = String(value).trim();
      if (SECRET_KEYS.has(key)) {
        if (!text || text.startsWith('••••') || text.includes('••••')) continue;
      }
      await this.setSettingValue(key, text);
    }
    return this.getSettingsPublicView();
  }

  async getAllOutreach() {
    const res = await this.query(
      'SELECT * FROM outreach_entries WHERE workspace_id = $1 ORDER BY created_at DESC',
      [this.workspaceId]
    );
    return res.rows.map((r) => ({
      id: r.id,
      name: r.name,
      channel: r.channel,
      status: r.status,
      note: r.note || '',
      lead_id: r.lead_id || null,
      ts: tsMs(r.created_at),
    }));
  }

  async addOutreach(entry) {
    const res = await this.query(
      `INSERT INTO outreach_entries (workspace_id, name, channel, status, note, lead_id)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [
        this.workspaceId,
        entry.name,
        entry.channel,
        entry.status || 'Sent',
        entry.note || '',
        entry.lead_id || null,
      ]
    );
    await this.syncOutreachKpis();
    const r = res.rows[0];
    return {
      id: r.id,
      name: r.name,
      channel: r.channel,
      status: r.status,
      note: r.note || '',
      lead_id: r.lead_id || null,
      ts: tsMs(r.created_at),
    };
  }

  async updateOutreach(id, updates = {}) {
    const fields = [];
    const params = [this.workspaceId, id];
    let idx = 3;
    for (const key of ['name', 'channel', 'status', 'note', 'lead_id']) {
      if (updates[key] !== undefined) {
        fields.push(`${key} = $${idx}`);
        params.push(updates[key]);
        idx += 1;
      }
    }
    if (!fields.length) return null;
    const res = await this.query(
      `UPDATE outreach_entries SET ${fields.join(', ')}
       WHERE workspace_id = $1 AND id = $2 RETURNING *`,
      params
    );
    if (!res.rows.length) return null;
    if (updates.status !== undefined) await this.syncOutreachKpis();
    const r = res.rows[0];
    return {
      id: r.id,
      name: r.name,
      channel: r.channel,
      status: r.status,
      note: r.note || '',
      lead_id: r.lead_id || null,
      ts: tsMs(r.created_at),
    };
  }

  async deleteOutreach(id) {
    const res = await this.query(
      'DELETE FROM outreach_entries WHERE workspace_id = $1 AND id = $2 RETURNING id',
      [this.workspaceId, id]
    );
    if (res.rows.length) await this.syncOutreachKpis();
    return res.rows.length > 0;
  }

  async syncOutreachKpis() {
    const outreach = await this.getAllOutreach();
    const sent = outreach.length;
    const replies = outreach.filter((o) => ['Replied', 'Meeting booked'].includes(o.status)).length;
    const demos = outreach.filter((o) => o.status === 'Meeting booked').length;
    const ws = this.workspaceId;
    for (const [key, actual] of [
      ['Outreach sent', sent],
      ['Replies received', replies],
      ['Demos booked', demos],
    ]) {
      await this.query(
        `INSERT INTO kpi_metrics (workspace_id, key, target, actual)
         VALUES ($1, $2, COALESCE((SELECT target FROM kpi_metrics WHERE workspace_id = $1 AND key = $2), 0), $3)
         ON CONFLICT (workspace_id, key) DO UPDATE SET actual = EXCLUDED.actual, updated_at = NOW()`,
        [ws, key, actual]
      );
    }
  }

  async getAllOffers() {
    const res = await this.query('SELECT * FROM offers WHERE workspace_id = $1 ORDER BY id', [
      this.workspaceId,
    ]);
    return res.rows.map((r) => ({
      id: r.id,
      name: r.name,
      who: r.who || '',
      outcome: r.outcome || '',
      price: Number(r.price || 0),
      type: r.type || 'One-time',
      featured: Boolean(r.featured),
    }));
  }

  async addOffer(offer) {
    const res = await this.query(
      `INSERT INTO offers (workspace_id, name, who, outcome, price, type, featured)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [
        this.workspaceId,
        offer.name,
        offer.who || '',
        offer.outcome || '',
        offer.price || 0,
        offer.type || 'One-time',
        offer.featured || false,
      ]
    );
    const r = res.rows[0];
    return {
      id: r.id,
      name: r.name,
      who: r.who || '',
      outcome: r.outcome || '',
      price: Number(r.price || 0),
      type: r.type || 'One-time',
      featured: Boolean(r.featured),
    };
  }

  async deleteOffer(id) {
    const res = await this.query('DELETE FROM offers WHERE workspace_id = $1 AND id = $2 RETURNING id', [
      this.workspaceId,
      id,
    ]);
    return res.rows.length > 0;
  }

  async updateOffer(id, updates = {}) {
    const fields = [];
    const params = [this.workspaceId, id];
    let idx = 3;
    for (const key of ['name', 'who', 'outcome', 'price', 'type', 'featured']) {
      if (updates[key] !== undefined) {
        fields.push(`${key} = $${idx}`);
        params.push(updates[key]);
        idx += 1;
      }
    }
    if (!fields.length) return null;
    const res = await this.query(
      `UPDATE offers SET ${fields.join(', ')} WHERE workspace_id = $1 AND id = $2 RETURNING *`,
      params
    );
    if (!res.rows.length) return null;
    const r = res.rows[0];
    return {
      id: r.id,
      name: r.name,
      who: r.who || '',
      outcome: r.outcome || '',
      price: Number(r.price || 0),
      type: r.type || 'One-time',
      featured: Boolean(r.featured),
    };
  }

  async getAllTemplates() {
    const res = await this.query(
      'SELECT * FROM outreach_templates WHERE workspace_id = $1 ORDER BY is_system DESC, id ASC',
      [this.workspaceId]
    );
    return res.rows.map((r) => ({
      id: r.id,
      title: r.title,
      channel: r.channel,
      body: r.body || '',
      is_system: Boolean(r.is_system),
      ts: tsMs(r.updated_at || r.created_at),
    }));
  }

  async addTemplate({ title, channel, body }) {
    const res = await this.query(
      `INSERT INTO outreach_templates (workspace_id, title, channel, body, is_system)
       VALUES ($1,$2,$3,$4,FALSE) RETURNING *`,
      [this.workspaceId, title, channel, body || '']
    );
    const r = res.rows[0];
    return {
      id: r.id,
      title: r.title,
      channel: r.channel,
      body: r.body || '',
      is_system: false,
      ts: tsMs(r.created_at),
    };
  }

  async updateTemplate(id, updates = {}) {
    const existing = await this.query(
      'SELECT is_system FROM outreach_templates WHERE workspace_id = $1 AND id = $2',
      [this.workspaceId, id]
    );
    if (!existing.rows.length) return null;
    const fields = ['updated_at = NOW()'];
    const params = [this.workspaceId, id];
    let idx = 3;
    for (const key of ['title', 'channel', 'body']) {
      if (updates[key] !== undefined) {
        fields.push(`${key} = $${idx}`);
        params.push(updates[key]);
        idx += 1;
      }
    }
    const res = await this.query(
      `UPDATE outreach_templates SET ${fields.join(', ')}
       WHERE workspace_id = $1 AND id = $2 RETURNING *`,
      params
    );
    const r = res.rows[0];
    return {
      id: r.id,
      title: r.title,
      channel: r.channel,
      body: r.body || '',
      is_system: Boolean(r.is_system),
      ts: tsMs(r.updated_at),
    };
  }

  async deleteTemplate(id) {
    const res = await this.query(
      `DELETE FROM outreach_templates WHERE workspace_id = $1 AND id = $2 AND is_system = FALSE RETURNING id`,
      [this.workspaceId, id]
    );
    return res.rows.length > 0;
  }

  async addAiRun({ action, label, input_json, output_text, provider, model }) {
    const res = await this.query(
      `INSERT INTO ai_runs (workspace_id, action, label, input_json, output_text, provider, model)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [
        this.workspaceId,
        action,
        label || action,
        JSON.stringify(input_json || {}),
        output_text || '',
        provider || '',
        model || '',
      ]
    );
    const r = res.rows[0];
    return {
      id: r.id,
      action: r.action,
      label: r.label,
      output_text: r.output_text,
      provider: r.provider,
      model: r.model,
      ts: tsMs(r.created_at),
    };
  }

  async getAiRuns(limit = 50) {
    const res = await this.query(
      `SELECT id, action, label, output_text, provider, model, created_at
       FROM ai_runs WHERE workspace_id = $1 ORDER BY created_at DESC LIMIT $2`,
      [this.workspaceId, limit]
    );
    return res.rows.map((r) => ({
      id: r.id,
      action: r.action,
      label: r.label,
      output_text: r.output_text,
      provider: r.provider,
      model: r.model,
      ts: tsMs(r.created_at),
    }));
  }

  async getContentDrafts() {
    const res = await this.query(
      'SELECT * FROM content_drafts WHERE workspace_id = $1 ORDER BY created_at DESC',
      [this.workspaceId]
    );
    return res.rows.map((r) => ({
      id: r.id,
      topic: r.topic || '',
      format: r.format || 'LinkedIn post',
      tone: r.tone || '',
      body: r.body || '',
      ts: tsMs(r.created_at),
    }));
  }

  async addContentDraft({ topic, format, tone, body }) {
    const res = await this.query(
      `INSERT INTO content_drafts (workspace_id, topic, format, tone, body)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [this.workspaceId, topic || '', format || 'LinkedIn post', tone || '', body || '']
    );
    const r = res.rows[0];
    return {
      id: r.id,
      topic: r.topic,
      format: r.format,
      tone: r.tone,
      body: r.body,
      ts: tsMs(r.created_at),
    };
  }

  async deleteContentDraft(id) {
    const res = await this.query(
      'DELETE FROM content_drafts WHERE workspace_id = $1 AND id = $2 RETURNING id',
      [this.workspaceId, id]
    );
    return res.rows.length > 0;
  }

  async createScrapeRun({ keywords, sources }) {
    const res = await this.query(
      `INSERT INTO scrape_runs (workspace_id, keywords, sources, status)
       VALUES ($1,$2,$3,'running') RETURNING *`,
      [this.workspaceId, JSON.stringify(keywords || []), JSON.stringify(sources || {})]
    );
    return res.rows[0];
  }

  async finishScrapeRun(id, { leads_found, leads_saved, error }) {
    await this.query(
      `UPDATE scrape_runs SET status = $1, leads_found = $2, leads_saved = $3,
       error = $4, finished_at = NOW() WHERE workspace_id = $5 AND id = $6`,
      [
        error ? 'failed' : 'completed',
        leads_found || 0,
        leads_saved || 0,
        error || '',
        this.workspaceId,
        id,
      ]
    );
  }

  async getScrapeRuns(limit = 20) {
    const res = await this.query(
      `SELECT * FROM scrape_runs WHERE workspace_id = $1 ORDER BY started_at DESC LIMIT $2`,
      [this.workspaceId, limit]
    );
    return res.rows.map((r) => ({
      id: r.id,
      keywords: JSON.parse(r.keywords || '[]'),
      sources: JSON.parse(r.sources || '{}'),
      status: r.status,
      leads_found: r.leads_found,
      leads_saved: r.leads_saved,
      error: r.error || '',
      started_at: r.started_at,
      finished_at: r.finished_at,
      ts: tsMs(r.started_at),
    }));
  }

  async deleteWeeklyNote(ts) {
    const noteDate = new Date(ts);
    const res = await this.query(
      `DELETE FROM weekly_notes WHERE workspace_id = $1
       AND EXTRACT(EPOCH FROM created_at) * 1000 BETWEEN $2 AND $3
       RETURNING id`,
      [this.workspaceId, ts - 500, ts + 500]
    );
    return res.rows.length > 0;
  }

  async getKpisDict() {
    const res = await this.query('SELECT key, target, actual FROM kpi_metrics WHERE workspace_id = $1', [
      this.workspaceId,
    ]);
    const out = {};
    for (const r of res.rows) {
      out[r.key] = { target: Number(r.target || 0), actual: Number(r.actual || 0) };
    }
    return out;
  }

  async updateKpi(key, { target, actual } = {}) {
    const exists = await this.query(
      'SELECT key FROM kpi_metrics WHERE workspace_id = $1 AND key = $2',
      [this.workspaceId, key]
    );
    if (!exists.rows.length) {
      await this.query(
        'INSERT INTO kpi_metrics (workspace_id, key, target, actual) VALUES ($1,$2,0,0)',
        [this.workspaceId, key]
      );
    }
    if (target != null) {
      await this.query(
        'UPDATE kpi_metrics SET target = $1, updated_at = NOW() WHERE workspace_id = $2 AND key = $3',
        [target, this.workspaceId, key]
      );
    }
    if (actual != null) {
      await this.query(
        'UPDATE kpi_metrics SET actual = $1, updated_at = NOW() WHERE workspace_id = $2 AND key = $3',
        [actual, this.workspaceId, key]
      );
    }
    const kpis = await this.getKpisDict();
    return kpis[key] || { target: 0, actual: 0 };
  }

  async getWeeklyNotes() {
    const res = await this.query(
      'SELECT * FROM weekly_notes WHERE workspace_id = $1 ORDER BY created_at ASC',
      [this.workspaceId]
    );
    return res.rows.map((r) => ({ text: r.text, ts: tsMs(r.created_at) }));
  }

  async addWeeklyNote(text) {
    const res = await this.query(
      'INSERT INTO weekly_notes (workspace_id, text) VALUES ($1,$2) RETURNING *',
      [this.workspaceId, text.trim()]
    );
    const r = res.rows[0];
    return { text: r.text, ts: tsMs(r.created_at) };
  }

  async getContentIdeas() {
    const res = await this.query(
      'SELECT * FROM content_ideas WHERE workspace_id = $1 ORDER BY created_at DESC',
      [this.workspaceId]
    );
    return res.rows.map((r) => ({
      id: r.id,
      text: r.text,
      format: r.format || 'LinkedIn post',
      source: r.source || 'custom',
      ts: tsMs(r.created_at),
    }));
  }

  async addContentIdeasBatch(ideas, source = 'ai') {
    const created = [];
    for (const idea of ideas) {
      const text = (idea.text || '').trim();
      if (!text) continue;
      const res = await this.query(
        `INSERT INTO content_ideas (workspace_id, text, format, source) VALUES ($1,$2,$3,$4) RETURNING *`,
        [this.workspaceId, text, idea.format || 'LinkedIn post', source]
      );
      const r = res.rows[0];
      created.push({
        id: r.id,
        text: r.text,
        format: r.format || 'LinkedIn post',
        source: r.source || source,
        ts: tsMs(r.created_at),
      });
    }
    await this.updateKpi('Content published', { actual: (await this.getContentIdeas()).length });
    return created;
  }

  async addContentIdea(text, fmt = 'LinkedIn post') {
    const [one] = await this.addContentIdeasBatch([{ text, format: fmt }], 'custom');
    return one;
  }

  async deleteContentIdea(id) {
    const res = await this.query(
      'DELETE FROM content_ideas WHERE workspace_id = $1 AND id = $2 RETURNING id',
      [this.workspaceId, id]
    );
    if (res.rows.length) {
      await this.updateKpi('Content published', { actual: (await this.getContentIdeas()).length });
    }
    return res.rows.length > 0;
  }

  async getWorkspaceSnapshot() {
    const leads = await this.getAllLeads();
    const outreach = await this.getAllOutreach();
    const ideas = await this.getContentIdeas();
    return {
      leads,
      outreach,
      offers: await this.getAllOffers(),
      kpis: await this.getKpisDict(),
      weeklyNotes: await this.getWeeklyNotes(),
      customContent: ideas.filter((i) => i.source === 'custom').map((i) => ({ text: i.text, format: i.format })),
      aiIdeas: ideas.filter((i) => i.source === 'ai').map((i) => ({ text: i.text, format: i.format })),
      contentIdeas: ideas,
      templates: await this.getAllTemplates(),
      contentDrafts: await this.getContentDrafts(),
    };
  }
}

export async function openTenantDb(workspaceId, options) {
  const db = new TenantDatabase(workspaceId, options);
  await db.ready();
  return db;
}
