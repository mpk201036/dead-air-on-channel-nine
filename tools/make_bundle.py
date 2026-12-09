#!/usr/bin/env python3
"""Rebuild downloads/channel-nine-evidence.zip: the evidence bundle linked from the studio.

    python3 tools/make_bundle.py

Standard library only. The ZIP holds the evidence, the finding template, the checker and its case
file, the brief and the command reference, so the case can be solved in any real terminal. Fixed
timestamps make the file identical on every rebuild. The tests check that it stays in step.
"""

import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "downloads" / "channel-nine-evidence.zip"
PREFIX = "channel-nine-evidence/"
STAMP = (2026, 11, 14, 1, 47, 0)


def members():
    files = sorted(p.relative_to(ROOT).as_posix() for p in (ROOT / "evidence").iterdir() if p.is_file())
    return files + ["findings.example.json", "check.py", "js/case-data.js", "BRIEFING.md", "COMMANDS.md"]


def build(out=OUT):
    out.parent.mkdir(exist_ok=True)
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for rel in members():
            info = zipfile.ZipInfo(PREFIX + rel, STAMP)
            info.external_attr = 0o644 << 16
            info.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(info, (ROOT / rel).read_bytes())
    return out


if __name__ == "__main__":
    print("wrote", build().relative_to(ROOT))
