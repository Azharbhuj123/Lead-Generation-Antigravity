import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { INITIAL_STATE, STAGE_ORDER } from '../data/constants';
import {
  formatAiErrorMessage,
  isAiErrorContent,
} from '../utils/aiErrors';
import {
  checkHealth,
  createContentIdea,
  createOffer,
  createOutreach,
  createTemplate,
  createContentDraft,
  createWeeklyNote,
  createLead,
  deleteContentDraft,
  deleteContentIdea,
  deleteLead,
  deleteOffer,
  deleteOutreach,
  deleteTemplate,
  deleteWeeklyNote,
  fetchDashboard,
  fetchLead,
  fetchWorkspace,
  getScraperStatus,
  runAiAction,
  runScraper,
  approveLeads as approveLeadsApi,
  restoreLead as restoreLeadApi,
  updateKpiApi,
  updateLead,
  updateOffer,
  updateOutreach,
  updateSettings,
  updateTemplate,
} from '../services/api';
import { formToCreatePayload, formToUpdatePayload } from '../utils/leadForm';
import { queryKeys } from '../hooks/queryKeys';
import { useSettingsBundle } from '../hooks/useSettingsBundle';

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
    templates: workspace.templates ?? [],
    contentDrafts: workspace.contentDrafts ?? [],
  };
}

