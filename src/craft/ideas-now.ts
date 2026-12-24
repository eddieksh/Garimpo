// The craft ideas at the prices Garimpo has now.
import { computed } from "vue";
import { prices } from "../market/prices";
import { craftIdeas } from "./ideas";

export const ideasNow = computed(() => {
  const { values = {}, units, trends } = prices.snapshot ?? {};
  const exalted = units?.exalted;
  if (!exalted) return [];
  const inExalted = (amount: number | undefined) => (amount === undefined ? undefined : amount / exalted);
  return craftIdeas(Object.keys(values), { value: (name) => inExalted(values[name]), volume: (name) => inExalted(trends?.[name]?.volume), trend: (name) => trends?.[name] });
});
export const payingNow = computed(() => ideasNow.value.filter(({ profit }) => profit > 0));
