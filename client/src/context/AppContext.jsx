import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  BUILD_PLAN,
  INITIAL_STATE,
  PIPELINE_STAGES,
  STAGE_ORDER,
} from '../data/constants';
import {
  createLead,
  deleteLead,
  fetchLead,
  fetchLeads,
  checkHealth,
  getScraperStatus,
  runScraper,
  updateLead,
} from '../services/api';
import { formToCreatePayload, formToUpdatePayload } from '../utils/leadForm';
import { askClaude, askClaudeJson } from '../services/claude';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [state, setState] = useState(INITIAL_STATE);
  const [leadsLoading, setLeadsLoading] = useState(true);
  const [leadsError, setLeadsError] = useState(null);
  const [scraperRunning, setScraperRunning] = useState(false);
  const [scrapeStatus, setScrapeStatus] = useState(null);

  const refreshLeads = useCallback(async () => {
    setLeadsError(null);
    const leads = await fetchLeads();
    setState((s) => ({
      ...s,
      leads,
      kpis: {
        ...s.kpis,
        'Leads generated': {
          ...s.kpis['Leads generated'],
          actual: leads.length,
        },
      },
    }));
    return leads;
  }, []);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      setLeadsLoading(true);
      try {
        const leads = await fetchLeads();
        if (!cancelled) {
          setState((s) => ({
            ...s,
            leads,
            kpis: {
              ...s.kpis,
              'Leads generated': {
                ...s.kpis['Leads generated'],
                actual: leads.length,
              },
            },
          }));
        }
      } catch (e) {
        if (!cancelled) {
          setLeadsError(e.message || 'Failed to load leads. Is the API running?');
        }
      } finally {
        if (!cancelled) setLeadsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!scraperRunning) return undefined;

    const poll = async () => {
      try {
        const status = await getScraperStatus();
        setScrapeStatus(status);
        if (!status.running) {
          setScraperRunning(false);
          await refreshLeads();
        }
      } catch {
        setScraperRunning(false);
      }
    };

    poll();
    const interval = setInterval(poll, 3000);
    return () => clearInterval(interval);
  }, [scraperRunning, refreshLeads]);

  const stats = useMemo(() => {
    const { leads, outreach } = state;
    const replies = outreach.filter(
      (o) => o.status === 'Replied' || o.status === 'Meeting booked'
    ).length;
    const pipeVal = leads
      .filter((l) => l.stage !== 'Closed Lost')
      .reduce((a, l) => a + (Number(l.value) || 0), 0);
    const replyRate = outreach.length
      ? Math.round((replies / outreach.length) * 100)
      : 0;

    return { replies, pipeVal, replyRate };
  }, [state.leads, state.outreach]);

  const addLead = async (form) => {
    const created = await createLead(formToCreatePayload(form));
    setState((s) => {
      const leads = [created, ...s.leads];
      return {
        ...s,
        leads,
        kpis: {
          ...s.kpis,
          'Leads generated': {
            ...s.kpis['Leads generated'],
            actual: leads.length,
          },
        },
      };
    });
    return created;
  };

  const editLead = async (id, form) => {
    const updated = await updateLead(id, formToUpdatePayload(form));
    setState((s) => ({
      ...s,
      leads: s.leads.map((l) => (l.id === id ? updated : l)),
    }));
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
    setState((s) => ({
      ...s,
      leads: s.leads.map((l) => (l.id === id ? updated : l)),
    }));
    return updated;
  };

  const removeLead = async (id) => {
    await deleteLead(id);
    setState((s) => {
      const leads = s.leads.filter((l) => l.id !== id);
      return {
        ...s,
        leads,
        kpis: {
          ...s.kpis,
          'Leads generated': {
            ...s.kpis['Leads generated'],
            actual: leads.length,
          },
        },
      };
    });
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

  const addOutreach = (entry) => {
    setState((s) => ({
      ...s,
      outreach: [...s.outreach, { ...entry, id: s.nextId, ts: Date.now() }],
      nextId: s.nextId + 1,
    }));
  };

  const removeOutreach = (id) => {
    setState((s) => ({
      ...s,
      outreach: s.outreach.filter((o) => o.id !== id),
    }));
  };

  const addContentIdea = (idea) => {
    setState((s) => ({
      ...s,
      customContent: [...s.customContent, idea],
    }));
  };

  const removeCustomIdea = (index) => {
    setState((s) => ({
      ...s,
      customContent: s.customContent.filter((_, i) => i !== index),
    }));
  };

  const appendAiIdeas = (ideas) => {
    setState((s) => ({ ...s, aiIdeas: [...s.aiIdeas, ...ideas] }));
  };

  const addOffer = (offer) => {
    setState((s) => ({
      ...s,
      offers: [...s.offers, { ...offer, id: s.nextId, featured: false }],
      nextId: s.nextId + 1,
    }));
  };

  const removeOffer = (index) => {
    setState((s) => ({
      ...s,
      offers: s.offers.filter((_, i) => i !== index),
    }));
  };

  const updateKpi = (key, target, actual) => {
    setState((s) => {
      const kpis = { ...s.kpis };
      if (!kpis[key]) kpis[key] = { target: 0, actual: 0 };
      if (target !== '') kpis[key] = { ...kpis[key], target: Number(target) };
      if (actual !== '') kpis[key] = { ...kpis[key], actual: Number(actual) };
      return { ...s, kpis };
    });
  };

  const saveWeeklyNote = (text) => {
    setState((s) => ({
      ...s,
      weeklyNotes: [...s.weeklyNotes, { text, ts: Date.now() }],
    }));
  };

  const pipelineStages = useMemo(() => {
    return PIPELINE_STAGES.map((stage) => {
      const items = state.leads.filter((l) => l.stage === stage);
      const value = items.reduce((a, l) => a + (Number(l.value) || 0), 0);
      return { stage, count: items.length, value };
    });
  }, [state.leads]);

  const recentActivity = useMemo(() => {
    const all = [
      ...state.outreach.map((o) => ({
        ts: o.ts,
        text: `Outreach to ${o.name} via ${o.channel} — ${o.status}`,
        dot: 'act-blue',
      })),
      ...state.leads.map((l) => ({
        ts: l.added,
        text: `Lead added: ${l.name} (${l.stage})${l.value ? ` $${Number(l.value).toLocaleString()}` : ''}`,
        dot: 'act-green',
      })),
    ];
    return all.sort((a, b) => b.ts - a.ts).slice(0, 6);
  }, [state.leads, state.outreach]);

  const todayActions = useMemo(() => {
    const followUps = state.outreach
      .filter((o) => o.status === 'Sent')
      .slice(0, 2);
    const remaining = Math.max(0, 10 - state.outreach.length);
    return { followUps, remaining };
  }, [state.outreach]);

  const hotLeadCount = state.leads.filter((l) =>
    ['Interested', 'Demo', 'Proposal'].includes(l.stage)
  ).length;

  const value = {
    activeTab,
    setActiveTab,
    state,
    stats,
    pipelineStages,
    recentActivity,
    todayActions,
    hotLeadCount,
    buildPlan: BUILD_PLAN,
    leadsLoading,
    leadsError,
    scraperRunning,
    scrapeStatus,
    refreshLeads,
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
    removeCustomIdea,
    appendAiIdeas,
    addOffer,
    removeOffer,
    updateKpi,
    saveWeeklyNote,
    askClaude,
    askClaudeJson,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
