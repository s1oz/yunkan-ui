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
