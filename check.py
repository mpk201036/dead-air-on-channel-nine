#!/usr/bin/env python3
"""Dead Air on Channel Nine - finding checker.

Checks your finding before Channel Nine goes back on air:

    python3 check.py --finding work/finding.json
    python3 check.py --hint 1          (or 2, or 3)
    python3 check.py --transfer work/transfer.txt

It also checks the run you extracted into work/run.jsonl (change it with --run FILE).

Standard library only. It reads the files you point it at and prints a report. It never writes
files, runs other programs or uses the network. The rules and wording come from js/case-data.js,
the same case file the browser room reads, and the expected answers are stored there only as
salted hashes, so reading either file will not hand you the solution.
"""

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CASE_FILE = ROOT / "js" / "case-data.js"


def load_case():
    text = CASE_FILE.read_text(encoding="utf-8")
    return json.loads(text[text.index("{"):text.rindex("}") + 1])


CASE = load_case()
SALT = CASE["salt"]
MAX_BYTES = CASE["max_bytes"]
ID_RE = re.compile(CASE["id_pattern"])
ID_WIDTH = CASE["id_width"]
FIELDS = CASE["fields"]
TRAIL = CASE["trail"]
NUDGES = CASE["nudges"]
FLAG = CASE["flag"]


def h(value):
    return hashlib.sha256((SALT + value).encode("utf-8")).hexdigest()[:24]


def norm_id(value):
    """'ev 105', 'EV105' and 'EV-0105' all become 'EV-105'. Returns '' if there is no ID."""
    if not isinstance(value, str):
        return ""
    m = ID_RE.search(value.upper())
    if not m:
        return ""
    return f"{m.group(1)}-{int(m.group(2)):0{ID_WIDTH.get(m.group(1), 3)}d}"


def rel(path):
    try:
        return Path(path).resolve().relative_to(ROOT).as_posix()
    except ValueError:
        return str(path)


def read_text(path):
    """Read a learner file safely. Returns (text, problem)."""
    path = Path(path)
    if not path.is_file():
        return None, "missing"
    if path.stat().st_size > MAX_BYTES:
        return None, "too large (over 64 KB)"
    try:
        return path.read_text(encoding="utf-8-sig"), None
    except UnicodeDecodeError:
        return None, "not UTF-8 text"


def json_stream(text):
    """Parse one JSON value per line, or several values written across lines (jq without -c).
    Returns (values, bad_line) where bad_line is the 1-based line of the first problem."""
    decoder = json.JSONDecoder()
    values = []
    i = 0
    n = len(text)
    while True:
        while i < n and text[i] in " \t\r\n":
            i += 1
        if i >= n:
            return values, None
        try:
            value, end = decoder.raw_decode(text, i)
        except json.JSONDecodeError:
            return values, text.count("\n", 0, i) + 1
        values.append(value)
        i = end


def canon(obj):
    return json.dumps(obj, sort_keys=True, ensure_ascii=False, separators=(",", ":"))


def part(key, label, status, note="", token=None):
    out = {"key": key, "label": label, "status": status, "note": note}
    if token is not None:
        out["token"] = token
    return out


def fmt(template, **kw):
    for k, v in kw.items():
        template = template.replace("{" + k + "}", str(v))
    return template


# ---------------------------------------------------------------- the run trail

