// The Wealth page as the user has it: their tabs in the league, what was read of them, and what they are doing.

import { invoke } from "@tauri-apps/api/core";
import { computed, onMounted, ref, shallowRef } from "vue";
import { loadLeagues, prices, refreshPrices } from "../market/prices";
import type { Settings } from "../options/settings";
import { addTab, ARCHIVE_KEY, DAMAGED, deleteArchive, emptyArchive, isSameName, lastOf, loadArchive, pointsOf, removeTab, saveArchive, tabsOf, type Archive } from "./archive";
import icons from "./icons.json";
import { playedAnswers, sendPlayed } from "./played";
import { rateOf } from "./rate";
import { readCurrency } from "./reader";
import { refresh, wealthLeague } from "./refresh";
import { readOrder, type Order } from "./row-order";
import type { Screen } from "./screen";
import { history, totalOf } from "./worth";

const say = (text: string) => text;
const CDN = "https://web.poecdn.com/gen/image/";
export function currencyPicture(name: string): string | undefined {
  const path = (icons as Record<string, string | undefined>)[name];
  return path && CDN + path;
}

/** How the user has the page. */
interface Look {
  /** Of the curve. None: the theme's. */
  color?: string;
  order?: Order;
  /** The tab last read, by league. */
  tabs: Record<string, string>;
}
const LOOK_KEY = "garimpo.wealthView";
function loadLook(): Look {
  try {
    const { color, sort, tabs } = JSON.parse(localStorage.getItem(LOOK_KEY) ?? "{}");
    return { color: /^#[0-9a-f]{6}$/i.test(color) ? color : undefined, order: readOrder(sort), tabs: { ...(typeof tabs === "object" && tabs) } };
  } catch {
    return { tabs: {} };
  }
}

export type Wealth = ReturnType<typeof useWealth>;
export function useWealth(props: Readonly<{ settings: Settings | null }>, game: { inFront: () => void; done: () => void }) {
  const error = ref("");
  const complain = (failure: unknown) => { error.value = failure instanceof Error ? failure.message : String(failure); };
  /** What is waited for. */
  const doing = ref<"reading" | "asking">();
  onMounted(() => { if (!prices.leagues.length) loadLeagues().catch(() => {}); });

  const archive = shallowRef<Archive>(emptyArchive());
  const isDamaged = ref(false);
  try {
    archive.value = loadArchive(localStorage);
  } catch (failure) {
    complain(failure);
    isDamaged.value = true;
  }
  function save(next: Archive) {
    // What is there could still be recovered.
    if (isDamaged.value) throw new Error(DAMAGED);
    saveArchive(localStorage, next);
    archive.value = next;
  }
  /** Returns whether it was done. */
  function attempt(change: () => void): boolean {
    error.value = "";
    try {
      change();
      return true;
    } catch (failure) {
      complain(failure);
      return false;
    }
  }

  const look = shallowRef(loadLook());
  function setLook(change: Partial<Look>) {
    look.value = { ...look.value, ...change };
    const { color, order, tabs } = look.value;
    localStorage.setItem(LOOK_KEY, JSON.stringify({ color, sort: order, tabs }));
  }

  // ---- The league's tabs

  const league = computed(() => wealthLeague(props.settings?.prices.league, prices.leagues, prices.snapshot?.league));
  const tabs = computed(() => {
    const all = tabsOf(archive.value, league.value);
    // Two can have one name, from an older version.
    return all.map(({ id, name }) => {
      const same = all.filter((tab) => isSameName(tab.name, name));
      return { id, name: same.length > 1 ? `${name} (${same.findIndex((tab) => tab.id === id) + 1})` : name };
    });
  });
  const nameOf = (id: string) => tabs.value.find((tab) => tab.id === id)?.name ?? "";
  const chosen = computed(() => {
    const kept = look.value.tabs[league.value.toLowerCase()];
    return (tabs.value.find(({ id }) => id === kept) ?? tabs.value[0])?.id;
  });
  const choose = (id: string) => setLook({ tabs: { ...look.value.tabs, [league.value.toLowerCase()]: id } });
  const add = (name: string) => attempt(() => {
    const added = addTab(archive.value, name, league.value);
    save(added.archive);
    choose(added.id);
  });
  const remove = (id: string) => attempt(() => save(removeTab(archive.value, id)));
  const removeAll = () => attempt(() => {
    deleteArchive(localStorage);
    archive.value = emptyArchive();
    isDamaged.value = false;
  });

  // ---- What they are worth

  const last = computed(() => lastOf(pointsOf(archive.value, league.value)));
  const total = computed(() => last.value && totalOf(last.value));
  const curve = computed(() => history(archive.value, league.value));
  const canAsk = computed(() => !!props.settings?.playedCommand);
  const rate = computed(() => rateOf(archive.value, league.value, canAsk.value ? say("Send /played, then Refresh.") : say("Type /played in the game just before Refresh.")));

  // ---- The user's two presses. Neither does what the other is for.

  const asked = shallowRef<{ text: string; isError?: boolean }>();
  async function askPlayed() {
    if (doing.value) return;
    doing.value = "asking";
    asked.value = undefined;
    game.inFront();
    asked.value = await sendPlayed().then(
      () => ({ text: say("Played time received. Now Refresh.") }),
      (failure) => ({ text: failure instanceof Error ? failure.message : String(failure), isError: true }));
    doing.value = undefined;
    game.done();
  }
  async function readTab() {
    if (doing.value || !chosen.value) return;
    doing.value = "reading";
    error.value = "";
    asked.value = undefined;
    const id = chosen.value;
    try {
      save(await refresh(archive.value, league.value, id, {
        screen: async (): Promise<Screen> => {
          const { width, height, data } = await invoke<{ width: number; height: number; data: number[] }>("wealth_capture");
          return { width, height, data: Uint8Array.from(data) };
        },
        read: readCurrency,
        prices: async () => { await refreshPrices(props.settings?.prices); return prices.snapshot; },
        played: playedAnswers,
        now: Date.now,
      }));
      choose(id);
    } catch (failure) {
      complain(failure);
    }
    doing.value = undefined;
  }

  /** As it is kept: damaged, someone could still make something of it. */
  const exported = () => (isDamaged.value ? (localStorage.getItem(ARCHIVE_KEY) ?? "") : JSON.stringify(archive.value, null, 2));

  return {
    error, doing, isDamaged, look, setLook, league, tabs, nameOf, chosen, choose, add, remove, removeAll,
    last, total, curve, rate, canAsk, asked, askPlayed, readTab, exported,
    isEmpty: computed(() => !isDamaged.value && !archive.value.tabs.length && !archive.value.points.length),
  };
}
