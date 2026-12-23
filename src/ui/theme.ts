// The two looks: Garimpo's (theme.css) and Minimal, which is the components as they are. The choice is
// in the settings, which take a moment to load, so the last one is also remembered by the browser: a
// window opens in it at once.

import { listen } from "@tauri-apps/api/event";
import { getSettings, type Settings } from "../options/settings";

export type Theme = "garimpo" | "minimal";
export const THEME_KEY = "garimpo.theme";
export const themeOf = (value: unknown): Theme => (value === "minimal" ? "minimal" : "garimpo");

function show(value: unknown) {
  const { dataset } = document.documentElement;
  if (themeOf(value) === "minimal") delete dataset.theme;
  else dataset.theme = "garimpo";
}
/** Storage may be refused; the look is then only known once the settings are. */
function remembered(): string | null {
  try { return localStorage.getItem(THEME_KEY); } catch { return null; }
}
export function applyTheme(value: unknown) {
  show(value);
  try { localStorage.setItem(THEME_KEY, themeOf(value)); } catch { /* see remembered() */ }
}
/** Before anything is drawn. */
export const applyStartupTheme = () => show(remembered());

/** For the windows that may read the settings. Returns what stops it. */
export async function followSettingsTheme(): Promise<() => void> {
  let changed = false;
  const stop = await listen<Settings>("settings-changed", ({ payload }) => {
    changed = true;
    applyTheme(payload.theme);
  });
  // A change heard meanwhile is newer than what loads.
  await getSettings().then(({ theme }) => { if (!changed) applyTheme(theme); }, () => {});
  return stop;
}
/** For the notes on the screen, which may not: they see another window remember it. */
export function followStoredTheme(): () => void {
  const onStorage = ({ key, newValue }: StorageEvent) => { if (key === THEME_KEY) show(newValue); };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}
