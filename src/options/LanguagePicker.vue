<script setup lang="ts">
// Portuguese or English: a pair of buttons, the one in use pressed. Until one is chosen, Windows' language.
import { ref } from "vue";
import { language, t, type Language } from "../i18n/i18n";
import { saveSettings } from "./settings";

defineProps<{ compact?: boolean }>();
const CHOICES: { code: Language; name: string }[] = [{ code: "pt", name: "Português" }, { code: "en", name: "English" }];
const problem = ref(false);

async function choose(code: Language) {
  problem.value = await saveSettings({ language: code }).then(() => false, () => true);
}
</script>

<template>
  <div class="languages" :class="{ compact }" role="group" :aria-label="t('Language')">
    <button v-for="{ code, name } in CHOICES" :key="code" type="button" :lang="code" :aria-pressed="language === code" :aria-label="name" :title="name" @click="choose(code)">
      {{ compact ? code.toUpperCase() : name }}
    </button>
    <span v-if="problem" role="alert">{{ t("Not saved.") }}</span>
  </div>
</template>

<style scoped>
.languages { display: inline-flex; align-items: center; }
button { padding: 0.3rem 0.8rem; font: inherit; color: #9db0b0; background: #17262a; border: 1px solid #2b3d42; cursor: pointer; }
button + button { border-left: 0; }
button:hover { color: #eaf0ea; }
button[aria-pressed="true"] { color: #0a1416; background: #f2b84b; border-color: #f2b84b; }
button:focus-visible { outline: 2px solid #f2b84b; outline-offset: 2px; }
.compact button { padding: 0.1rem 0.45rem; font-size: 0.8em; }
span { margin-left: 0.5rem; color: #e05a4f; }
</style>
