// The game's data: bases, modifiers, trade site ids. A copy comes with each version; when Garimpo's
// repository has a newer one (it is rebuilt after a game patch), it is downloaded and used instead.

import { emit, listen } from "@tauri-apps/api/event";
import { reactive } from "vue";
import { clearModCaches, type ModData } from "../item/possible-mods";
import { DATA_URL } from "../shell/links";
import { logMessage } from "../shell/log";
import bundled from "./mod-data.json";

export interface GameData extends ModData { schema: number }

const STORED = "garimpo.gameData";
const LOOKED = "garimpo.gameDataLooked";
const NEW_DATA = "mod-data-updated";
const ONE_DAY = 86_400_000;

const own = bundled as unknown as GameData;
/** What everything reads. One object for good: newer data replaces its fields. */
export const modData: GameData = { ...own };
export const modDataVersion = reactive({ version: "", date: "" });

function show() {
  modDataVersion.version = modData.version;
  modDataVersion.date = modData.generatedAt.slice(0, 10);
}
show();

/** Same schema, and nothing missing that this version's own data has. */
export function fits(data: unknown): data is GameData {
  const other = data as Record<string, unknown> | null;
  if (typeof other !== "object" || !other || other.schema !== own.schema) return false;
  return Object.entries(own).every(([field, mine]) => typeof other[field] === typeof mine && Array.isArray(other[field]) === Array.isArray(mine));
}

function adopt(data: unknown): data is GameData {
  if (!fits(data) || data.generatedAt <= modData.generatedAt) return false;
  Object.assign(modData, data);
  clearModCaches();
  show();
  return true;
}

function adoptStored() {
  try {
    const text = localStorage.getItem(STORED);
    // Older than what came with this version: no longer of use.
    if (text && !adopt(JSON.parse(text)) && modData.generatedAt === own.generatedAt) localStorage.removeItem(STORED);
  } catch {
    localStorage.removeItem(STORED);
  }
}
if (typeof localStorage !== "undefined") {
  adoptStored();
  // One window downloads, the others are told.
  listen(NEW_DATA, adoptStored).catch(() => {});
}

/** Looks for newer data, once a day at most. */
export async function refreshModData(): Promise<void> {
  if (Date.now() - Number(localStorage.getItem(LOOKED)) < ONE_DAY) return;
  try {
    const answer = await fetch(DATA_URL, { cache: "no-store" });
    if (!answer.ok) throw new Error(`HTTP ${answer.status}`);
    const text = await answer.text();
    localStorage.setItem(LOOKED, String(Date.now()));
    if (!adopt(JSON.parse(text))) return;
    localStorage.setItem(STORED, text);
    logMessage(`Game data: now ${modData.version} of ${modData.generatedAt}.`);
    await emit(NEW_DATA);
  } catch (error) {
    logMessage(`Game data: not checked (${error}).`);
  }
}
