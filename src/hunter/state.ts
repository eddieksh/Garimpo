// Whether the deal hunter is really watching and, when it isn't, the one thing to do about it.
import type { WatchStatus } from "./service";

export interface HunterFacts {
  enabled: boolean;
  /** A login of pathofexile2.com is saved. */
  login: boolean;
  /** Items ticked in the list, and those of them with a price to go by. */
  ticked: number;
  priced: number;
  /** The market's prices are loaded. */
  prices: boolean;
  statuses: WatchStatus[];
}
export interface HunterState {
  /** Only once the trade site has accepted a live search. */
  watching: number;
  /** What is missing; "" while watching. */
  text: string;
  action?: "enable" | "login";
}
const say = (text: string) => text;
/** The message of hunter.rs when the site refuses the saved login. */
export const LOGIN_REFUSED = say("pathofexile2.com refused the login: log in again.");

export function hunterState(f: HunterFacts): HunterState {
  const watching = f.enabled ? f.statuses.filter((s) => s.state === "watching").length : 0;
  const no = (text: string, action?: HunterState["action"]): HunterState => ({ watching: 0, text, ...(action && { action }) });
  // In the order the user meets them: the login and the list are needed whether it is on or not.
  if (!f.login) return no(say("Not watching: Path of Exile 2's trade site moved to pathofexile2.com. Log in there once, even if you had logged in before."), "login");
  if (!f.ticked) return no(say("Not watching: choose an item below, such as Headhunter."));
  if (!f.enabled) return no(say("The hunter is off."), "enable");
  if (!watching && f.statuses.some((s) => s.state === "stopped" && s.message === LOGIN_REFUSED)) return no(LOGIN_REFUSED, "login");
  if (watching) return { watching, text: "" };
  if (f.statuses.some((s) => s.state === "paused")) return no(say("On, waiting for the game: open Path of Exile 2."));
  if (f.statuses.some((s) => s.state === "connecting")) return no(say("Connecting to the trade site…"));
  // Shorter waits are the site's limit of searches, soon over.
  if (f.statuses.some((s) => s.state === "waiting" && Number(s.message) >= 600)) return no(say("Not watching for now: the trade site limits how many live searches an account opens in a day."));
  if (f.statuses.length) return no(say("Not watching: the reason is under each item."));
  if (!f.prices) return no(say("Waiting for the market's prices."));
  return no(f.priced ? say("Connecting to the trade site…") : say("Not watching: these items have no market price. Type a top price."));
}
