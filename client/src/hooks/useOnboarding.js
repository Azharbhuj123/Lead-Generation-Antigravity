import { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';

const DESKTOP_MIN_WIDTH = 900;

export function useOnboarding() {
  const {
    settings,
    settingsLoading,
    saveSettings,
    aiReady,
    state,
  } = useApp();

  const [isDesktop, setIsDesktop] = useState(() => {
    if (typeof window === 'undefined') return true;
    return window.matchMedia(`(min-width: ${DESKTOP_MIN_WIDTH}px)`).matches;
  });

  useEffect(() => {
    const mq = window.matchMedia(`(min-width: ${DESKTOP_MIN_WIDTH}px)`);
    const onChange = () => setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const onboardingCompleted =
    settings?.onboarding_completed?.value === 'true';
  const workspaceFocus = settings?.workspace_focus?.value?.trim() || '';
  const workspaceGoal = settings?.workspace_goal?.value?.trim() || '';

  const approvedLeads = (state.leads || []).filter(
    (l) => (l.review_status || 'approved') === 'approved'
  ).length;

  const needsOnboarding =
    !settingsLoading && !onboardingCompleted && isDesktop;

  const showMobileSetupHint =
    !settingsLoading && !onboardingCompleted && !isDesktop;

  const completeOnboarding = async (payload = {}) => {
    await saveSettings({
      onboarding_completed: 'true',
      ...payload,
    });
  };

  const skipOnboarding = () => completeOnboarding();

  return {
    needsOnboarding,
    showMobileSetupHint,
    onboardingCompleted,
    isDesktop,
    workspaceFocus,
    workspaceGoal,
    completeOnboarding,
    skipOnboarding,
    settingsLoading,
    aiReady,
    approvedLeads,
  };
}
