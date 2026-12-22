/** A search limited to Instant Buyout and to a top price in Exalted Orbs (the site converts the other currencies). */
export function withLiveStatus(source: object, max: number): object {
  const { query } = JSON.parse(JSON.stringify(source)) as { query: Record<string, any> };
  const trade = query.filters?.trade_filters?.filters;
  return {
    query: {
      ...query,
      status: { option: "securable" },
      filters: { ...query.filters, trade_filters: { filters: { ...trade, price: { max } } } },
    },
    sort: { price: "asc" },
  };
}
