<script setup lang="ts">
// The map check in the overlay: a verdict for this build, the map's figures, then its stats. A click
// on a stat changes its mark, kept in the profile for every map to come.
import { computed, nextTick, watch } from "vue";
import { t } from "../i18n/i18n";
import type { CopiedItem } from "../item/item";
import type { MapCheck } from "../options/settings";
import { activeProfile, mapLines, mapSummary, markCount, nextMark, withMark, withProfile, type MapLine, type Mark } from "./map-check";

const props = defineProps<{ item: CopiedItem; check: MapCheck }>();
const emit = defineEmits<{ change: [check: MapCheck]; layout: [] }>();

const SIGNS: Record<Mark, string> = { brick: "⛔", danger: "⚠", wanted: "★" };
const HINTS: Record<Mark, string> = {
  brick: "Brick for this profile: can't run it. Click: wanted.",
  danger: "Dangerous for this profile. Click: brick.",
  wanted: "Wanted for this profile. Click: no mark.",
};

const profile = computed(() => activeProfile(props.check));
const lines = computed(() => mapLines(props.item, profile.value));
const marked = computed(() => markCount(profile.value) > 0);

const verdicts = computed(() => {
  const n = (mark: Mark) => lines.value.filter((l) => l.mark === mark).length;
  const said = (count: number, one: string, many: string) => t(count === 1 ? one : many, { n: count });
  const [brick, danger, wanted] = [n("brick"), n("danger"), n("wanted")];
  const out: { tone: string; text: string }[] = [];
  if (brick) out.push({ tone: "brick", text: `⛔ ${t("Don't run this map")} · ${said(brick, "1 brick modifier", "{n} brick modifiers")}` });
  if (danger) out.push({ tone: "danger", text: `⚠ ${said(danger, "1 dangerous modifier", "{n} dangerous modifiers")}` });
  if (!brick && !danger && marked.value) out.push({ tone: "safe", text: `✓ ${t("No dangerous modifier")}` });
  if (wanted) out.push({ tone: "wanted", text: `★ ${said(wanted, "1 wanted modifier", "{n} wanted modifiers")}` });
  return out;
});

const press = (line: MapLine) => emit("change", withProfile(props.check, withMark(profile.value, line.key, nextMark(line.mark))));
const pick = (event: Event) => emit("change", { ...props.check, active: Number((event.target as HTMLSelectElement).value) });

// The overlay window is as high as its content.
watch([lines, verdicts], () => nextTick(() => emit("layout")), { immediate: true });
</script>

<template>
  <section class="map">
    <header>
      <h2>{{ item.name || item.baseType }}</h2>
      <label v-if="check.profiles.length > 1">
        {{ t("Profile") }}
        <select :value="Math.min(check.active, check.profiles.length - 1)" @change="pick">
          <option v-for="(p, i) in check.profiles" :key="i" :value="i">{{ p.name }}</option>
        </select>
      </label>
    </header>
    <p v-for="v in verdicts" :key="v.tone" class="verdict" :class="v.tone">{{ v.text }}</p>
    <p class="figures"><span v-for="s in mapSummary(item)" :key="s.label">{{ s.label }} <b>{{ s.value }}</b></span></p>
    <button v-for="(line, i) in lines" :key="i" type="button" class="stat" :class="[line.mark, { implicit: line.kind === 'implicit' }]" :title="t(line.mark ? HINTS[line.mark] : 'Click: dangerous.')" @click="press(line)">
      <span aria-hidden="true">{{ line.mark && SIGNS[line.mark] }}</span>{{ line.text }}
    </button>
    <small v-if="!lines.length">{{ t("No modifier: copy it with the mod check shortcut (advanced copy) to see them.") }}</small>
    <small v-else-if="!marked">{{ t("Click a modifier to mark it dangerous for your build, again for brick (can't run it), again for wanted, again to clear it. Your marks are kept for every waystone.") }}</small>
    <p v-if="item.corrupted" class="corrupted">{{ t("Corrupted") }}</p>
  </section>
</template>

<style scoped>
.map { display: grid; gap: 0.3rem; }
header { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; }
h2, p { margin: 0; }
h2 { font-size: 1.1em; color: #f2b84b; }
label, small { color: #9db0b0; font-size: 0.85em; }
select { font: inherit; color: #eaf0ea; background: #17262a; border: 1px solid #2b3d42; }
.verdict { padding: 0.3rem 0.6rem; border-left: 3px solid currentColor; background: #17262a; font-weight: 600; }
.figures { display: flex; flex-wrap: wrap; gap: 0.1rem 0.9rem; color: #9db0b0; font-size: 0.88em; }
.figures b { color: #eaf0ea; }
.stat { display: grid; grid-template-columns: 1.4em 1fr; padding: 0.2rem 0.3rem; font: inherit; text-align: left; color: var(--current-mods, #9fb7ff); background: none; border: 0; border-left: 3px solid transparent; cursor: pointer; }
.stat:hover { background: #1a2b2f; }
.stat:focus-visible { outline: 1px solid #f2b84b; }
.stat.implicit { color: #c3c9b8; }
.stat.brick, .brick { color: #ff7b70; }
.stat.danger, .danger { color: #f0a65a; }
.stat.wanted, .wanted, .safe { color: #6fd08c; }
.stat.brick, .stat.danger, .stat.wanted { border-left-color: currentColor; background: #17262a; }
.corrupted { color: #e05a4f; }
</style>
