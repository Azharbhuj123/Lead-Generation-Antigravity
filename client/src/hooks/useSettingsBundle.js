import { useQuery } from '@tanstack/react-query';
import { fetchAgents, fetchSettings } from '../services/api';
import { queryKeys } from './queryKeys';

async function fetchSettingsBundle() {
  const [agents, settingsRes] = await Promise.all([
    fetchAgents(),
    fetchSettings(),
  ]);
  return {
    agents,
    settings: settingsRes.settings ?? {},
    integrations: settingsRes.integrations ?? {},
    aiReady: Boolean(settingsRes.ai_ready),
    activeProvider: settingsRes.active_provider || 'anthropic',
    activeModel: settingsRes.active_model || '',
    raw: settingsRes,
  };
}

export function useSettingsBundle({ enabled = true } = {}) {
  return useQuery({
    queryKey: queryKeys.settingsBundle,
    queryFn: fetchSettingsBundle,
    enabled,
    staleTime: 60_000,
  });
}
