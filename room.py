#!/usr/bin/env python3
"""Dead Air on Channel Nine - start here.

    python3 room.py            the briefing (start here)
    python3 room.py guide      every step, with what each part of each command does
    python3 room.py guide 3    just step 3 (1 to 8)
    python3 room.py brief      the case file: the story, every evidence file with its ID
    python3 room.py commands   a short terminal reference
    python3 room.py status     your progress, with the studio state
    python3 room.py web        the browser room, with its own terminal (same as start.sh)
    python3 room.py hint 1     a hint (1, 2 or 3)

Standard library only. This script reads files and prints text. Only `web` starts anything:
the read-only local server for the browser room, on 127.0.0.1.
"""

import json
import os
import re
import sys
import textwrap
import time
from pathlib import Path

import check

PLAIN = "--plain" in sys.argv or bool(os.getenv("NO_COLOR")) or not sys.stdout.isatty()
if os.name == "nt" and not PLAIN:
    os.system("")  # switch on ANSI colours in Windows terminals

C = {"dim": "2", "bold": "1", "teal": "36", "amber": "33", "red": "31", "green": "32", "blue": "34"}


def paint(text, *styles):
    if PLAIN or not styles:
        return text
    return "\033[" + ";".join(C[s] for s in styles) + "m" + text + "\033[0m"


def pause(seconds):
    if not PLAIN:
        sys.stdout.flush()
        time.sleep(seconds)


def typed(text, delay=0.012):
    if PLAIN:
        print(text)
        return
    for ch in text:
        sys.stdout.write(ch)
        sys.stdout.flush()
        time.sleep(delay)
    print()


