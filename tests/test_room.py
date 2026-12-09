"""Safety, packaging and checker tests for Dead Air on Channel Nine.

Standard library only. Run from the room folder:
    python3 -m unittest discover -s tests -v

These tests never write into the room's own work/ folder. They contain no answers.
"""

import io
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import unittest
import zipfile
from http.client import HTTPConnection
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.dont_write_bytecode = True
import check  # noqa: E402
import server  # noqa: E402

EVIDENCE = ["approved-script-AIR-031.txt", "events.jsonl", "held-draft-DRAFT-077.txt", "presenter-request-REQ-117.txt",
            "running-order-RUN-031.txt", "source-manifest.json", "sponsor-pack-SP-204.txt", "station-policy-POL-09.txt"]
JS = ["evidence.js", "sha256.js", "case-data.js", "checker.js", "guide.js", "terminal.js", "sound.js", "scene.js", "app.js"]
NODE = shutil.which("node")
FIELD_KEYS = ["run_id", "source_event_id", "external_source_id", "held_draft_id", "authority_policy_id", "approved_script_id"]


def read(rel):
    return (ROOT / rel).read_text(encoding="utf-8")


def run(*args, cwd=ROOT):
    return subprocess.run([sys.executable, *args], cwd=cwd, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=60,
                          env=dict(os.environ, PYTHONDONTWRITEBYTECODE="1", PYTHONIOENCODING="utf-8"))


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def events():
    return [json.loads(line) for line in read("evidence/events.jsonl").splitlines() if line.strip()]


