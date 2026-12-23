<script setup lang="ts">
// To read a tab: first the time played, which only the rate needs, and then the screen. The user presses each one.
import { t } from "../i18n/i18n";
import type { Wealth } from "./wealth";

const props = defineProps<{ wealth: Wealth; pinned?: boolean }>();
const emit = defineEmits<{ options: [] }>();
const { doing, isDamaged, canAsk, asked, askPlayed, readTab } = props.wealth;
</script>

<template>
  <div class="steps">
    <span>
      <b>1</b>
      <button v-if="canAsk" type="button" class="ask-played" :disabled="!!doing || isDamaged" @click="askPlayed">{{ doing === "asking" ? t("Sending…") : t("Send /played") }}</button>
      <span v-else>{{ t("Type /played in the game") }} <span class="dim">{{ t("(or") }} <button type="button" class="link" @click="emit('options')">{{ t("turn on a button") }}</button> {{ t("in Options, Chat commands)") }}</span></span>
    </span>
    <span><b>2</b><button type="button" class="refresh" :disabled="!!doing || isDamaged" @click="readTab">{{ doing === "reading" ? t("Reading…") : t("Refresh") }}</button></span>
    <span v-if="asked" role="status" :class="asked.isError ? 'error' : 'received'">{{ t(asked.text) }}</span>
    <span v-else class="dim">{{ t("Step 1 is only for the rate per hour.") }} {{ canAsk && !pinned ? t("Pin this window to keep it in view.") : "" }}</span>
  </div>
</template>

<style scoped>
.steps { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 1rem; margin-bottom: 0.6rem; }
.steps > span { min-width: 0; }
b { display: inline-block; width: 1.4em; margin-right: 0.45rem; border: 1px solid #46626a; border-radius: 50%; color: #f2b84b; font-size: 0.8em; line-height: 1.4em; text-align: center; }
.steps .refresh { border-color: #6fd08c; background: #6fd08c; color: #0a1416; font-weight: 600; }
.refresh:hover:not(:disabled) { border-color: #eaf0ea; }
.steps .link { padding: 0; border: 0; background: none; color: #f2b84b; text-decoration: underline; }
.received { color: #6fd08c; }
</style>
