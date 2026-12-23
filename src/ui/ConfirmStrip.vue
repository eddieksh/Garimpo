<script setup lang="ts">
// Asks, in the page, before something is lost. Anything but the action itself is a no: Cancel, which
// has the focus, Escape, or going elsewhere.
import { onMounted, useTemplateRef } from "vue";
import { t } from "../i18n/i18n";

defineProps<{ question: string; action: string }>();
const emit = defineEmits<{ yes: []; no: [] }>();
const no = useTemplateRef<HTMLButtonElement>("no");
onMounted(() => no.value?.focus?.());
const left = ({ currentTarget, relatedTarget }: FocusEvent) => {
  if (!(currentTarget as HTMLElement | null)?.contains(relatedTarget as Node | null)) emit("no");
};
</script>

<template>
  <div class="confirm" role="alertdialog" :aria-label="t('Confirm')" @focusout="left" @keydown.esc.stop.prevent="emit('no')">
    <p>{{ question }}</p>
    <button type="button" class="danger" @click="emit('yes')">{{ action }}</button>
    <button ref="no" type="button" class="cancel" @click="emit('no')">{{ t("Cancel") }}</button>
  </div>
</template>

<style scoped>
.confirm { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; margin: 0.4rem 0; padding: 0.4rem 0.7rem; background: #2a1613; border-left: 3px solid #e05a4f; }
p { flex: 1 1 14em; margin: 0; overflow-wrap: anywhere; }
button { font: inherit; padding: 0.25rem 0.8rem; color: #eaf0ea; background: #2b3d42; border: 0; cursor: pointer; }
.danger { background: #a03a30; }
button:focus-visible { outline: 2px solid #f2b84b; outline-offset: 2px; }
</style>
