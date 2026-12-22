<script setup lang="ts">
import AppIcon from "./AppIcon.vue";
// Options → Price check → Travel to hideout: the user's trade-site login (POESESSID), opt-in,
// behind a warning. The value is sent to the backend once and never comes back: the field then
// only shows ******. Also the user's account name, so the price check hides their own listings.
import { onMounted, onUnmounted, ref } from "vue";
import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getSettings, saveSettings, type Settings } from "../settings";
import { DEFAULT_TRADE_OPTIONS } from "../item/trade";
import { t } from "../i18n";

const settings = ref<Settings | null>(null);
const saved = ref(false);
const editing = ref(false);
const input = ref("");
const message = ref("");
const showGuide = ref(false);
/** The official site's login window is open. */
const opening = ref(false);
/** The account name is shown as ****** once saved, like the login; Change shows the field again. */
const editingAccount = ref(false);
const accountInput = ref("");
/** The site's account page: the account name is at the top left, and the POESESSID cookie is set there. */
const openSite = () => openUrl("https://www.pathofexile.com/my-account");

const trade = () => ({ ...DEFAULT_TRADE_OPTIONS, ...settings.value?.trade });

async function setAccount(account: string) {
  settings.value = await saveSettings({ trade: { account: account.trim() } });
}

function changeAccount() {
  accountInput.value = trade().account;
  editingAccount.value = true;
}

async function saveAccount() {
  await setAccount(accountInput.value);
  accountInput.value = "";
  editingAccount.value = false;
}

async function removeAccount() {
  await setAccount("");
  editingAccount.value = false;
}

/** The official site in a window of its own: Garimpo takes the session from it once logged in. */
async function openLogin() {
  message.value = "";
  opening.value = true;
  try {
    await invoke("trade_login_open");
    message.value = t("Log in on the window that opened. It closes by itself once you're in; if it doesn't, paste the POESESSID below.");
  } catch (e) {
    message.value = String(e);
  } finally {
    opening.value = false;
  }
}

async function loginDone(done: { account: string | null; error: string | null }) {
  if (done.error) {
    message.value = done.error;
    return;
  }
  saved.value = true;
  editing.value = false;
  input.value = "";
  if (done.account) await setAccount(done.account);
  message.value = done.account ? t("Saved. Your account was found.") : t("Saved. Type your account name below to hide your own items.");
}

async function saveLogin() {
  message.value = "";
  try {
    const account = await invoke<string | null>("trade_login_set", { id: input.value });
    input.value = "";
    saved.value = true;
    editing.value = false;
    if (account) {
      await setAccount(account);
      message.value = t("Saved. Your account was found.");
    } else {
      message.value = t("Saved. Type your account name below to hide your own items.");
    }
  } catch (e) {
    message.value = String(e);
  }
}

async function removeLogin() {
  message.value = "";
  try {
    await invoke("trade_login_clear");
    saved.value = false;
    editing.value = false;
    message.value = t("Login removed from this PC.");
  } catch (e) {
    message.value = String(e);
  }
}

let unlisten: UnlistenFn | undefined;
let unlistenLogin: UnlistenFn | undefined;
onMounted(async () => {
  settings.value = await getSettings();
  saved.value = await invoke<boolean>("trade_login_status").catch(() => false);
  unlisten = await listen<Settings>("settings-changed", ({ payload }) => (settings.value = payload));
  unlistenLogin = await listen<{ account: string | null; error: string | null }>("trade-login-done", ({ payload }) => loginDone(payload));
});
onUnmounted(() => {
  unlisten?.();
  unlistenLogin?.();
});
</script>