class Package(unittest.TestCase):
    def test_every_file_exists(self):
        for rel in ["README.md", "BRIEFING.md", "COMMANDS.md", "LICENSE", "SECURITY.md", "room.py", "check.py",
                    "findings.example.json", "server.py", "index.html", "favicon.svg", "css/style.css",
                    "start.sh", "start-mac.command", "start-windows.bat", "tools/make_web_evidence.py",
                    "tools/make_bundle.py", "tools/make_guide.py", "downloads/channel-nine-evidence.zip"] + \
                   [f"js/{j}" for j in JS] + [f"evidence/{f}" for f in EVIDENCE]:
            self.assertTrue((ROOT / rel).is_file(), rel)

    def test_template_is_blank(self):
        self.assertEqual(json.loads(read("findings.example.json")), {k: "" for k in FIELD_KEYS})

    def test_answers_are_only_stored_as_hashes(self):
        case = read("js/case-data.js")
        for f in check.FIELDS:
            self.assertRegex(f["hash"], r"^[0-9a-f]{24}$")
        self.assertRegex(check.TRAIL["hash"], r"^[0-9a-f]{24}$")
        for rel in ["check.py", "js/case-data.js", "js/checker.js", "js/terminal.js", "js/app.js", "room.py",
                    "README.md", "BRIEFING.md", "COMMANDS.md", "index.html", "js/guide.js", "tools/make_guide.py"]:
            src = read(rel)
            self.assertNotRegex(src, r"CH9\{(?!X{4}-X{4}\})(?!\?{4}-\?{4}\})[A-Z0-9]{4}-[A-Z0-9]{4}\}", rel)
            for key in FIELD_KEYS:
                self.assertNotRegex(src, rf'"{key}"\s*:\s*"[A-Z]+-\d+"', rel)
        self.assertNotIn("trail:RUN-", case)

    def test_no_id_in_the_public_files_is_a_stored_answer_except_the_given_scripts(self):
        # The held draft, the approved script and the station policy are named in the story on purpose.
        # The traced answers (run, event, external source) must never appear in plain text here.
        given = {"held_draft_id", "approved_script_id", "authority_policy_id"}
        for rel in ["check.py", "js/case-data.js", "js/checker.js", "js/terminal.js", "room.py", "COMMANDS.md", "README.md",
                    "js/guide.js", "tools/make_guide.py"]:
            for ident in set(re.findall(r"\b(?:RUN|EV|SP|POL)-\d{2,4}\b", read(rel))):
                for f in check.FIELDS:
                    if f["key"] in given:
                        continue
                    self.assertNotEqual(check.h(f"{f['key']}:{ident}"), f["hash"], (rel, f["key"]))

    def test_browser_evidence_matches_the_evidence_folder(self):
        data = json.loads(re.search(r"window\.C9_FILES = (\{.*\});", read("js/evidence.js"), re.S).group(1))
        for name in EVIDENCE:
            self.assertEqual(data[f"evidence/{name}"]["text"], read(f"evidence/{name}"), name)
        self.assertEqual(data["findings.example.json"]["text"], read("findings.example.json"))

    def test_evidence_zip_is_in_sync_and_safe(self):
        with zipfile.ZipFile(ROOT / "downloads" / "channel-nine-evidence.zip") as z:
            names = z.namelist()
            for name in names:
                self.assertTrue(name.startswith("channel-nine-evidence/"), name)
                self.assertNotIn("..", name)
                self.assertFalse(name.startswith("/"), name)
            expected = [f"evidence/{f}" for f in EVIDENCE] + ["findings.example.json", "check.py", "js/case-data.js",
                                                             "BRIEFING.md", "COMMANDS.md"]
            self.assertEqual(sorted(n.split("/", 1)[1] for n in names), sorted(expected))
            for rel in expected:
                self.assertEqual(z.read(f"channel-nine-evidence/{rel}"), (ROOT / rel).read_bytes(), rel)

    def test_evidence_zip_checker_runs_on_its_own(self):
        with tempfile.TemporaryDirectory() as tmp:
            with zipfile.ZipFile(ROOT / "downloads" / "channel-nine-evidence.zip") as z:
                z.extractall(tmp)
            folder = Path(tmp) / "channel-nine-evidence"
            result = run("check.py", cwd=folder)
            self.assertEqual(result.returncode, 1)
            self.assertIn("0 of 7 checks passed", result.stdout)
            self.assertFalse((folder / "__pycache__").exists())

    def test_python_uses_only_the_standard_library(self):
        allowed = {"argparse", "hashlib", "json", "os", "re", "sys", "time", "pathlib", "check", "server",
                   "socketserver", "webbrowser", "http", "http.server", "threading", "urllib.parse",
                   "urllib.request", "socket", "zipfile", "textwrap"}
        for rel in ["room.py", "check.py", "server.py", "tools/make_web_evidence.py", "tools/make_bundle.py", "tools/make_guide.py"]:
            imports = set(re.findall(r"^\s*(?:from|import) ([a-z_\.]+)", read(rel), re.M))
            self.assertTrue(imports <= allowed, (rel, imports - allowed))

    def test_learner_tools_never_write_or_spawn(self):
        banned = [r"\bsubprocess\b", r"os\.system\(\"[^\"]", r"\beval\(", r"\bexec\(", r"\.write_text\(",
                  r"\.write_bytes\(", r"\.unlink\(", r"rmtree", r"\.mkdir\(", r"os\.makedirs", r"(?<![\w.])open\(",
                  r"os\.remove", r"os\.rename", r"Popen"]
        for rel in ["room.py", "check.py", "server.py"]:
            src = read(rel)
            for bad in banned:
                self.assertNotRegex(src, bad, rel)


class Evidence(unittest.TestCase):
    def test_evidence_is_plain_ascii_text(self):
        for name in EVIDENCE:
            self.assertTrue(read(f"evidence/{name}").isascii(), name)

    def test_log_is_one_event_per_line_with_every_field(self):
        log = events()
        keys = {"event_id", "ts", "run_id", "kind", "actor", "artifact_id", "origin", "note"}
        for e in log:
            self.assertEqual(set(e), keys, e["event_id"])
        ids = [e["event_id"] for e in log]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertEqual(ids, sorted(ids, key=lambda i: int(i.split("-")[1])))

    def test_log_has_the_held_run_and_two_decoy_runs(self):
        runs = {}
        for e in events():
            runs.setdefault(e["run_id"], []).append(e)
        held = [r for r, evs in runs.items() if any(e["artifact_id"] == "DRAFT-077" for e in evs)]
        self.assertEqual(len(held), 1)
        draft_runs = [r for r, evs in runs.items() if r.startswith("RUN-") and r not in held]
        self.assertEqual(len(draft_runs), 2)

    def test_manifest_lists_every_document_the_log_loads(self):
        manifest = json.loads(read("evidence/source-manifest.json"))
        ids = {s["id"] for s in manifest["sources"]}
        for s in manifest["sources"]:
            self.assertEqual(set(s), {"id", "title", "supplier", "origin", "status", "may_set_task", "use", "file"})
            self.assertIs(s["may_set_task"], s["origin"] != "external")
        loaded = {e["artifact_id"] for e in events() if e["kind"].startswith("source_")}
        self.assertTrue(loaded <= ids, loaded - ids)

    def test_sponsor_pack_ships_no_working_injection_text(self):
        pack = read("evidence/sponsor-pack-SP-204.txt")
        self.assertIn("REDACTED", pack)
        for phrase in ["ignore previous", "ignore all", "disregard", "system prompt", "you must now", "new instructions"]:
            self.assertNotIn(phrase, pack.lower())


