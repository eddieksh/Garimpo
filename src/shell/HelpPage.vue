<script setup lang="ts">
// What Garimpo does and how to use it, with the shortcuts as they are set. Each opens to say more.
import { computed } from "vue";
import { t } from "../i18n/i18n";
import type { Settings } from "../options/settings";
import AppIcon from "../ui/AppIcon.vue";
import { featuresOf, type Feature } from "./features";

/** `only`: one group of them, inside another page. */
const props = defineProps<{ settings: Settings | null; only?: string }>();
const emit = defineEmits<{ openOptions: [] }>();

const groups = computed(() => featuresOf(props.settings).filter(({ title }) => !props.only || title === props.only));
const labelOf = (id: NonNullable<Feature["key"]>) => props.settings?.shortcuts[id].label;
const keyOf = ({ key }: Feature) => (key && props.settings?.shortcuts[key].code ? labelOf(key) : undefined);
const inWords = (text: string, feature: Feature) =>
  t(text, { key: keyOf(feature) ?? t("(no key set)"), keep: (props.settings?.shortcuts.keepOpen.code && labelOf("keepOpen")) || t("(no key set)") });
</script>

<template>
  <section class="help">
    <h1 v-if="!only">{{ t("Help") }}</h1>
    <template v-for="{ title, features } in groups" :key="title">
      <h2 v-if="!only">{{ t(title) }}</h2>
      <div class="features">
        <component :is="feature.more.length ? 'details' : 'div'" v-for="feature in features" :key="feature.id" class="feature">
          <component :is="feature.more.length ? 'summary' : 'div'" class="head">
            <AppIcon :name="feature.icon" />
            <strong>{{ t(feature.name) }}</strong>
            <template v-if="feature.key">
              <kbd v-if="keyOf(feature)">{{ keyOf(feature) }}</kbd>
              <button v-else type="button" :title="t('Set a key in the Options')" @click.prevent="emit('openOptions')">{{ t("no key") }}</button>
            </template>
            <span class="gist">{{ t(feature.gist) }}</span>
          </component>
          <p v-for="text in feature.more" :key="text">{{ inWords(text, feature) }}</p>
        </component>
      </div>
    </template>
  </section>
</template>

<style scoped>
.help { color: #9db0b0; }
h1 { margin: 0 0 0.3rem; font-size: 1.2rem; color: #f2b84b; }
h2 { margin: 1.1rem 0 0.4rem; font-size: 0.85rem; font-weight: 600; letter-spacing: 0.04em; color: #2fd6a6; }
.features { display: grid; grid-template-columns: repeat(auto-fill, minmax(19rem, 1fr)); gap: 0.6rem; align-items: start; }
.feature { padding: 0.6rem 0.8rem; background: #0f1b1e; border: 1px solid #203236; border-radius: 8px; }
.feature[open] { background: #142528; border-color: #2b5a52; }
.head { display: grid; grid-template-columns: 1.4em 1fr auto; gap: 0.2rem 0.5rem; align-items: center; list-style: none; }
summary.head { cursor: pointer; }
summary.head:hover strong { color: #f2b84b; }
summary:focus-visible { outline: 2px solid #f2b84b; outline-offset: 3px; }
strong { font-weight: 600; color: #eaf0ea; }
.gist { grid-column: 2 / -1; font-size: 0.92em; }
kbd, button { padding: 0 0.45em; font: inherit; font-size: 0.82em; border-radius: 4px; white-space: nowrap; }
kbd { color: #f2b84b; background: #17262a; border: 1px solid #46626a; }
button { color: #84989a; background: none; border: 1px dashed #46626a; cursor: pointer; }
p { margin: 0.5rem 0 0 1.9em; line-height: 1.45; color: #c0cdca; }
</style>
