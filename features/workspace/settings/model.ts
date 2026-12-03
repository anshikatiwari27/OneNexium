export const SETTINGS_TAB_IDS = ["profile", "account", "team", "github"] as const;

export type SettingsTabId = (typeof SETTINGS_TAB_IDS)[number];

export const DEFAULT_SETTINGS_TAB: SettingsTabId = "profile";

export function isSettingsTabId(value: string | null): value is SettingsTabId {
  return (
    value !== null &&
    (SETTINGS_TAB_IDS as readonly string[]).includes(value)
  );
}
