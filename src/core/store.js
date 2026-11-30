/** Observable state container. `update` takes a mutator over a draft copy. */
export function createStore(initial) {
  let state = initial;
  const subs = new Set();
  return {
    get: () => state,
    set(next) {
      const prev = state;
      state = next;
      for (const fn of subs) fn(state, prev);
    },
    update(mutator) {
      const draft = structuredClone(state);
      const ret = mutator(draft);
      this.set(ret === undefined ? draft : ret);
      return state;
    },
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
  };
}
