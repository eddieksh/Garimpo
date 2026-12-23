<script setup lang="ts">
// The menu's update button: looks for a new version, then installs it and restarts.
import { computed } from "vue";
import AppIcon from "../ui/AppIcon.vue";
import { t } from "../i18n/i18n";
import { checkForUpdate, installUpdate, updateState } from "./updates";

const busy = computed(() => updateState.checking || updateState.progress !== null);
const label = computed(() => {
  if (updateState.progress !== null) return t("Downloading… {percent}%", { percent: updateState.progress });
  if (updateState.checking) return t("Checking…");
  return updateState.available ? t("Install {version}", { version: updateState.available.version }) : t("Update app");
});
/** What the last check or install gave; a version found is already on the button. */
const message = computed(() => (busy.value || (updateState.available && !updateState.failed) ? "" : t(updateState.message)));
const press = () => (updateState.available ? installUpdate() : checkForUpdate(true));
</script>

<template>
  <div class="updates">
    <button :class="{ found: updateState.available }" :disabled="busy" :aria-label="label" :title="message || label" @click="press">
      <AppIcon name="refresh-cw" :class="{ turning: busy }" />
      <span class="name">{{ label }}</span>
    </button>
    <p v-if="message" class="message" role="status">{{ message }}</p>
  </div>
</template>

<style scoped>
.updates { margin-top: auto; }
button {
  width: 100%; display: flex; align-items: center; gap: 0.7rem; padding: 0.5rem 0.7rem; text-align: left;
  font: inherit; color: #9db0b0; background: none; border: 1px solid #2b3d42; cursor: pointer;
}
button:hover:not(:disabled) { color: #eaf0ea; background: #142528; }
button:disabled { cursor: default; }
button.found { color: #0a1416; background: #6fd08c; border-color: #6fd08c; font-weight: 600; }
button.found:hover:not(:disabled) { color: #0a1416; background: #83dd9e; }
svg { flex: none; width: 1.15rem; height: 1.15rem; }
.turning { animation: turn 1.2s linear infinite; }
@keyframes turn { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .turning { animation: none; } }
.name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.message { margin: 0.3rem 0.2rem 0.2rem; color: #9db0b0; font-size: 0.8em; line-height: 1.35; }
@media (max-width: 760px) {
  .name, .message { display: none; }
  button { justify-content: center; padding: 0.6rem; }
}
</style>
