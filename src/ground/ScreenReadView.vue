<script setup lang="ts">
// What the shortcut read on the screen, when none of it could be labelled in its place: the modifiers
// recognised, or why there are none.
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { modData } from "../data/mod-data";
import { t } from "../i18n/i18n";
import type { CopiedItem } from "../item/item";
import { MISREAD } from "./labels";
import type { ScreenLine } from "./lines";
import { matchModifiers, tiersOf, type ModifierMatch } from "./modifier-match";
import { modifiersToRead } from "./readable-modifiers";

const props = defineProps<{ lines: ScreenLine[]; error?: string | null; item: CopiedItem | null }>();
const emit = defineEmits<{ back: []; layout: [] }>();

const found = computed(() => matchModifiers(props.lines, modifiersToRead(props.item, props.lines, modData)));
const asRead = ref(false);

const oneLine = (text: string) => text.replace(/\n/g, " · ");
function about({ tier, roll, family }: ModifierMatch): string {
  const level = props.item?.itemLevel;
  return [
    ...(tier ? [oneLine(tier.text), t("roll {pct}", { pct: `${Math.round((roll ?? 1) * 100)}%` })] : [t("The value read fits no tier: it may be misread.")]),
    ...(family.lord ? [family.lord] : []),
    // The Abyss gives its own whatever the item's level.
    ...(tier && level && tier.level > level && !family.abyssal ? [t("needs item level {n}", { n: tier.level })] : []),
  ].join(" · ");
}
const ofItem = computed(() => {
  const { name, baseType, itemLevel } = props.item ?? {};
  return [name && baseType, itemLevel && `ilvl ${itemLevel}`].filter(Boolean).map((part) => ` · ${part}`).join("");
});

const changed = () => nextTick(() => emit("layout"));
watch([found, asRead], changed);
onMounted(changed);
</script>

<template>
  <section>
    <h2>{{ t("Read on screen") }}</h2>
    <p class="quiet">{{ t(MISREAD) }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="item" class="quiet">{{ t("Tiers for your last item checked:") }} <strong>{{ item.name || item.baseType }}</strong>{{ ofItem }}</p>
    <p v-else-if="!found.length" class="warning">{{ t("Check the item first (mod check), so its tiers are known: then read the screen again.") }}</p>

    <dl v-if="found.length">
      <div v-for="(one, i) in found" :key="i" :class="{ abyssal: one.family.abyssal, unsure: !one.tier }">
        <dt>T{{ one.rank ?? "?" }}<small>/{{ tiersOf(one.family).length }}</small></dt>
        <dd>
          <span class="said">{{ one.family.abyssal ? "◆ " : "" }}{{ oneLine(one.text) }}</span>
          <span class="quiet">{{ about(one) }}</span>
        </dd>
      </div>
    </dl>
    <p v-else-if="item && !error">{{ t("No modifier of this item recognised on screen ({n} lines read).", { n: lines.length }) }}</p>

    <footer>
      <button type="button" @click="emit('back')">{{ t("Back to the item") }}</button>
      <button v-if="lines.length" type="button" class="quiet" :aria-expanded="asRead" @click="asRead = !asRead">{{ t(asRead ? "Hide the text read" : "Show the text read") }}</button>
    </footer>
    <pre v-if="asRead" class="quiet">{{ lines.map(({ text }) => text).join("\n") }}</pre>
  </section>
</template>

<style scoped>
section, dl { display: grid; gap: 0.4rem; }
h2, p, dl, dd, pre { margin: 0; }
h2 { color: #ffcf70; font-size: 1.15em; }
p { color: #9db0b0; font-size: 0.9em; }
strong { color: #c0cdca; }
.quiet { color: #84989a; font-size: 0.83em; }
.error { color: #ff8a7a; }
.warning, .unsure dt { color: #f2b84b; }
dl > div { display: grid; grid-template-columns: 3.2rem 1fr; align-items: baseline; }
dt { font-weight: 600; }
small { color: #84989a; font-size: 1em; font-weight: 400; }
dd { display: grid; }
.said { color: var(--current-mods, #8888ff); }
.abyssal .said { color: #c58ad8; }
footer { display: flex; gap: 0.4rem; }
button { padding: 0.15rem 0.6rem; border: 1px solid #2b3d42; border-radius: 3px; background: #17262a; color: #c0cdca; font: inherit; cursor: pointer; }
pre { max-height: 14rem; overflow: auto; white-space: pre-wrap; }
</style>
