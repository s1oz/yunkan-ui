const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
class Video {
  constructor() {
    Object.assign(this, { listeners: new Map(), paused: true, readyState: 0, videoWidth: 640,
      currentTime: 0, seeking: false, playCalls: 0, ranges: [] });
    this.seekable = { get length() { return this.video.ranges.length; }, video: this,
      start: (i) => this.ranges[i][0], end: (i) => this.ranges[i][1] };
  }
  addEventListener(n, fn) { if (!this.listeners.has(n)) this.listeners.set(n, new Set()); this.listeners.get(n).add(fn); }
  removeEventListener(n, fn) { this.listeners.get(n)?.delete(fn); }
  emit(n) { for (const fn of [...(this.listeners.get(n) || [])]) fn(); }
  setAttribute() {}
  removeAttribute(n) { delete this[n]; }
  canPlayType() { return 'maybe'; }
  play() { this.playCalls++; this.paused = false; return Promise.resolve(); }
  pause() { this.paused = true; }
  load() {}
}
function harness(hls = false) {
  const timers = new Map(); let id = 0;
  class Hls {
    static Events = { MANIFEST_PARSED: 'manifest', LEVEL_LOADED: 'level', ERROR: 'error' };
    static ErrorTypes = { MEDIA_ERROR: 'media' };
    static isSupported() { return true; }
    constructor(options) { this.events = new Map(); this.recoveries = 0; this.options = options; }
    on(n, f) { if (!this.events.has(n)) this.events.set(n, new Set()); this.events.get(n).add(f); }
    off(n, f) { this.events.get(n)?.delete(f); }
    emit(n, d) { for (const f of [...(this.events.get(n) || [])]) f(n, d); }
    attachMedia(v) { this.video = v; }
    loadSource() { this.emit('manifest'); }
    destroy() { this.destroyed = true; }
    recoverMediaError() { this.recoveries++; }
  }
  const window = { Hls: hls ? Hls : null, addEventListener() {}, removeEventListener() {} };
  const context = vm.createContext({ window, document: {}, console,
    setTimeout: (fn, ms) => { timers.set(++id, { fn, ms }); return id; }, clearTimeout: (i) => timers.delete(i) });
  const src = fs.readFileSync(require('node:path').join(__dirname, '../public/js/media.js'), 'utf8').replace(/export /g, '');
  vm.runInContext(src + ';globalThis.moduleApi = { attachHls, stopPlayer, players };', context);
  return { ...context.moduleApi, timers, fire: () => { const batch = [...timers.values()]; timers.clear(); batch.forEach((t) => t.fn()); } };
}
test('live HLS matches the original UI low-latency configuration', () => {
  const h = harness(true), v = new Video();
  h.attachHls(v, 'live.m3u8', 'live', true);
  const options = h.players.get('live').hls.options;
  assert.equal(options.enableWorker, true);
  assert.equal(options.lowLatencyMode, true);
  assert.equal(Object.hasOwn(options, 'liveSyncDuration'), false);
  assert.equal(Object.hasOwn(options, 'liveMaxLatencyDuration'), false);
  assert.equal(Object.hasOwn(options, 'startPosition'), false);
  h.stopPlayer('live');
});
test('native HLS waits for seekable, clamps behind, and reports only positioned media', () => {
  const h = harness(), v = new Video(); let ok = 0;
  assert.equal(h.attachHls(v, 'a', 'x', true, { secondsBehind: 30, onPlay: () => ok++ }), true);
  v.readyState = 3; v.emit('loadedmetadata'); v.emit('playing');
  assert.equal(ok, 0); assert.equal(v.playCalls, 0);
  v.ranges = [[100, 120]]; v.emit('progress');
  assert.equal(v.currentTime, 100); assert.equal(ok, 1);
  h.stopPlayer('x'); assert.equal(h.timers.size, 0);
  assert.equal([...v.listeners.values()].reduce((n, set) => n + set.size, 0), 0);
});
test('explicit zero seconds starts HLS at the tail beginning without live-edge catch-up', () => {
  const h = harness(true), v = new Video();
  h.attachHls(v, 'tail.m3u8', 'replay', false, {startAt:0});
  const rec = h.players.get('replay');
  assert.equal(rec.live,false); assert.equal(rec.hls.options.startPosition,0);
  assert.equal(rec.hls.options.lowLatencyMode,false);
  v.readyState=3; v.ranges=[[0,20]]; v.currentTime=16; v.emit('loadedmetadata');
  assert.equal(v.currentTime,0);
  h.stopPlayer('replay');
});
test('native startAt waits for seek completion and paused startup never resumes', () => {
  const h = harness(), v = new Video(); let playing = false, ok = 0;
  h.attachHls(v, 'a', 'x', false, { startAt: 999, shouldPlay: () => playing, onPlay: () => ok++ });
  v.readyState = 3; v.ranges = [[10, 20]]; v.seeking = true; v.emit('loadedmetadata');
  assert.equal(v.currentTime, 19.95); assert.equal(ok, 0); assert.equal(v.playCalls, 0);
  v.seeking = false; v.emit('seeked'); assert.equal(ok, 1); assert.equal(v.paused, true);
  h.stopPlayer('x'); h.fire(); assert.equal(v.playCalls, 0);
});
for (const useHls of [false, true]) test('teardown prevents stale timers/listeners: Hls=' + useHls, () => {
  const h = harness(useHls), v = new Video(); let failed = 0;
  h.attachHls(v, 'old', 'x', true, { onFail: () => failed++ });
  const oldCallbacks = [...v.listeners.values()].flatMap((set) => [...set]);
  const oldTimers = [...h.timers.values()].map((t) => t.fn);
  const old = h.players.get('x');
  h.attachHls(v, 'new', 'x', true);
  oldCallbacks.forEach((fn) => fn()); oldTimers.forEach((fn) => fn());
  assert.equal(failed, 0); assert.equal(h.players.get('x').url, 'new');
  if (useHls) { assert.equal(old.hls.destroyed, true); assert.equal([...old.hls.events.values()].every((set) => set.size === 0), true); }
  h.stopPlayer('x'); assert.equal(h.timers.size, 0);
});
test('Hls registration precedes synchronous manifest and recovery is bounded', () => {
  const h = harness(true), v = new Video(); let fails = 0;
  v.readyState = 3; v.ranges = [[0, 60]];
  h.attachHls(v, 'a', 'x', true, { shouldPlay: () => false, startAt: 20 });
  assert.equal(v.currentTime, 20); assert.equal(v.playCalls, 0);
  h.stopPlayer('x');
  v.readyState = 0;
  h.attachHls(v, 'b', 'x', true, { onFail: () => fails++ });
  const p = h.players.get('x').hls;
  p.emit('error', { fatal: true, type: 'media' }); p.emit('error', { fatal: true, type: 'media' });
  assert.equal(p.recoveries, 1); assert.equal(fails, 1); assert.equal(h.timers.size, 0);
  h.stopPlayer('x');
});

