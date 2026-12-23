// "Record a problem" (src-tauri/src/debug.rs), as the windows see it: they follow whether a recording
// is on, and add to it what they understood and showed.

import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { reactive } from "vue";

export interface DebugStatus { recording: boolean; secondsLeft: number; lines: number }
export const debugState = reactive<DebugStatus>({ recording: false, secondsLeft: 0, lines: 0 });
const now = (status: DebugStatus) => void Object.assign(debugState, status);

let following = false;
export function watchDebugState() {
  if (following) return;
  following = true;
  invoke<DebugStatus>("debug_status").then(now, () => {});
  listen<DebugStatus>("debug-changed", ({ payload }) => now(payload)).catch(() => {});
}

/** A function when the line takes work to write: called only while recording. */
export function debugLog(line: string | (() => string)) {
  if (!debugState.recording) return;
  let text;
  try {
    text = typeof line === "string" ? line : line();
  } catch (error) {
    text = `not described: ${error}`;
  }
  const view = new URLSearchParams(location.search).get("view") ?? "main";
  invoke("debug_line", { message: `${view}: ${text}` }).catch(() => {});
}

export const setRecording = (recording: boolean) => invoke<DebugStatus>("debug_record", { recording }).then(now);
export const debugReport = () => invoke<string>("debug_report");
export const openDebugReport = () => invoke("open_debug_report");
