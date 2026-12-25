#!/bin/sh
set -eu

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
DSH_HOME=${DSH_HOME:-/data/dsh}

if [ -d "$DSH_HOME/tools/node/node_modules" ]; then
  NODE_PATH="$DSH_HOME/tools/node/node_modules${NODE_PATH:+:$NODE_PATH}"
  export NODE_PATH
fi
if [ -d "$DSH_HOME/tools/playwright-browsers" ]; then
  PLAYWRIGHT_BROWSERS_PATH="$DSH_HOME/tools/playwright-browsers"
  export PLAYWRIGHT_BROWSERS_PATH
fi
BUNDLED_LIBS="$DSH_HOME/tools/chromium-libs/root/usr/lib/x86_64-linux-gnu"
if [ -d "$BUNDLED_LIBS" ]; then
  BUNDLED_LIB_DIR="$DSH_HOME/tools/chromium-libs/root/lib/x86_64-linux-gnu"
  LD_LIBRARY_PATH="$BUNDLED_LIBS${BUNDLED_LIB_DIR:+:$BUNDLED_LIB_DIR}${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
  export LD_LIBRARY_PATH
fi

cd "$ROOT"
exec node --test tests/browser-media.test.cjs
