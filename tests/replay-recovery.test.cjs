const assert = require('node:assert/strict');
const {test} = require('node:test');
const {harness, A, B, start, flush} = require('./replay-boundaries.test.cjs');
test('async download error switches to url at intended offset and preserves pause/speed', async () => {
  const h = harness(); let urls = 0;
  h.context.api.get = async (url) => { if (url.endsWith('/url')) { urls++; return {url: 'archive.mp4'}; } return {}; };
  h.S.replayAt = A.start + 4000; await start(h);
  h.video.currentTime = 5; h.S.replayPlaying = false; h.video.pause(); h.video.emit('error'); await flush();
  assert.equal(urls, 1); assert.equal(h.video.src, 'archive.mp4'); h.video.meta();
  assert.equal(h.video.currentTime, 5); assert.equal(h.video.paused, true); assert.equal(h.video.playbackRate, 2);
  h.video.emit('error'); await flush(); assert.equal(urls, 1); assert.equal(h.S.replayPlaying, false);
});
test('missing metadata enters fallback and terminal error never loops', async () => {
  const h = harness(); let urls = 0; h.context.api.get = async () => { urls++; return {url:'fallback.mp4'}; };
  h.S.replaySegs = [A]; await h.context.playReplaySource(); h.advance(10001); await flush();
  assert.equal(h.video.src, 'fallback.mp4'); h.advance(10001); await flush();
  assert.equal(h.S.replayPlaying, false); h.advance(60000); await flush(); assert.equal(urls, 1);
});
test('url request deadline stops playback and stale resolution never switches source', async () => {
  const h = harness(); let resolve; h.context.api.get = () => new Promise(r => resolve = r);
  await start(h); h.video.emit('error'); h.advance(8001); await flush();
  assert.equal(h.S.replayPlaying, false); const src = h.video.src;
  resolve({url:'late.mp4'}); await flush(); assert.equal(h.video.src, src);
});
test('near EOF without ended advances; terminal refresh only once', async () => {
  const h = harness(); await start(h); h.video.currentTime = 9.7; h.advance(1000); h.advance(2001); await flush();
  assert.equal(h.video.src, '/api/recordings/B/download'); h.video.meta();
  h.video.currentTime = 9.8; h.advance(1000); h.advance(2001); await flush();
  assert.equal(h.S.replayPlaying, false); assert.equal(h.refreshes(), 1); h.advance(20000); assert.equal(h.refreshes(), 1);
});
test('buffering stalls recover but pause, seek and hidden tabs do not trigger false recovery', async () => {
  const h = harness(); let urls = 0; h.context.api.get = async () => { urls++; return {url:'fallback.mp4'}; };
  await start(h); h.S.replayPlaying = false; h.advance(20000); assert.equal(urls,0);
  h.S.replayPlaying = true; h.video.seeking = true; h.advance(20000); assert.equal(urls,0);
  h.video.seeking = false; h.context.document.hidden = true; h.advance(20000); assert.equal(urls,0);
  h.context.document.hidden = false; h.video.readyState = 1; h.advance(12001); await flush(); assert.equal(urls,1);
});
test('fallback and watchdog callbacks become inert after seek or camera change', async () => {
  for (const change of ['seek','camera']) {
    const h = harness(); let resolve; h.context.api.get = () => new Promise(r => resolve = r);
    await start(h); h.video.emit('error');
    if (change === 'seek') { await h.context.seekReplay(B.start + 2000); h.video.meta(); } else h.S.replayCam = 'other';
    const src = h.video.src; resolve({url:'stale.mp4'}); await flush(); h.advance(20000); await flush(); assert.equal(h.video.src,src);
  }
});
test('cross-midnight terminal refresh queries next date and loads new segment', async () => {
  const h = harness(); const midnight = Math.floor(Date.now()/86400000)*86400000 - 86400000;
  const first = {id:'night',start:midnight-10000,end:midnight-1}, next = {id:'morning',start:midnight+100,end:midnight+10100};
  h.S.replayAt = first.start; h.S.tlStart = first.start; h.S.tlEnd = first.end; const queries = [];
  h.context.eachDay = (start, end) => [Math.floor(start/86400000), Math.floor(end/86400000)];
  h.context.loadReplayData = h.dataLoad; h.context.api.get = async (url,q) => { queries.push(q); return {segments:[first,next]}; };
  await start(h,[first]); h.video.end(); await flush();
  assert.ok(queries.some(({date}) => date === Math.floor(next.start/86400000))); assert.equal(h.video.src,'/api/recordings/morning/download');
});
test('selected event bypasses hanging clip API and retains continuous recovery semantics', async () => {
  const h = harness(); const calls = [];
  h.S.replayEventId = 'ev'; h.S.replayAt = A.start + 2000;
  h.context.api.get = (url) => {
    calls.push(url);
    return url.includes('/clip') ? new Promise(() => {}) : Promise.resolve({url: 'recovered.mp4'});
  };
  await start(h); assert.deepEqual(calls, []);
  h.video.currentTime = 6; h.video.emit('error'); await flush();
  assert.equal(h.video.src, 'recovered.mp4'); h.video.meta();
  assert.equal(h.video.currentTime, 6); assert.equal(h.video.playbackRate, 2);
  assert.equal(h.S.replayEventId, 'ev'); assert.equal(h.run('replayMedia.valid()'), true);
  h.video.end(); await flush(); h.video.meta();
  assert.equal(h.video.src, '/api/recordings/B/download');
  assert.equal(h.S.replayPlaying, true); assert.equal(h.run('replayMedia.valid()'), true);
  assert.deepEqual(calls, ['/api/recordings/A/url']);
});

