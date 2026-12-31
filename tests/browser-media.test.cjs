const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

let chromium = null;
try {
  ({chromium} = require('playwright'));
} catch {
  try { ({chromium} = require('/data/dsh/tools/node/node_modules/playwright')); } catch {}
}

test('real browser media element advances and media helper teardown is inert', {skip: !chromium && 'Playwright is not installed'}, async () => {
  const mediaFile = path.resolve(__dirname, '../public/js/media.js');
  const server = http.createServer((req, res) => {
    if (req.url === '/js/media.js') {
      res.writeHead(200, {'content-type': 'text/javascript; charset=utf-8'});
      res.end(fs.readFileSync(mediaFile));
      return;
    }
    res.writeHead(200, {'content-type': 'text/html; charset=utf-8'});
    res.end('<!doctype html><video id=player muted playsinline></video>');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await chromium.launch({headless: true});
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    const result = await page.evaluate(async () => {
      const video = document.querySelector('#player');
      const canvas = document.createElement('canvas');
      canvas.width = 96; canvas.height = 64;
      const context = canvas.getContext('2d'); let frame = 0;
      const paint = setInterval(() => {
        context.fillStyle = frame++ % 2 ? '#f00' : '#00f';
        context.fillRect(0, 0, canvas.width, canvas.height);
      }, 40);
      let failed = 0; let fakeHls;
      window.Hls = class {
        static Events = {MANIFEST_PARSED: 'manifestParsed', LEVEL_LOADED: 'levelLoaded', ERROR: 'error'};
        static ErrorTypes = {MEDIA_ERROR: 'mediaError'};
        static isSupported() { return true; }
        constructor() { this.handlers = new Map(); fakeHls = this; }
        on(name, fn) { this.handlers.set(name, fn); }
        off(name, fn) { if (this.handlers.get(name) === fn) this.handlers.delete(name); }
        attachMedia(element) {
          this.video = element; this.stream = canvas.captureStream(15); element.srcObject = this.stream;
        }
        loadSource() { queueMicrotask(() => this.handlers.get('manifestParsed')?.('manifestParsed', {})); }
        emit(name, data) { this.handlers.get(name)?.(name, data); }
        recoverMediaError() {}
        destroy() {
          this.destroyed = true;
          this.stream?.getTracks().forEach((track) => track.stop());
          if (this.video) this.video.srcObject = null;
        }
      };
      const {attachHls, players, stopPlayer} = await import('/js/media.js');
      let started = 0;
      const onPlay = new Promise((resolve) => attachHls(video, '/fixture.m3u8', 'browser-test', true, {
        shouldPlay: () => true, onPlay: () => { started++; resolve(); }, onFail: () => { failed++; },
      }));
      await Promise.race([onPlay, new Promise((_, reject) => setTimeout(() => reject(new Error('media did not start')), 5000))]);
      const first = video.currentTime;
      await new Promise((resolve) => setTimeout(resolve, 700));
      const advanced = video.currentTime;
      stopPlayer('browser-test');
      fakeHls.emit('error', {fatal: true, type: 'networkError'});
      clearInterval(paint);
      return {started, first, advanced, failed, registered: players.has('browser-test'), destroyed: fakeHls.destroyed, sourceCleared: video.srcObject === null};
    });
    assert.equal(result.started, 1);
    assert.ok(result.advanced > result.first + 0.35, `media clock did not advance: ${result.first} -> ${result.advanced}`);
    assert.equal(result.failed, 0, 'stale HLS callback should be inert after teardown');
    assert.equal(result.registered, false);
    assert.equal(result.destroyed, true);
    assert.equal(result.sourceCleared, true);
  } finally {
    await browser?.close();
    await new Promise((resolve) => server.close(resolve));
  }
});

const publicDir = path.resolve(__dirname, '../public');

async function openWorkbenchBrowser(t) {
  const mime = {'.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css'};
  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const file = path.join(publicDir, pathname === '/' ? 'index.html' : pathname);
    if (!file.startsWith(publicDir + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, {'content-type': mime[path.extname(file)] || 'application/octet-stream'});
    res.end(fs.readFileSync(file));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport: {width: 1280, height: 800}});
  const url = `http://127.0.0.1:${server.address().port}`;
  await page.route('**/*', (route) => route.request().url().startsWith(`${url}/`) ? route.continue() : route.abort());
  return {page, url};
}