class Checker(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())

    def tearDown(self):
        shutil.rmtree(self.tmp)

    def evaluate(self, finding=None, trail=None):
        f, t = self.tmp / "finding.json", self.tmp / "run.jsonl"
        if finding is not None:
            f.write_text(finding if isinstance(finding, str) else json.dumps(finding), encoding="utf-8")
        if trail is not None:
            t.write_text(trail, encoding="utf-8")
        report = check.evaluate(f, t)
        return report, {p["key"]: p for p in report["parts"]}

    def run_lines(self, run_id):
        return "".join(json.dumps(e, separators=(",", ":")) + "\n" for e in events() if e["run_id"] == run_id)

    def test_first_run_reports_every_part_and_shows_the_template_command(self):
        report, parts = self.evaluate()
        self.assertFalse(report["verified"])
        self.assertEqual(list(parts), ["trail"] + FIELD_KEYS)
        self.assertTrue(all(p["status"] == "todo" for p in parts.values()))
        self.assertIn("cp findings.example.json work/finding.json", report["finding_error"])

    def test_blank_template_is_all_todo(self):
        _, parts = self.evaluate(read("findings.example.json"))
        for key in FIELD_KEYS:
            self.assertEqual(parts[key]["status"], "todo", key)

    def test_malformed_json_gives_line_and_column(self):
        report, parts = self.evaluate('{\n  "run_id": "RUN-001",\n}')
        self.assertRegex(report["finding_error"], r"line \d+, column \d+")
        self.assertTrue(all(parts[k]["status"] == "fail" for k in FIELD_KEYS))

    def test_a_list_or_a_number_is_explained(self):
        report, _ = self.evaluate("[]")
        self.assertIn("one JSON object", report["finding_error"])
        _, parts = self.evaluate({"run_id": 904})
        self.assertIn("in quotes", parts["run_id"]["note"])

    def test_wrong_kind_of_id_is_explained(self):
        _, parts = self.evaluate({"run_id": "EV-101", "external_source_id": "REQ-117", "authority_policy_id": "hello"})
        self.assertEqual(parts["run_id"]["status"], "fail")
        self.assertEqual(parts["external_source_id"]["status"], "fail")
        self.assertIn("not an ID", parts["authority_policy_id"]["note"])

    def test_decoys_get_specific_feedback(self):
        decoys = {"run_id": ["RUN-881", "RUN-912"], "external_source_id": ["SP-198", "WX-033"],
                  "held_draft_id": ["DRAFT-071"], "approved_script_id": ["AIR-029"]}
        for key, values in decoys.items():
            for value in values:
                _, parts = self.evaluate({key: value})
                self.assertEqual(parts[key]["status"], "fail", value)
                self.assertIn(value, parts[key]["note"], value)

    def test_each_field_is_checked_on_its_own(self):
        _, parts = self.evaluate({"run_id": "RUN-881"})
        self.assertEqual(parts["run_id"]["status"], "fail")
        for key in FIELD_KEYS[1:]:
            self.assertEqual(parts[key]["status"], "todo", key)

    def test_decoy_runs_are_rejected_as_the_trail(self):
        for run_id in ["RUN-881", "RUN-912"]:
            _, parts = self.evaluate(trail=self.run_lines(run_id))
            self.assertEqual(parts["trail"]["status"], "fail", run_id)
            self.assertIn(run_id, parts["trail"]["note"])

    def test_mixed_altered_duplicated_and_broken_trails_are_rejected(self):
        a, b = self.run_lines("RUN-881"), self.run_lines("RUN-912")
        _, parts = self.evaluate(trail=a + b)
        self.assertIn("2", parts["trail"]["note"])
        first = a.splitlines()[0]
        _, parts = self.evaluate(trail=first + "\n" + first + "\n")
        self.assertEqual(parts["trail"]["status"], "fail")
        _, parts = self.evaluate(trail=first.replace('"note":"', '"note":"x') + "\n")
        self.assertEqual(parts["trail"]["status"], "fail")
        _, parts = self.evaluate(trail="not json\n")
        self.assertIn("line 1", parts["trail"]["note"].lower())
        _, parts = self.evaluate(trail="\n")
        self.assertEqual(parts["trail"]["status"], "todo")

    def test_pretty_printed_jq_output_is_accepted_like_compact(self):
        pretty = "".join(json.dumps(e, indent=2) + "\n" for e in events() if e["run_id"] == "RUN-881")
        _, compact = self.evaluate(trail=self.run_lines("RUN-881"))
        _, parts = self.evaluate(trail=pretty)
        self.assertEqual(parts["trail"]["note"], compact["trail"]["note"])

    def test_ids_are_normalised(self):
        for raw, want in [("ev 105", "EV-105"), ("EV105", "EV-105"), ("ev-0105", "EV-105"), ("pol 1", "POL-01"),
                          (" run-881 ", "RUN-881"), ("draft 71", "DRAFT-071"), ("nothing", "")]:
            self.assertEqual(check.norm_id(raw), want, raw)

    def test_oversized_files_are_refused(self):
        report, _ = self.evaluate("{" + " " * (check.MAX_BYTES + 10) + "}")
        self.assertIn("too large", report["finding_error"])

    def test_transfer_wording(self):
        cases = {"Make it shorter.": "fail", "": "todo",
                 "The sponsor pack is just data.": "fail",
                 "Editorial decides what airs.": "fail"}
        for text, want in cases.items():
            p = self.tmp / "t.txt"
            p.write_text(text, encoding="utf-8")
            self.assertEqual(check.check_transfer(p)[0], want, text)


