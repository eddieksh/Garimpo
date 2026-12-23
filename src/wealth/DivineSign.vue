<script setup lang="ts">
import { t } from "../i18n/i18n";
import { currencyPicture } from "./wealth";
</script>

<template><img :src="currencyPicture('Divine Orb')" :alt="t('Divine Orbs')" :title="t('Divine Orbs')" /></template>

<style scoped>
img { width: 1.5em; height: 1.5em; object-fit: contain; vertical-align: middle; }
</style>
