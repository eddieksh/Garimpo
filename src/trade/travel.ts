// "Travel to Hideout", as the trade site's own button: one press, one request, with the user's login.

import { invoke } from "@tauri-apps/api/core";
import { reactive, ref } from "vue";
import { t } from "../i18n/i18n";
import { tripError } from "./listing";

const say = (text: string) => text;
const NEEDS_LOGIN = say("To travel to hideouts from here, add your pathofexile2.com login in Options → Price check.");
const NO_TICKET = say("This seller can't be visited from here: open the search on the trade site.");

export type Travel = ReturnType<typeof useTravel>;
/** `complain` shows why the user isn't on their way. */
export function useTravel(complain: (text: string) => void) {
  const loggedIn = ref(false);
  invoke<boolean>("trade_login_status").then((yes) => { loggedIn.value = yes; }, () => {});
  /** By offer: what became of it. */
  const said = reactive<Record<string, string>>({});

  async function go({ id, hideoutToken }: { id: string; hideoutToken?: string }) {
    if (!loggedIn.value || !hideoutToken) return complain(t(loggedIn.value ? NO_TICKET : NEEDS_LOGIN));
    said[id] = "…";
    try {
      await invoke("trade_travel", { token: hideoutToken });
      said[id] = t("Travelling…");
      // The loading screen is next: nothing should be over it.
      await invoke("hide_overlay");
    } catch (error) {
      delete said[id];
      complain(tripError(error));
    }
  }
  return { loggedIn, said, go };
}
