// The craft simulator as the user has it: the steps done on a copy of the item, and the one being prepared. Nothing
// here shows anything, and nothing reaches the game.

import { computed, nextTick, ref, shallowRef, watch } from "vue";
import { modData } from "../data/mod-data";
import type { CopiedItem } from "../item/item";
import type { CraftDraft } from "../saved/saved-craft";
import { craftContext } from "./craft-item";
import { craftSessions, currentState, newSession, type CraftSession } from "./craft-session";
import { methodStatus, type MethodStatus } from "./method-status";
import { craftMethods, methodOmens, omenTargets, type CraftMethod } from "./methods";
import { activeOmens, startCraft, type CraftStage } from "./simulate";
import type { UtilityAssumptions } from "./utility-crafting";

type MarkStage = Extract<CraftStage, { type: "mods" }>;
type State = MethodStatus["state"];
const FIRST: State[] = ["yes", "maybe", "no", "info"];
export const byUse = (one: State, other: State) => FIRST.indexOf(one) - FIRST.indexOf(other);
export const canUse = ({ state }: MethodStatus) => state === "yes" || state === "maybe";
const flipped = <T>(list: T[], value: T) => (list.includes(value) ? list.filter((other) => other !== value) : [...list, value]);

export type Simulator = ReturnType<typeof useSimulator>;
export function useSimulator(props: Readonly<{ item: CopiedItem }>) {
  // ---- The item and its steps

  const sessionOf = (item: CopiedItem) => craftSessions.get(item) ?? newSession(item);
  const session = shallowRef<CraftSession>(sessionOf(props.item));
  function setSession(change: Partial<CraftSession>) {
    session.value = { ...session.value, ...change };
    craftSessions.set(props.item, session.value);
  }
  const state = computed(() => currentState(session.value));
  const item = computed(() => state.value.item);

  /** The omens to be used up by the next step. */
  const omens = ref<string[]>([]);
  const contextWith = (names: string[]) => craftContext(item.value, modData, names, state.value.assumptions);
  const context = computed(() => contextWith(omens.value));

  const undo = () => setSession({ steps: session.value.steps.slice(0, -1) });
  const reset = () => setSession(newSession(props.item));
  /** What the user knows and the copy doesn't tell: of the item as it is now, whichever step left it so. */
  function assume(changes: UtilityAssumptions) {
    const { start, steps } = session.value;
    const known = { ...state.value, assumptions: { ...state.value.assumptions, ...changes } };
    const last = steps[steps.length - 1];
    setSession(last ? { steps: [...steps.slice(0, -1), { ...last, state: known }] } : { start: { ...start, ...known } });
  }

  // ---- The methods

  const methods = craftMethods(modData);
  const statuses = computed(() => new Map(methods.map((method) => [method.name, methodStatus(method, context.value)])));
  const statusOf = ({ name }: CraftMethod) => statuses.value.get(name)!;
  const chosen = ref<string | null>(null);
  const method = computed(() => methods.find(({ name }) => name === chosen.value));
  const status = computed(() => method.value && statusOf(method.value));

  const omensOf = computed(() => (method.value ? methodOmens(method.value, context.value.itemClass) : []));
  const flipOmen = (name: string) => { omens.value = flipped(omens.value, name); };
  /** Of an omen: what it changes, and whether that works with it. */
  const changedBy = computed(() => {
    if (method.value?.engine.by !== "omen") return [];
    const active = contextWith([...new Set([...omens.value, method.value.name])]);
    return omenTargets(method.value, modData)
      .map((target) => ({ method: target, state: methodStatus(target, active).state }))
      .sort((one, other) => byUse(one.state, other.state));
  });
  function useOmenWith(target: string) {
    omens.value = [...new Set([...omens.value, method.value!.name])];
    chosen.value = target;
  }

  // ---- The step being prepared

  const stage = shallowRef<CraftStage | null>(null);
  /** The step asks for modifiers of the item: it goes on doing so while their result is chosen. */
  const marking = shallowRef<MarkStage | null>(null);
  /** The places of those clicked. */
  const marks = ref<number[]>([]);
  const answered = ref(false);

  function ask(next: CraftStage | null) {
    if (next?.type === "mods") marking.value = next;
    stage.value = next;
  }
  function restart() {
    marking.value = null;
    marks.value = [];
    answered.value = false;
    const ready = method.value && status.value && method.value.engine.by !== "omen" && canUse(status.value);
    ask(ready ? startCraft(method.value!, status.value!, context.value, state.value) : null);
  }
  watch([method, context], restart, { immediate: true });
  watch(() => props.item, (now) => {
    session.value = sessionOf(now);
    omens.value = [];
    chosen.value = null;
  });

  /** The user's answer leads to another question, or to a step done. */
  function answer(next: CraftStage) {
    if (next.type !== "done") {
      answered.value = true;
      return ask(next);
    }
    const spent = activeOmens(method.value!, context.value);
    const { log, materials, state } = next;
    setSession({ steps: [...session.value.steps, { method: method.value!, omens: spent, materials, log, state }] });
    omens.value = omens.value.filter((name) => !spent.includes(name));
  }

  const markOf = (place: number) => marking.value?.options.find(({ index }) => index === place);
  const canMark = (place: number) => { const option = markOf(place); return !!option && !option.blocked; };
  /** Returns whether there is something to see of it. */
  function mark(place: number): boolean {
    const asking = marking.value;
    if (!asking || !canMark(place)) return false;
    marks.value = asking.multiple ? flipped(marks.value, place).sort((a, b) => a - b) : marks.value.includes(place) ? [] : [place];
    if (!marks.value.length) {
      ask(asking);
      return false;
    }
    const next = asking.next(marks.value);
    // With nothing more to choose, the step still waits for the user to add it.
    ask(next.type === "done" ? { type: "confirm", log: next.log, next: () => next } : next);
    return true;
  }

  // ---- To be saved, and opened again

  const draft = (): CraftDraft => ({ method: chosen.value, omens: [...omens.value], marks: [...marks.value] });
  async function prepare(saved: CraftDraft) {
    omens.value = [...saved.omens];
    chosen.value = saved.method;
    // The new method and omens start the step anew first.
    await nextTick();
    restart();
    for (const place of saved.marks) if (!marks.value.includes(place)) mark(place);
  }

  return {
    session, state, item, omens, context, undo, reset, assume,
    methods, statusOf, chosen, method, status, omensOf, flipOmen, changedBy, useOmenWith,
    stage, marking, marks, answered, restart, answer, markOf, canMark, mark, draft, prepare,
  };
}
