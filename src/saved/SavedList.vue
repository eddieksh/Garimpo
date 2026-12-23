<script setup lang="ts">
// What the user saved of one kind, over the page it is of: to save what is there, and to bring one back. Nothing is
// lost without a question.
import { computed, ref, shallowRef, watch } from "vue";
import { t } from "../i18n/i18n";
import AppIcon from "../ui/AppIcon.vue";
import ConfirmStrip from "../ui/ConfirmStrip.vue";
import { textIn } from "../ui/field";
import type { Material, Problem, SavedAbout, SavedEntry, SavedKind } from "./entry";
import { isLast, lastOf, setLast, useSavedList } from "./saved-list";
import SavedRow from "./SavedRow.vue";

const props = defineProps<{
  kind: SavedKind;
  /** What the page has now: its name if the user gives none, what the list will say of it, and all of it. */
  suggested: string;
  /** None: there is nothing to save. */
  about: SavedAbout | null;
  pack: () => unknown;
  /** What the user did to it, as text to compare. "": nothing. */
  work: () => string;
  /** Puts one in the page, and says what of it couldn't be. Null: nothing could. */
  open: (entry: SavedEntry) => Promise<Problem[] | null>;
  cost?: (materials: Material[]) => string;
  unfolded?: boolean;
  /** The name of the button that goes back to the item, where one was opened over it. */
  leave?: string;
}>();
const emit = defineEmits<{ layout: []; leave: [] }>();
const say = (text: string) => text;
const TITLES: Record<SavedKind, string> = { craft: say("Saved crafts"), trade: say("Saved trades") };

const isOpen = ref(props.unfolded === true);
const shownId = ref(lastOf(props.kind)?.id);

// ---- What is said of the last thing done

const error = ref("");
const done = ref("");
const problems = shallowRef<Problem[]>([]);
const complain = (failure: unknown) => { error.value = t(String(failure)); };
const { listed, put, rename, remove, whole } = useSavedList(props.kind, complain);

const busy = ref(false);
/** `action` returns what to say of it. */
async function act(action: () => Promise<string>) {
  if (busy.value) return;
  busy.value = true;
  question.value = undefined;
  error.value = done.value = "";
  try {
    done.value = await action();
  } catch (failure) {
    complain(failure);
  }
  busy.value = false;
}

// ---- Asked first

interface Question {
  /** Under which one. None: of the page. */
  id?: string;
  text: string;
  yes: string;
  then: () => void;
}
const question = shallowRef<Question>();
const answered = () => { const { then } = question.value!; question.value = undefined; then(); };
function unlessLost(then: () => void, asking: Omit<Question, "then">) {
  const work = props.work();
  if (work && !isLast(props.kind, work)) question.value = { ...asking, then };
  else then();
}

// ---- What can be done

/** As the user wrote it. */
const written = ref<string>();
const name = computed(() => written.value ?? props.suggested);
async function keep(id: string, as: string) {
  // The page can change before the file is written.
  const [work, about, data] = [props.work(), props.about!, props.pack()];
  await put(id, as, about, data);
  setLast(props.kind, id, work);
  shownId.value = id;
}
const saveNew = () => act(async () => {
  const as = name.value.trim() || props.suggested;
  await keep(crypto.randomUUID(), as);
  written.value = undefined;
  return t("Saved: {name}", { name: as });
});
const askReplace = ({ id, name }: SavedEntry) => {
  const then = () => act(async () => { await keep(id, name); return t("Replaced: {name}", { name }); });
  question.value = { id, text: t("Replace what {name} holds with what is shown now?", { name }), yes: t("Replace"), then };
};
const askRemove = ({ id, name }: SavedEntry) => {
  const then = () => act(async () => {
    await remove(id);
    if (shownId.value === id) shownId.value = undefined;
    return t("Deleted: {name}", { name });
  });
  question.value = { id, text: t("Delete {name}?", { name }), yes: t("Delete"), then };
};
const renameTo = (id: string, now: string) => act(async () => { await rename(id, now); return ""; });

function askOpen({ id, name }: SavedEntry) {
  const then = () => act(async () => {
    problems.value = [];
    const entry = await whole(id);
    const said = entry ? await props.open(entry) : null;
    if (!said) {
      error.value = t("{name} can't be opened: what it holds can't be read. It stays in the list, and nothing else changed.", { name });
      return "";
    }
    problems.value = said;
    setLast(props.kind, id, props.work());
    shownId.value = id;
    return t("Opened: {name}", { name });
  });
  unlessLost(then, { id, text: t("Open {name}? What is shown now isn't saved and will be lost.", { name }), yes: t("Open without saving") });
}
function askLeave() {
  const then = () => {
    problems.value = [];
    error.value = done.value = "";
    shownId.value = undefined;
    emit("leave");
  };
  unlessLost(then, { text: t("Leave this craft? What is shown now isn't saved and will be lost."), yes: t("Leave without saving") });
}

// ---- The list

