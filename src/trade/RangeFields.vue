<script setup lang="ts">
import { t } from "../i18n/i18n";
import { numberIn } from "../ui/field";

defineProps<{ min?: number; max?: number; of?: string }>();
const emit = defineEmits<{ change: [range: { min?: number; max?: number }] }>();
</script>

<template>
  <span class="range">
    <input type="number" step="any" class="min" :value="min" :placeholder="t('min')" :aria-label="of ? `${of}: ${t('min')}` : t('min')" @change="emit('change', { min: numberIn($event) })" />
    <input type="number" step="any" class="max" :value="max" :placeholder="t('max')" :aria-label="of ? `${of}: ${t('max')}` : t('max')" @change="emit('change', { max: numberIn($event) })" />
  </span>
</template>

<style scoped>
.range { display: inline-flex; flex: none; }
input { width: 4.4em; box-sizing: border-box; padding: 0.15rem 0.2rem; border: 1px solid #2b3d42; border-radius: 3px; background: #0f1b1e; color: #eaf0ea; font: inherit; font-size: 0.85em; text-align: center; appearance: textfield; }
input::-webkit-inner-spin-button { display: none; }
.min { border-radius: 3px 0 0 3px; }
.max { margin-left: -1px; border-radius: 0 3px 3px 0; }
input:focus-visible { position: relative; outline: 2px solid #f2b84b; }
input::placeholder { color: #84989a; }
</style>
