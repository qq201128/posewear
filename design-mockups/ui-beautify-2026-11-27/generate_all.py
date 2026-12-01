#!/usr/bin/env python3
"""Batch-generate YIXU frontend UI mockups via NewAPI gpt-image-2."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PROMPTS = ROOT / "prompts.json"
OUT = ROOT / "images"
SCRIPT = Path(r"C:\Users\CDQX-PC\.codex\skills\newapi-image-generation\scripts\generate_image.py")

# Prefer CLI credentials from the parent process; never persist secrets here.
API_KEY = os.environ.get("NEWAPI_API_KEY", "").strip()
BASE_URL = os.environ.get("NEWAPI_BASE_URL", "https://www.gptapis.xyz").strip()


def main() -> int:
    if not API_KEY:
        print("NEWAPI_API_KEY is required", file=sys.stderr)
        return 2
    if not SCRIPT.is_file():
        print(f"missing generator: {SCRIPT}", file=sys.stderr)
        return 2

    data = json.loads(PROMPTS.read_text(encoding="utf-8"))
    style = data["style"].strip()
    screens = data["screens"]
    only = set(sys.argv[1:]) if len(sys.argv) > 1 else None
    OUT.mkdir(parents=True, exist_ok=True)

    ok, fail = [], []
    for i, screen in enumerate(screens, 1):
        sid = screen["id"]
        if only and sid not in only and not any(sid.startswith(x) for x in only):
            continue
        target = OUT / f"{sid}.png"
        if target.exists() and target.stat().st_size > 10_000:
            print(f"[{i}/{len(screens)}] skip existing {sid}")
            ok.append(sid)
            continue

        prompt = f"{style}\n\nScreen: {screen['title']}\n{screen['prompt']}"
        cmd = [
            "uv",
            "run",
            str(SCRIPT),
            "--mode",
            "openai",
            "--model",
            "gpt-image-2",
            "--size",
            screen.get("size", "2560x1440"),
            "--quality",
            "hd",
            "--response-format",
            "b64_json",
            "--timeout",
            "240",
            "--output-dir",
            str(OUT),
            "--api-key",
            API_KEY,
            "--base-url",
            BASE_URL,
            "--prompt",
            prompt,
        ]
        print(f"[{i}/{len(screens)}] generating {sid} …", flush=True)
        started = time.time()
        proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
        elapsed = time.time() - started
        out = (proc.stdout or "") + "\n" + (proc.stderr or "")
        # Redact key if echoed
        out = out.replace(API_KEY, "***")
        media = None
        for line in out.splitlines():
            if line.startswith("MEDIA_FILE:"):
                media = line.split(":", 1)[1].strip()
        if proc.returncode != 0 or not media:
            print(out[-2000:])
            print(f"FAIL {sid} ({elapsed:.1f}s)", flush=True)
            fail.append(sid)
            continue
        src = Path(media)
        if src.resolve() != target.resolve():
            if target.exists():
                target.unlink()
            src.replace(target)
        print(f"OK {sid} -> {target} ({elapsed:.1f}s)", flush=True)
        ok.append(sid)
        time.sleep(1.2)

    print(json.dumps({"ok": ok, "fail": fail}, ensure_ascii=False, indent=2))
    return 0 if not fail else 1


if __name__ == "__main__":
    raise SystemExit(main())
