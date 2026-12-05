const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
function harness(fetch) {
  const timers = new Map(); let id = 0;
  const context = vm.createContext({ fetch, URLSearchParams, Response, Blob, ReadableStream,
    AbortController, DOMException, localStorage: { getItem() {}, setItem() {}, removeItem() {} }, document: {},
    setTimeout: (fn) => { timers.set(++id, fn); return id; }, clearTimeout: (i) => timers.delete(i) });
  vm.runInContext(fs.readFileSync(require('node:path').join(__dirname, '../public/js/api.js'), 'utf8')
    .replace(/export /g, '') + ';globalThis.moduleApi = api;', context);
  return { api: context.moduleApi, timers, expire: () => { for (const fn of [...timers.values()]) fn(); } };
}
function pendingFetch(_, init) {
  return new Promise((resolve, reject) => {
    if (init.signal?.aborted) reject(init.signal.reason);
    else init.signal?.addEventListener('abort', () => reject(init.signal.reason), { once: true });
  });
}
function slowBody(init, type = 'image/jpeg') {
  return new Response(new ReadableStream({ start(controller) {
    init.signal.addEventListener('abort', () => controller.error(init.signal.reason), { once: true });
  } }), { headers: { 'content-type': type, 'X-Snapshot-Stale': '1' } });
}
test('request forwards exact caller signal without default download expiry', async () => {
  const c = new AbortController(); let signal;
  const h = harness(async (_, init) => { signal = init.signal; return new Response('ok'); });
  const response = await h.api.request('/download', { signal: c.signal, raw: true });
  assert.equal(signal, c.signal); assert.equal(await response.text(), 'ok'); assert.equal(h.timers.size, 0);
});
test('caller abort before fetch and during fetch preserves reason', async () => {
  const h = harness(pendingFetch), c = new AbortController();
  const promise = h.api.request('/a', { signal: c.signal, timeoutMs: 50 });
  const reason = new Error('caller cancelled'); c.abort(reason);
  await assert.rejects(promise, (e) => e === reason); assert.equal(h.timers.size, 0);
  await assert.rejects(h.api.request('/a', { signal: c.signal }), (e) => e === reason);
});
test('opt-in timeout aborts fetch and cleans timers', async () => {
  const h = harness(pendingFetch);
  const promise = h.api.request('/a', { timeoutMs: 10 }); h.expire();
  await assert.rejects(promise, { name: 'TimeoutError' }); assert.equal(h.timers.size, 0);
});
test('blob signal remains effective throughout body consumption', async () => {
  let init, url;
  const h = harness(async (path, opts) => { init = opts; url = path; return slowBody(opts); });
  const c = new AbortController(); const reason = new Error('body cancelled');
  const promise = h.api.blob('/snap', { width: 80 }, { signal: c.signal });
  await new Promise(setImmediate); c.abort(reason);
  await assert.rejects(promise, (e) => e === reason);
  assert.equal(url, '/snap?width=80'); assert.equal(init.signal, c.signal);
});
test('raw response timeout lasts beyond headers through body and cancellation cleanup', async () => {
  const h = harness(async (_, init) => slowBody(init));
  const response = await h.api.request('/slow', { raw: true, timeoutMs: 10 });
  assert.equal(response instanceof Response, true);
  const body = response.blob(); h.expire();
  await assert.rejects(body, { name: 'TimeoutError' }); assert.equal(h.timers.size, 0);
  const response2 = await h.api.request('/slow', { raw: true, timeoutMs: 10 });
  await response2.body.cancel(); assert.equal(h.timers.size, 0);
});
test('JSON body timeout also stays active and successful bodies release timers', async () => {
  const h = harness(async (_, init) => slowBody(init, 'application/json'));
  const promise = h.api.request('/json', { timeoutMs: 10 });
  await new Promise(setImmediate); h.expire();
  await assert.rejects(promise, { name: 'TimeoutError' }); assert.equal(h.timers.size, 0);
  const ok = harness(async () => new Response('{"code":0,"data":7}', { headers: { 'content-type': 'application/json' } }));
  assert.equal(await ok.api.request('/json', { timeoutMs: 10 }), 7); assert.equal(ok.timers.size, 0);
  const snap = harness(async () => new Response('jpeg', { headers: { 'X-Snapshot-Stale': '1' } }));
  const result = await snap.api.blob('/snap', null, { timeoutMs: 20 });
  assert.equal(await result.blob.text(), 'jpeg'); assert.equal(result.stale, true); assert.equal(snap.timers.size, 0);
});
test('logout sends captured bearer even after local auth has been cleared', async () => {
  let init;
  const h = harness(async (_, opts) => { init = opts; return new Response(null, { status: 204 }); });
  h.api.setToken('secret'); h.api.logout();
  assert.equal(init.headers.Authorization, 'Bearer secret'); assert.equal(h.api.token, '');
});

test('caller cancellation of timed raw body preserves reason and removes upstream listener', async () => {
  const c = new AbortController(); let adds = 0, removes = 0;
  const add = c.signal.addEventListener.bind(c.signal), remove = c.signal.removeEventListener.bind(c.signal);
  c.signal.addEventListener = (...args) => { adds++; return add(...args); };
  c.signal.removeEventListener = (...args) => { removes++; return remove(...args); };
  const h = harness(async (_, init) => slowBody(init));
  const r = await h.api.request('/stream', { signal: c.signal, timeoutMs: 1000 });
  const body = r.text(), reason = new Error('stop stream'); c.abort(reason);
  await assert.rejects(body, (e) => e === reason);
  assert.equal(h.timers.size, 0); assert.equal(adds, 1); assert.ok(removes >= 1);
});
test('real fetch abort remains effective after HTTP headers', async () => {
  const http = require('node:http');
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'image/jpeg' }); res.write('partial');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const h = harness(fetch), c = new AbortController();
  try {
    const r = await h.api.request('http://127.0.0.1:' + server.address().port + '/snap', { raw: true, signal: c.signal, timeoutMs: 1000 });
    const body = r.blob(); c.abort();
    await assert.rejects(body, { name: 'AbortError' }); assert.equal(h.timers.size, 0);
  } finally { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); }
});
