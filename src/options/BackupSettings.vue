<script setup lang="ts">
// The settings in a file, to take elsewhere or to give the builds to a friend. The files are chosen, written and read by
// src-tauri/src/transfer.rs: this page never has what is in them, only what it is told of it.
import { invoke } from "@tauri-apps/api/core";
import { computed, ref } from "vue";
import { t } from "../i18n/i18n";
import "./form.css";
import OnOff from "./OnOff.vue";

/** What the file chosen has. */
interface Found {
  kind: "all" | "profiles";
  /** Of the Garimpo that wrote it. */
  version: string;
  profiles: string[];
  login: boolean;
  account: boolean;
  /** Crafts and trades. */
  saved: number;
}

const isProfilesOnly = ref(false);
const isPersonalOut = ref(true);
const found = ref<Found | null>(null);
const isBusy = ref(false);
const said = ref<{ text: string; isError?: boolean }>();
/** `what` returns what to say then, if anything. */
async function attempt(what: () => Promise<string | undefined>) {
  isBusy.value = true;
  said.value = undefined;
  try {
    const text = await what();
    said.value = text ? { text } : undefined;
  } catch (failure) {
    said.value = { text: String(failure), isError: true };
  }
  isBusy.value = false;
}

const write = () => attempt(async () => {
  const profilesOnly = isProfilesOnly.value;
  const isWritten = await invoke<boolean>("export_settings", { profilesOnly, personal: !profilesOnly && !isPersonalOut.value });
  if (!isWritten) return undefined;
  return profilesOnly ? "Build profiles exported." : "Settings exported.";
});
const choose = () => attempt(async () => {
  if (found.value) await invoke("import_apply", { apply: false });
  found.value = null;
  found.value = await invoke<Found | null>("import_pick");
  return undefined;
});
const answer = (apply: boolean) => attempt(async () => {
  const isProfiles = found.value?.kind === "profiles";
  found.value = null;
  await invoke("import_apply", { apply });
  if (!apply) return undefined;
  return isProfiles ? "Build profiles added." : "Settings imported.";
});

const about = computed(() => {
  const { kind, version, profiles, saved, login, account } = found.value!;
  const names = profiles.join(", ") || "—";
  if (kind === "profiles") return { text: [t("Build profiles from Garimpo {version}: {names}. They will be added next to yours.", { version, names })] };
  return {
    text: [
      t("Settings from Garimpo {version}, with the profiles {names}.", { version, names }),
      ...(saved ? [t("Saved crafts and trades in the file: {n}. They are added to yours, which stay as they are.", { n: saved })] : []),
      login ? t("The file also holds a trade-site login: it will replace yours.") : account ? t("The file also holds an account name.") : t("Your trade-site login and account name stay as they are."),
    ],
    warning: t("They replace all your current settings (shortcuts, overlay, profiles…)."),
  };
});
</script>

<template>
  <section class="form">
    <h2>{{ t("Backup") }}</h2>
    <p>{{ t("Save your settings to a file, to bring them to another computer or after a reinstall, or share your build profiles (map marks and item rules) with a friend.") }} {{ t("Your saved crafts and trades are in it too, unless you export only the profiles.") }}</p>
    <OnOff class="profiles-only" :title="t('Only the build profiles')" :on="isProfilesOnly" @turn="(on) => (isProfilesOnly = on)">
      <p>{{ t("Map marks and item rules, nothing else: imported, they are added next to the profiles already there.") }}</p>
    </OnOff>
    <OnOff v-if="!isProfilesOnly" class="personal-out" :title="t('Leave out personal data')" :on="isPersonalOut" @turn="(on) => (isPersonalOut = on)">
      <p>{{ t("Your trade-site login (POESESSID) and account name stay out of the file.") }}</p>
      <p v-if="!isPersonalOut" class="warning">{{ t("⚠ The file will hold your POESESSID in plain text: anyone who has it can use your trade-site session. Don't share it, and keep it safe.") }}</p>
    </OnOff>
    <div class="line">
      <button type="button" class="export" :disabled="isBusy" @click="write">{{ t("Export…") }}</button>
      <button type="button" class="import" :disabled="isBusy" @click="choose">{{ t("Import…") }}</button>
      <span v-if="said" role="status" :class="said.isError ? 'error' : 'done'">{{ t(said.text) }}</span>
    </div>
    <div v-if="found" class="found">
      <p v-for="line in about.text" :key="line">{{ line }}</p>
      <p v-if="about.warning" class="warning">{{ about.warning }}</p>
      <div class="line">
        <button type="button" class="main apply" :disabled="isBusy" @click="answer(true)">{{ found.kind === "profiles" ? t("Add them") : t("Replace my settings") }}</button>
        <button type="button" class="leave" :disabled="isBusy" @click="answer(false)">{{ t("Cancel") }}</button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.found { display: grid; gap: 0.4rem; padding: 0.7rem 0.9rem; border: 1px solid #46626a; border-radius: 5px; background: #17262a; }
</style>