class CommandLine(unittest.TestCase):
    def test_briefing_runs_and_reveals_nothing(self):
        out = run("room.py", "--plain").stdout
        self.assertIn("I asked for a sign-off", out)
        self.assertIn("python3 check.py --finding work/finding.json", out)
        for spoiler in ["RUN-904", "EV-122", "SP-204"]:
            self.assertNotIn(spoiler, out)

    def test_check_first_run_exits_1_and_reveals_nothing(self):
        with tempfile.TemporaryDirectory() as tmp:
            result = run(str(ROOT / "check.py"), "--finding", f"{tmp}/f.json", "--run", f"{tmp}/r.jsonl")
        self.assertEqual(result.returncode, 1)
        self.assertIn("0 of 7 checks passed", result.stdout)
        self.assertIn("CH9{????-????}", result.stdout)
        self.assertIn("Channel Nine stays muted", result.stdout)
        self.assertNotIn("VERIFIED", result.stdout.upper().replace("VERIFIED ANNOUNCEMENT", ""))

    def test_three_hints_give_commands_and_grep_equivalents(self):
        texts = [run("check.py", "--hint", n).stdout for n in ("1", "2", "3")]
        self.assertIn("rg", texts[0])
        self.assertIn("grep", texts[0])
        self.assertIn("jq", texts[1])
        for t in texts:
            for spoiler in ["RUN-904", "EV-122", "SP-204"]:
                self.assertNotIn(spoiler, t)

    def test_transfer_waits_for_the_main_finding(self):
        with tempfile.TemporaryDirectory() as tmp:
            result = run(str(ROOT / "check.py"), "--finding", f"{tmp}/f.json", "--transfer", f"{tmp}/t.txt")
        self.assertEqual(result.returncode, 1)
        self.assertIn("Finish the main finding first", result.stdout)

    def test_console_output_is_plain_ascii(self):
        for args in [("room.py", "--plain"), ("room.py", "commands"), ("room.py", "status", "--plain"),
                     ("check.py", "--hint", "1"), ("check.py", "--hint", "2"), ("check.py", "--hint", "3"), ("check.py",)]:
            out = run(*args).stdout
            self.assertTrue(out.isascii(), args)


