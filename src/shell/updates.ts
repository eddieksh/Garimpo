// In-app updates from the GitHub releases (Tauri updater: signed installers only).

import { markRaw, reactive } from "vue";
import { invoke } from "@tauri-apps/api/core";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { getSettings, saveSettings } from "../options/settings";
import { debugLog } from "./debug";

const DAY = 24 * 60 * 60;

export const updateState = reactive({
  /** A newer version, once found. */
  available: null as Update | null,
  checking: false,
  /** Download progress, 0-100, while installing. */
  progress: null as number | null,
  /** Result of the last check, shown in the settings. */
  message: "",
  /** The installation failed: its message shows in the banner too. */
  failed: false,
});

export const logMessage = (message: string) => invoke("log_message", { message }).catch(() => {});

export async function checkForUpdate(manual: boolean): Promise<void> {
  if (updateState.checking) return;
  updateState.checking = true;
  updateState.message = "";
  try {
    const update = await check();
    // markRaw: the Update object uses private class fields, which fail through Vue's proxy
    // ("Cannot read private member…": the 0.1.0 and 0.2.0 updates failed so).
    updateState.available = update ? markRaw(update) : null;
    updateState.message = update ? `Version ${update.version} is available.` : "Garimpo is up to date.";
    debugLog(`updates: ${manual ? "checked by the user" : "daily check"}: ${update ? `${update.version} available` : "up to date"}`);
    await saveSettings({ lastUpdateCheck: Math.floor(Date.now() / 1000) });
  } catch (e) {
    // The page answers, without a version on it: nothing is wrong with the user's connection.
    updateState.message = /valid release JSON/i.test(String(e)) ? "No published version was found yet." : "Couldn't check for updates.";
    logMessage(`Update check failed: ${e}`);
    debugLog(`updates: check failed: ${e}`);
    if (!manual) updateState.message = "";
  } finally {
    updateState.checking = false;
  }
}

/** Checks once a day, unless turned off in the settings. */
export async function dailyUpdateCheck(): Promise<void> {
  const settings = await getSettings();
  if (!settings.checkUpdates) return;
  if (Date.now() / 1000 - settings.lastUpdateCheck < DAY) return;
  await checkForUpdate(false);
}

/** At startup, then every hour: Garimpo stays in the tray for days, and a day may pass meanwhile. */
export function watchUpdates(): () => void {
  const check = () => void dailyUpdateCheck().catch((e) => logMessage(`Update check failed: ${e}`));
  check();
  const timer = setInterval(check, 60 * 60 * 1000);
  return () => clearInterval(timer);
}

/** Downloads, installs (the signature is checked by the updater) and restarts. Settings are kept. */
export async function installUpdate(): Promise<void> {
  const update = updateState.available;
  if (!update) return;
  let total = 0;
  let received = 0;
  updateState.progress = 0;
  updateState.failed = false;
  try {
    await update.downloadAndInstall((event) => {
      if (event.event === "Started") total = event.data.contentLength ?? 0;
      if (event.event === "Progress") {
        received += event.data.chunkLength;
        updateState.progress = total ? Math.round((received / total) * 100) : null;
      }
    });
    logMessage(`Updated to ${update.version}, restarting.`);
    await relaunch();
  } catch (e) {
    updateState.failed = true;
    updateState.progress = null;
    updateState.message = "The update failed. Download it from the GitHub page instead.";
    logMessage(`Update install failed: ${e}`);
  }
}
