<script setup lang="ts">
// The sellers of the exchange: what one costs, how many they have, and the way to them.
import { language, t } from "../i18n/i18n";
import type { Offer } from "../market/exchange";
import { formatPrice } from "../market/prices";
import { age, currencyIcon, currencyName } from "./listing";
import TravelButton from "./TravelButton.vue";
import { useTravel } from "./travel";

defineProps<{
  offers: Offer[];
  /** Says what each is of, where the search is for more than one thing. */
  itemName?: (id: string) => string;
}>();
const emit = defineEmits<{ layout: []; error: [text: string] }>();

const travel = useTravel((text) => { emit("error", text); emit("layout"); });
const whole = ({ pay, currency, get }: Offer) => t("{pay} {currency} for {get}", { pay, currency: currencyName(currency), get });
</script>

<template>
  <table class="offers">
    <tbody>
      <tr v-for="offer in offers" :key="offer.id">
        <td class="price" :title="whole(offer)">
          <b>{{ formatPrice(offer.price) }}</b> <img v-if="currencyIcon(offer.currency)" :src="currencyIcon(offer.currency)" alt="" /> {{ currencyName(offer.currency) }}
        </td>
        <td v-if="itemName">{{ itemName(offer.item) }}</td>
        <td class="dim" :title="t('In stock')">×{{ offer.stock.toLocaleString(language) }}</td>
        <td class="dim">{{ age(offer.indexed) }}</td>
        <td class="seller" :title="offer.seller">{{ offer.seller }}</td>
        <td class="go"><TravelButton :travel="travel" :offer="offer" /></td>
      </tr>
    </tbody>
  </table>
</template>

<style scoped>
table { width: 100%; border-collapse: collapse; font-size: 0.85em; }
td { padding: 0.15rem 0.3rem; border-bottom: 1px solid #1b2c30; white-space: nowrap; }
b { display: inline-block; min-width: 3em; color: #eaf0ea; text-align: right; }
img { width: 1.4em; height: 1.4em; vertical-align: middle; }
.dim { color: #84989a; }
.seller { max-width: 9rem; overflow: hidden; color: #9db0b0; text-overflow: ellipsis; }
.go { text-align: right; }
</style>
