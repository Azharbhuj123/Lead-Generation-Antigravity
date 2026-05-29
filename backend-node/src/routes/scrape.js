import { Router } from 'express';
import { SCRAPE_UI_MAX_KEYWORDS } from '../config.js';
import { requireUser, requireWorkspace } from '../middleware/auth.js';
import { runScrapeWorkflow } from '../services/scrapeService.js';

const router = Router();

const scrapeState = new Map();

function getState(workspaceId) {
  if (!scrapeState.has(workspaceId)) {
    scrapeState.set(workspaceId, {
      running: false,
      lastError: null,
      lastResult: null,
      startedAt: null,
      finishedAt: null,
    });
  }
  return scrapeState.get(workspaceId);
}

async function buildStatus(workspaceId, db, message) {
  const state = getState(workspaceId);
  const pending = await db.getAllLeads('pending');
  const result = state.lastResult;
  let msg = message;
  if (!msg) {
    if (state.running) msg = 'Scraper is running…';
    else if (state.lastError) msg = `Last run failed: ${state.lastError}`;
    else if (result) {
      const n = result.new_leads || 0;
      const seen = result.listings_seen || 0;
      msg = n
        ? `Done — ${n} new lead(s) saved (${seen} listings checked).`
        : `Done — no new leads (${seen} listings checked).`;
    } else msg = 'Scraper is idle.';
  }
  return {
    running: state.running,
    message: msg,
    new_leads: result?.new_leads || 0,
    listings_seen: result?.listings_seen || 0,
    listings_raw: result?.listings_raw || 0,
    listings_matched: result?.listings_matched || 0,
    skipped_duplicates: result?.skipped_duplicates || 0,
    keywords_used: result?.keywords_used || 0,
    pending_leads: pending,
    pending_lead_ids: pending.map((l) => l.id),
    last_run_pending_leads: result?.pending_leads || [],
    last_run_errors: result?.errors || [],
    last_error: state.lastError,
    started_at: state.startedAt,
    finished_at: state.finishedAt,
  };
}

router.post('/scrape/run', requireUser, requireWorkspace, async (req, res) => {
  const state = getState(req.workspaceId);
  if (state.running) {
    res.json(await buildStatus(req.workspaceId, req.db, 'Scraper is already running. Please wait.'));
    return;
  }

  const body = req.body || {};
  const kwList = body.keywords;
  const platforms = body.platforms;
  const location = body.location;
  const scrapeMode = body.scrape_mode;
  let maxKeywords = body.max_keywords;
  if (!kwList && maxKeywords == null) {
    maxKeywords = await req.db.getSettingInt('scrape_ui_max_keywords', SCRAPE_UI_MAX_KEYWORDS);
  }

  state.running = true;
  state.lastError = null;
  state.lastResult = null;
  state.startedAt = new Date().toISOString();
  state.finishedAt = null;

  const msg =
    scrapeMode === 'maps' || scrapeMode === 'google_maps'
      ? `Google Maps scrape started — ${kwList?.length || 0} keyword(s) near ${location || 'your location'}.`
      : kwList
        ? `Scraper started — ${kwList.length} keyword(s). Results will appear as pending.`
        : `Scraper started — searching ${maxKeywords <= 0 ? 'all' : maxKeywords} keywords.`;

  res.json(await buildStatus(req.workspaceId, req.db, msg));

  (async () => {
    let runRow = null;
    try {
      const settings = await req.db.getRuntimeSettings();
      const sources = settings.scrape_sources;
      runRow = await req.db.createScrapeRun({ keywords: kwList || [], sources });
      const result = await runScrapeWorkflow(req.db, {
        keywords: kwList,
        maxKeywords,
        settings,
        platforms:
          scrapeMode === 'maps' || scrapeMode === 'google_maps'
            ? ['google_maps']
            : platforms,
        location,
        scrapeMode,
      });
      state.lastResult = result;
      await req.db.finishScrapeRun(runRow.id, {
        leads_found: result.listings_seen,
        leads_saved: result.new_leads,
      });
    } catch (e) {
      state.lastError = e.message;
      if (runRow?.id) {
        await req.db.finishScrapeRun(runRow.id, {
          leads_found: 0,
          leads_saved: 0,
          error: e.message,
        });
      }
    } finally {
      state.running = false;
      state.finishedAt = new Date().toISOString();
    }
  })();
});

router.get('/scrape/status', requireUser, requireWorkspace, async (req, res) => {
  res.json(await buildStatus(req.workspaceId, req.db));
});

export default router;
