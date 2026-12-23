<script setup lang="ts">
// Something the search can be kept to, with its number: a press on the name turns it on or off.
const props = defineProps<{ label: string; name?: string; value: number; on: boolean; most?: number }>();
const emit = defineEmits<{ toggle: []; change: [value: number] }>();

function write(event: Event) {
  const box = event.target as HTMLInputElement;
  const value = Math.round(Number(box.value));
  if (value >= 1) emit("change", Math.min(value, props.most ?? Infinity));
  else box.value = String(props.value);
}
</script>

<template>
  <span class="chip" :class="{ on }">
    <button type="button" :aria-pressed="on" @click="emit('toggle')">{{ label }}</button>
    <input type="number" min="1" :max="most" :value="value" :aria-label="name ?? label" @change="write" />
  </span>
</template>

<style scoped>
.chip { display: inline-flex; overflow: hidden; border: 1px solid #22353a; border-radius: 5px; background: #0f1b1e; color: #9db0b0; font-size: 0.82em; }
.on { border-color: #6fd08c; color: #eaf0ea; }
button { padding: 0.15rem 0.2rem 0.15rem 0.65rem; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; }
input { width: 2.6em; padding: 0 0.3rem 0 0; border: 0; background: none; color: #eaf0ea; font: inherit; font-weight: 600; text-align: center; appearance: textfield; }
input::-webkit-inner-spin-button { display: none; }
input:focus { outline: none; background: #17262a; }
</style>
