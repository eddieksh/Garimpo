<script setup lang="ts">
// Commands sent to the game's chat. They are more than one action for a key press, which GGG doesn't allow: they stay
// off until the user, told so, turns them on.
import { t } from "../i18n/i18n";
import "./form.css";
import OnOff from "./OnOff.vue";
import ShortcutSettings from "./ShortcutSettings.vue";
import { useSettings } from "./use-settings";

const { settings, error, save } = useSettings();
</script>

<template>
  <section v-if="settings" class="form">
    <h2>{{ t("Chat commands") }}</h2>
    <p v-if="error" class="error" role="alert">{{ t(error) }}</p>
    <div class="careful">
      <strong>⚠ {{ t("GGG's rule: one key press may do only one action in the game.") }}</strong>
      <p>{{ t("A chat command does several: it opens the chat, pastes the command and sends it. That goes against GGG's rules. Use it at your own risk: your account could be sanctioned or banned, and Garimpo can't be held responsible.") }}</p>
      <p>{{ t("Off by default. Everything else in Garimpo keeps to the rule.") }}</p>
    </div>
    <OnOff class="hideout" :title="t('Turn on the /hideout shortcut: I understand it\'s against GGG\'s rules and at my own risk')" :on="settings.chatCommands" @turn="(chatCommands) => save({ chatCommands })" />
    <div :class="{ unavailable: !settings.chatCommands }"><ShortcutSettings section="chat" /></div>
    <OnOff class="played" :title="t('Turn on the Send /played button in Wealth: I understand it\'s against GGG\'s rules and at my own risk')" :on="settings.playedCommand" @turn="(playedCommand) => save({ playedCommand })" />
  </section>
</template>