const MANY = 8;
const words = ref("");
const seen = computed(() => {
  const wanted = words.value.toLowerCase().split(/\s+/);
  return listed.value.entries.filter(({ name, about }) => wanted.every((word) => `${name} ${about.label}`.toLowerCase().includes(word)));
});
const costOf = ({ about: { materials } }: SavedEntry) => (materials?.length ? props.cost?.(materials) : undefined);

watch([isOpen, listed, seen, question, error, done, problems], () => emit("layout"), { flush: "post" });
</script>

<template>
  <section class="saved">
    <header>
      <button type="button" class="saved-toggle" :aria-expanded="isOpen" @click="isOpen = !isOpen"><AppIcon :name="isOpen ? 'chevron-down' : 'chevron-right'" /> {{ t(TITLES[kind]) }} ({{ listed.entries.length }})</button>
      <button v-if="leave" type="button" class="leave" @click="askLeave">{{ leave }}</button>
    </header>
    <ConfirmStrip v-if="question && !question.id" :question="question.text" :action="question.yes" @yes="answered" @no="question = undefined" />
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="done" class="done" role="status">{{ done }}</p>
    <p v-for="({ text, vars }, place) in problems" :key="place" class="warning">⚠ {{ t(text, vars) }}</p>

    <div v-if="isOpen" class="body">
      <p v-if="listed.source === 'backup'" class="warning">{{ t("The saved file was damaged: this is the copy made before its last change. The damaged file is kept as saved.broken.json.") }}</p>
      <p v-if="listed.source === 'lost'" class="warning">{{ t("The saved file is damaged and has no copy: it is kept as saved.broken.json, and the list starts again.") }}</p>
      <form v-if="about" class="save" @submit.prevent="saveNew">
        <input class="name" type="text" maxlength="120" :value="name" :placeholder="suggested" :aria-label="t('Name')" @input="written = textIn($event)" />
        <button type="button" class="primary" :disabled="busy" @click="saveNew">{{ t("Save") }}</button>
      </form>
      <input v-if="listed.entries.length > MANY" class="search" type="search" :value="words" :placeholder="t('Find a saved entry')" :aria-label="t('Find a saved entry')" @input="words = textIn($event)" />
      <p v-if="!listed.entries.length">{{ t("Nothing saved yet. What you save stays on this computer, in Garimpo's own file.") }}</p>
      <p v-else-if="!seen.length">{{ t("Nothing matches this search.") }}</p>
      <ul>
        <SavedRow
          v-for="entry in seen" :key="entry.id" :entry="entry" :cost="costOf(entry)" :is-shown="entry.id === shownId" :replaceable="!!about" :busy="busy"
          @open="askOpen(entry)" @replace="askReplace(entry)" @rename="(now) => renameTo(entry.id, now)" @remove="askRemove(entry)" @layout="emit('layout')"
        >
          <ConfirmStrip v-if="question?.id === entry.id" :key="question.text" :question="question.text" :action="question.yes" @yes="answered" @no="question = undefined" />
        </SavedRow>
      </ul>
      <p v-if="listed.unreadable">{{ t("{n} damaged entries of the file can't be shown. They are kept in it.", { n: listed.unreadable }) }}</p>
    </div>
  </section>
</template>

<style scoped>
.saved { margin: 0.4rem 0; padding: 0.15rem 0.45rem; border: 1px solid #2b3d42; border-radius: 4px; }
header { display: flex; align-items: center; gap: 0.3rem; }
.saved :deep(button) { padding: 0.2rem 0.55rem; border: 1px solid #2b3d42; border-radius: 3px; background: #17262a; color: #c0cdca; font: inherit; font-size: 0.85em; cursor: pointer; }
.saved :deep(button:hover:not(:disabled)) { border-color: #f2b84b; }
.saved :deep(button:disabled) { opacity: 0.6; cursor: default; }
.saved :deep(.danger) { background: #a03a30; color: #fff; }
.saved :deep(.confirm) { flex: 1 0 100%; }
.saved .saved-toggle { flex: 1; border-color: transparent; background: none; color: #eaf0ea; font-size: 0.9em; text-align: left; }
.saved .primary { border-color: #6fd08c; background: #1d4034; color: #6fd08c; font-weight: 700; }
.saved :deep(input) { min-width: 0; padding: 0.2rem 0.4rem; border: 1px solid #2b3d42; border-radius: 3px; background: #0f1b1e; color: #eaf0ea; font: inherit; font-size: 0.85em; }
.saved :deep(input::placeholder) { color: #84989a; }
.save { display: flex; gap: 0.35rem; margin: 0.25rem 0; }
.save input { flex: 1; }
.search { width: 100%; box-sizing: border-box; }
.saved > p, .body > p { margin: 0.3rem 0; color: #9db0b0; font-size: 0.82em; line-height: 1.35; }
.saved .error { color: #ff8a7a; }
.saved .done { color: #8fd6a8; }
.saved .warning { color: #f2b84b; }
ul { max-height: 18em; margin: 0; padding: 0; overflow-y: auto; list-style: none; }
</style>
