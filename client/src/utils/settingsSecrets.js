/** Whether a setting (especially a masked secret) is stored for this workspace. */
export function isSettingConfigured(settings, key) {
  const entry = settings?.[key];
  if (!entry) return false;
  if (entry.has_value) return true;
  const v = String(entry.value ?? '').trim();
  return Boolean(v);
}

export function isSecretSaved(settings, key) {
  return isSettingConfigured(settings, key);
}
