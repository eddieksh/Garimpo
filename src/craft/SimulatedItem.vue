<script setup lang="ts">
// The item as the steps leave it, where the modifiers a step asks for are clicked; and those steps, with what they cost.
import { computed } from "vue";
import { t } from "../i18n/i18n";
import { affixRoom } from "../item/item";
import { formatChance } from "./chances";
import type { SimulatedMod } from "./craft-item";
import type { CraftPrices } from "./craft-prices";
import { logWords, methodName } from "./craft-words";
import type { Simulator } from "./simulator";

const props = defineProps<{ craft: Simulator; prices: CraftPrices; saved?: boolean }>();
const { session, state, item, marking, marks, markOf, canMark, mark, undo, reset } = props.craft;

const facts = computed(() => {
  const { quality, augmentSockets, gem, corrupted, sanctified, mirrored } = item.value;
  const all: [unknown, string, isBad?: boolean][] = [
    [quality, t("Quality: {n}%", { n: quality ?? 0 })],
    [augmentSockets !== undefined, t("Augment Sockets: {n}", { n: augmentSockets ?? 0 })],
    [gem?.level, t("Gem level: {n}", { n: gem?.level ?? 0 })],
    [gem?.supportSockets, t("Support Gem Sockets: {n}", { n: gem?.supportSockets ?? 0 })],
    [corrupted, t("Corrupted"), true],
    [sanctified, t("Sanctified"), true],
    [mirrored, t("Mirrored"), true],
  ];
  return all.filter(([isTrue]) => isTrue).map(([, text, isBad]) => ({ text, isBad }));
});

/** The lines that aren't modifiers, and which of them the steps brought: the copied item doesn't have those. */
const extras = computed(() => {
  const { item: copied } = session.value.start;
  const { enchants, grantedSkills = [], runes } = item.value;
  const compared = (lines: string[], before: string[] = [], change = "Added") => {
    const known = [...before];
    return lines.map((text) => {
      const place = known.indexOf(text);
      if (place >= 0) known.splice(place, 1);
      return { lines: text.split("\n"), change: place < 0 ? change : undefined };
    });
  };
  return [...compared(enchants, copied.enchants), ...compared(grantedSkills, copied.grantedSkills, "Upgraded"), ...compared(runes, copied.runes)];
});

const groups = computed(() => {
  const all = (item.value.mods as SimulatedMod[]).map((mod, place) => ({ mod, place }));
  const { prefixes, suffixes } = affixRoom(item.value);
  const others = all.filter(({ mod: { kind } }) => kind !== "prefix" && kind !== "suffix");
  const side = (title: string, kind: string, room: typeof prefixes) => {
    const mods = all.filter(({ mod }) => mod.kind === kind);
    return { title: `${t(title)}${room ? ` ${mods.length}/${room.max}` : ""}`, mods, isShown: mods.length > 0 || !!room?.max };
  };
  return [{ title: "", mods: others, isShown: others.length > 0 }, side("Prefixes", "prefix", prefixes), side("Suffixes", "suffix", suffixes)].filter(({ isShown }) => isShown);
});
const isMarked = (place: number) => marks.value.includes(place);
/** Written on it: that it goes, or why it can't. */
function markWords(place: number): string | undefined {
  if (marking.value && isMarked(place)) return t(marking.value.mark) + (marking.value.multiple ? ` (${marks.value.indexOf(place) + 1})` : "");
  const refused = markOf(place)?.blocked;
  return refused && t(refused);
}

const total = computed(() => props.prices.all(session.value.steps.flatMap(({ materials }) => materials)));
</script>