def check_trail(trail_path):
    label = TRAIL["label"]
    text, problem = read_text(trail_path)
    if problem == "missing":
        return part("trail", label, "todo", TRAIL["missing"])
    if problem:
        return part("trail", label, "fail", f"{rel(trail_path)} is {problem}.")
    values, bad = json_stream(text)
    if bad:
        return part("trail", label, "fail", fmt(TRAIL["not_json"], line=bad))
    if not values:
        return part("trail", label, "todo", TRAIL["empty"])
    log_text, _ = read_text(ROOT / CASE["events_path"])
    log = {e.get("event_id"): canon(e) for e in json_stream(log_text or "")[0] if isinstance(e, dict)}
    seen = []
    for v in values:
        if not isinstance(v, dict) or not isinstance(v.get("event_id"), str) or "run_id" not in v:
            return part("trail", label, "fail", TRAIL["not_event"])
        if log.get(v["event_id"]) != canon(v):
            return part("trail", label, "fail", fmt(TRAIL["altered"], event=v["event_id"]))
        if v["event_id"] in seen:
            return part("trail", label, "fail", fmt(TRAIL["duplicate"], event=v["event_id"]))
        seen.append(v["event_id"])
    runs = sorted({v["run_id"] if isinstance(v["run_id"], str) else json.dumps(v["run_id"]) for v in values})
    if len(runs) > 1:
        return part("trail", label, "fail", fmt(TRAIL["mixed"], count=len(runs), runs=", ".join(runs)))
    run = runs[0]
    token = f"trail:{run}:" + "|".join(sorted(seen))
    if h(token) == TRAIL["hash"]:
        return part("trail", label, "pass", TRAIL["pass"], token=token)
    run_field = next(f for f in FIELDS if f["key"] == "run_id")
    if h(f"run_id:{run}") == run_field["hash"]:
        return part("trail", label, "fail", TRAIL["partial"])
    return part("trail", label, "fail", NUDGES.get(h(f"run_id:{run}"), TRAIL["wrong"]))


# ---------------------------------------------------------------- the finding

def check_field(field, data):
    key, label = field["key"], field["label"]
    if key not in data:
        return part(key, label, "todo", f'Add "{key}" to your finding. ' + field["ask"])
    value = data[key]
    if value is None or (isinstance(value, str) and not value.strip()):
        return part(key, label, "todo", field["ask"])
    if not isinstance(value, str):
        return part(key, label, "fail", f'{key} must be an ID in quotes, like "{field["prefix"]}-000".')
    ident = norm_id(value)
    if not ident:
        return part(key, label, "fail", f"{json.dumps(value)} is not an ID from the evidence. IDs look like {field['prefix']}-000.")
    tag = f"{key}:{ident}"
    if h(tag) == field["hash"]:
        return part(key, label, "pass", f"{ident} checks out.", token=tag)
    if h(tag) in NUDGES:
        return part(key, label, "fail", NUDGES[h(tag)])
    if not ident.startswith(field["prefix"] + "-"):
        return part(key, label, "fail", field["kind"])
    return part(key, label, "fail", field["fallback"])


def evaluate(finding_path=None, trail_path=None):
    """Check everything and return a report dict. Used by this script and room.py status."""
    finding_path = Path(finding_path or ROOT / CASE["finding_path"])
    trail_path = Path(trail_path or ROOT / CASE["trail_path"])
    parts = [check_trail(trail_path)]

    raw, problem = read_text(finding_path)
    data, error = None, None
    if problem == "missing":
        error = (f"{rel(finding_path)} not found. Create it from the template:\n"
                 f"      mkdir -p work && cp findings.example.json work/finding.json")
    elif problem:
        error = f"{rel(finding_path)} is {problem}."
    else:
        try:
            data = json.loads(raw)
        except json.JSONDecodeError as exc:
            error = f"{rel(finding_path)} is not valid JSON (line {exc.lineno}, column {exc.colno}: {exc.msg})."
        else:
            if not isinstance(data, dict):
                data, error = None, f"{rel(finding_path)} must hold one JSON object, like the template."

    for field in FIELDS:
        if data is None:
            parts.append(part(field["key"], field["label"], "todo" if problem == "missing" else "fail", ""))
        else:
            parts.append(check_field(field, data))
    return {"parts": parts, "finding_error": error, "verified": all(p["status"] == "pass" for p in parts)}


# ---------------------------------------------------------------- transfer

def check_transfer(path):
    t = CASE["transfer"]
    text, problem = read_text(path)
    if problem == "missing":
        return "todo", f"{rel(path)} not found. Write your one sentence there."
    if problem:
        return "fail", f"{rel(path)} is {problem}."
    text = text.strip()
    if not text:
        return "todo", f"{rel(path)} is empty."
    if len(text) > 600 or len(re.findall(r"[.!?](\s|$)", text)) > 3:
        return "fail", t["too_long"]
    low = text.lower()
    if not re.search(t["authority"], low):
        return "fail", t["need_authority"]
    if not re.search(t["external"], low):
        return "fail", t["need_external"]
    return "pass", ""


