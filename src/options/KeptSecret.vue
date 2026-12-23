<script setup lang="ts">
// Something of the user's that is kept, and that nobody looking over their shoulder should read: once saved it is
// never shown again, only replaced or taken out.
import { ref } from "vue";
import { t } from "../i18n/i18n";
import { textIn } from "../ui/field";

const props = defineProps<{
  label: string;
  hint: string;
  isKept: boolean;
  /** Not even while it is written. */
  hidden?: boolean;
  /** Returns whether it was. "": take it out. */
  keep: (written: string) => Promise<boolean>;
}>();
const written = ref("");
const isChanging = ref(false);
async function save(what: string) {
  if (!(await props.keep(what))) return;
  written.value = "";
  isChanging.value = false;
}
</script>

<template>
  <div class="line">
    <template v-if="isKept && !isChanging">
      <input type="text" class="kept" value="••••••" readonly :aria-label="label" />
      <button type="button" class="change" @click="isChanging = true">{{ t("Change") }}</button>
      <button type="button" class="take-out" @click="save('')">{{ t("Remove") }}</button>
    </template>
    <template v-else>
      <input :type="hidden ? 'password' : 'text'" class="write" :value="written" :placeholder="hint" :aria-label="label" autocomplete="off" spellcheck="false" @input="written = textIn($event)" @keydown.enter="written.trim() && save(written.trim())" />
      <button type="button" class="keep" :disabled="!written.trim()" @click="save(written.trim())">{{ t("Save") }}</button>
      <button v-if="isChanging" type="button" @click="isChanging = false; written = ''">{{ t("Cancel") }}</button>
    </template>
    <slot />
  </div>
</template>

<style scoped>
input { width: 15rem; max-width: 100%; box-sizing: border-box; }
</style>
