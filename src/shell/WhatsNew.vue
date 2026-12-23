<script setup lang="ts">
// What's new: opens by itself, once, when a new version first starts; from About, whenever asked.
import { onMounted, onUnmounted, ref } from "vue";
import { getVersion } from "@tauri-apps/api/app";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { openUrl } from "@tauri-apps/plugin-opener";
import { language, t } from "../i18n/i18n";
import { getSettings, saveSettings } from "../options/settings";
import AppIcon from "../ui/AppIcon.vue";
import { logMessage } from "./log";
import { RELEASES_URL, recentNotes, unseenNotes, type ReleaseNotes, type Text } from "./whats-new";

const notes = ref<ReleaseNotes[]>([]);
const fresh = ref<string[]>([]);
const inLanguage = (text: Text) => text[language.value];

/** `asked`: from About. Otherwise only when there is something new to tell. */
async function open(asked: boolean) {
  try {
    const running = await getVersion();
    const { lastSeenVersion } = await getSettings();
    fresh.value = unseenNotes(lastSeenVersion, running).map((n) => n.version);
    if (!asked && (lastSeenVersion === running || !fresh.value.length)) return await seen(running);
    notes.value = recentNotes(running);
    if (asked) return;
    const window = getCurrentWindow();
    await window.unminimize();
    await window.show();
    await window.setFocus();
  } catch (error) {
    logMessage(`What's new: ${error}`);
  }
}
async function seen(version: string) {
  if ((await getSettings()).lastSeenVersion !== version) await saveSettings({ lastSeenVersion: version });
}
async function close() {
  notes.value = [];
  await seen(await getVersion());
}

const onAsked = () => open(true);
onMounted(() => {
  window.addEventListener("show-whats-new", onAsked);
  open(false);
});
onUnmounted(() => window.removeEventListener("show-whats-new", onAsked));
</script>

<template>
  <div v-if="notes.length" class="veil" @click.self="close">
    <section role="dialog" aria-modal="true" :aria-label="t('What\'s new')">
      <article v-for="{ version, kind, title, intro, sections } in notes" :key="version" :class="{ old: !fresh.includes(version) }">
        <header>
          <span class="version">{{ version }}</span>
          {{ t(kind === "features" ? "New features" : "Bug fixes") }}
          <mark v-if="fresh.includes(version)">{{ t("New") }}</mark>
        </header>
        <h2>{{ inLanguage(title) }}</h2>
        <p v-if="intro">{{ inLanguage(intro) }}</p>
        <template v-for="(section, i) in sections" :key="i">
          <h3 v-if="section.heading">{{ inLanguage(section.heading) }}</h3>
          <ul><li v-for="(item, j) in section.items" :key="j">{{ inLanguage(item) }}</li></ul>
        </template>
      </article>
      <footer>
        <button type="button" class="link" @click="openUrl(RELEASES_URL)">{{ t("Every update on GitHub") }} <AppIcon name="external-link" /></button>
        <button type="button" class="main" @click="close">{{ t("Got it") }}</button>
      </footer>
    </section>
  </div>
</template>

<style scoped>
.veil { position: fixed; inset: 0; z-index: 890; display: grid; place-items: center; background: rgba(6, 12, 13, 0.72); }
section { box-sizing: border-box; width: min(40rem, 94vw); max-height: 92vh; overflow: auto; padding: 1.2rem 1.5rem 0; background: #142124; border-top: 3px solid #f2b84b; }
article { padding-bottom: 1.1rem; margin-bottom: 1.1rem; border-bottom: 1px solid #2b3d42; }
article.old { opacity: 0.68; }
header { color: #9db0b0; font-size: 0.85em; }
.version { margin-right: 0.5em; color: #f2b84b; font-variant-numeric: tabular-nums; font-weight: 700; }
mark { margin-left: 0.5em; padding: 0 0.4em; color: #0a1416; background: #6fd08c; }
h2 { margin: 0.2rem 0 0.5rem; font-size: 1.25rem; color: #eaf0ea; }
h3 { margin: 0.6rem 0 0.2rem; font-size: 1em; color: #c0cdca; }
ul { margin: 0; padding-left: 1.1rem; line-height: 1.5; }
footer { position: sticky; bottom: 0; display: flex; justify-content: space-between; padding: 0.8rem 0; background: #142124; }
button { font: inherit; padding: 0.35rem 1rem; cursor: pointer; }
.link { padding-inline: 0; color: #9db0b0; background: none; border: 0; }
.main { color: #0a1416; background: #f2b84b; border: 0; font-weight: 600; }
button:focus-visible { outline: 2px solid #eaf0ea; outline-offset: 2px; }
</style>
