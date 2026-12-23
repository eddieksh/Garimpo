<script setup lang="ts">
// The user's builds: what one can't face may be nothing to another. Each has its own marks for maps and its own rules
// for items.
import { computed, ref } from "vue";
import { t } from "../i18n/i18n";
import { NO_RULES } from "../item/tier-rules";
import { activeProfile, markCount, withProfile } from "../maps/map-check";
import ConfirmStrip from "../ui/ConfirmStrip.vue";
import { textIn } from "../ui/field";
import "./form.css";
import ProfilePicker from "./ProfilePicker.vue";
import type { MapProfile } from "./settings";
import { useSettings } from "./use-settings";

const { settings, error, save, saveBuilds } = useSettings();
const check = computed(() => settings.value!.mapCheck);
const profile = computed(() => activeProfile(check.value));

function add(like: Partial<MapProfile>) {
  const { profiles } = check.value;
  const name = t("Profile {n}", { n: profiles.length + 1 });
  const added: MapProfile = { brick: [], danger: [], wanted: [], items: NO_RULES, ...like, name };
  saveBuilds({ ...check.value, profiles: [...profiles, added], active: profiles.length });
}
function rename(event: Event) {
  const name = textIn(event).trim();
  if (name) saveBuilds(withProfile(check.value, { ...profile.value, name }));
}
const isDeleting = ref(false);
function remove() {
  isDeleting.value = false;
  saveBuilds({ ...check.value, profiles: check.value.profiles.filter((one) => one !== profile.value), active: 0 });
}
</script>

<template>
  <section v-if="settings" class="form">
    <h2>{{ t("Build profiles") }}</h2>
    <p>{{ t("One profile per build: what's dangerous or good for one character may not be for another. Each profile has its own map marks and item rules; the map check and the item check use the active one.") }}</p>
    <p v-if="error" class="error" role="alert">{{ t(error) }}</p>
    <div class="line">
      <ProfilePicker :label="t('Active profile')" :check="check" @pick="(active) => save({ mapCheck: { active } })" />
      <input type="text" class="rename" :value="profile.name" :title="t('Name of this profile')" :aria-label="t('Name of this profile')" @change="rename" />
      <button type="button" class="new" @click="add({})">{{ t("New") }}</button>
      <button type="button" class="copy" :title="t('A new profile with the same marks and rules')" @click="add(profile)">{{ t("Copy") }}</button>
      <button type="button" class="delete" :disabled="check.profiles.length < 2" @click="isDeleting = true">{{ t("Delete") }}</button>
    </div>
    <ConfirmStrip v-if="isDeleting" :question="t('Delete “{name}”, with its marks and rules?', { name: profile.name })" :action="t('Delete')" @yes="remove" @no="isDeleting = false" />
    <p>{{ t("{marks} map marks · {rules} item rules", { marks: markCount(profile), rules: profile.items?.rules.length ?? 0 }) }}</p>
  </section>
</template>
