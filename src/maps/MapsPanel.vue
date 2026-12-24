<script setup lang="ts">
// Maps: the session read from the game's log (maps, time, deaths) and the search to paste in the
// stash or at a vendor, made from the marks of the active build profile.
import { computed, onMounted, onUnmounted, ref } from "vue";
import { invoke } from "@tauri-apps/api/core";
import { modData } from "../data/mod-data";
import { activeProfile, mapModTexts, markCount } from "./map-check";
import { SEARCH_LIMIT, stashSearch, TOP_TIER } from "./stash-search";
import { remembered } from "../shell/remembered";
import { clock, readSession, type LogEvent } from "./session";
import { logTime } from "../data/log-time";
import { saveSettings, type Settings } from "../options/settings";
import { t, writeNumber } from "../i18n/i18n";
import "../ui/tools.css";

const props = defineProps<{ settings: Settings }>();
const emit = defineEmits<{ saved: [Settings]; marks: [] }>();

// The session.
const READ_EVERY = 15_000;
const SHOWN = 15;
const events = ref<LogEvent[]>([]);
const now = ref(Date.now());
const read = ref(false);
const error = ref("");
async function load() {
  try {
    const list = await invoke<{ at: string; kind: LogEvent["kind"]; area: string; level: number; seed: string }[]>("session_events");
    events.value = list.flatMap((e) => {
      const at = logTime(e.at);
      return at === undefined ? [] : [{ ...e, at }];
    });
    error.value = "";
  } catch (e) {
    error.value = String(e);
  }
  read.value = true;
}
const session = computed(() => readSession(events.value, now.value));
const numbers = computed(() => {
  const s = session.value;
  if (!s) return [];
  return [
    { label: "Maps finished", value: String(s.done) },
    { label: "Maps an hour", value: s.perHour === undefined ? "—" : writeNumber(s.perHour, 1) },
    { label: "Average time", value: s.average === undefined ? "—" : clock(s.average) },
    { label: "Deaths", value: String(s.deaths), title: "Party members' deaths count too: the game's log says them the same way." },
    { label: "Time in maps", value: `${Math.round(s.inMaps * 100)}%`, title: "The rest is hideout, trades and stash." },
    { label: "Session", value: clock(s.length) },
  ];
});
let clockTimer: ReturnType<typeof setInterval> | undefined;
let readTimer: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  load();
  clockTimer = setInterval(() => (now.value = Date.now()), 1000);
  readTimer = setInterval(load, READ_EVERY);
});
onUnmounted(() => {
  clearInterval(clockTimer);
  clearInterval(readTimer);
});

// The search.
const check = computed(() => props.settings.mapCheck);
const profile = computed(() => activeProfile(check.value));
const waystoneMods = mapModTexts(modData).filter((m) => m.group === "waystone");
const texts = new Map(waystoneMods.map((m) => [m.key, m.text]));
const keys = waystoneMods.map((m) => m.key);
const danger = remembered("stash.danger", true);
const wanted = remembered("stash.wanted", false);
const tierText = remembered("stash.tier", "1");
const tier = computed(() => Math.min(TOP_TIER, Math.max(1, Number(tierText.value) || 1)));
const search = computed(() => stashSearch(profile.value, { danger: danger.value, wanted: wanted.value, tier: tier.value }, keys));
const copied = ref("");
async function copy() {
  const text = search.value.text;
  try {
    await navigator.clipboard.writeText(text);
    copied.value = text;
  } catch {
    copied.value = "";
    error.value = t("Could not copy. Try again.");
  }
}
async function pick(active: number) {
  emit("saved", await saveSettings({ mapCheck: { active } }));
}
</script>

<template>
  <section class="tool maps">
    <h1>{{ t("Maps") }}</h1>
    <p v-if="error" class="bad">{{ error }}</p>

    <h2>{{ t("Mapping session") }}</h2>
    <template v-if="session">
      <dl class="numbers">
        <div v-for="n in numbers" :key="n.label" :title="n.title && t(n.title)"><dt>{{ t(n.label) }}</dt><dd>{{ n.value }}</dd></div>
      </dl>
      <div class="scroll">
        <table>
          <thead><tr><th>{{ t("Map") }}</th><th>{{ t("Area level") }}</th><th>{{ t("Time inside") }}</th><th>{{ t("Deaths") }}</th></tr></thead>
          <tbody>
            <tr v-for="r in session.runs.slice(0, SHOWN)" :key="r.key">
              <td><strong>{{ r.name }}</strong> <span v-if="r.current" class="good">{{ t("playing now") }}</span></td>
              <td>{{ r.level || "—" }}</td>
              <td>{{ clock(r.time) }}</td>
              <td :class="{ bad: r.deaths }">{{ r.deaths || "—" }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="dim">{{ t("Read from the game's own log. 45 minutes without changing area end the session.") }}</p>
    </template>
    <p v-else class="dim">{{ read ? t("No map yet: enter one and it shows here.") : t("Reading the game's log…") }}</p>

    <h2>{{ t("Waystone search for the stash") }}</h2>
    <p class="dim">{{ t("A text to paste in the search box of the stash or of a vendor: only the waystones your build can run stay lit. For the game in English.") }}</p>
    <div class="row">
      <label>{{ t("Profile") }}
        <select :value="Math.min(check.active, check.profiles.length - 1)" @change="pick(Number(($event.target as HTMLSelectElement).value))">
          <option v-for="(p, i) in check.profiles" :key="i" :value="i">{{ p.name }}</option>
        </select>
      </label>
      <label>{{ t("Lowest tier") }} <input v-model="tierText" type="number" min="1" :max="TOP_TIER" /></label>
      <label><input v-model="danger" type="checkbox" /> {{ t("Leave out the dangerous ones too") }}</label>
      <label><input v-model="wanted" type="checkbox" /> {{ t("Only with a wanted modifier") }}</label>
    </div>
    <div v-if="search.text" class="box actions">
      <code>{{ search.text }}</code>
      <div class="row copy">
        <button class="primary" @click="copy">{{ copied === search.text ? t("Copied") : t("Copy") }}</button>
        <span class="dim">{{ t("{n} of {max} characters", { n: search.text.length, max: SEARCH_LIMIT }) }}</span>
      </div>
      <p v-if="search.left.length" class="warn">{{ t("Not in the search: {mods}", { mods: search.left.map((k) => texts.get(k) ?? k).join(" · ") }) }}</p>
    </div>
    <p v-if="!markCount(profile)">{{ t("No modifier marked in this profile yet: mark what your build can't run, and the search leaves it out.") }}</p>
    <button class="small" @click="emit('marks')">{{ t("Mark the modifiers") }}</button>
  </section>
</template>

<style scoped>
.numbers { display: grid; grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr)); gap: .6rem; margin: 0 0 .8rem; }
.numbers div { background: #17262a; border: 1px solid #20363b; border-radius: 10px; padding: .55rem .8rem; }
dt { color: #9db0b0; font-size: .85em; }
dd { margin: 0; font-size: 1.4rem; font-weight: 600; font-variant-numeric: tabular-nums; }
td { font-variant-numeric: tabular-nums; }
code { display: block; color: #ffcf70; font-size: 1.02em; overflow-wrap: anywhere; user-select: all; }
.copy { margin: .6rem 0 0; }
.box .warn { margin: .5rem 0 0; }
</style>
