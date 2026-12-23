<script setup lang="ts">
// What a tab had when it was last read, currency by currency.
import { computed } from "vue";
import { language, t } from "../i18n/i18n";
import AppIcon from "../ui/AppIcon.vue";
import type { Point } from "./archive";
import type { Count } from "./count";
import { amount, moment } from "./format";
import { clicked, ordered, spokenOrder, type Column, type Order } from "./row-order";
import { currencyPicture } from "./wealth";
import { priceIn, totalOf, worthOf } from "./worth";

const props = defineProps<{ point: Point; tabId: string; name: string; order?: Order }>();
const emit = defineEmits<{ order: [order: Order] }>();
const say = (text: string) => text;
const COLUMNS: { by: Column; title: string }[] = [
  { by: "name", title: say("Currency") }, { by: "quantity", title: say("Quantity") }, { by: "each", title: say("Each (ex)") }, { by: "total", title: say("Total (div)") },
];

const reading = computed(() => props.point.readings[props.tabId]!);
const title = computed(() => {
  const { divines } = totalOf(props.point, props.tabId);
  return [props.name, moment(reading.value.at), divines !== undefined && `${amount(divines)} div`].filter(Boolean).join(" · ");
});
const rows = computed(() => ordered(
  Object.entries(reading.value.counts).map(([name, count]) => ({ name, count, each: priceIn("exalted", props.point, name), total: worthOf(props.point, props.tabId, name) })),
  props.order, language.value));
const howMany = (count: Count) => (count.kind === "unknown" ? t("Unknown") : count.kind === "exact" ? amount(count.value) : `${amount(count.lower)}+`);
</script>

<template>
  <details>
    <summary>{{ title }}</summary>
    <div class="scroll">
      <table>
        <thead>
          <tr>
            <th v-for="{ by, title: words } in COLUMNS" :key="by" scope="col" :aria-sort="spokenOrder(by, order)">
              <button type="button" class="sort" :title="t('Sort by this column')" @click="emit('order', clicked(by, order))">
                <span>{{ t(words) }}</span><span class="arrow" aria-hidden="true"><AppIcon v-if="order?.by === by" :name="order.descending ? 'chevron-down' : 'chevron-up'" /></span>
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="{ name: currency, count, each, total } in rows" :key="currency" :class="{ unknown: count.kind === 'unknown' }">
            <td><img v-if="currencyPicture(currency)" :src="currencyPicture(currency)" alt="" loading="lazy" />{{ currency }}</td>
            <td>{{ howMany(count) }}</td>
            <td>{{ each === undefined ? t("No price") : amount(each) }}</td>
            <td>{{ total === undefined ? "—" : amount(total) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </details>
</template>

<style scoped>
details { margin-top: 0.5rem; }
summary { padding: 0.3rem 0; cursor: pointer; }
.scroll { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; }
thead { background: #17262a; }
th, td { border-bottom: 1px solid #2b3d42; text-align: right; white-space: nowrap; }
th { padding: 0; color: #f2b84b; }
td, .sort { padding: 0.3rem 0.5rem; }
:is(th, td):first-child { text-align: left; white-space: normal; }
img { width: 1.5em; height: 1.5em; margin-right: 0.4rem; object-fit: contain; vertical-align: middle; }
/* The arrow has its place even when it isn't there: the columns stay where they are. */
th .sort { display: flex; justify-content: flex-end; align-items: center; width: 100%; border: 0; background: none; color: inherit; white-space: nowrap; }
th:first-child .sort { justify-content: flex-start; }
.sort:hover { color: #eaf0ea; }
.sort:focus-visible { outline-offset: -2px; }
.arrow { width: 1.4em; font-size: 0.65em; }
.unknown { color: #9db0b0; }
@media (max-width: 480px) { td, .sort { padding: 0.3rem 0.25rem; font-size: 0.9em; } }
</style>
