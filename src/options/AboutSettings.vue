<script setup lang="ts">
// Options → About: the version and its updates, where to ask for help, and what helps to be helped.
import { computed, onMounted, onUnmounted, ref } from "vue";
import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { openUrl } from "@tauri-apps/plugin-opener";
import { t } from "../i18n/i18n";
import { debugReport, debugState, openDebugReport, setRecording, watchDebugState } from "../shell/debug";
import { CREDITS_URL, PRIVACY_URL, REPO_URL } from "../shell/links";
import { checkForUpdate, installUpdate, updateState } from "../shell/updates";
import { getSettings, saveSettings, type Settings } from "./settings";

const version = ref("");
const settings = ref<Settings | null>(null);
const said = ref("");
const tellNews = () => window.dispatchEvent(new Event("show-whats-new"));

/** Does it, then says `done`, or that it failed and why. */
async function attempt(action: () => Promise<unknown>, done = "") {
  said.value = await action().then(() => t(done), (error) => t("It didn't work: {error}", { error: String(error) }));
}
const copy = async (text: Promise<string>) => navigator.clipboard.writeText(await text);
const copyInfo = () => attempt(() => copy(invoke<string>("diagnostic_info")), "Diagnostic info copied. Paste it (Ctrl + V) in your bug report on GitHub. It has your settings and the end of the log, nothing personal: read it before posting.");
const copyReport = () => attempt(() => copy(debugReport()), "Report copied. Paste it (Ctrl + V) on GitHub. It holds what Garimpo did and the items you checked, nothing else: read it before posting.");
const openLog = () => attempt(() => invoke("open_log"));
const record = () => {
  const start = !debugState.recording;
  return attempt(() => setRecording(start), start ? "Recording. Now do what causes the problem, then come back here and click Stop." : 'Recording stopped. Click "Copy the report" and paste it (Ctrl + V) on GitHub.');
};

/** The recording ends by itself: the backend says when it started, this counts down. */
const now = ref(Date.now());
const clock = setInterval(() => { now.value = Date.now(); }, 5000);
const ends = computed(() => (debugState.recording ? Date.now() + debugState.secondsLeft * 1000 : 0));
const minutesLeft = computed(() => Math.max(1, Math.ceil((ends.value - now.value) / 60_000)));

const listening = listen<Settings>("settings-changed", ({ payload }) => { settings.value = payload; });
onMounted(async () => {
  watchDebugState();
  [version.value, settings.value] = await Promise.all([getVersion(), getSettings()]);
});
onUnmounted(() => {
  clearInterval(clock);
  listening.then((stop) => stop(), () => {});
});
</script>

<template>
  <section v-if="settings">
    <h2>Garimpo {{ version }}</h2>
    <p>{{ t("Free software under the GPL-3.0 licence. It includes code by Andy Anthoine and contributors.") }}</p>
    <p>{{ t("It only reads the clipboard, the screen when you ask, Client.txt and public services.") }}</p>

    <p v-if="updateState.fromStore">{{ t("Installed from the Microsoft Store, which keeps it up to date.") }}</p>
    <div v-else class="row">
      <button v-if="updateState.available && updateState.progress === null" type="button" class="main" @click="installUpdate">{{ t("Install {version} and restart", { version: updateState.available.version }) }}</button>
      <button v-else type="button" :disabled="updateState.checking || updateState.progress !== null" @click="checkForUpdate(true)">{{ t(updateState.checking ? "Checking…" : "Check for updates") }}</button>
      <label><input type="checkbox" :checked="settings.checkUpdates" @change="saveSettings({ checkUpdates: ($event.target as HTMLInputElement).checked })" />{{ t("Check once a day") }}</label>
      <span role="status">{{ updateState.progress === null ? t(updateState.message) : t("Downloading… {percent}%", { percent: updateState.progress }) }}</span>
    </div>

    <div class="row">
      <button type="button" @click="tellNews">{{ t("What's new") }}</button>
      <button type="button" @click="openUrl(REPO_URL)">{{ t("GitHub page") }}</button>
      <button type="button" @click="openUrl(`${REPO_URL}/issues`)">{{ t("Send feedback") }}</button>
      <button type="button" @click="openUrl(PRIVACY_URL)">{{ t("Privacy") }}</button>
      <button type="button" @click="openUrl(CREDITS_URL)">{{ t("Credits and licences") }}</button>
    </div>

    <h3>{{ t("Record a problem") }}</h3>
    <p>{{ t("Something goes wrong? Start a recording, do it again, stop, and send the report. It notes what Garimpo does (shortcuts, the game window, the items you check, what the overlay shows), never what you type.") }}</p>
    <div class="row">
      <button type="button" :class="debugState.recording ? 'stop' : 'main'" @click="record">{{ t(debugState.recording ? "Stop the recording" : "Start recording") }}</button>
      <span v-if="debugState.recording">{{ t("Stops by itself in {minutes} min.", { minutes: minutesLeft }) }}</span>
      <template v-else-if="debugState.lines">
        <button type="button" @click="copyReport">{{ t("Copy the report") }}</button>
        <button type="button" @click="attempt(openDebugReport)">{{ t("Open the report") }}</button>
      </template>
      <button type="button" @click="copyInfo">{{ t("Copy diagnostic info") }}</button>
      <button type="button" @click="openLog">{{ t("Open the log") }}</button>
    </div>
    <p v-if="said" role="status" class="said">{{ said }}</p>
  </section>
</template>

<style scoped>
h2, h3 { margin: 1.2rem 0 0.3rem; font-size: 1.1rem; color: #f2b84b; }
h3 { font-size: 1rem; }
p, span { margin: 0.2rem 0; color: #9db0b0; font-size: 0.92em; }
.said { color: #eaf0ea; }
.row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; margin: 0.7rem 0; }
label { display: flex; align-items: center; gap: 0.5rem; cursor: pointer; }
button { padding: 0.3rem 0.9rem; font: inherit; color: #eaf0ea; background: #2b3d42; border: 0; cursor: pointer; }
button:hover:not(:disabled) { background: #385058; }
button:disabled { opacity: 0.6; cursor: default; }
.main { color: #0a1416; background: #f2b84b; font-weight: 600; }
.main:hover:not(:disabled) { background: #ffcb66; }
.stop { background: #a03a30; }
</style>