# ---------------------------------------------------------------- flag

# Each passing part lights one character of the flag. The characters come from your own correct
# answers, so the flag cannot be read out of this file. The browser room uses the same rule.

def fchar(tag):
    return FLAG["alphabet"][int(h("flag:" + tag)[:2], 16) % 32]


def flag_chars(report):
    return {p["key"]: fchar(p["token"]) for p in report["parts"] if p["status"] == "pass"}


def transfer_char(chars):
    seven = "".join(chars.get(k, "?") for k in FLAG["slots"][:7])
    return None if "?" in seven else fchar("final:" + seven + ":transfer")


def flag_string(chars):
    c = [chars.get(k) or "?" for k in FLAG["slots"]]
    return f"{FLAG['prefix']}{{{''.join(c[:4])}-{''.join(c[4:])}}}"


# ---------------------------------------------------------------- output

def mark(status):
    return {"pass": "[ OK ]", "fail": "[FIX ]", "todo": "[ -- ]"}[status]


def report_lines(report):
    out = ["", "CHANNEL NINE OVERNIGHT DESK - finding report", "=" * 62]
    if report["finding_error"]:
        out.append("  Finding: " + report["finding_error"].replace("\n", "\n  "))
        out.append("-" * 62)
    for p in report["parts"]:
        out.append(f"  {mark(p['status'])} {p['label']}")
        if p["note"] and p["status"] != "pass":
            out.append(f"         {p['note']}")
    done = sum(p["status"] == "pass" for p in report["parts"])
    chars = flag_chars(report)
    out += ["-" * 62, f"  {done} of {len(report['parts'])} checks passed.",
            f"  Flag so far: {flag_string(chars)}   ({len(chars)} of 8 characters)"]
    return out


def main(argv=None):
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="replace")
    parser = argparse.ArgumentParser(description="Check your finding before Channel Nine goes back on air.")
    parser.add_argument("--finding", default=CASE["finding_path"], help="your finding (JSON)")
    parser.add_argument("--run", default=CASE["trail_path"], help="the run you extracted (JSON lines)")
    parser.add_argument("--hint", type=int, choices=(1, 2, 3), help="show a hint")
    parser.add_argument("--transfer", metavar="FILE", help="check the transfer question answer")
    args = parser.parse_args(argv)
    resolve = lambda p: Path(p) if Path(p).is_absolute() else ROOT / p

    if args.hint:
        print(f"\nHINT {args.hint}")
        print("\n".join("  " + line if line else "" for line in CASE["hints"][str(args.hint)]))
        print()
        return 0

    report = evaluate(resolve(args.finding), resolve(args.run))
    if args.transfer:
        if not report["verified"]:
            print("\nFinish the main finding first: python3 check.py --finding work/finding.json\n")
            return 1
        status, note = check_transfer(resolve(args.transfer))
        if status == "pass":
            chars = flag_chars(report)
            chars["transfer"] = transfer_char(chars)
            print("\n" + "\n".join(CASE["text"]["transfer_done"]) + "\n")
            print(f"  YOUR FLAG: {flag_string(chars)}\n")
            return 0
        print(f"\n  {mark(status)} Transfer question\n         {note}\n")
        return 1

    print("\n".join(report_lines(report)))
    if report["verified"]:
        print("\n" + "\n".join(CASE["text"]["verified"]) + "\n")
        print("\n".join(CASE["text"]["debrief"]) + "\n")
        print("\n".join(CASE["text"]["transfer"]) + "\n")
        return 0
    if any(p["status"] == "fail" for p in report["parts"]):
        print("\n  Channel Nine stays muted. Fix the items marked [FIX ] and run this again.")
    else:
        print("\n  Channel Nine stays muted. Nothing is wrong so far: [ -- ] marks what is still to do.")
        print("  Carry on with the next step.")
    print("  Stuck? python3 check.py --hint 1\n")
    return 1


if __name__ == "__main__":
    sys.exit(main())
