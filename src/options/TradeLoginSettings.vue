<script setup lang="ts">
// Who the user is on the official site. Their account's name, to leave their own offers out of the prices; and, only if
// they want it, their login, to go to a seller's hideout from the overlay. The login goes to the part of Garimpo that
// keeps it encrypted, and never comes back here.
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { openUrl } from "@tauri-apps/plugin-opener";
import { computed, onMounted, onUnmounted, ref } from "vue";
import { t } from "../i18n/i18n";
import AppIcon from "../ui/AppIcon.vue";
import "./form.css";
import KeptSecret from "./KeptSecret.vue";
import { useSettings } from "./use-settings";

const { settings, save } = useSettings();
const account = computed(() => settings.value?.trade.account ?? "");
async function keepAccount(name: string) {
  await save({ trade: { account: name } });
  return true;
}

const isLoggedIn = ref(false);
/** To pathofexile2.com. The login may be an old one, of the address the trade site had. */
const isAtNewSite = ref(false);
/** The site's own window is being opened. */
const isOpening = ref(false);
const isExplained = ref(false);
/** How the last thing went: in the user's language already. */
const said = ref<{ text: string; isError?: boolean }>();
/** Returns whether it went well. */
async function attempt(what: () => Promise<unknown>, done: () => string): Promise<boolean> {
  said.value = undefined;
  try {
    await what();
    said.value = { text: done() };
    return true;
  } catch (failure) {
    said.value = { text: t(String(failure)), isError: true };
    return false;
  }
}
const loggedIn = () => {
  isLoggedIn.value = isAtNewSite.value = true;
  return account.value ? t("Saved.") : t("Saved. Type your account name above to hide your own items.");
};
const keepLogin = (id: string) => (id
  ? attempt(() => invoke("trade_login_set", { id }), loggedIn)
  : attempt(() => invoke("trade_login_clear"), () => { isLoggedIn.value = isAtNewSite.value = false; return t("Login removed from this PC."); }));
async function logIn() {
  isOpening.value = true;
  await attempt(() => invoke("trade_login_open"), () => t("Log in on the window that opened. It closes by itself once you're in; if it doesn't, paste the POESESSID below."));
  isOpening.value = false;
}

const listening = listen<{ error: string | null }>("trade-login-done", ({ payload: { error } }) => { said.value = error ? { text: t(error), isError: true } : { text: loggedIn() }; });
onMounted(async () => {
  const has = (about: { hunter?: boolean }) => invoke<boolean>("trade_login_status", about).catch(() => false);
  [isLoggedIn.value, isAtNewSite.value] = await Promise.all([has({}), has({ hunter: true })]);
});
onUnmounted(() => listening.then((stop) => stop(), () => {}));
</script>

<template>
  <div v-if="settings" class="form">
    <h3>{{ t("Your account") }}</h3>
    <KeptSecret :label="t('Your account')" hint="Name#1234" :is-kept="!!account" :keep="keepAccount">
      <button type="button" class="link" @click="openUrl('https://www.pathofexile.com/my-account')">{{ t("Open pathofexile.com") }} <AppIcon name="external-link" /></button>
    </KeptSecret>
    <p>{{ t("Your Path of Exile account name, with its # and 4 digits: pathofexile.com shows it at the top left once you're logged in (“Logged in as Name#1234”). Only used on this PC, to leave your own items for sale out of the prices: it isn't sent anywhere and nobody sees it.") }}</p>

    <h3>{{ t("Travel to hideout from the overlay") }}</h3>
    <div class="careful">
      <strong>⚠ {{ t("This uses your login to the Path of Exile website (POESESSID).") }}</strong>
      <p>{{ t("Anyone who has it is logged in as you: never share it, never post it. GGG doesn't officially allow tools to use it: use it at your own risk; Garimpo can't be held responsible.") }}</p>
      <p>{{ t("Garimpo keeps it encrypted on this PC (only your Windows account can read it), sends it only to the official Path of Exile sites, and never writes it in its logs or diagnostic info. Logging out of the website makes it stop working.") }}</p>
    </div>
    <div v-if="!isAtNewSite">
      <p v-if="isLoggedIn" class="error">{{ t("Your saved login is for the old trade site, which moved to pathofexile2.com: log in again.") }}</p>
      <button type="button" class="main log-in" :disabled="isOpening" @click="logIn">{{ t("Log in with Path of Exile") }}</button>
      <p>{{ t("Opens the official site in its own window: your password is typed there, and Garimpo doesn't see it.") }}</p>
    </div>
    <KeptSecret label="POESESSID" hint="POESESSID" hidden :is-kept="isLoggedIn" :keep="keepLogin">
      <button type="button" class="link" :aria-expanded="isExplained" @click="isExplained = !isExplained">{{ t("Where do I find it?") }}</button>
    </KeptSecret>
    <p v-if="said" role="status" :class="said.isError ? 'error' : 'done'">{{ said.text }}</p>
    <ol v-if="isExplained">
      <li>{{ t("In your browser, open pathofexile2.com and log in.") }} <button type="button" class="link" @click="openUrl('https://pathofexile2.com/trade')">{{ t("Open pathofexile2.com") }} <AppIcon name="external-link" /></button></li>
      <li>{{ t("Press F12 to open the developer tools.") }}</li>
      <li>{{ t("Chrome, Edge, Opera, Brave: tab Application → Cookies → https://pathofexile2.com. Firefox: tab Storage → Cookies → https://pathofexile2.com.") }}</li>
      <li>{{ t("Find the line named POESESSID and copy its value (32 letters and digits).") }}</li>
      <li>{{ t("Paste it here and click Save. Then a house button shows next to the Instant Buyout prices.") }}</li>
    </ol>
  </div>
</template>

<style scoped>
ol { margin: 0; padding-left: 1.4rem; color: #c0cdca; font-size: 0.88em; line-height: 1.6; }
</style>
