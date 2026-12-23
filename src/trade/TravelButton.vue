<script setup lang="ts">
import { t } from "../i18n/i18n";
import AppIcon from "../ui/AppIcon.vue";
import type { Travel } from "./travel";

const props = defineProps<{ travel: Travel; offer: { id: string; hideoutToken?: string } }>();
const { loggedIn, said, go } = props.travel;
</script>

<template>
  <span v-if="said[offer.id]" class="said">{{ said[offer.id] }}</span>
  <button
    v-else type="button" class="hideout" :class="{ off: !loggedIn || !offer.hideoutToken }"
    :title="loggedIn ? t('Travel to the seller\'s hideout (with your trade-site login)') : t('Travel to the seller\'s hideout: needs your pathofexile2.com login (Options → Price check)')"
    @click="go(offer)"
  ><AppIcon name="house" /></button>
</template>

<style scoped>
button { display: inline-flex; padding: 0.15rem 0.3rem; border: 1px solid #2b3d42; border-radius: 3px; background: #17262a; color: #ffcf70; cursor: pointer; }
button:hover { border-color: #f2b84b; }
button :deep(svg) { width: 13px; height: 13px; }
.off { opacity: 0.45; }
.said { color: #6fd08c; font-size: 0.85em; }
</style>