test('deferred autoplay rejection after replacement never starts old media', async () => {
  const h = harness(), v = new Video(); let reject;
  v.readyState = 3;
  v.play = () => { v.playCalls++; return new Promise((_, fail) => { reject = fail; }); };
  h.attachHls(v, 'a', 'x', false);
  v.emit('loadeddata'); assert.equal(v.playCalls, 1);
  h.stopPlayer('x'); reject(new Error('autoplay blocked'));
  await new Promise(setImmediate);
  assert.equal(v.playCalls, 1); assert.equal(v._ykUnmute, undefined); assert.equal(h.timers.size, 0);
});
test('startup timer exhaustion is bounded even for paused media lacking metadata', () => {
  const h = harness(), v = new Video(); let fails = 0;
  h.attachHls(v, 'a', 'x', true, { shouldPlay: () => false, onFail: () => fails++ });
  for (let i = 0; i < 50; i++) h.fire();
  assert.equal(h.timers.size, 0); assert.equal(fails, 0); assert.equal(v.playCalls, 0);
  h.stopPlayer('x');
});

for (const mode of ['native', 'hls-network', 'hls-media']) test('fatal after successful playing fails once and cleans up: ' + mode, () => {
  const h = harness(mode !== 'native'), v = new Video(); let plays = 0, fails = 0;
  h.attachHls(v, 'old', 'x', true, { onPlay: () => plays++, onFail: () => fails++ });
  v.readyState = 3; v.emit('playing'); v.emit('playing');
  assert.equal(plays, 1); assert.equal(fails, 0);
  const rec = h.players.get('x');
  const oldVideoCallbacks = [...v.listeners.values()].flatMap((set) => [...set]);
  const oldHlsCallbacks = rec.hls ? [...rec.hls.events.get('error')] : [];
  if (mode === 'native') v.emit('error');
  else {
    const type = mode === 'hls-media' ? 'media' : 'network';
    rec.hls.emit('error', { fatal: true, type });
    if (type === 'media') {
      assert.equal(rec.hls.recoveries, 1); assert.equal(fails, 0);
      rec.hls.emit('error', { fatal: true, type });
    }
    assert.equal(rec.hls.destroyed, true);
    assert.equal([...rec.hls.events.values()].every((set) => set.size === 0), true);
  }
  assert.equal(fails, 1); assert.equal(h.timers.size, 0);
  assert.equal([...v.listeners.values()].every((set) => set.size === 0), true);
  // Even callbacks already queued before removal are inert after failure.
  oldVideoCallbacks.forEach((fn) => fn());
  oldHlsCallbacks.forEach((fn) => fn('error', { fatal: true, type: 'network' }));
  assert.equal(plays, 1); assert.equal(fails, 1);
  h.attachHls(v, 'new', 'x', true);
  oldVideoCallbacks.forEach((fn) => fn());
  oldHlsCallbacks.forEach((fn) => fn('error', { fatal: true, type: 'network' }));
  assert.equal(h.players.get('x').url, 'new'); assert.equal(fails, 1);
  h.stopPlayer('x');
});
