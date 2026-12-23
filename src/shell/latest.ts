// Only the last thing asked for counts: an answer to an earlier one, or its failure, comes too late to be shown.

export interface AskState {
  loading: (value: boolean) => void;
  /** "" when there is none any more. */
  error: (error: unknown) => void;
}

export function latestOnly() {
  let last = 0;
  async function ask<T>(request: () => Promise<T>, show: (answer: T) => Promise<void>, state: AskState): Promise<void> {
    const mine = ++last;
    const ifLast = (then: () => void) => { if (mine === last) then(); };
    state.loading(true);
    state.error("");
    try {
      const answer = await request();
      if (mine === last) await show(answer);
    } catch (error) {
      ifLast(() => state.error(error));
    }
    ifLast(() => state.loading(false));
  }
  /** Nothing asked so far counts any more. */
  ask.forget = () => void last++;
  return ask;
}
