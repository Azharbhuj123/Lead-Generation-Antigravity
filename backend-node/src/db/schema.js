/**
 * Ensures all tenant tables exist before tenancy bootstrap ALTERs or app traffic.
 * Keeps CREATE statements in one place so startup and per-workspace init stay aligned.
 */
export async function ensureTenantSchema(runQuery) {
  await runQuery(`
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

  const leadCols = [
    ['budget_value', 'NUMERIC DEFAULT 0'],
    ['country', "TEXT DEFAULT 'Remote'"],
    ['proposal_sent', "TEXT DEFAULT 'No'"],
    ['follow_up', "TEXT DEFAULT ''"],
    ['review_status', "TEXT DEFAULT 'approved'"],
    ['deleted_at', 'TIMESTAMPTZ'],
    ['contact_email', 'TEXT DEFAULT \'\''],
    ['contact_phone', 'TEXT DEFAULT \'\''],
    ['contact_name', 'TEXT DEFAULT \'\''],
    ['pay_range', 'TEXT DEFAULT \'\''],
    ['job_duration', 'TEXT DEFAULT \'\''],
    ['tech_stack', 'TEXT DEFAULT \'\''],
  ];
  for (const [name, typedef] of leadCols) {
    await runQuery(`ALTER TABLE leads ADD COLUMN IF NOT EXISTS ${name} ${typedef}`);
  }

  await runQuery(`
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
  await runQuery(`
    ALTER TABLE outreach_entries ADD COLUMN IF NOT EXISTS lead_id INTEGER
  `);

  await runQuery(`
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

  await runQuery(`
    CREATE TABLE IF NOT EXISTS kpi_metrics (
      workspace_id INTEGER,
      key TEXT NOT NULL,
      target NUMERIC DEFAULT 0,
      actual NUMERIC DEFAULT 0,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  await runQuery(`
    CREATE TABLE IF NOT EXISTS weekly_notes (
      id SERIAL PRIMARY KEY,
      workspace_id INTEGER,
      text TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  await runQuery(`
    CREATE TABLE IF NOT EXISTS content_ideas (
      id SERIAL PRIMARY KEY,
      workspace_id INTEGER,
      text TEXT NOT NULL,
      format TEXT DEFAULT 'LinkedIn post',
      source TEXT DEFAULT 'custom',
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  await runQuery(`
    CREATE TABLE IF NOT EXISTS app_settings (
      workspace_id INTEGER,
      key TEXT NOT NULL,
      value TEXT NOT NULL DEFAULT '',
      is_secret BOOLEAN NOT NULL DEFAULT FALSE,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  await runQuery(`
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

  await runQuery(`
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

  await runQuery(`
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

  await runQuery(`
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

  await runQuery(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_kpi_metrics_workspace_key
    ON kpi_metrics(workspace_id, key)
  `);
  await runQuery(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_app_settings_workspace_key
    ON app_settings(workspace_id, key)
  `);
}