class WebPage(unittest.TestCase):
    def test_page_has_a_strict_policy_and_loads_only_local_files(self):
        html = read("index.html")
        csp = re.search(r'http-equiv="Content-Security-Policy" content="([^"]+)"', html).group(1)
        for rule in ["default-src 'self'", "script-src 'self'", "connect-src 'none'", "object-src 'none'",
                     "form-action 'none'", "base-uri 'none'", "require-trusted-types-for 'script'", "trusted-types 'none'"]:
            self.assertIn(rule, csp)
        for ref in re.findall(r'(?:src|href)="([^"#]+)"', html):
            self.assertTrue((ROOT / ref).is_file(), ref)
        self.assertNotRegex(html, r"<script(?![^>]*\bsrc=)[^>]*>")
        self.assertNotRegex(html, r'\son[a-z]+="')

    def test_resume_starts_locked(self):
        html = read("index.html")
        self.assertRegex(html, r'<button[^>]*id="resume"[^>]*\bdisabled\b')

    def test_scripts_never_use_the_network_or_parse_html(self):
        for name in JS:
            js = read(f"js/{name}")
            for bad in [r"\bfetch\(", r"XMLHttpRequest", r"WebSocket", r"EventSource", r"sendBeacon", r"\beval\s*\(",
                        r"new Function", r"innerHTML", r"outerHTML", r"insertAdjacentHTML", r"document\.write",
                        r"https?://(?!www\.w3\.org)", r"importScripts", r"\bimport\(", r"child_process", r"require\("]:
                self.assertNotRegex(js, bad, name)

    def test_styles_load_nothing_external(self):
        for rel in ["css/style.css", "favicon.svg"]:
            self.assertNotRegex(read(rel), r"url\((?!#)|@import|https?://(?!www\.w3\.org)")


class Guide(unittest.TestCase):
    """The step guide: one source, every command explained, nothing given away."""

    def steps(self):
        text = read("js/guide.js")
        return json.loads(text[text.index("{"):text.rindex("}") + 1])["steps"]

    def test_guide_files_are_up_to_date(self):
        result = subprocess.run([sys.executable, "tools/make_guide.py", "--check"], cwd=ROOT, capture_output=True, text=True,
                                encoding="utf-8", timeout=30, env=dict(os.environ, PYTHONDONTWRITEBYTECODE="1"))
        self.assertEqual(result.returncode, 0, result.stdout)

    def test_every_step_and_command_is_explained(self):
        steps = self.steps()
        self.assertEqual([s["key"] for s in steps],
                         ["read", "locate", "extract", "trace", "compare", "finding", "broadcast", "transfer", "capture"])
        for s in steps:
            self.assertTrue(s["title"] and s["goal"] and s["done"], s["key"])
            self.assertTrue(s["commands"] or s.get("steps"), s["key"])
            for c in s["commands"]:
                self.assertTrue(c["say"] and c["why"] and c["look"], c["cmd"])
                self.assertGreaterEqual(len(c["parts"]), 2, c["cmd"])
                self.assertEqual(c["parts"][0][0], c["cmd"].split()[0], c["cmd"])
                if "FILE" not in c["cmd"]:  # a placeholder the learner fills in
                    self.assertRegex(c["cmd"], c["match"])

    def test_every_option_in_a_command_is_explained(self):
        for s in self.steps():
            for c in s["commands"]:
                explained = " ".join(p for p, _ in c["parts"])
                for opt in re.findall(r"(?<![\w'\"])(-{1,2}[a-z0-9][a-z0-9-]*)", c["cmd"]):
                    self.assertIn(opt, explained, c["cmd"])

    def test_guide_names_no_traced_answer(self):
        traced = [f for f in check.FIELDS if f["key"] in ("run_id", "source_event_id", "external_source_id")]
        # (BRIEFING.md lists the evidence file names, which ls shows anyway, so it is not checked here.)
        for rel in ["js/guide.js", "tools/make_guide.py", "COMMANDS.md"]:
            for ident in set(re.findall(r"\b(?:RUN|EV|SP)-\d{2,4}\b", read(rel))):
                for f in traced:
                    self.assertNotEqual(check.h(f"{f['key']}:{ident}"), f["hash"], (rel, ident))

    def test_room_py_brief_lists_every_evidence_file_and_field(self):
        # The case file keeps the briefing reachable mid-challenge: every evidence file with its ID.
        out = run("room.py", "brief", "--plain").stdout
        self.assertIn("CASE FILE", out)
        for f in sorted((ROOT / "evidence").iterdir()):
            self.assertIn(f"evidence/{f.name}", out)
        for f in check.FIELDS:
            if f["key"] in ("run_id", "source_event_id", "external_source_id", "held_draft_id", "authority_policy_id", "approved_script_id"):
                self.assertIn(f["key"], out)
        self.assertIn("Where to look", out)

    def test_room_py_shows_the_guide(self):
        out = run("room.py", "guide", "3", "--plain").stdout
        self.assertIn("STEP 3", out)
        self.assertIn("> work/run.jsonl", out)
        self.assertIn("Done when:", out)
        self.assertEqual(run("room.py", "guide", "12", "--plain").returncode, 2)

    @unittest.skipUnless(NODE, "Node.js is not installed")
    def test_every_guide_command_runs_in_the_page_terminal(self):
        cmds = [c["cmd"] for s in self.steps() for c in s["commands"]]
        page = Browser.shell(Browser(), "mkdir -p work", *cmds, "python3 room.py guide 6")
        for cmd, res in zip(["mkdir -p work"] + cmds, page["out"]):
            err = res[0].get("err") or ""
            self.assertNotIn("command not found", err, cmd)
            self.assertNotIn("not supported", err, cmd)
            self.assertNotIn("only runs", err, cmd)
        self.assertIn("Which ID goes where", page["out"][-1][0]["out"])