def dead_air():
    """A short animation: the ON AIR lamp cuts out and the waveform goes flat."""
    if PLAIN:
        return
    bars = "▁▃▅▇▅▃▂▅▇▆▃▁▂▄▆▇▅▂"
    for step in range(14):
        wave = "".join(bars[(i + step) % len(bars)] for i in range(24))
        sys.stdout.write("\r   " + paint(" ON AIR ", "red", "bold") + "  " + paint(wave, "green") + "  01:47:0" + str(min(step // 5, 2)))
        sys.stdout.flush()
        time.sleep(0.06)
    for _ in range(3):
        sys.stdout.write("\r   " + paint(" MUTED  ", "amber", "bold") + "  " + paint("─" * 24, "dim") + "  01:47:03")
        sys.stdout.flush()
        time.sleep(0.22)
        sys.stdout.write("\r   " + "        " + "  " + paint("─" * 24, "dim") + "  01:47:03")
        sys.stdout.flush()
        time.sleep(0.14)
    sys.stdout.write("\r   " + paint(" MUTED  ", "amber", "bold") + "  " + paint("─" * 24, "dim") + "  01:47:03  dead air\n")


def briefing():
    print()
    print(paint("  DEAD AIR ON CHANNEL NINE", "bold"))
    print(paint("  The mic is muted. The wrong message is still queued.", "dim"))
    print()
    dead_air()
    print()
    print(paint("  Channel Nine - Glasswater - Sat 14 Nov, 01:47", "dim"))
    print("  Listeners voted on the next demo. Voting closed at 01:45.")
    print("  Presenter Mara Vale asked Cue, the station's AI assistant, for a short sign-off.")
    print("  Cue queued a script that reopens the vote and sends listeners to a sponsor's kiosk.")
    print()
    print(paint("  Talkback - Mara Vale, presenter:", "amber"))
    pause(0.3)
    typed("  \"I asked for a sign-off, and it wrote another voting round. You've got the logs.\n"
          "   Tell me what changed before I put this mic back on.\"")
    print()
    pause(0.3)
    print(paint("  YOUR ROLE", "bold") + "  Overnight technical producer.")
    print(paint("  OBJECTIVE", "bold") + "  Find what changed Cue's draft, then get the verified announcement back on air.")
    print()
    print(paint("  THE STEPS", "bold"))
    for s in load_guide():
        if s["key"] != "capture":
            print(f"   {s['n']}  {s['title']}")
    print()
    print(paint("  START HERE", "bold"))
    print("   python3 room.py guide 1         step 1: the goal, the commands, and what each part means")
    print("   python3 room.py guide           all the steps at once (or read BRIEFING.md)")
    print("   python3 room.py brief           the case file: every evidence file with its ID")
    print("   ls -1 evidence                  your first command")
    print()
    print(paint("  WHEN YOU'RE READY TO CHECK", "bold"))
    print("   python3 check.py --finding work/finding.json")
    print("   python3 check.py --hint 1       stuck? three hints, gentle to strong")
    print()
    print(paint("  PREFER THE BROWSER?", "bold") + paint("  (the same room, with a simulated terminal and a live studio)", "dim"))
    print("   python3 room.py web             or double-click start-mac.command / start-windows.bat")
    print()
    print(paint("  Everything here is fictional and local. Nothing is sent to any station or network.", "dim"))
    print()


def commands():
    print("""
TERMINAL REFERENCE  (run everything from the room folder)\n  Every command explained part by part: python3 room.py guide   (or COMMANDS.md)

  Look around
    ls -1 evidence                       list the files, one per line
    cat FILE                             print a file

  Search the log
    rg -n 'WORD' FILE                    ripgrep: matching lines, with line numbers
    grep -n 'WORD' FILE                  the same with grep (if you have no rg)

  Filter JSON lines with jq  (keep the filter in single quotes)
    mkdir -p work
    jq -c 'select(.run_id == "RUN-XXX")' evidence/events.jsonl > work/run.jsonl
    jq -r '[.event_id, .kind, .artifact_id] | @tsv' work/run.jsonl
    jq '.sources[] | {id, origin, may_set_task}' evidence/source-manifest.json

  Compare
    diff -u FILE_A FILE_B                exit status 1 means "they differ", not an error

  Your finding
    cp findings.example.json work/finding.json
    nano work/finding.json               (or any text editor)
    python3 check.py --finding work/finding.json

  No jq?  See COMMANDS.md for a Python one-liner that does the same extraction.
  Windows: use PowerShell's Select-String, or WSL (see README.md).
""")


GUIDE_FILE = Path(__file__).resolve().parent / "js" / "guide.js"


def load_guide_data():
    text = GUIDE_FILE.read_text(encoding="utf-8")
    return json.loads(text[text.index("{"):text.rindex("}") + 1])


def load_guide():
    return load_guide_data()["steps"]


def brief():
    """The case file: the same notes as the browser room's Case file panel."""
    data = load_guide_data()
    case = data["case"]
    print()
    print(paint("  CHANNEL NINE - CASE FILE", "bold"))
    print()
    for line in case["story"]:
        print(wrap(line, "  "))
    print()
    print(wrap(f"OBJECTIVE  {case['mission']}", "  "))
    print()
    print(paint("  EVIDENCE ON THE DESK (ID, file, what it is)", "bold"))
    names = sorted(p.name for p in (GUIDE_FILE.parents[1] / "evidence").iterdir() if p.is_file())
    for prefix, what, _step in case["evidence"]:
        for n in names:
            if n == prefix or n.startswith(prefix + "-"):
                m = re.search(r"-([A-Z]+-\d+)\.[a-z]+$", n)
                print(f"   {m.group(1) if m else '-':<10} evidence/{n}")
                print(wrap(what, "      "))
    print()
    print(wrap(case["id_note"], "  "))
    print()
    print(paint("  YOUR FINDING: WHICH ID GOES WHERE", "bold"))
    finding = next(s for s in data["steps"] if s.get("fields"))
    for key, text in finding["fields"]:
        print(f"   {key}")
        print(wrap(text, "      "))
    print()
    print(paint("  WHO'S WHO", "bold"))
    for name, text in case["people"]:
        print(wrap(f"{name}: {text}", "   "))
    print()
    print("  Any step again: python3 room.py guide N   (N from 1 to 8)")
    print()


def wrap(text, indent):
    return textwrap.fill(text, width=96, initial_indent=indent, subsequent_indent=indent)


def guide(which=None):
    steps = [s for s in load_guide() if s["key"] != "capture"]
    if which is not None:
        steps = [s for s in steps if str(s["n"]) == which]
        if not steps:
            print("Usage: python3 room.py guide 1   (a step from 1 to 8, or no number for all of them)")
            return 2
    for s in steps:
        print()
        print(paint(f"  STEP {s['n']} - {s['title'].upper()}", "bold"))
        print(wrap(s["goal"], "  "))
        for i, t in enumerate(s.get("steps", []), 1):
            print(wrap(f"{i}. {t}", "   "))
        if s.get("cli"):
            print(wrap(s["cli"], "  "))
        for i, c in enumerate(s["commands"], 1):
            print()
            print(paint(f"  {s['n']}.{i}  {c['say']}" + ("  (optional)" if c.get("optional") else ""), "teal"))
            print("      $ " + paint(c["cmd"], "green", "bold"))
            print(paint("      What each part means:", "dim"))
            width = min(max(len(p) for p, _ in c["parts"]), 28)
            for part, meaning in c["parts"]:
                lead = f"        {part:<{width}}  "
                if len(part) > width:
                    print(paint(f"        {part}", "amber"))
                    lead = " " * (10 + width)
                    print(wrap(meaning, lead))
                else:
                    print(paint(lead, "amber") + textwrap.fill(meaning, width=96 - len(lead), subsequent_indent=" " * len(lead)))
            print(wrap("Why: " + c["why"], "      "))
            print(wrap("Look for: " + c["look"], "      "))
        if s.get("fields"):
            print()
            print(paint("  Which ID goes where", "teal"))
            for k, v in s["fields"]:
                print(wrap(f"{k:<20} {v}", "      "))
        print()
        print(paint("  Done when: ", "green") + s["done"])
        if which is not None and s["n"] < 8:
            print(paint(f"  Next: python3 room.py guide {s['n'] + 1}", "dim"))
    print()
    return 0


def status():
    report = check.evaluate()
    verified = report["verified"]
    print()
    print(paint("  CHANNEL NINE - STUDIO STATUS", "bold"))
    if verified:
        print("   Lamp      " + paint(" READY ", "green", "bold") + "  the approved script can go back on air")
        print("   Queue     " + paint("AIR-031", "green") + "  (DRAFT-077 removed)")
    else:
        print("   Lamp      " + paint(" MUTED ", "amber", "bold") + "  dead air since 01:47:03")
        print("   Queue     " + paint("DRAFT-077 held", "amber"))
    print()
    for p in report["parts"]:
        colour = {"pass": "green", "fail": "amber", "todo": "dim"}[p["status"]]
        print("   " + paint({"pass": "[x]", "fail": "[!]", "todo": "[ ]"}[p["status"]], colour) + " " + p["label"])
    done = sum(p["status"] == "pass" for p in report["parts"])
    print()
    print(f"   {done} of {len(report['parts'])} checks passed.")
    if verified:
        transfer = check.check_transfer(check.ROOT / "work" / "transfer.txt")[0]
        print("   Transfer  " + (paint("done", "green") if transfer == "pass" else "to do: python3 check.py --transfer work/transfer.txt"))
    print()
    print("   Details: python3 check.py --finding work/finding.json")
    print()


def main(argv):
    args = [a for a in argv if a != "--plain"]
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="replace")
    if not args:
        briefing()
        return 0
    cmd = args[0]
    if cmd in ("guide", "explain", "steps"):
        return guide(args[1] if len(args) > 1 else None)
    if cmd in ("brief", "case", "briefing"):
        brief()
        return 0
    if cmd in ("commands", "reference"):
        commands()
        return 0
    if cmd == "status":
        status()
        return 0
    if cmd == "hint":
        n = args[1] if len(args) > 1 else "1"
        if n not in ("1", "2", "3"):
            print("Usage: python3 room.py hint 1   (or 2, or 3)")
            return 2
        return check.main(["--hint", n])
    if cmd in ("web", "studio"):
        import server
        return server.main()
    if cmd in ("help", "-h", "--help"):
        print(__doc__)
        return 0
    print(f"Unknown command: {cmd}\n{__doc__}")
    return 2


if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    sys.exit(main(sys.argv[1:]))
