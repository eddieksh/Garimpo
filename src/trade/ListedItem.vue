<script setup lang="ts">
// The item of an offer, as the seller shows it.
import { t } from "../i18n/i18n";
import type { Verdict } from "../item/gear-score";
import type { ListingItem } from "./offers";

defineProps<{
  item: ListingItem;
  note?: string;
  /** By the user's rules, and what each line gives: by section, then by line. */
  score?: number;
  verdict?: Verdict;
  points: (number | undefined)[][];
}>();
</script>

<template>
  <div class="listed">
    <p class="title">{{ [item.name, item.base].filter(Boolean).join(" · ") }} <small v-if="item.ilvl">{{ t("ilvl {n}", { n: item.ilvl }) }}</small></p>
    <p v-if="note">{{ t("Seller's note: {note}", { note }) }}</p>
    <p v-for="property in item.properties" :key="property">{{ property }}</p>
    <p v-if="score !== undefined" class="score" :style="{ color: verdict?.color }">{{ t("Gear score") }} {{ score }}<template v-if="verdict"> · {{ t(verdict.label) }}</template></p>
    <ul v-for="({ kind, lines }, section) in item.sections" :key="kind" :class="kind">
      <li v-for="({ text, tier }, line) in lines" :key="line">
        <small v-if="tier" class="tier">{{ tier }}</small>{{ text }}<small v-if="points[section]?.[line] !== undefined" class="points">+{{ points[section]![line] }}</small>
      </li>
    </ul>
    <p v-if="item.corrupted" class="corrupted">{{ t("Corrupted") }}</p>
  </div>
</template>

<style scoped>
.listed { padding: 0.35rem 0.5rem; border: 1px solid #2b3d42; border-radius: 4px; background: #0e1a1d; line-height: 1.35; }
p { margin: 0; color: #9db0b0; }
.title { color: #ffcf70; font-weight: 600; }
.title small { color: #84989a; font-weight: normal; }
.score { color: #8fc8e8; font-weight: 600; }
ul { margin: 0.25rem 0 0; padding: 0.25rem 0 0; border-top: 1px solid #203236; color: var(--current-mods, #8888ff); list-style: none; }
ul:is(.enchant, .rune, .implicit) { color: #b9b4ff; }
.fractured { color: #c8a36a; }
.desecrated { color: #c58ad8; }
.tier { margin-right: 0.35rem; padding: 0 0.2rem; border: 1px solid #2b3d42; border-radius: 3px; color: #84989a; }
.points { margin-left: 0.4em; color: #8fc8e8; }
.corrupted { margin-top: 0.25rem; color: #e05a4f; }
</style>