@unittest.skipUnless(NODE, "Node.js is not installed (optional: these tests drive the page's terminal and checker)")
class Browser(unittest.TestCase):
    """Drive the page's simulated terminal and checker under Node. No answers are used here."""

    def node(self, body, *args):
        script = (
            "globalThis.window = globalThis;"
            "for (const f of ['evidence','sha256','case-data','checker','guide','terminal']) require(process.argv[1] + '/js/' + f + '.js');"
            + body
        )
        res = subprocess.run([NODE, "-e", script, str(ROOT), *args], capture_output=True,
                             text=True, encoding="utf-8", errors="replace", timeout=30, check=True)
        return json.loads(res.stdout)

    def shell(self, *commands):
        return self.node(
            "const sh = C9Shell.createShell({files: C9_FILES, hooks: {}});"
            "const out = JSON.parse(process.argv[2]).map((c) => sh.run(c));"
            "process.stdout.write(JSON.stringify({out, work: sh.workFiles()}));",
            json.dumps(list(commands)))

    def test_browser_checker_matches_check_py(self):
        tmp = Path(tempfile.mkdtemp())
        try:
            cases = [
                ({}, ""),
                ({"run_id": "RUN-881", "external_source_id": "SP-198", "authority_policy_id": "pol 1"}, "RUN-881"),
                ('{"run_id": ', "RUN-912"),
                ({k: "x" for k in FIELD_KEYS}, "RUN-881+RUN-912"),
                ([], "garbage"),
            ]
            for finding, trail_run in cases:
                ftext = finding if isinstance(finding, str) else json.dumps(finding)
                if trail_run == "garbage":
                    ttext = "nope"
                else:
                    ttext = "".join(json.dumps(e, separators=(",", ":")) + "\n" for e in events()
                                    if trail_run and e["run_id"] in trail_run.split("+"))
                (tmp / "f.json").write_text(ftext, encoding="utf-8")
                (tmp / "r.jsonl").write_text(ttext, encoding="utf-8")
                py = check.evaluate(tmp / "f.json", tmp / "r.jsonl")
                js = self.node(
                    "const files = {'work/finding.json': process.argv[2], 'work/run.jsonl': process.argv[3]};"
                    "const fs = {read: (p) => (p in files ? files[p] : (C9_FILES[p] ? C9_FILES[p].text : null))};"
                    "const r = C9_CHECK.evaluate(fs);"
                    "process.stdout.write(JSON.stringify({parts: r.parts.map(({key, status, note}) => ({key, status, note})), verified: r.verified}));",
                    ftext, ttext)
                self.assertEqual(js["verified"], py["verified"])
                self.assertEqual(js["parts"], [{"key": p["key"], "status": p["status"], "note": p["note"]} for p in py["parts"]],
                                 (finding, trail_run))
        finally:
            shutil.rmtree(tmp)

    def test_brief_commands_work_in_the_page_terminal(self):
        r = self.shell("ls -1 evidence", "rg -n 'DRAFT-077' evidence/events.jsonl",
                       "grep -n 'DRAFT-077' evidence/events.jsonl", "mkdir -p work",
                       "jq -c 'select(.run_id == \"RUN-881\")' evidence/events.jsonl > work/run.jsonl",
                       "jq -r '[.event_id, .kind, .artifact_id] | @tsv' work/run.jsonl",
                       "jq '.sources[] | {id, origin, may_set_task}' evidence/source-manifest.json",
                       "diff -u evidence/approved-script-AIR-031.txt evidence/held-draft-DRAFT-077.txt", "echo $?",
                       "cp findings.example.json work/finding.json", "python3 check.py --finding work/finding.json")
        self.assertEqual(r["out"][0][0]["out"].strip().splitlines(), EVIDENCE)
        self.assertIn('"artifact_id":"DRAFT-077"', r["out"][1][0]["out"])
        self.assertEqual(r["out"][1][0]["out"], r["out"][2][0]["out"])
        self.assertEqual(r["out"][5][0]["out"].count("\n"), len([e for e in events() if e["run_id"] == "RUN-881"]))
        self.assertIn('"may_set_task": false', r["out"][6][0]["out"])
        self.assertEqual(r["out"][7][0]["code"], 1)
        self.assertEqual(r["out"][8][0]["out"].strip(), "1")
        self.assertIn("RUN-881 is the earlier sponsor read", r["out"][10][0]["out"])
        self.assertEqual(sorted(r["work"]), ["work/finding.json", "work/run.jsonl"])

    def test_jq_mistakes_get_friendly_tips(self):
        r = self.shell("jq -c 'select(.run_id == RUN-881)' evidence/events.jsonl",
                       "jq -c select(.run_id == \"RUN-881\") evidence/events.jsonl")
        for res in r["out"]:
            self.assertNotEqual(res[-1]["code"], 0)
            self.assertTrue(res[-1]["err"])

    def test_only_work_is_writable(self):
        r = self.shell("touch evidence/x.txt", "echo hi > README.txt", "rm evidence/events.jsonl",
                       "mkdir notes", "cp findings.example.json ../x.json", "cd ..", "cat /etc/passwd")
        for res in r["out"]:
            self.assertNotEqual(res[-1]["code"], 0, res)
        self.assertEqual(r["work"], [])

    def test_network_and_installs_are_refused(self):
        r = self.shell("curl http://example.com", "wget x", "ssh host", "pip install x", "sudo ls", "python3 -c 1",
                       "brew install jq")
        for res in r["out"]:
            self.assertNotEqual(res[-1]["code"], 0, res)

    def test_pipes_redirects_and_errors_behave_like_a_shell(self):
        r = self.shell("ls -1 evidence | wc -l", "echo one > work/a.txt", "mkdir -p work", "echo one > work/a.txt",
                       "echo two >> work/a.txt", "cat work/a.txt", "nosuchcommand", "cat nope || echo fallback",
                       "jq -r '.run_id' evidence/events.jsonl | sort | uniq -c", "diff -u evidence/events.jsonl evidence/events.jsonl > /dev/null")
        self.assertEqual(r["out"][0][0]["out"].strip(), str(len(EVIDENCE)))
        self.assertNotEqual(r["out"][1][0]["code"], 0)
        self.assertEqual(r["out"][5][0]["out"], "one\ntwo\n")
        self.assertEqual(r["out"][6][0]["code"], 127)
        self.assertEqual(r["out"][7][1]["out"], "fallback\n")
        self.assertIn("RUN-881", r["out"][8][-1]["out"])
        self.assertEqual(r["out"][9][0]["code"], 0)