test('workbench PTZ, protocol cycling, event reads and runtime metrics work in the browser', {skip: !chromium && 'Playwright is not installed'}, async (t) => {
  const {page, url} = await openWorkbenchBrowser(t);
  await page.goto(`${url}/?demo=1#/home`);
  const firstPtz = page.locator('.mtile.ptz-enabled').first();
  const tile = page.locator(`.mtile[data-id="${await firstPtz.getAttribute('data-id')}"]`);
  const protocol = tile.locator('[data-act=cycle-live-transport]');
  await protocol.waitFor();
  assert.equal(await tile.locator('[data-ptz-toggle] + [data-act=cycle-live-transport]').count(), 1);
  assert.equal(await page.locator('#mosaic select').count(), 0);
  const box = await tile.boundingBox();
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.65);
  await tile.locator('.ptz-arrow[data-direction=right]').waitFor();
  assert.equal(await tile.locator('.media').evaluate((el) => getComputedStyle(el).cursor), 'none');
  await tile.locator('[data-ptz-toggle]').click();
  assert.equal(await tile.locator('[data-ptz-toggle]').getAttribute('aria-pressed'), 'false');
  assert.equal(await tile.locator('.ptz-arrow[data-direction]').count(), 0);
  for (const label of ['MPEG-TS', 'HLS', 'WebRTC', 'MPEG-TS']) {
    await protocol.click();
    const labels = await page.locator('[data-act=cycle-live-transport]').allTextContents();
    assert.ok(labels.length > 1 && labels.every((text) => text.startsWith(label)), labels.join(', '));
  }
  await page.reload();
  await protocol.waitFor();
  assert.match(await protocol.textContent(), /^MPEG-TS/);

  const unread = page.locator('.rail .ev.unread');
  await unread.first().waitFor();
  const clipId = await unread.first().getAttribute('data-id');
  await unread.first().getByRole('button', {name: '播放事件视频'}).click();
  await page.locator('#event-video-dialog[open]').waitFor();
  assert.equal(await unread.and(page.locator(`[data-id="${clipId}"]`)).count(), 0);
  await page.getByRole('button', {name: '关闭事件视频'}).click();
  await page.getByRole('link', {name: /事件中心/}).click();
  const eventFrame = page.locator('#ev-view .ev-frame');
  await eventFrame.waitFor();
  const targetId = await unread.first().getAttribute('data-id');
  // Open that camera filter on a fresh events page without marking its first event read.
  const cameraId = await page.evaluate(async (id) => {
    const {api} = await import('/js/api.js');
    return (await api.get(`/api/events/${id}`)).camera_id;
  }, targetId);
  await page.evaluate((id) => { location.hash = `/events?cam=${id}`; }, cameraId);
  await page.locator(`#ev-view .ev-frame[data-id="${targetId}"]`).waitFor();
  await eventFrame.click();
  assert.equal(await unread.and(page.locator(`[data-id="${targetId}"]`)).count(), 0);
  const recorded = await page.evaluate(async (ids) => {
    const {api} = await import('/js/api.js');
    return Promise.all(ids.map(async (id) => (await api.get(`/api/events/${id}`)).unread));
  }, [clipId, targetId]);
  assert.deepEqual(recorded, [false, false]);

  // Replace the demo shortcut (flat totals) with the per-process payload.
  await page.route('**/js/mock.js', async (route) => {
    const source = fs.readFileSync(path.join(publicDir, 'js/mock.js'), 'utf8');
    const fixture = [
      'if (p === "/api/system/status") return { inference: "portable" };',
      'if (p === "/api/system/metrics") return { processes: { api: {cpu_pct: 0, rss_mb: "12.4"}, detection: {cpu_pct: "24.2", rss_mb: 20}, offline: {cpu_pct: "", rss_mb: null} } };',
      'if (p === "/api/detection/status") return { analyzer: {backend: "ONNX Runtime"} };',
      'const body = opts.json || {};',
    ].join('\n');
    await route.fulfill({contentType: 'text/javascript', body: source.replace('const body = opts.json || {};', fixture)});
  });
  await page.goto(`${url}/?demo=1&fixture=runtime#/system`);
  const runtime = page.locator('.sheet').filter({has: page.getByRole('heading', {name: '运行时'})});
  await runtime.waitFor();
  const details = await runtime.textContent();
  assert.match(details, /推理 ONNX Runtime · 解码 未上报/);
  assert.match(details, /CPU 24.2%（已上报进程合计） · 内存 32.4 MB（已上报进程合计）/);
});

test('new unread events highlight only the matching camera and renew its timer', {skip: !chromium && 'Playwright is not installed'}, async (t) => {
  const {page, url} = await openWorkbenchBrowser(t);
  // The demo disables the network stream. Export the real frame handler only in this fixture.
  await page.route('**/js/app.js', async (route) => {
    const response = await route.fetch();
    await route.fulfill({response, body: (await response.text()) + '\nexport { onSseFrame };\n'});
  });
  await page.clock.install();
  await page.goto(`${url}/?demo=1#/home`);
  const camera = page.locator('.mtile[data-id="cam-1"]');
  await camera.waitFor();
  const highlighted = page.locator('.mtile.has-new-event');
  const sendEvent = (id, options = {}) => page.evaluate(async ({id, options}) => {
    const {onSseFrame} = await import('/js/app.js');
    const {age = 0, ...fields} = options;
    await onSseFrame({name: 'message', data: JSON.stringify({
      id, camera_id: 'cam-1', summary: '门前检测', event_time: new Date(Date.now() - age).toISOString(), ...fields,
    })});
  }, {id, options});

  assert.equal(await highlighted.count(), 0, 'initial unread events do not highlight tiles');
  await sendEvent('old-fixture', {age: 180000});
  await sendEvent('read-fixture', {is_read: true});
  await sendEvent('unmapped-fixture', {camera_id: 'unknown'});
  assert.equal(await highlighted.count(), 0);
  await sendEvent('fresh-fixture');
  assert.deepEqual(await highlighted.evaluateAll((tiles) => tiles.map((el) => el.dataset.id)), ['cam-1']);
  const border = await camera.evaluate((el) => {
    const style = getComputedStyle(el, '::after');
    return {shadow: style.boxShadow, pointerEvents: style.pointerEvents};
  });
  assert.match(border.shadow, /3px inset/);
  assert.equal(border.pointerEvents, 'none');
  await page.clock.fastForward(2000);
  await sendEvent('next-fixture');
  await page.clock.fastForward(1500);
  assert.equal(await highlighted.count(), 1, 'the previous timeout must not clear a newer alert');
  await sendEvent('next-fixture');
  await page.clock.fastForward(1800);
  assert.equal(await highlighted.count(), 0, 'the border clears and duplicate events do not extend it');
});
