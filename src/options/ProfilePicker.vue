<script setup lang="ts">
// The build in use, of those the user has.
import type { MapCheck } from "./settings";
import { textIn } from "../ui/field";

defineProps<{ label: string; check: MapCheck }>();
defineEmits<{ pick: [place: number] }>();
</script>

<template>
  <label class="line">{{ label }}<select class="profile" :value="Math.min(check.active, check.profiles.length - 1)" @change="$emit('pick', Number(textIn($event)))"><option v-for="({ name }, place) in check.profiles" :key="place" :value="place">{{ name }}</option></select></label>
</template>
