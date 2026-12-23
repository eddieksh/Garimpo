import { invoke } from "@tauri-apps/api/core";

/** A line in Garimpo's log file. Losing one is never worth an error. */
export const logMessage = (message: string) => invoke("log_message", { message }).catch(() => {});
