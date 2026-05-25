import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { INITIAL_STATE, PIPELINE_STAGES, STAGE_ORDER } from '../data/constants';
import {
  checkHealth,
  createContentIdea,
  createOffer,
  createOutreach,
  createWeeklyNote,
  createLead,
  deleteContentIdea,
  deleteLead,
  deleteOffer,
  deleteOutreach,
  fetchDashboard,
  fetchLead,
  fetchWorkspace,
  getScraperStatus,
  runAiAction,
  runScraper,
  updateKpiApi,
  updateLead,
} from '../services/api';
import { formToCreatePayload, formToUpdatePayload } from '../utils/leadForm';

const AppContext = createContext(null);

function workspaceToState(workspace) {
  return {
    leads: workspace.leads,
    outreach: workspace.outreach,
    offers: workspace.offers,
    kpis: workspace.kpis,
    weeklyNotes: workspace.weeklyNotes,
    customContent: workspace.customContent,
    aiIdeas: workspace.aiIdeas,
    contentIdeas: workspace.contentIdeas ?? [],
  };
}

export function AppProvider({ children }) {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [state, setState] = useState(INITIAL_STATE);
  const [dashboard, setDashboard] = useState(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(true);
  const [workspaceError, setWorkspaceError] = useState(null);
  const [scraperRunning, setScraperRunning] = useState(false);
  const [scrapeStatus, setScrapeStatus] = useState(null);

  const refreshWorkspace = useCallback(async () => {
    setWorkspaceError(null);
    const [workspace, dash] = await Promise.all([
      fetchWorkspace(),
      fetchDashboard(),
    ]);
    setState((s) => ({ ...s, ...workspaceToState(workspace) }));
    setDashboard(dash);
    return { workspace, dashboard: dash };
  }, []);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      setWorkspaceLoading(true);
      try {
        if (!cancelled) await refreshWorkspace();
      } catch (e) {
        if (!cancelled) {
          setWorkspaceError(
            e.message || 'Failed to load workspace. Is the API running?'
          );
        }
      } finally {
        if (!cancelled) setWorkspaceLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [refreshWorkspace]);

  useEffect(() => {
    if (!scraperRunning) return undefined;

    const poll = async () => {
      try {
        const status = await getScraperStatus();
        setScrapeStatus(status);
        if (!status.running) {
          setScraperRunning(false);
          await refreshWorkspace();
        }
      } catch {
        setScraperRunning(false);
      }
    };

    poll();
    const interval = setInterval(poll, 3000);
    return () => clearInterval(interval);
  }, [scraperRunning, refreshWorkspace]);

  const stats = useMemo(() => {
    if (dashboard?.stats) return dashboard.stats;
    const { leads, outreach } = state;
    const replies = outreach.filter((o) =>
      ['Replied', 'Meeting booked'].includes(o.status)
    ).length;
    const pipeVal = leads
      .filter((l) => l.stage !== 'Closed Lost')
      .reduce((a, l) => a + (Number(l.value) || 0), 0);
    const replyRate = outreach.length
      ? Math.round((replies / outreach.length) * 100)
      : 0;
    return { replies, pipeVal, replyRate };
  }, [dashboard, state.leads, state.outreach]);

  const addLead = async (form) => {
    const created = await createLead(formToCreatePayload(form));
    await refreshWorkspace();
    return created;
  };

  const editLead = async (id, form) => {
    const updated = await updateLead(id, formToUpdatePayload(form));
    setState((s) => ({
      ...s,
      leads: s.leads.map((l) => (l.id === id ? updated : l)),
    }));
    const dash = await fetchDashboard();
    setDashboard(dash);
    return updated;
  };

  const getLeadById = useCallback(
    async (id) => {
      const cached = state.leads.find((l) => l.id === id);
      if (cached) return cached;
      return fetchLead(id);
    },
    [state.leads]
  );

  const advanceLead = async (id) => {
    const current = state.leads.find((l) => l.id === id);
    if (!current) return;
    const i = STAGE_ORDER.indexOf(current.stage);
    if (i < 0 || i >= STAGE_ORDER.length - 1) return;
    const stage = STAGE_ORDER[i + 1];
    const updated = await updateLead(id, { stage });
    await refreshWorkspace();
    return updated;
  };

  const removeLead = async (id) => {
    await deleteLead(id);
    await refreshWorkspace();
  };

  const checkScraperReady = async () => {
    try {
      const health = await checkHealth();
      return {
        ready: health.scraper_ready !== false,
        hint: health.scraper_hint,
      };
    } catch {
      return { ready: false, hint: 'API server is not reachable.' };
    }
  };

  const triggerScraper = async (maxKeywords) => {
    const dep = await checkScraperReady();
    if (!dep.ready) {
      throw new Error(dep.hint || 'Scraper is not ready.');
    }
    const result = await runScraper(maxKeywords);
    setScraperRunning(true);
    setScrapeStatus(result);
    return result;
  };

  const addOutreach = async (entry) => {
    await createOutreach(entry);
    await refreshWorkspace();
  };

  const removeOutreach = async (id) => {
    await deleteOutreach(id);
    await refreshWorkspace();
  };

  const addContentIdea = async (idea) => {
    await createContentIdea(idea.text, idea.format);
    await refreshWorkspace();
  };

  const removeContentIdeaById = async (id) => {
    await deleteContentIdea(id);
    await refreshWorkspace();
  };

  const addOffer = async (offer) => {
    await createOffer(offer);
    await refreshWorkspace();
  };

  const removeOffer = async (id) => {
    await deleteOffer(id);
    await refreshWorkspace();
  };

  const updateKpi = async (key, target, actual) => {
    const payload = {};
    if (target !== '') payload.target = Number(target);
    if (actual !== '') payload.actual = Number(actual);
    await updateKpiApi(key, payload);
    await refreshWorkspace();
  };

  const saveWeeklyNote = async (text) => {
    await createWeeklyNote(text);
    await refreshWorkspace();
  };

  const runAi = async (action, payload = {}) => {
    const result = await runAiAction(action, payload);
    if (result.persisted) {
      await refreshWorkspace();
    }
    return result;
  };

  const pipelineStages = useMemo(
    () => dashboard?.pipelineStages ?? [],
    [dashboard]
  );

  const recentActivity = useMemo(
    () => dashboard?.recentActivity ?? [],
    [dashboard]
  );

  const todayActions = useMemo(() => {
    if (dashboard?.priorities) {
      const followUps = dashboard.priorities
        .filter((p) => p.id?.startsWith('fu-'))
        .map((p) => ({
          id: p.id,
          name: p.title.replace('Follow up: ', ''),
        }));
      return {
        followUps,
        remaining: dashboard.stats?.remainingOutreach ?? 0,
      };
    }
    const followUps = state.outreach
      .filter((o) => o.status === 'Sent')
      .slice(0, 2);
    const remaining = Math.max(0, 10 - state.outreach.length);
    return { followUps, remaining };
  }, [dashboard, state.outreach]);

  const hotLeadCount = useMemo(
    () => dashboard?.hero?.hotLeadCount ?? 0,
    [dashboard]
  );

  const buildPlan = useMemo(
    () => dashboard?.sprintWeeks ?? [],
    [dashboard]
  );

  const value = {
    activeTab,
    setActiveTab,
    state,
    dashboard,
    stats,
    pipelineStages,
    recentActivity,
    todayActions,
    hotLeadCount,
    buildPlan,
    workspaceLoading,
    workspaceError,
    leadsLoading: workspaceLoading,
    leadsError: workspaceError,
    scraperRunning,
    scrapeStatus,
    refreshWorkspace,
    refreshLeads: refreshWorkspace,
    triggerScraper,
    checkScraperReady,
    addLead,
    editLead,
    getLeadById,
    advanceLead,
    removeLead,
    addOutreach,
    removeOutreach,
    addContentIdea,
    removeContentIdeaById,
    addOffer,
    removeOffer,
    updateKpi,
    saveWeeklyNote,
    runAi,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
