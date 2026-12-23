<script setup lang="ts">
// Something that can be turned on, with what it does under it.
defineProps<{ on: boolean; title: string; disabled?: boolean }>();
defineEmits<{ turn: [on: boolean] }>();
</script>

<template>
  <div class="on-off" :class="{ unavailable: disabled }">
    <label><input type="checkbox" :checked="on" :disabled="disabled" @change="$emit('turn', !on)" />{{ title }}</label>
    <div v-if="$slots.default" class="about"><slot /></div>
  </div>
</template>
