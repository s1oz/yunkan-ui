# Browser regression tests

The optional Playwright test runs the real `media.js` module in Chromium with a real `HTMLVideoElement` and a browser `MediaStream`. It checks that media time advances and that teardown prevents stale HLS callbacks from changing state. The HLS transport is stubbed; this is not a codec/real-camera integration test.

## Standard setup

```sh
npm ci
npx playwright install chromium
npm run test:browser
```

On Linux, install the Chromium runtime libraries using Playwright's documented platform setup before running Chromium. The ordinary JavaScript suite remains runnable without a browser; the browser test is skipped when Playwright is unavailable.

## Persistent DSH setup

Install Playwright and its browser under the persistent DSH path, then run `npm run test:browser` (the wrapper loads the persistent module, browser, and optional shared-library paths):

```sh
/data/dsh/bin/pinstall npm playwright
PLAYWRIGHT_BROWSERS_PATH=/data/dsh/tools/playwright-browsers \
  /data/dsh/bin/playwright install chromium
```

If Chromium cannot find system libraries, provide the Linux runtime libraries through `LD_LIBRARY_PATH`; do not install them into the project workspace. Set `DSH_HOME` if the persistent mount is elsewhere.
