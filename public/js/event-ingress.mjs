/** Account-aware ingestion for asynchronous live-event enrichment. */
export function createEventIngress({ state, normalize, known, enrich, paint }) {
  return async function acceptLiveEvent(raw) {
    const accountGeneration = state._accountGen;
    const event = normalize(raw) || raw;
    if (!event?.id || known(event.id)) return;
    if (!state._liveSeen) state._liveSeen = new Set();
    state._liveSeen.add(String(event.id));
    const full = await enrich(event);
    if (state._accountGen !== accountGeneration) return;
    if (!state.recent.some((item) => String(item.id) === String(full.id))) {
      state.recent.unshift(full);
      if (state.recent.length > 80) state.recent.length = 80;
    }
    paint(full);
  };
}
