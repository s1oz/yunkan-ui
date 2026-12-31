const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const {createReplaySegmentTools} = require('../public/js/replay-segments.mjs');
const source = fs.readFileSync(path.join(__dirname, '../public/js/app.js'), 'utf8');
const between = (start, end) => source.slice(source.indexOf(start), source.indexOf(end, source.indexOf(start)));
const flush = () => new Promise(setImmediate);
class Video extends EventTarget {
  constructor() {
    super();
    Object.assign(this, { src: '', currentTime: 0, duration: 10, readyState: 0,
      paused: true, ended: false, seeking: false, loads: 0, playbackRate: 1 });
  }
  getAttribute(name) { return this[name]; }
  removeAttribute(name) { this[name] = ''; }
  load() { this.loads++; this.readyState = 0; this.currentTime = 0; this.ended = false; }
  play() { this.paused = false; this.ended = false; return Promise.resolve(); }
  pause() { this.paused = true; }
  emit(name) { this.dispatchEvent(new Event(name)); }
  meta() { this.readyState = 4; this.emit('loadedmetadata'); }
  end() { this.currentTime = this.duration; this.ended = true; this.paused = true; this.emit('ended'); }
}
function harness() {
  const video = new Video();
  const poster = { hidden: true, dataset: {} };
  const toggle = { textContent: '' };
  const S = { replayCam: 'cam-a', replayAt: 100000, replayPlaying: true, replayLive: false,
    replaySpeed: 2, replaySegs: [], replayTails: [], replayEventId: null, playGen: 0,
    tlStart: 1, tlEnd: 900000, replayAllEvents: [1], _replayEvAt: Date.now(), recent: [] };
  const players = new Map();
  let raf = null, refreshes = 0, now = Date.now(), timerId = 0;
  const timers = new Map();
  class Clock extends Date { static now() { return now; } }
  const context = vm.createContext({ S, players, Date: Clock, Number, Math, String, encodeURIComponent,
    URL, location: {origin: 'http://example.test'},
    $: (sel) => ({ '#rp-video': video, '#rp-poster': poster, '[data-act=rp-toggle]': toggle })[sel] || null,
    $$: () => [], mediaVolume: () => 0.5,
    stopPlayer: (key) => {
      const p = players.get(key);
      if (!p) return;
      p.video.pause(); p.video.removeAttribute('src'); p.video.load(); players.delete(key);
    },
    playMedia: (v) => v.play(), attachHls: (v, url, key) => { v.src = url; players.set(key, {video: v, hls: {}}); },
    requestAnimationFrame: (fn) => { raf = fn; return 1; }, cancelAnimationFrame: () => { raf = null; },
    clearInterval: (id) => timers.delete(id), setInterval: (fn, ms) => { const id = ++timerId; timers.set(id, {fn, ms, at: now, repeat: true}); return id; },
    clearTimeout: (id) => timers.delete(id), setTimeout: (fn, ms) => { const id = ++timerId; timers.set(id, {fn, ms, at: now}); return id; },
    document: {hidden: false}, toast: () => {},
    refreshTimelineDom: () => {}, refreshTimelineHead: () => {},
    setReplayLiveUi: (on) => { S.replayLive = on; },
    go: (route) => { S.route = route; }, panTlTo: () => {},
    ensureGrant: async () => ({url: 'live.m3u8'}), hlsFromGrant: (g) => g.url,
    aacHlsFromGrant: () => '', livePref: () => ({ source: '' }), fillAuthImg: async () => {},
    api: { get: async () => ({}) },
    ensureTlWindow: () => {}, fmtDay: (t) => String(Math.floor(t / 86400000)),
    eachDay: () => ['day'], asList: (d) => d.segments || [], toMs: Number, createReplaySegmentTools,
    filterReplayEvents: () => {}, loadTripwires: async () => {}, extraLooksEmpty: () => false,
    hydrateEventExtras: async () => {}, eventList: (d) => d.events || d, parseExtra: (ev) => ev?.extra || {},
  });
  vm.runInContext('let replayTimer = 0; let replayMedia = null;\n' +
    'const replaySegmentTools = createReplaySegmentTools({asList, toMs, now: () => Date.now()});\n' +
    'const parseSegs = replaySegmentTools.parseSegs; const segsMaxEnd = (segs = S.replaySegs) => replaySegmentTools.segsMaxEnd(segs); const segAt = (t, segs = S.replaySegs) => replaySegmentTools.segAt(t, segs);\n' +
    between('function parseReplayTails(', 'function segsMaxEnd(') +
    between('function seekVideo(', 'function eachDay(') +
    between('async function loadReplayData(', 'function tlPct(') +
    between('function applySpeed(', 'async function jumpTlEvent(') +
    between('async function jumpReplay(', 'function eventPopHtml(') +
    between('async function jumpTlEvent(', 'const root = $("#root");'), context);
  vm.runInContext('async function toggleReplay(el) { const act = "rp-toggle"; ' +
    between('    if (act === "rp-toggle") {', '    if (act === "rp-speed") {') + '}', context);
  const run = (code) => vm.runInContext(code, context);
  const dataLoad = context.loadReplayData;
  context.loadReplayData = async () => { refreshes++; };
  return { S, video, poster, toggle, context, run, dataLoad,
    frame: () => { const fn = raf; raf = null; fn?.(999999); },
    refreshes: () => refreshes,
    advance: (ms) => { now += ms; for (const [id, timer] of [...timers]) if (now - timer.at >= timer.ms && timers.has(id)) { if (!timer.repeat) timers.delete(id); else timer.at = now; timer.fn(); } },
    timers };
}
const A = {id: 'A', start: 100000, end: 110000};
const B = {id: 'B', start: 110500, end: 120500};
const C = {id: 'C', start: 121000, end: 131000};
async function start(h, segs = [A, B]) {
  h.S.replaySegs = segs;
  await h.context.playReplaySource();
  h.video.meta();
}

