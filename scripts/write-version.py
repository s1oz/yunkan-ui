"""Bake supplied build metadata into the static site; no repository inference."""
import json
import os
from pathlib import Path
import sys


def write_version(path):
    metadata = {
        "version": os.environ.get("BUILD_VERSION") or "dev",
        "revision": os.environ.get("BUILD_REVISION", ""),
        "built_at": os.environ.get("BUILD_BUILT_AT", ""),
    }
    Path(path).write_text(json.dumps(metadata, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    write_version(sys.argv[1] if len(sys.argv) > 1 else "public/version.json")