export function AppProvider({ children }) {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [scraperRunning, setScraperRunning] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [aiModal, setAiModal] = useState(INITIAL_AI_MODAL);

  const workspaceQuery = useQuery({
    queryKey: queryKeys.workspace,
    queryFn: fetchWorkspace,
    staleTime: 30_000,
  });

  const dashboardQuery = useQuery({
    queryKey: queryKeys.dashboard,
    queryFn: fetchDashboard,
    staleTime: 30_000,
  });

  const settingsBundleQuery = useSettingsBundle();

  const scraperStatusQuery = useQuery({
    queryKey: queryKeys.scraperStatus,
    queryFn: getScraperStatus,
    enabled: scraperRunning,
    refetchInterval: scraperRunning ? 3000 : false,
    staleTime: 0,
  });

  const state = useMemo(() => {
    if (!workspaceQuery.data) return INITIAL_STATE;
    return { ...INITIAL_STATE, ...workspaceToState(workspaceQuery.data) };
  }, [workspaceQuery.data]);

  const dashboard = dashboardQuery.data ?? null;

  const workspaceLoading = workspaceQuery.isLoading || dashboardQuery.isLoading;
  const workspaceError =
    workspaceQuery.error?.message ||
    dashboardQuery.error?.message ||
    null;

  const settingsLoading = settingsBundleQuery.isLoading;
  const settingsRefreshing = settingsBundleQuery.isFetching && !settingsBundleQuery.isLoading;
  const settingsError = settingsBundleQuery.error?.message ?? null;
  const agents = settingsBundleQuery.data?.agents ?? [];
  const settings = settingsBundleQuery.data?.settings ?? null;
  const integrations = settingsBundleQuery.data?.integrations ?? {};
  const aiReady = settingsBundleQuery.data?.aiReady ?? false;
  const [aiProvider, setAiProvider] = useState('anthropic');
  const [aiModel, setAiModel] = useState('');

  useEffect(() => {
    if (!settingsBundleQuery.data) return;
    setAiProvider(settingsBundleQuery.data.activeProvider);
    setAiModel(settingsBundleQuery.data.activeModel);
  }, [settingsBundleQuery.data]);

  useEffect(() => {
    const status = scraperStatusQuery.data;
    if (!scraperRunning || !status) return;
    if (!status.running) {
      setScraperRunning(false);
      void queryClient.invalidateQueries({ queryKey: queryKeys.scraperStatus });
      void queryClient.invalidateQueries({ queryKey: queryKeys.workspace });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
    }
  }, [scraperStatusQuery.data, scraperRunning, queryClient]);

  const invalidateWorkspace = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.workspace }),
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
    ]);
  }, [queryClient]);

  const refreshWorkspace = useCallback(() => invalidateWorkspace(), [invalidateWorkspace]);

  const refreshSettings = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.settingsBundle });
  }, [queryClient]);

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
    await invalidateWorkspace();
    return created;
  };

  const editLead = async (id, form) => {
    const updated = await updateLead(id, formToUpdatePayload(form));
    queryClient.setQueryData(queryKeys.workspace, (old) => {
      if (!old) return old;
      return {
        ...old,
        leads: old.leads.map((l) => (l.id === id ? updated : l)),
      };
    });
    await queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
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
    await invalidateWorkspace();
    return updated;
  };

  const removeLead = async (id) => {
    await deleteLead(id);
    await invalidateWorkspace();
  };

  const removeLeads = async (ids) => {
    const unique = [...new Set(ids)].filter(Boolean);
    if (!unique.length) return;
    await Promise.all(unique.map((id) => deleteLead(id)));
    await invalidateWorkspace();
  };

  const restoreLead = async (id) => {
    const restored = await restoreLeadApi(id);
    await invalidateWorkspace();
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
    setScraperRunning(true);
    try {
      const result = await runScraper(opts);
      await queryClient.invalidateQueries({ queryKey: queryKeys.scraperStatus });
      return result;
    } catch (e) {
      setScraperRunning(false);
      throw e;
    }
  };

  const approveLeads = async (ids) => {
    const res = await approveLeadsApi(ids);
    await invalidateWorkspace();
    return res;
  };

  const addOutreach = async (entry) => {
    await createOutreach(entry);
    await invalidateWorkspace();
  };

  const removeOutreach = async (id) => {
    await deleteOutreach(id);
    await invalidateWorkspace();
  };

  const patchOutreach = async (id, updates) => {
    const entryId = Number(id);
    const previous = queryClient.getQueryData(queryKeys.workspace);

    queryClient.setQueryData(queryKeys.workspace, (old) => {
      if (!old?.outreach) return old;
      return {
        ...old,
        outreach: old.outreach.map((o) =>
          Number(o.id) === entryId ? { ...o, ...updates } : o
        ),
      };
    });

    try {
      const updated = await updateOutreach(entryId, updates);
      queryClient.setQueryData(queryKeys.workspace, (old) => {
        if (!old?.outreach) return old;
        return {
          ...old,
          outreach: old.outreach.map((o) =>
            Number(o.id) === entryId ? { ...o, ...updated } : o
          ),
        };
      });
      await queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
      return updated;
    } catch (err) {
      if (previous) {
        queryClient.setQueryData(queryKeys.workspace, previous);
      } else {
        await invalidateWorkspace();
      }
      throw err;
    }
  };

  const addTemplate = async (template) => {
    await createTemplate(template);
    await invalidateWorkspace();
  };

  const editTemplate = async (id, updates) => {
    await updateTemplate(id, updates);
    await invalidateWorkspace();
  };

  const removeTemplate = async (id) => {
    await deleteTemplate(id);
    await invalidateWorkspace();
  };

  const saveContentDraft = async (draft) => {
    await createContentDraft(draft);
    await invalidateWorkspace();
  };

  const removeContentDraft = async (id) => {
    await deleteContentDraft(id);
    await invalidateWorkspace();
  };

  const addContentIdea = async (idea) => {
    await createContentIdea(idea.text, idea.format);
    await invalidateWorkspace();
  };

  const removeContentIdeaById = async (id) => {
    await deleteContentIdea(id);
    await invalidateWorkspace();
  };

  const addOffer = async (offer) => {
    await createOffer(offer);
    await invalidateWorkspace();
  };

  const removeOffer = async (id) => {
    await deleteOffer(id);
    await invalidateWorkspace();
  };

  const editOffer = async (id, updates) => {
    await updateOffer(id, updates);
    await invalidateWorkspace();
  };

  const updateKpi = async (key, target, actual) => {
    const payload = {};
    if (target !== '') payload.target = Number(target);
    if (actual !== '') payload.actual = Number(actual);
    await updateKpiApi(key, payload);
    await invalidateWorkspace();
  };

  const saveWeeklyNote = async (text) => {
    await createWeeklyNote(text);
    await invalidateWorkspace();
  };

  const removeWeeklyNote = async (ts) => {
    await deleteWeeklyNote(ts);
    await invalidateWorkspace();
  };

  const saveSettings = async (payload) => {
    setSettingsSaving(true);
    try {
      const res = await updateSettings(payload);
      await refreshSettings();
      await queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
      await queryClient.invalidateQueries({ queryKey: queryKeys.googleModels });
      if (res.active_provider) setAiProvider(res.active_provider);
      if (res.active_model) setAiModel(res.active_model);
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
        await invalidateWorkspace();
      }
      await queryClient.invalidateQueries({ queryKey: queryKeys.aiHistory });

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

  const insights = useMemo(() => dashboard?.insights ?? [], [dashboard]);
  const setupHealth = useMemo(() => dashboard?.setupHealth ?? null, [dashboard]);

  const value = {
    activeTab,
    setActiveTab,
    state,
    dashboard,
    insights,
    setupHealth,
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
    scrapeStatus: scraperStatusQuery.data ?? null,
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
    patchOutreach,
    addTemplate,
    editTemplate,
    removeTemplate,
    addContentIdea,
    removeContentIdeaById,
    saveContentDraft,
    removeContentDraft,
    addOffer,
    removeOffer,
    editOffer,
    updateKpi,
    saveWeeklyNote,
    removeWeeklyNote,
    runAi,
    aiModal,
    setAiModalState: setAiModal,
    closeAiModal,
    settings,
    integrations,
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