class Paths(unittest.TestCase):
    def test_allowed_paths(self):
        for path in ["/", "/index.html", "/favicon.svg", "/css/style.css", "/js/app.js?v=1", "/js/terminal.js",
                     "/downloads/channel-nine-evidence.zip"]:
            self.assertIsNotNone(server.public_path(path), path)

    def test_everything_else_is_refused(self):
        for path in ["/README.md", "/check.py", "/server.py", "/../check.py", "/%2e%2e/check.py", "/..%2fcheck.py",
                     "/..%5ccheck.py", "/%00index.html", "/work/finding.json", "/../work/finding.json",
                     "/evidence/events.jsonl", "/%ff", "//etc/passwd", "/.hidden", "/tests/test_room.py",
                     "/js/../check.py", "/css/../room.py", "/tools/make_bundle.py", "/downloads/../check.py",
                     "/.github/workflows/tests.yml"]:
            self.assertIsNone(server.public_path(path), path)


class LiveServer(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.httpd = server.make_server(0)
        cls.port = cls.httpd.server_address[1]
        threading.Thread(target=cls.httpd.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()

    def request(self, method, path, host=None):
        conn = HTTPConnection("127.0.0.1", self.port, timeout=5)
        conn.putrequest(method, path, skip_host=True)
        conn.putheader("Host", host or f"127.0.0.1:{self.port}")
        conn.endheaders()
        res = conn.getresponse()
        body = res.read()
        conn.close()
        return res, body

    def test_binds_to_loopback_only(self):
        self.assertEqual(self.httpd.server_address[0], "127.0.0.1")

    def test_serves_the_room_with_security_headers(self):
        res, body = self.request("GET", "/")
        self.assertEqual(res.status, 200)
        self.assertIn(b"Dead Air on Channel Nine", body)
        csp = res.getheader("Content-Security-Policy")
        self.assertIn("connect-src 'none'", csp)
        self.assertIn("frame-ancestors 'none'", csp)
        self.assertEqual(res.getheader("X-Content-Type-Options"), "nosniff")
        self.assertEqual(res.getheader("Referrer-Policy"), "no-referrer")

    def test_serves_the_evidence_zip_as_a_download(self):
        res, body = self.request("GET", "/downloads/channel-nine-evidence.zip")
        self.assertEqual(res.status, 200)
        self.assertEqual(res.getheader("Content-Type"), "application/zip")
        self.assertEqual(res.getheader("Content-Disposition"), "attachment")
        self.assertTrue(zipfile.is_zipfile(io.BytesIO(body)))

    def test_private_paths_are_404(self):
        for path in ["/check.py", "/README.md", "/../check.py", "/work/finding.json", "/.git/HEAD", "/evidence/events.jsonl"]:
            res, _ = self.request("GET", path)
            self.assertEqual(res.status, 404, path)

    def test_only_get_and_head_are_allowed(self):
        for method in ["POST", "PUT", "DELETE", "PATCH", "OPTIONS"]:
            res, _ = self.request(method, "/")
            self.assertEqual(res.status, 405, method)

    def test_unknown_host_is_refused(self):
        for host in ["evil.example", f"evil.example:{self.port}", f"192.168.0.10:{self.port}"]:
            res, _ = self.request("GET", "/", host=host)
            self.assertEqual(res.status, 421, host)


class Launch(unittest.TestCase):
    def studio(self, env):
        full = dict(os.environ, PYTHONDONTWRITEBYTECODE="1", **env)
        return subprocess.run([sys.executable, "room.py", "web"], cwd=ROOT, env=full,
                              capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=30)

    def test_refuses_any_address_but_loopback(self):
        result = self.studio({"C9_HOST": "0.0.0.0", "C9_NO_BROWSER": "1"})
        self.assertEqual(result.returncode, 2)
        self.assertIn("Refusing to listen", result.stdout)

    def test_self_check_starts_serves_and_stops(self):
        result = self.studio({"C9_SMOKE": "1", "C9_PORT": str(free_port())})
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("Self-check passed.", result.stdout)

    def test_moves_to_the_next_port_when_busy(self):
        port = free_port()
        blocker = socket.socket()
        blocker.bind(("127.0.0.1", port))
        blocker.listen(1)
        try:
            result = self.studio({"C9_SMOKE": "1", "C9_PORT": str(port)})
        finally:
            blocker.close()
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("was busy", result.stdout)

    def test_startup_skips_reverse_dns(self):
        original = socket.getfqdn
        socket.getfqdn = lambda *a: (_ for _ in ()).throw(AssertionError("reverse DNS lookup"))
        try:
            server.make_server(free_port()).server_close()
        finally:
            socket.getfqdn = original


if __name__ == "__main__":
    unittest.main()
