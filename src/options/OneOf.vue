<script setup lang="ts" generic="T extends string | number | boolean">
// A question of the options with a few answers, one of them chosen.
import { useId } from "vue";
import { t } from "../i18n/i18n";

defineProps<{ title: string; answers: { is: T; text: string }[]; chosen: T }>();
defineEmits<{ choose: [answer: T] }>();
const name = useId();
</script>

<template>
  <fieldset>
    <legend>{{ title }}</legend>
    <label v-for="{ is, text } in answers" :key="String(is)"><input type="radio" :name="name" :checked="is === chosen" @change="$emit('choose', is)" />{{ t(text) }}</label>
    <slot />
  </fieldset>
</template>