<template>
  <div>
    <h3>{{ t(session.steps.length ? "Simulated item" : saved ? "Item saved" : "Item copied") }}</h3>
    <p class="facts"><span v-for="{ text, isBad } in facts" :key="text" :class="{ bad: isBad }">{{ text }}</span></p>
    <ul v-if="extras.length">
      <li v-for="({ lines, change }, place) in extras" :key="place" class="extra" :class="{ changed: change }">
        <span v-for="(line, at) in lines" :key="at" class="line">{{ line }}</span>
        <span v-if="change" class="change">{{ t(change) }}</span>
      </li>
    </ul>

    <div v-if="marking" class="ask" role="status">
      <p><strong>{{ t(marking.title) }}</strong><small v-if="marking.random && marking.chance !== undefined">{{ t("{chance} each", { chance: formatChance(marking.chance) }) }}</small></p>
      <p class="hint">{{ t("The outlined modifiers can be marked. Click again to unmark.") }}</p>
      <p v-if="marking.random" class="hint">{{ t("The game picks it at random: you choose which outcome to simulate, not what the game will do.") }}</p>
    </div>

    <template v-for="{ title, mods } in groups" :key="title">
      <h4 v-if="title">{{ title }}</h4>
      <component
        :is="canMark(place) ? 'button' : 'div'" v-for="{ mod, place } in mods" :key="place"
        :type="canMark(place) ? 'button' : undefined" :aria-pressed="canMark(place) ? isMarked(place) : undefined"
        class="mod" :class="{ changed: mod.change, 'mod-pick': canMark(place), marked: isMarked(place), refused: markOf(place)?.blocked }" @click="mark(place)"
      >
        <span v-if="canMark(place)" class="box" aria-hidden="true">{{ isMarked(place) ? "✕" : "" }}</span>
        <span v-if="mod.tier" class="rank">T{{ mod.tier }}</span>
        <span class="words">
          <span v-for="(line, at) in mod.lines" :key="at" class="line">{{ line }}</span>
          <span v-if="mod.change" class="change">{{ t(mod.change) }}</span>
          <span v-if="mod.qualifier" class="qualifier">{{ t(mod.qualifier) }}</span>
          <span v-if="markWords(place)" class="mark-words">{{ markWords(place) }}</span>
        </span>
      </component>
    </template>
    <p v-for="note in state.notes" :key="note" class="hint">{{ t(note) }}</p>
    <p v-if="state.stopped" class="warn">{{ t(state.stopped) }}</p>

    <h3>{{ t("Steps") }}</h3>
    <p v-if="!session.steps.length" class="hint">{{ t("None yet: pick a method, then the result you got or want.") }}</p>
    <template v-else>
      <ol class="steps">
        <li v-for="({ method, omens, materials, log }, place) in session.steps" :key="place">
          <strong>{{ [method.name, ...omens].map(methodName).join(" + ") }}</strong>
          <span v-if="prices.shown && materials.length" class="price">{{ prices.together(materials) || t("price unknown") }}</span>
          <small v-for="(entry, at) in log" :key="at">{{ logWords(entry) }}</small>
        </li>
      </ol>
      <p v-if="prices.shown" class="total">
        <template v-if="total.total">{{ t("Total: {price}", { price: total.total }) }} <span v-if="total.missing.length" class="bad">{{ t("without {names}: no price known", { names: total.missing.join(", ") }) }}</span></template>
        <template v-else>{{ t("Total unavailable: one or more prices are missing.") }}</template>
      </p>
      <p class="buttons">
        <button type="button" class="undo" @click="undo">{{ t("Undo last step") }}</button>
        <button type="button" class="reset" @click="reset">{{ t(saved ? "Reset to the saved item" : "Reset to the copied item") }}</button>
      </p>
    </template>
  </div>
</template>

<style scoped>
.facts { display: flex; flex-wrap: wrap; gap: 0 0.8em; }
small { color: #9db0b0; font-size: 0.9em; }
.extra, .mod { padding: 0.1rem 0; font-size: 0.88em; line-height: 1.3; overflow-wrap: anywhere; }
.extra { color: #b9b4ff; }
.line { display: block; }
.mod { display: flex; align-items: baseline; gap: 0.4em; width: 100%; box-sizing: border-box; color: var(--current-mods, #8888ff); }
.words { flex: 1; min-width: 0; }

/* Those a step asks for have an outline and a box. One that is marked is struck through as well. */
.ask { margin: 0.4rem 0; padding-left: 0.5rem; border-left: 3px solid #f2b84b; }
.ask strong { margin-right: 0.4em; color: #ffcf70; }
.mod-pick { margin: 0.1rem 0; padding: 0.15rem 0.4rem; border: 1px dashed #f2b84b; background: transparent; text-align: left; }
.mod-pick:hover { background: #1f3034; }
.mod-pick.marked { border: 1px solid #ff8a7a; background: #3a1a18; }
.marked .line { opacity: 0.75; text-decoration: line-through; }
.refused .line { opacity: 0.6; }
.box { flex: none; align-self: center; width: 1em; height: 1em; border: 1px solid #f2b84b; border-radius: 2px; color: #ff8a7a; font-size: 0.85em; font-weight: 700; line-height: 1em; text-align: center; }
.mark-words { display: block; color: #9db0b0; font-size: 0.85em; }
.marked .mark-words { color: #ff8a7a; font-weight: 700; }

/* What the steps brought. */
.changed { padding-left: 0.5rem; box-shadow: inset 3px 0 #2fc4ff; }
.changed .line { color: #2fc4ff; font-weight: 600; }
.change, .qualifier, .rank { display: inline-block; padding: 0 0.3em; border: 1px solid #5a4a2a; border-radius: 3px; color: #c8a36a; font-size: 0.8em; }
.change { margin-right: 0.4em; border-color: #2fc4ff; color: #8fe0ff; font-weight: 700; }
.rank { flex: none; color: #f2b84b; }

.steps { list-style: decimal inside; }
.steps li { padding: 0.2rem 0; border-bottom: 1px solid #203236; font-size: 0.85em; overflow-wrap: anywhere; }
.steps li::marker { color: #9db0b0; }
.steps .price { margin-left: 0.4em; }
.steps small { display: block; padding-left: 1.2em; font-size: 1em; }
</style>
