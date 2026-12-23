// To send /played the game comes in front of this window, which comes back after it: once, and only if the user is
// still waiting for it.

export function createWindowReturn(setWaiting: (isWaiting: boolean) => void, bringBack: () => Promise<unknown>) {
  /** The one waited for. Each is another object: what is left of an older one changes nothing. */
  let request: object | undefined;
  let isComing = false;
  function set(next: object | undefined) {
    request = next;
    isComing = false;
    setWaiting(!!next);
  }
  return {
    begin: () => set({}),
    /** The user went elsewhere. */
    cancel: () => set(undefined),
    async finish() {
      const mine = request;
      if (!mine || isComing) return;
      isComing = true;
      // If it can't, the user finds the answer when they open it.
      await bringBack().catch(() => {});
      if (request === mine) set(undefined);
    },
  };
}
