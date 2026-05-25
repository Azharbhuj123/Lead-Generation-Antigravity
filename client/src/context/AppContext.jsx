import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { INITIAL_STATE, PIPELINE_STAGES, STAGE_ORDER } from '../data/constants';
import {
  formatAiErrorMessage,
  isAiErrorContent,
} from '../utils/aiErrors';

const AI_ACTION_LABELS = {
  daily_brief: 'AI daily brief',
  lead_scoring: 'AI lead scoring',
  outreach_message: 'AI-generated message',
  content_generate: 'AI-generated content',
  content_ideas: 'Content ideas',
  offer_positioning: 'Offer positioning',
  weekly_analysis: 'Weekly analysis',
};

const INITIAL_AI_MODAL = {
  open: false,
  label: '',
  content: '',
  loading: false,
  error: false,
};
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
  fetchAgents,
  fetchDashboard,
  fetchLead,
  fetchSettings,
  fetchWorkspace,
  getScraperStatus,
  runAiAction,
  runScraper,
  approveLeads as approveLeadsApi,
  restoreLead as restoreLeadApi,
  updateKpiApi,
  updateLead,
  updateSettings,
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
  const [settings, setSettings] = useState(null);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [settingsRefreshing, setSettingsRefreshing] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsError, setSettingsError] = useState(null);
  const [agents, setAgents] = useState([]);
  const [aiProvider, setAiProvider] = useState('anthropic');
  const [aiModel, setAiModel] = useState('');
  const [aiReady, setAiReady] = useState(false);
  const [aiModal, setAiModal] = useState(INITIAL_AI_MODAL);
  const refreshInFlightRef = useRef(null);
  const scrapeRefreshedRef = useRef(false);
  const scrapePollInFlightRef = useRef(false);

  const refreshSettings = useCallback(async ({ initial = false } = {}) => {
    setSettingsError(null);
    if (initial) {
      setSettingsLoading(true);
    } else {
      setSettingsRefreshing(true);
    }
    try {
      const [agentsList, settingsRes] = await Promise.all([
        fetchAgents(),
        fetchSettings(),
      ]);
      setAgents(agentsList);
      setSettings(settingsRes.settings ?? {});
      setAiReady(Boolean(settingsRes.ai_ready));
      const prov = settingsRes.active_provider || 'anthropic';
      const mdl = settingsRes.active_model || '';
      setAiProvider(prov);
      setAiModel(mdl);
      return settingsRes;
    } catch (e) {
      setSettingsError(e.message || 'Could not load settings');
      throw e;
    } finally {
      if (initial) {
        setSettingsLoading(false);
      } else {
        setSettingsRefreshing(false);
      }
    }
  }, []);

  const refreshWorkspace = useCallback(async () => {
    if (refreshInFlightRef.current) {
      return refreshInFlightRef.current;
    }

    setWorkspaceError(null);
    const promise = (async () => {
      const [workspace, dash] = await Promise.all([
        fetchWorkspace(),
        fetchDashboard(),
      ]);
      setState((s) => ({ ...s, ...workspaceToState(workspace) }));
      setDashboard(dash);
      return { workspace, dashboard: dash };
    })().finally(() => {
      refreshInFlightRef.current = null;
    });

    refreshInFlightRef.current = promise;
    return promise;
  }, []);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      setWorkspaceLoading(true);
      setSettingsLoading(true);
      try {
        if (!cancelled) {
          await Promise.all([
            refreshWorkspace(),
            refreshSettings({ initial: true }),
          ]);
        }
      } catch (e) {
        if (!cancelled) {
          const msg = e.message || 'Failed to load workspace. Is the API running?';
          setWorkspaceError(msg);
          setSettingsError(msg);
        }
      } finally {
        if (!cancelled) {
          setWorkspaceLoading(false);
          setSettingsLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [refreshWorkspace, refreshSettings]);

  useEffect(() => {
    if (!scraperRunning) {
      scrapeRefreshedRef.current = false;
      scrapePollInFlightRef.current = false;
      return undefined;
    }

    let cancelled = false;

    const poll = async () => {
      if (cancelled || scrapePollInFlightRef.current) return;
      scrapePollInFlightRef.current = true;
      try {
        const status = await getScraperStatus();
        if (cancelled) return;
        setScrapeStatus(status);
        if (!status.running) {
          setScraperRunning(false);
          if (!scrapeRefreshedRef.current) {
            scrapeRefreshedRef.current = true;
            await refreshWorkspace();
          }
        }
      } catch {
        if (!cancelled) setScraperRunning(false);
      } finally {
        scrapePollInFlightRef.current = false;
      }
    };

    poll();
    const interval = setInterval(poll, 3000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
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

  const removeLeads = async (ids) => {
    const unique = [...new Set(ids)].filter(Boolean);
    if (!unique.length) return;
    await Promise.all(unique.map((id) => deleteLead(id)));
    await refreshWorkspace();
  };

  const restoreLead = async (id) => {
    const restored = await restoreLeadApi(id);
    await refreshWorkspace();
    return restored;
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

  const triggerScraper = async (options) => {
    const dep = await checkScraperReady();
    if (!dep.ready) {
      throw new Error(dep.hint || 'Scraper is not ready.');
    }
    const opts =
      typeof options === 'number' || options === undefined
        ? { maxKeywords: options }
        : options || {};
    const result = await runScraper(opts);
    setScraperRunning(true);
    setScrapeStatus(result);
    return result;
  };

  const approveLeads = async (ids) => {
    const res = await approveLeadsApi(ids);
    await refreshWorkspace();
    return res;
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

  const saveSettings = async (payload) => {
    setSettingsSaving(true);
    try {
      const res = await updateSettings(payload);
      await refreshSettings({ initial: false });
      setAiReady(Boolean(res.ai_ready));
      if (res.active_provider) setAiProvider(res.active_provider);
      if (res.active_model) setAiModel(res.active_model);
      setSettings(res.settings ?? {});
      return res;
    } finally {
      setSettingsSaving(false);
    }
  };

  const closeAiModal = useCallback(() => {
    setAiModal(INITIAL_AI_MODAL);
  }, []);

  const runAi = async (action, payload = {}, options = {}) => {
    const label =
      options.label ?? AI_ACTION_LABELS[action] ?? 'AI response';
    const useModal = options.modal !== false;

    if (useModal) {
      setAiModal({
        open: true,
        label,
        content: '',
        loading: true,
        error: false,
      });
    }

    try {
      const result = await runAiAction(action, payload, {
        provider: aiProvider,
        model: aiModel || undefined,
      });
      if (result.persisted) {
        await refreshWorkspace();
      }

      let displayContent = result.content;
      if (action === 'content_ideas' && Array.isArray(result.content)) {
        displayContent = result.content.length
          ? result.content
              .map(
                (idea, index) =>
                  `${index + 1}. ${idea.text}\n   Format: ${idea.format}`
              )
              .join('\n\n')
          : 'No new ideas were generated.';
      } else if (typeof displayContent === 'string') {
        displayContent = formatAiErrorMessage(displayContent);
        result.content = displayContent;
      }

      if (useModal) {
        const modalContent =
          typeof displayContent === 'string'
            ? displayContent
            : displayContent != null
              ? String(displayContent)
              : '';
        setAiModal({
          open: true,
          label,
          content: modalContent,
          loading: false,
          error: isAiErrorContent(modalContent, false),
        });
      }

      return result;
    } catch (e) {
      const content = formatAiErrorMessage(
        e.message || 'AI request failed. Check Settings → AI Agent.'
      );
      if (useModal) {
        setAiModal({
          open: true,
          label,
          content,
          loading: false,
          error: true,
        });
      }
      throw new Error(content);
    }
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
    approveLeads,
    checkScraperReady,
    addLead,
    editLead,
    getLeadById,
    advanceLead,
    removeLead,
    removeLeads,
    restoreLead,
    addOutreach,
    removeOutreach,
    addContentIdea,
    removeContentIdeaById,
    addOffer,
    removeOffer,
    updateKpi,
    saveWeeklyNote,
    runAi,
    aiModal,
    closeAiModal,
    settings,
    settingsLoading,
    settingsRefreshing,
    settingsSaving,
    settingsError,
    agents,
    aiProvider,
    aiModel,
    aiReady,
    setAiProvider,
    setAiModel,
    saveSettings,
    refreshSettings,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