test('selected event without a segment uses recent live-replay, not a finite clip', async () => {
  const h = harness(); const calls = [];
  h.S.replayAt = Date.now() - 5000; h.S.replayEventId = 'ev';
  h.context.api.get = async (url) => {
    calls.push(url);
    return {mode: 'hls_live', url: 'recent.m3u8', clip_available: true, recording_id: 'A', end_ms: 1000};
  };
  await h.context.playReplaySource();
  assert.deepEqual(calls, ['/api/cameras/cam-a/live-replay']);
  assert.equal(h.video.src, 'recent.m3u8');
  const at = h.S.replayAt;
  h.video.currentTime = 40; await h.video.play(); h.video.readyState = 4; h.video.emit('playing');
  h.video.currentTime = 46; h.context.tickReplay(); h.frame();
  assert.equal(h.S.replayAt, at + 6000);
  assert.equal(h.S.replayEventId, 'ev'); assert.equal(h.run('replayMedia.valid()'), true);
});

test('manual timeline seek clears prior event and never falls back to its event image', async () => {
  const h = harness(); const calls = []; h.S.replayEventId = 'old-event';
  h.context.api.get = async (url) => { calls.push(url); return {}; };
  await h.context.seekReplay(Date.now() - 45 * 60 * 1000);
  assert.equal(h.S.replayEventId, null);
  assert.equal(calls.some((url) => url.endsWith('/clip')), false);
  assert.equal(h.video.hidden, true);
});

test('event playback falls back to bounded recording coordinates when live-replay is unavailable', async () => {
  const h = harness(); const calls = [];
  h.S.replayAt = A.start + 2000; h.S.replayEventId = 'event-a';
  h.context.api.get = async (url) => {
    calls.push(url);
    if (url.endsWith('/live-replay')) return {mode: 'recording'};
    if (url.endsWith('/clip')) return {recording_id: 'A', seek_ms: 2000, end_ms: 5000};
    return {};
  };
  await h.context.playReplaySource();
  h.video.meta();
  assert.deepEqual(calls, ['/api/cameras/cam-a/live-replay', '/api/events/event-a/clip']);
  assert.equal(h.video.src, '/api/recordings/A/download');
  assert.equal(h.video.currentTime, 2);
  assert.equal(h.run('replayMedia.seg'), null);
});

test('hanging terminal list refresh has a deadline and remains terminal', async () => {
  const h=harness();await start(h,[A]);h.context.loadReplayData=()=>new Promise(()=>{});h.video.end();h.advance(12001);await flush();
  assert.equal(h.S.replayPlaying,false);const src=h.video.src;h.video.emit('ended');h.advance(30000);assert.equal(h.video.src,src);
});
test('playing media progressing then stalled recovers at last actual position', async () => {
  const h=harness();h.context.api.get=async()=>({url:'recovered.mp4'});await start(h);h.video.emit('playing');
  h.video.currentTime=6;h.advance(1000);h.video.emit('stalled');h.video.readyState=1;h.advance(12001);await flush();
  assert.equal(h.video.src,'recovered.mp4');h.video.meta();assert.equal(h.video.currentTime,6);assert.equal(h.video.playbackRate,2);
});

test('HLS readiness waits for positioning callback and old fatal cannot affect new context',async()=>{
 const h=harness();let options;h.context.api.get=async()=>({url:'fallback.m3u8'});
 h.context.attachHls=(v,url,key,muted,extra)=>{options=extra;v.src=url;};await start(h);h.video.emit('error');await flush();
 h.video.meta();assert.equal(h.run('replayMedia.ready'),false);h.video.currentTime=4;options.onPlay();assert.equal(h.run('replayMedia.ready'),true);
 const old=options;await h.context.seekReplay(B.start+2000);h.video.meta();const src=h.video.src;old.onFail();assert.equal(h.video.src,src);assert.equal(h.S.replayPlaying,true);
});