<template>
  <div v-if="settings" class="login">
    <p class="name">{{ t("Your account") }}</p>
    <div class="row">
      <template v-if="trade().account && !editingAccount">
        <input class="account" type="text" value="******" readonly />
        <button @click="changeAccount">{{ t("Change") }}</button>
        <button @click="removeAccount">{{ t("Remove") }}</button>
      </template>
      <template v-else>
        <input
          v-model="accountInput"
          class="account"
          type="text"
          placeholder="Name#1234"
          autocomplete="off"
          spellcheck="false"
          @keydown.enter="saveAccount"
        />
        <button :disabled="!accountInput.trim()" @click="saveAccount">{{ t("Save") }}</button>
        <button v-if="editingAccount" @click="editingAccount = false">{{ t("Cancel") }}</button>
      </template>
      <button class="link" @click="openSite">{{ t("Open pathofexile.com") }} <AppIcon name="external-link" /></button>
    </div>
    <p class="help">{{ t("Your Path of Exile account name, with its # and 4 digits: pathofexile.com shows it at the top left once you're logged in (“Logged in as Name#1234”). Only used on this PC, to leave your own items for sale out of the prices: it isn't sent anywhere and nobody sees it.") }}</p>

    <p class="name next">{{ t("Travel to hideout from the overlay") }}</p>
    <div class="danger">
      <p class="rule">⚠ {{ t("This uses your login to the Path of Exile website (POESESSID).") }}</p>
      <p>
        {{ t("Anyone who has it is logged in as you: never share it, never post it. GGG doesn't officially allow tools to use it: use it at your own risk; Garimpo can't be held responsible.") }}
      </p>
      <p>
        {{ t("Garimpo keeps it encrypted on this PC (only your Windows account can read it), sends it only to pathofexile.com, and never writes it in its logs or diagnostic info. Logging out of the website makes it stop working.") }}
      </p>
    </div>

    <div v-if="!saved || editing" class="row field">
      <button class="primary" :disabled="opening" @click="openLogin">{{ t("Log in with Path of Exile") }}</button>
      <span class="help">{{ t("Opens the official site in its own window: your password is typed there, and Garimpo doesn't see it.") }}</span>
    </div>
    <div class="row field">
      <template v-if="saved && !editing">
        <input class="secret" type="text" value="******" readonly />
        <button @click="editing = true">{{ t("Change") }}</button>
        <button @click="removeLogin">{{ t("Remove") }}</button>
      </template>
      <template v-else>
        <input v-model="input" class="secret" type="password" placeholder="POESESSID" autocomplete="off" spellcheck="false" @keydown.enter="saveLogin" />
        <button :disabled="!input.trim()" @click="saveLogin">{{ t("Save") }}</button>
        <button v-if="editing" @click="editing = false">{{ t("Cancel") }}</button>
      </template>
      <button class="link" @click="showGuide = !showGuide">{{ t("Where do I find it?") }}</button>
    </div>
    <p v-if="message" class="message">{{ message }}</p>

    <ol v-if="showGuide" class="guide">
      <li>
        {{ t("In your browser, open pathofexile.com and log in.") }}
        <button class="link" @click="openSite">{{ t("Open pathofexile.com") }} <AppIcon name="external-link" /></button>
      </li>
      <li>{{ t("Press F12 to open the developer tools.") }}</li>
      <li>{{ t("Chrome, Edge, Opera, Brave: tab Application → Cookies → https://www.pathofexile.com. Firefox: tab Storage → Cookies → https://www.pathofexile.com.") }}</li>
      <li>{{ t("Find the line named POESESSID and copy its value (32 letters and digits).") }}</li>
      <li>{{ t("Paste it here and click Save. Then a house button shows next to the Instant Buyout prices.") }}</li>
    </ol>
  </div>
</template>

<style scoped>
.name { color: #eaf0ea; margin: 0.3rem 0; }
.next { margin-top: 0.8rem; }
.row .help { margin: 0; flex: 1; min-width: 14rem; }
.row { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
.field { margin-top: 0.5rem; }
input { background: #0f1b1e; color: #eaf0ea; border: 1px solid #2b3d42; border-radius: 4px; padding: 0.25rem 0.45rem; font: inherit; }
.account { width: 14rem; }
.secret { width: 16rem; font-family: monospace; }
button { background: #17262a; color: #c0cdca; border: 1px solid #2b3d42; border-radius: 4px; padding: 0.2rem 0.6rem; cursor: pointer; font: inherit; }
button.primary { background: #6fd08c; border-color: #6fd08c; color: #0d181b; font-weight: 600; padding: 0.35rem 0.9rem; }
button:disabled { opacity: 0.5; cursor: default; }
button.link { background: none; border: none; color: #6fd08c; text-decoration: underline; padding: 0; }
.danger { border: 1px solid #a8433a; background: #2a1512; border-radius: 4px; padding: 0.4rem 0.7rem; color: #e8c8c0; font-size: 0.9em; }
.danger p { margin: 0.25rem 0; }
.rule { color: #ff8a7a; font-weight: 600; }
.help { color: #84989a; font-size: 0.85em; margin: 0.2rem 0 0.6rem; }
.message { color: #c0cdca; font-size: 0.85em; margin: 0.3rem 0; }
.guide { color: #c0cdca; font-size: 0.85em; margin: 0.4rem 0 0; padding-left: 1.3rem; }
.guide li { margin: 0.15rem 0; }
</style>
