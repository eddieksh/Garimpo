<script setup lang="ts">
// Tells of an unexpected error (src-tauri/src/crash.rs), and helps to report it. Nothing is sent.
import { onMounted, onUnmounted, ref } from "vue";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { openUrl } from "@tauri-apps/plugin-opener";
import { t } from "../i18n/i18n";
import { REPO_URL } from "./links";

const error = ref("");
const copied = ref<boolean>();

async function look() {
  const waiting = await invoke<string | null>("take_pending_crash").catch(() => null);
  if (!waiting) return;
  error.value = waiting;
  copied.value = undefined;
}
async function copyInfo() {
  copied.value = await invoke<string>("diagnostic_info").then((text) => navigator.clipboard.writeText(text)).then(() => true, () => false);
}
async function report() {
  await copyInfo();
  await openUrl(`${REPO_URL}/issues/new`);
}

const listening = listen("app-crash", look);
onMounted(look);
onUnmounted(() => listening.then((stop) => stop(), () => {}));
</script>

<template>
  <div v-if="error" class="veil">
    <section role="alertdialog" aria-modal="true" :aria-label="t('Something went wrong')">
      <h2>{{ t("Something went wrong") }}</h2>
      <p>{{ t("Garimpo hit an unexpected error. The details were saved in the log. Reporting it helps fix it for everyone.") }}</p>
      <pre>{{ error }}</pre>
      <p v-if="copied !== undefined" role="status">{{ t(copied ? "The diagnostic info is copied: paste it (Ctrl + V) in the report." : "Couldn't copy the diagnostic info.") }}</p>
      <footer>
        <button type="button" @click="error = ''">{{ t("Close") }}</button>
        <button type="button" @click="copyInfo">{{ t("Copy diagnostic info") }}</button>
        <button type="button" class="main" @click="report">{{ t("Report the bug") }}</button>
      </footer>
    </section>
  </div>
</template>

<style scoped>
.veil { position: fixed; inset: 0; z-index: 900; display: grid; place-items: center; background: rgba(6, 12, 13, 0.72); }
section { box-sizing: border-box; width: min(42rem, 94vw); padding: 1.2rem 1.5rem; background: #142124; border-top: 3px solid #e05a4f; }
h2 { margin: 0; font-size: 1.2rem; color: #ff8a7a; }
p { margin: 0.6rem 0; color: #c0cdca; }
pre { max-height: 12rem; overflow: auto; margin: 0; padding: 0.7rem; font-size: 0.85em; white-space: pre-wrap; overflow-wrap: anywhere; background: #0c1719; }
footer { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0.5rem; margin-top: 1rem; }
button { font: inherit; padding: 0.35rem 1rem; color: #eaf0ea; background: #2b3d42; border: 0; cursor: pointer; }
.main { color: #0a1416; background: #f2b84b; font-weight: 600; }
button:focus-visible { outline: 2px solid #eaf0ea; outline-offset: 2px; }
</style>
