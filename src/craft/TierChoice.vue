<script setup lang="ts">
// Every modifier that can come out, with a button for each of its tiers.
import { computed } from "vue";
import { t } from "../i18n/i18n";
import type { ModFamily, ModTier } from "../item/pools";
import { familyChances, familyKey, formatChance } from "./chances";
import type { CraftStage } from "./simulate";

const props = defineProps<{ stage: Extract<CraftStage, { type: "family" }>; showChances?: boolean }>();
const emit = defineEmits<{ choose: [family: ModFamily, tier: ModTier] }>();

const sides = computed(() => {
  const { prefixes, suffixes, weighted } = props.stage;
  const chances = props.showChances && weighted ? familyChances([...prefixes, ...suffixes])?.families : undefined;
  const chanceOf = (family: ModFamily) => {
    if (!chances) return undefined;
    const { chance, partial } = chances.get(familyKey(family)) ?? {};
    return chance === undefined ? "?" : `${partial ? "≥ " : ""}${formatChance(chance)}`;
  };
  const listed = (families: ModFamily[]) => families.map((family) => ({ family, lines: family.tiers[0]!.text.split("\n"), chance: chanceOf(family) }));
  return [{ title: "Prefixes", rows: listed(prefixes) }, { title: "Suffixes", rows: listed(suffixes) }].filter(({ rows }) => rows.length);
});
</script>

<template>
  <div>
    <h4>{{ t(stage.title, stage.vars) }}</h4>
    <p class="hint">{{ t("Click the tier obtained. T1 is the best.") }}</p>
    <template v-for="{ title, rows } in sides" :key="title">
      <h5>{{ t(title) }} ({{ rows.length }})</h5>
      <ul>
        <li v-for="{ family, lines, chance } in rows" :key="family.type">
          <span class="words">
            <template v-if="family.abyssal">◆ </template><template v-for="(line, at) in lines" :key="at"><br v-if="at" />{{ line }}</template>
            <small v-if="chance" :title="t('Chance when one modifier is added (experimental, from poe2db\'s weights).')">{{ chance }}</small>
          </span>
          <span class="tiers">
            <button v-for="tier in family.tiers" :key="tier.tier" type="button" class="tier" :title="`${tier.text}\n${t('Modifier level {level}', { level: tier.level })}`" @click="emit('choose', family, tier)">T{{ tier.tier }}</button>
          </span>
        </li>
      </ul>
    </template>
  </div>
</template>

<style scoped>
li { display: flex; align-items: baseline; gap: 0.4em; padding: 0.1rem 0; border-bottom: 1px solid #1b2c30; font-size: 0.88em; line-height: 1.3; }
.words { flex: 1; min-width: 0; overflow-wrap: anywhere; }
small { display: block; color: #9db0b0; }
.tiers { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0.2em; max-width: 45%; }
.tier { padding: 0.1em 0.45em; color: #f2b84b; font-size: 0.85em; }
</style>
