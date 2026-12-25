/** Pure parsing and lookup helpers for camera recording segments. */
export function createReplaySegmentTools({asList, toMs, now = () => Date.now()}) {
  const parseSegs = (data) => {
    let list = asList(data, ['segments', 'recordings', 'items']);
    if (!list.length && data?.channels) {
      list = [];
      for (const channel of asList(data.channels, ['channels'])) {
        list.push(...asList(channel, ['recordings', 'segments', 'items']));
      }
    }
    return list.map((segment) => {
      const startMs = toMs(segment.start_time || segment.start || segment.start_ms || segment.begin);
      let endMs = toMs(segment.end_time || segment.end || segment.end_ms);
      const duration = segment.duration_ms != null ? Number(segment.duration_ms) : Number(segment.duration || segment.durSec || 0) * 1000;
      if (!endMs && startMs) endMs = startMs + duration;
      return {id: segment.id || segment.recording_id, start: startMs, end: endMs, raw: segment};
    }).filter((segment) => segment.start && segment.end > segment.start);
  };
  const segsMaxEnd = (segments = []) => {
    let max = 0;
    const currentTime = now();
    for (const segment of segments || []) if (segment.end <= currentTime + 2000 && segment.end > max) max = segment.end;
    return max;
  };
  const segAt = (time, segments = []) => {
    let nearest = null; let nearestDistance = Infinity;
    const currentTime = now();
    for (const segment of segments || []) {
      if (segment.end > currentTime + 2000) continue;
      if (time >= segment.start && time < segment.end) return {seg: segment, offset: (time - segment.start) / 1000};
      if (time >= segment.start - 1500 && time <= segment.end + 1500) {
        const distance = Math.abs((segment.start + segment.end) / 2 - time);
        if (distance < nearestDistance) { nearest = segment; nearestDistance = distance; }
      }
    }
    if (!nearest) return null;
    const span = Math.max(0.4, (nearest.end - nearest.start) / 1000);
    return {seg: nearest, offset: Math.max(0, Math.min((time - nearest.start) / 1000, span - 0.2))};
  };
  return {parseSegs, segsMaxEnd, segAt};
}