if (require.main === module) {
test('ended A selects chronological B from unsorted data and skips a small gap', async () => {
  const h = harness();
  await start(h, [C, A, B]);
  assert.equal(h.video.playbackRate, 2);
  h.video.end();
  await flush();
  assert.equal(h.video.src, '/api/recordings/B/download');
  assert.equal(h.S.replayAt, B.start);
  h.video.playbackRate = 1;
  h.video.meta();
  assert.equal(h.video.playbackRate, 2);
  assert.equal(h.video.currentTime, 0);
  assert.equal(h.refreshes(), 0);
});

test('timeline uses media time across speed, buffering, pause and resume', async () => {
  const h = harness(); await start(h);
  h.context.tickReplay(); h.video.currentTime = 3; h.frame();
  assert.equal(h.S.replayAt, A.start + 3000);
  h.S.replaySpeed = 4; h.context.applySpeed(h.video); h.frame();
  assert.equal(h.S.replayAt, A.start + 3000);
  h.video.readyState = 1; h.video.currentTime = 4; h.frame();
  assert.equal(h.S.replayAt, A.start + 3000);
  h.video.readyState = 4; h.video.pause(); h.frame();
  assert.equal(h.S.replayAt, A.start + 3000);
  h.S.replayPlaying = false; h.frame();
  assert.equal(h.S.replayAt, A.start + 3000);
  h.S.replayPlaying = true; await h.video.play(); h.context.tickReplay(); h.frame();
  assert.equal(h.S.replayAt, A.start + 4000);
});

test('same-file seek replaces metadata handlers and retains speed', async () => {
  const h = harness(); await start(h);
  await h.context.seekReplay(A.start + 5000);
  assert.equal(h.video.loads, 1);
  assert.equal(h.video.currentTime, 5);
  h.video.emit('loadedmetadata');
  assert.equal(h.video.currentTime, 5);
  h.video.currentTime = 6; h.frame();
  assert.equal(h.S.replayAt, A.start + 6000);
  assert.equal(h.video.playbackRate, 2);
});

test('terminal cache refresh happens once and repeated ended/resume never replays terminal', async () => {
  const h = harness(); await start(h, [A]);
  h.video.end(); await flush();
  assert.equal(h.refreshes(), 1);
  assert.equal(h.S.replayPlaying, false);
  assert.equal(h.toggle.textContent, '播放');
  const loads = h.video.loads;
  h.video.emit('ended'); await flush();
  await h.context.toggleReplay(h.toggle);
  assert.equal(h.refreshes(), 1);
  assert.equal(h.video.loads, loads);
  assert.equal(h.S.replayPlaying, false);
});

test('terminal refresh discovers B; pause during refresh is respected', async () => {
  const h = harness(); await start(h, [A]);
  let resolve;
  h.context.loadReplayData = () => new Promise((r) => { resolve = r; });
  h.video.end(); h.S.replayPlaying = false;
  h.S.replaySegs = [B, A]; resolve(); await flush();
  h.video.meta();
  assert.equal(h.video.src, '/api/recordings/B/download');
  assert.equal(h.video.paused, true);
  assert.equal(h.S.replayPlaying, false);
});

for (const change of ['seek', 'camera', 'live', 'teardown']) {
  test('pending terminal refresh and old ended are inert after ' + change, async () => {
    const h = harness(); await start(h, [A]);
    let resolve;
    h.context.loadReplayData = () => new Promise((r) => { resolve = r; });
    const oldEnded = h.run('replayMedia.valid');
    h.video.end();
    if (change === 'seek') { h.S.replaySegs = [A, B]; await h.context.seekReplay(B.start + 2000); h.video.meta(); }
    if (change === 'camera') h.S.replayCam = 'cam-b';
    if (change === 'live') h.S.replayLive = true;
    if (change === 'teardown') h.context.resetReplayMedia();
    const src = h.video.src, at = h.S.replayAt;
    h.S.replaySegs = [A, B]; resolve(); await flush();
    h.video.emit('ended'); await flush();
    assert.equal(oldEnded(), false);
    assert.equal(h.video.src, src);
    assert.equal(h.S.replayAt, at);
  });
}

test('event entries ignore finite clips and continue past event endpoint into next segment', async () => {
  for (const entry of ['jumpReplay', 'jumpTlEvent']) {
    for (const clip of [{clip_available: true}, {recording_id: 'A', seek_ms: 2000, end_ms: 5000}]) {
      const h = harness(); h.S.replaySegs = [A, B]; const calls = [];
      h.context.api.get = async (url) => { calls.push(url); return clip; };
      if (entry === 'jumpReplay') {
        await h.context.jumpReplay({id: 'event', camera_id: 'cam-a', event_time: A.start + 2000});
        assert.equal(h.S.route, '/replay');
        await h.context.playReplaySource();
      } else {
        await h.context.jumpTlEvent({dataset: {eid: 'event', cam: 'cam-a', ms: String(A.start + 2000)}});
      }
      h.video.meta();
      assert.equal(h.video.src, '/api/recordings/A/download');
      assert.equal(h.video.currentTime, 2);
      assert.equal(h.run('replayMedia.seg.id'), 'A');
      h.video.currentTime = 6; h.video.emit('timeupdate'); h.context.tickReplay(); h.frame();
      assert.equal(h.S.replayAt, A.start + 6000);
      assert.equal(h.video.paused, false);
      assert.equal(h.S.replayPlaying, true);
      assert.equal(h.S.replayEventId, 'event');
      assert.equal(h.run('replayMedia.valid()'), true);
      h.video.end(); await flush(); h.video.meta();
      assert.equal(h.video.src, '/api/recordings/B/download');
      assert.equal(h.video.currentTime, 0);
      assert.equal(h.S.replayEventId, 'event');
      assert.equal(h.run('replayMedia.valid()'), true);
      assert.equal(h.S.replayPlaying, true);
      assert.equal(h.video.paused, false);
      h.video.currentTime = 2; h.frame();
      assert.equal(h.S.replayAt, B.start + 2000);
      assert.deepEqual(calls, []);
      assert.equal(h.refreshes(), 0);
    }
  }
});

test('event jump force-refreshes an empty segment list before playing', async () => {
  const h = harness(); const calls = [];
  h.context.loadReplayData = async (options) => { calls.push(options); h.S.replaySegs = [A]; };
  await h.context.jumpTlEvent({dataset: {eid: 'event', cam: 'cam-a', ms: String(A.start + 2000)}});
  assert.equal(calls.length, 1);
  assert.equal(calls[0].force, true);
  h.video.meta();
  assert.equal(h.video.src, '/api/recordings/A/download');
  assert.equal(h.video.currentTime, 2);
});

test('event selection and +5/-5/-15 manual seeks use the same file and correct offsets', async () => {
  const h = harness(); const seg = {id: 'long', start: 100000, end: 140000};
  h.S.replaySegs = [seg]; h.video.duration = 40;
  await h.context.jumpTlEvent({dataset: {eid: 'event', cam: 'cam-a', ms: '120000'}});
  h.video.meta(); assert.equal(h.video.currentTime, 20);
  for (const [delta, offset] of [[5000, 25], [-5000, 20], [-15000, 5]]) {
    await h.context.skipReplay(delta); h.video.meta();
    assert.equal(h.video.src, '/api/recordings/long/download');
    assert.equal(h.video.currentTime, offset);
    assert.equal(h.S.replayAt, seg.start + offset * 1000);
    assert.equal(h.run('replayMedia.valid()'), true);
    assert.equal(h.S.replayPlaying, true);
  }
  assert.equal(h.video.loads, 1);
});

test('live mode tracks now and delayed old grant never replaces a new seek', async () => {
  const h = harness(); let resolve;
  h.S.replayLive = true;
  h.context.ensureGrant = () => new Promise((r) => { resolve = r; });
  const pending = h.context.playReplaySource();
  h.context.tickReplay(); h.frame(); assert.ok(Math.abs(h.S.replayAt - Date.now()) < 100);
  h.S.replayLive = false; h.S.replayAt = A.start; await start(h);
  resolve({ url: 'old-live.m3u8' }); await pending;
  assert.equal(h.video.src, '/api/recordings/A/download');
});

test('real loadReplayData discards stale camera and older request results', async () => {
  const h = harness(); const pending = [];
  h.context.api.get = (url) => new Promise((resolve) => { pending.push({url, resolve}); });
  const old = h.dataLoad({force: true});
  h.S.replayCam = 'cam-b'; const fresh = h.dataLoad({force: true});
  pending[1].resolve({segments: [B]}); await fresh;
  pending[0].resolve({segments: [A]}); await old;
  assert.equal(h.S.replaySegs[0].id, 'B');
  const older = h.dataLoad({force: true}), newer = h.dataLoad({force: true});
  pending[3].resolve({segments: [C]}); await newer;
  pending[2].resolve({segments: [A]}); await older;
  assert.equal(h.S.replaySegs[0].id, 'C');
});


test('real toggle pauses and resumes the file without seeking or changing rate', async () => {
  const h = harness(); await start(h);
  h.video.currentTime = 4;
  await h.context.toggleReplay(h.toggle);
  assert.equal(h.S.replayPlaying, false);
  assert.equal(h.video.paused, true);
  await h.context.toggleReplay(h.toggle);
  assert.equal(h.S.replayPlaying, true);
  assert.equal(h.video.paused, false);
  assert.equal(h.video.currentTime, 4);
  assert.equal(h.video.playbackRate, 2);
});

test('metadata and queued ended from an old load leave a new seek intact', async () => {
  const h = harness(); h.S.replaySegs = [A, B];
  await h.context.playReplaySource();
  await h.context.seekReplay(B.start + 2000);
  h.video.meta(); h.video.emit('ended'); await flush();
  assert.equal(h.video.src, '/api/recordings/B/download');
  assert.equal(h.video.currentTime, 2);
  assert.equal(h.S.replayPlaying, true);
});

test('historical live-replay anchors once to actual HLS media time', async () => {
  const h = harness(); h.context.api.get = async () => ({mode: 'hls_live', url: 'archive.m3u8'});
  await h.context.playReplaySource();
  h.video.currentTime = 40; await h.video.play(); h.video.readyState = 4; h.video.emit('playing');
  h.video.currentTime = 43; h.context.tickReplay(); h.frame();
  assert.equal(h.S.replayAt, 103000);
  h.video.emit('playing'); h.video.currentTime = 44; h.frame();
  assert.equal(h.S.replayAt, 104000);
});

test('unsealed replay seeks requested timestamp using main stream even when live preference is sub', async () => {
  const h = harness(); const requests = [];
  h.S.replayAt = 500000; h.S.replaySegs = [];
  h.context.livePref = () => ({source: 'sub'});
  vm.runInContext(between('function streamHls(', 'function aacHlsFromGrant('), h.context);
  h.context.api.get = async (url, query) => { requests.push({url, query}); return {mode: 'hls_live', live:{hls_url:'pending-main.m3u8'}, detect:{hls_url:'sub.m3u8'}, seconds_behind_live: 4}; };
  await h.context.playReplaySource();
  assert.equal(requests[0].url, '/api/cameras/cam-a/live-replay');
  assert.equal(requests[0].query.ts, 500000);
  assert.equal(h.video.src, 'pending-main.m3u8');
});

test('main and AAC playback reject detection URLs and ambiguous legacy grants', () => {
  const h = harness();
  vm.runInContext(between('function streamHls(', 'function grantFresh('), h.context);
  const grant = {token:'t', live:{app:'live',stream:'cam'}, detect:{app:'detect',stream:'cam'}, aac_variant:{app:'live',stream:'cam-aac',token:'a'}};
  assert.equal(h.context.hlsFromGrant(grant),'/live/cam/hls.m3u8?token=t');
  assert.equal(h.context.mpegtsFromGrant(grant),'/live/cam.live.ts?token=t');
  const whep = new URL(h.context.whepFromGrant(grant));
  assert.equal(whep.origin,'http://example.test');
  assert.equal(whep.pathname,'/index/api/whep');
  assert.deepEqual([...whep.searchParams],[['app','live'],['stream','cam'],['type','play'],['token','t']]);
  assert.equal(h.context.aacHlsFromGrant(grant),'/live/cam-aac/hls.m3u8?token=a');
  assert.equal(h.context.hlsFromGrant({app:'live',stream:'legacy'}),'/live/legacy/hls.m3u8');
  assert.equal(h.context.hlsFromGrant({url:'/live/legacy/hls.m3u8'}),'/live/legacy/hls.m3u8');
  assert.equal(h.context.hlsFromGrant({detect:grant.detect,url:'/detect/cam/hls.m3u8'}),'');
  assert.equal(h.context.hlsFromGrant({live:{},url:'/live/ambiguous/hls.m3u8'}),'');
  assert.equal(h.context.hlsFromGrant({live:{app:'live',hls_url:'/detect/cam/hls.m3u8'}}),'');
  assert.equal(h.context.hlsFromGrant({url:'/unknown/hls.m3u8'}),'');
  assert.equal(h.context.aacHlsFromGrant({aac_variant:{app:'detect',stream:'cam'}}),'');
});

test('1.0.3 merges date-scoped event details with selected-camera timeline and deduplicates tails', async () => {
  const h = harness(); const requests = []; const date = '2026-12-30';
  const tail = {start_ms:130000, edge_ms:150000, playlist:'/api/cameras/a/tail/index.m3u8', playable:true};
  h.context.eachDay = () => [date]; h.context.fmtDay = () => date;
  h.context.api.get = async (url, query) => {
    requests.push([url, {...query}]);
    if (url.endsWith('/timeline')) return {date, recordings:[A], tail, tails:[tail], events:[{id:1, camera_id:'cam-a', event_time:101000},{id:2, camera_id:'cam-a', event_time:110000}]};
    return {events:[{id:1, camera_id:'cam-a', event_time:101000, extra:{source:'detail'}},{id:3, camera_id:'cam-b', event_time:120000},{id:4, camera_id:'cam-b', event_time:900001}]};
  };
  await h.dataLoad();
  assert.equal(h.S._hasRecordingTail,true); assert.equal(h.S.replayTails.length,1);
  assert.deepEqual(Array.from(h.S.replayAllEvents, ev => ev.id),[1,2,3]);
  assert.equal(h.S.replayAllEvents[0].extra.source,'detail');
  assert.deepEqual(requests, [['/api/cameras/cam-a/timeline',{date}],['/api/events',{limit:120,date_from:date,date_to:date}]]);
});

test('1.0.3 replays the tail at timestamp zero and does not call removed live-replay or switch to event clips', async () => {
  const h = harness(); const requests = []; let hls;
  h.S._hasRecordingTail = true; h.S.replayAt = 140000; h.S.replayEventId = 'ev';
  h.S.replayTails = [{start:140000, end:150000, playable:true, url:'/api/cameras/a/tail/index.m3u8'}];
  h.context.api.get = async (url) => { requests.push(url); return {}; };
  h.context.attachHls = (video,url,key,muted,options) => {hls={url,options}; return true;};
  await h.context.playReplaySource();
  assert.equal(hls.url,h.S.replayTails[0].url); assert.equal(hls.options.startAt,0);
  h.S.replayAt = 120000; await h.context.playReplaySource();
  assert.equal(h.video.hidden,true); assert.equal(h.S.replayPlaying,false); assert.deepEqual(requests,[]);
});

test('timeline tail metadata loads and pending click seeks into its HLS playlist', async () => {
  const h = harness(); const start = Date.now() - 120000; let options; let liveReplayCalls = 0;
  const playlist = '/api/cameras/cam-a/tail/safe-key/index.m3u8?token=signed';
  h.context.api.get = async (url) => {
    if (url.includes('/live-replay')) { liveReplayCalls++; return {}; }
    if (url.includes('/timeline')) return {recordings: [], tail: {start_ms: start, edge_ms: start + 120000, playable: true, writing: true, playlist, segments: 60}};
    return {};
  };
  await h.dataLoad({force: true});
  assert.equal(h.S.replayTails.length, 1);
  assert.equal(h.S.replayTails[0].url, playlist);
  h.S.replayAt = start + 45000;
  const attach = h.context.attachHls;
  h.context.attachHls = (video, url, key, muted, extra) => { options = extra; attach(video, url, key, muted, extra); };
  await h.context.playReplaySource();
  assert.equal(h.video.src, playlist);
  assert.equal(options.startAt, 45);
  assert.equal(liveReplayCalls, 0);
});

test('one failed calendar day never erases recordings from a successful day', async () => {
  const h = harness(); const now = Date.now(); const dates = []; let legacyCalls = 0;
  h.S.tlStart = now - 2 * 86400000; h.S.tlEnd = now;
  h.context.eachDay = () => ['day-a', 'day-b'];
  h.context.api.get = async (url, query) => {
    if (url.endsWith('/timeline')) {
      dates.push(query.date);
      if (query.date === 'day-b') throw new Error('temporary day failure');
      return {date: query.date, recordings: [{id: 'kept', start_time: now - 90000, end_time: now - 30000}]};
    }
    if (url.endsWith('/recordings/segments')) { legacyCalls++; throw new Error('obsolete endpoint'); }
    return {};
  };
  await h.dataLoad({force: true});
  assert.deepEqual(dates, ['day-a', 'day-b']);
  assert.equal(legacyCalls, 0);
  assert.equal(h.S.replaySegs.length, 1);
  assert.equal(h.S.replaySegs[0].id, 'kept');
});

test('blank timeline seek force-refreshes before falling back to poster', async () => {
  const h = harness(); let refreshes = 0;
  h.context.loadReplayData = async ({force} = {}) => {
    assert.equal(force, true); refreshes++; h.S.replaySegs = [A]; h.S.replayTails = [];
  };
  await h.context.seekReplay(A.start + 1000);
  assert.equal(refreshes, 1);
  assert.equal(h.video.src, '/api/recordings/A/download');
  assert.equal(h.S.replayEventId, null);
});

test('a delayed timeline click cannot replace a newer selection', async () => {
  const h = harness(); const pending=[]; h.S.replaySegs=[A,B];
  h.context.loadReplayData = () => new Promise((resolve) => pending.push(resolve));
  const older=h.context.seekTimelinePoint(A.start+2000);
  const latest=h.context.seekTimelinePoint(B.start+4000);
  pending[1](); await latest; h.video.meta();
  pending[0](); await older;
  assert.equal(h.video.src,'/api/recordings/B/download');
  assert.equal(h.video.currentTime,4);
});


test('old live HLS failure and success callbacks leave a new historical seek intact', async () => {
  const h = harness(); let callbacks;
  const attach = h.context.attachHls;
  h.context.attachHls = (v, url, key, muted, extra) => { callbacks = extra; attach(v, url, key); };
  h.S.replayLive = true; await h.context.playReplaySource();
  await h.context.seekReplay(A.start);
  h.S.replaySegs = [A, B]; await h.context.playReplaySource(); h.video.meta();
  const hidden = h.video.hidden, src = h.video.src;
  callbacks.onFail(); callbacks.onPlay();
  assert.equal(h.video.hidden, hidden);
  assert.equal(h.video.src, src);
});

}
module.exports = { harness, A, B, C, start, flush };
