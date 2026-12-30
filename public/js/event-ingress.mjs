/** Account-aware ingestion for asynchronous live-event enrichment. */
const LIVE_SEEN_LIMIT = 1000;

export function createEventIngress({ state, normalize, known, enrich, paint }) {
  return async function acceptLiveEvent(raw) {
    const accountGeneration = state._accountGen;
    const event = normalize(raw) || raw;
    if (!event?.id || known(event.id)) return;
    if (!state._liveSeen) state._liveSeen = new Set();
    const id = String(event.id);
    state._liveSeen.delete(id);
    state._liveSeen.add(id);
    if (state._liveSeen.size > LIVE_SEEN_LIMIT) {
      state._liveSeen.delete(state._liveSeen.values().next().value);
    }
    const full = await enrich(event);
    if (state._accountGen !== accountGeneration) return;
    if (!state.recent.some((item) => String(item.id) === String(full.id))) {
      state.recent.unshift(full);
      if (state.recent.length > 80) state.recent.length = 80;
    }
    paint(full);
  };
}
