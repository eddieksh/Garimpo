// New versions. A Garimpo from the installer looks for them on GitHub (the updater only takes a file
// signed with Garimpo's key); one from the Microsoft Store leaves all this to Windows.

import { invoke } from "@tauri-apps/api/core";
import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { markRaw, reactive } from "vue";
import { getSettings, saveSettings } from "../options/settings";
import { debugLog } from "./debug";
import { logMessage } from "./log";

const HOUR = 3_600_000;

export const updateState = reactive({
  fromStore: false,
  /** Found, not installed yet. */
  available: null as Update | null,
  checking: false,
  /** Percent downloaded; null when nothing is being installed. */
  progress: null as number | null,
  /** What to say of the last check or install. */
  message: "",
  failed: false,
});

/** `asked`: by the user, who then hears of a failure too. */
export async function checkForUpdate(asked: boolean): Promise<void> {
  if (updateState.checking || updateState.fromStore) return;
  Object.assign(updateState, { checking: true, message: "" });
  try {
    const found = await check();
    // Raw: its methods read private fields, which a proxy of Vue's doesn't have.
    updateState.available = found && markRaw(found);
    updateState.message = found ? `Version ${found.version} is available.` : "Garimpo is up to date.";
    debugLog(`updates: ${found?.version ?? "none"}`);
    await saveSettings({ lastUpdateCheck: Math.floor(Date.now() / 1000) });
  } catch (error) {
    logMessage(`Updates: not checked (${error}).`);
    // GitHub answered, with no version to offer: the connection is fine.
    const nothingThere = String(error).includes("valid release JSON");
    if (asked) updateState.message = nothingThere ? "No published version was found yet." : "Couldn't check for updates.";
  } finally {
    updateState.checking = false;
  }
}

/** Looks once a day, for Garimpo may stay open for days. Returns what stops it. */
export function watchUpdates(): () => void {
  async function daily() {
    const { checkUpdates, lastUpdateCheck } = await getSettings();
    if (checkUpdates && Date.now() - lastUpdateCheck * 1000 >= 24 * HOUR) await checkForUpdate(false);
  }
  const look = () => void daily().catch((error) => logMessage(`Updates: ${error}`));
  let timer: ReturnType<typeof setInterval> | undefined;
  let stopped = false;
  invoke<string>("install_source").catch(() => "installer").then((source) => {
    updateState.fromStore = source === "store";
    if (stopped || updateState.fromStore) return;
    look();
    timer = setInterval(look, HOUR);
  });
  return () => { stopped = true; clearInterval(timer); };
}

/** Installs what was found, then Garimpo opens again. */
export async function installUpdate(): Promise<void> {
  const update = updateState.available;
  if (!update || updateState.progress !== null) return;
  Object.assign(updateState, { progress: 0, failed: false });
  let size = 0;
  let got = 0;
  try {
    await update.downloadAndInstall(({ event, data }: { event: string; data?: { contentLength?: number; chunkLength?: number } }) => {
      size = data?.contentLength ?? size;
      got += data?.chunkLength ?? 0;
      if (event === "Progress" && size) updateState.progress = Math.min(100, Math.round((100 * got) / size));
    });
    logMessage(`Updates: ${update.version} installed.`);
    await relaunch();
  } catch (error) {
    logMessage(`Updates: not installed (${error}).`);
    Object.assign(updateState, { progress: null, failed: true, message: "The update failed. Download it from the GitHub page instead." });
  }
}
