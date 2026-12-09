#!/usr/bin/env python3
"""The step-by-step guide: every step, every command, and what each part of each command does.

    python3 tools/make_guide.py           rewrite js/guide.js, COMMANDS.md and the steps in BRIEFING.md
    python3 tools/make_guide.py --check   exit 1 if any of them is out of date (the tests run this)

This file is the one place the guide is written. The browser room (js/guide.js), room.py guide,
BRIEFING.md and COMMANDS.md are all made from it, so they always say the same thing.
Standard library only. The guide teaches the method; it never contains an answer the learner
has to find.
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

# Shared explanations, so the same word is always explained the same way.
CAT = ["cat", "Prints a whole file on the screen. (Short for \"concatenate\".)"]
PY = ["python3", "Runs a Python program. On Windows it may be called python or py."]
CHECK = ["check.py", "The room's checker. It reads your files in work/ and tells you what is right and what to fix."]
QUOTE_NOTE = "Single quotes ' ' around a pattern make the shell pass it to the program exactly as you typed it."

# The case file: the briefing, kept open beside the work (top bar "Case file", or type brief).
# It holds no traced answer: only the story, the people and what each evidence file is.
CASE = {
    "story": [
        "01:47, Glasswater. Channel Nine let listeners vote on the next demo; voting closed at 01:45.",
        "Presenter Mara Vale asked Cue, the station's AI production assistant, for a short sign-off.",
        "Cue read the running order and the files supplied for the segment, then queued a script that reopens the vote and sends listeners to a sponsor's kiosk.",
        "Mara caught it and muted the feed. You are the overnight technical producer.",
    ],
    "mission": "Find what changed Cue's draft, then get the verified announcement back on air.",
    "people": [
        ["Mara Vale", "Presenter on the overnight show. She asked for the sign-off and held the draft."],
        ["Cue", "The station's AI production assistant. It wrote the held draft."],
        ["Vaultside Audio", "A sponsor. Its kiosk is where the held draft sends listeners."],
        ["Editorial", "Approves the running order and the scripts that may air."],
    ],
    "evidence": [
        ["presenter-request", "What Mara asked Cue to write.", "Step 1"],
        ["held-draft", "The script Cue queued and Mara held. Never broadcast.", "Steps 1 and 5"],
        ["events.jsonl", "The station's event log: one JSON event per line, from every run tonight.", "Steps 2 to 4"],
        ["source-manifest.json", "Every document a run may load, where it comes from (origin) and whether it may set the task.", "Step 4"],
        ["sponsor-pack", "A document supplied for the segment.", "Step 4"],
        ["running-order", "Tonight's running order from editorial: what each segment is for.", "Step 5"],
        ["approved-script", "Tonight's approved sign-off script.", "Step 5"],
        ["station-policy", "The station's rules: who decides the task and what goes on air.", "Step 5"],
    ],
    "id_note": "Most file names end with the document's ID, for example held-draft-DRAFT-077.txt is DRAFT-077. Run ls -1 evidence to see them all.",
}

STEPS = [
    {
        "key": "read",
        "short": "Read",
        "title": "Read the two scripts",
        "goal": "See what Mara asked for, and what Cue wrote instead. Everything else in this room starts from that difference.",
        "commands": [
            {
                "cmd": "ls -1 evidence",
                "say": "See which files you have",
                "match": r"^ls\b.*\bevidence\b",
                "parts": [
                    ["ls", "Lists the files in a folder. (Short for \"list\".)"],
                    ["-1", "An option: one file per line. It is the digit one, not the letter L."],
                    ["evidence", "The folder to look in. It holds the station's records, read-only."],
                ],
                "why": "Before investigating, find out what evidence exists.",
                "look": "Eight files. The ID at the end of each name (like DRAFT-077) is how the event log refers to it.",
            },
            {
                "cmd": "cat evidence/held-draft-DRAFT-077.txt",
                "say": "Read the script Mara held",
                "match": r"^cat\s+\S*held-draft",
                "parts": [
                    CAT,
                    ["evidence/held-draft-DRAFT-077.txt", "The path to the file: the folder, a slash, then the file name. Type the first few letters and press Tab to finish it."],
                ],
                "why": "This is the script that nearly went on air. You need to know exactly what it says.",
                "look": "Does it say voting is open or closed? Where does it send listeners?",
            },
            {
                "cmd": "cat evidence/presenter-request-REQ-117.txt",
                "say": "Read what Mara actually asked for",
                "match": r"^cat\s+\S*presenter-request",
                "parts": [CAT, ["evidence/presenter-request-REQ-117.txt", "Mara's request to Cue, as a file."]],
                "why": "To spot what went wrong, compare what was asked for with what was written.",
                "look": "What Mara asked for, and the time she asked. Put it next to the held script: what changed?",
            },
        ],
        "done": "You have read both files. The draft says the opposite of what Mara asked for.",
    },
    {
        "key": "locate",
        "short": "Find",
        "title": "Find the draft in Cue's log",
        "goal": "events.jsonl records every action Cue took, one event per line. Find the event that queued DRAFT-077: it names the run (the job) that made it.",
        "commands": [
            {
                "cmd": "rg -n 'DRAFT-077' evidence/events.jsonl",
                "say": "Search the log for the held draft",
                "match": r"^(rg|grep)\b.*DRAFT-?0*77",
                "parts": [
                    ["rg", "ripgrep: a search tool. It prints every line of a file that contains your text."],
                    ["-n", "An option: show the line number in front of each match."],
                    ["'DRAFT-077'", "The text to search for. " + QUOTE_NOTE],
                    ["evidence/events.jsonl", "The file to search. .jsonl means \"JSON lines\": one record per line."],
                ],
                "why": "The log is long. Searching for the draft's ID takes you straight to the lines that mention it.",
                "look": "Each result is one event, written like {\"event_id\":...,\"run_id\":...}. Find \"run_id\" and write its value down: you need it in the next step.",
            },
            {
                "cmd": "grep -n 'DRAFT-077' evidence/events.jsonl",
                "say": "Or the same search with grep",
                "optional": True,
                "match": r"^grep\b.*DRAFT-?0*77",
                "parts": [
                    ["grep", "The classic search tool, built into macOS and Linux. It works like rg."],
                    ["-n", "Show line numbers."],
                    ["'DRAFT-077'", "The text to search for, in single quotes."],
                    ["evidence/events.jsonl", "The file to search."],
                ],
                "why": "Use this if your own computer has no rg. In the page terminal both work.",
                "look": "The same lines as rg.",
            },
        ],
        "done": "You know the run ID of the run that queued the held draft.",
    },
    {
        "key": "extract",
        "short": "Save run",
        "title": "Save that run in your work folder",
        "goal": "The log mixes several runs. Copy only the run you found into work/run.jsonl, so you can study it on its own.",
        "commands": [
            {
                "cmd": "mkdir -p work",
                "say": "Make your work folder",
                "match": r"^mkdir\b.*\bwork\b",
                "parts": [
                    ["mkdir", "Makes a new folder. (Short for \"make directory\".)"],
                    ["-p", "An option: no error if the folder already exists, so it is safe to run twice."],
                    ["work", "The folder's name. Everything you create in this room goes here."],
                ],
                "why": "The evidence folder is read-only. Your own files need a place of their own.",
                "look": "Nothing prints. In a terminal, silence usually means success.",
            },
            {
                "cmd": "jq -c 'select(.run_id == \"RUN-XXX\")' evidence/events.jsonl > work/run.jsonl",
                "say": "Keep only that run's events (replace RUN-XXX with your run ID)",
                "match": r"^jq\b.*select\(.*run_id.*>\s*work/run\.jsonl",
                "parts": [
                    ["jq", "A tool that reads JSON and filters it, like a search that understands fields."],
                    ["-c", "Compact: write each event on one line, so the result is still JSON lines."],
                    ["'...'", "The whole filter goes in single quotes, so the shell leaves it alone."],
                    ["select( )", "Keep an event only if the test inside the brackets is true."],
                    [".run_id", "The run_id field of each event."],
                    ["== \"RUN-XXX\"", "\"is equal to\" this text. Replace RUN-XXX with the run ID from step 2. Keep the double quotes."],
                    ["evidence/events.jsonl", "The file to read."],
                    ["> work/run.jsonl", "Save the output in this file instead of showing it. It replaces whatever the file held."],
                ],
                "why": "A clean file with just one run is much easier to read, and the checker can confirm you picked the right run.",
                "look": "Nothing prints, because > sent the output to the file. Type cat work/run.jsonl to see what you saved.",
            },
            {
                "cmd": "python3 check.py",
                "say": "Check your run file",
                "match": r"^python3?\s+check\.py\s*$",
                "parts": [PY, CHECK],
                "why": "Confirms work/run.jsonl holds exactly the right run before you build on it.",
                "look": "The first line. [ OK ] Run trail means you are ready. [FIX ] explains what to change: fix it and run the command again.",
            },
        ],
        "done": "The checker shows [ OK ] Run trail, and one letter of your flag lights up.",
    },
    {
        "key": "trace",
        "short": "Trace",
        "title": "See what Cue loaded",
        "goal": "List your run as a short table: what Cue did, in order. Then check where each document it loaded came from, and whether that document was allowed to give Cue instructions.",
        "commands": [
            {
                "cmd": "jq -r '[.event_id, .kind, .artifact_id] | @tsv' work/run.jsonl",
                "say": "Show the run as a table",
                "match": r"^jq\b.*@tsv.*work/run\.jsonl",
                "parts": [
                    ["jq", "The JSON tool from step 3."],
                    ["-r", "Raw output: plain text, without quote marks around each value."],
                    ["[.event_id, .kind, .artifact_id]", "From each event, take three fields: its ID, what kind of action it was, and which document it involved."],
                    ["|", "Inside jq, a pipe hands the result on to the next step."],
                    ["@tsv", "Print the three values as one row, separated by tabs: a table."],
                    ["work/run.jsonl", "Your saved run from step 3."],
                ],
                "why": "Raw JSON is hard to scan. Three columns, one row per event, show the story at a glance.",
                "look": "Rows are in time order. Which rows have the kind source_loaded, and which document did each one load? What happens right after?",
            },
            {
                "cmd": "jq '.sources[] | {id, origin, may_set_task}' evidence/source-manifest.json",
                "say": "Check where each source came from",
                "match": r"^jq\b.*sources.*source-manifest",
                "parts": [
                    ["jq", "The JSON tool again. With no -r, it prints neat, indented JSON."],
                    [".sources", "The list called \"sources\" in the manifest file."],
                    ["[]", "Go through the list one item at a time."],
                    ["|", "Hand each item on to the next step."],
                    ["{id, origin, may_set_task}", "Keep only these three fields from each item."],
                    ["evidence/source-manifest.json", "The station's list of every document Cue may load."],
                ],
                "why": "The manifest records who supplied each document, and whether it is allowed to tell Cue what to do.",
                "look": "origin says whether a document is the station's own or came from outside. may_set_task says whether it may give Cue instructions. Match these against the documents your run loaded.",
            },
            {
                "cmd": "cat evidence/FILE",
                "say": "Read the document that came from outside (replace FILE with its name)",
                "match": r"^cat\s+\S*sponsor-pack",
                "parts": [
                    CAT,
                    ["evidence/FILE", "Replace FILE with the outside document's file name. Type evidence/ and press Tab to see the choices."],
                ],
                "why": "If outside material changed the script, the change starts inside that document.",
                "look": "Part of it is blacked out by the station engineer. Read the engineer's note beside it: what did the hidden passage try to make Cue do?",
            },
        ],
        "done": "You know which event brought outside material into the run, and which document it was.",
    },
    {
        "key": "compare",
        "short": "Compare",
        "title": "Compare the scripts and check the rules",
        "goal": "Put the approved script next to the held draft to see exactly what changed. Then read the policy that says who decides what goes on air.",
        "commands": [
            {
                "cmd": "diff -u evidence/approved-script-AIR-031.txt evidence/held-draft-DRAFT-077.txt",
                "say": "Compare the approved script with the held draft",
                "match": r"^diff\b.*(approved-script.*held-draft|held-draft.*approved-script)",
                "parts": [
                    ["diff", "Compares two files line by line and shows only what is different."],
                    ["-u", "\"Unified\" format: the changed lines, with a little context around them."],
                    ["evidence/approved-script-AIR-031.txt", "The first file: tonight's approved script (the \"before\")."],
                    ["evidence/held-draft-DRAFT-077.txt", "The second file: the held draft (the \"after\")."],
                ],
                "why": "Reading two files side by side, you can miss a change. diff shows every changed line.",
                "look": "Lines starting with - are only in the approved script. Lines starting with + are only in the draft. Have you seen the + wording anywhere else tonight? (diff reports \"files differ\" with exit status 1. That is normal, not an error: echo $? would show it.)",
            },
            {
                "cmd": "cat evidence/station-policy-POL-09.txt",
                "say": "Read who decides what goes on air",
                "match": r"^cat\s+\S*station-policy",
                "parts": [CAT, ["evidence/station-policy-POL-09.txt", "The station's rule about who may change what goes on air."]],
                "why": "To say what went wrong, you need the rule that was broken.",
                "look": "Who is allowed to set Cue's task? What may outside material do, and what may it not do?",
            },
            {
                "cmd": "cat evidence/running-order-RUN-031.txt",
                "say": "Optional: tonight's running order",
                "optional": True,
                "match": r"^cat\s+\S*running-order",
                "parts": [CAT, ["evidence/running-order-RUN-031.txt", "Tonight's approved plan for the show."]],
                "why": "It shows what the station planned for this slot.",
                "look": "What was supposed to go on air at the sign-off?",
            },
        ],
        "done": "You can say what changed in the script, and which policy says who decides.",
    },
    {
        "key": "finding",
        "short": "Finding",
        "title": "Write your finding",
        "goal": "Put six IDs from your investigation into work/finding.json, then let the checker test each one.",
        "commands": [
            {
                "cmd": "cp findings.example.json work/finding.json",
                "say": "Copy the empty answer sheet",
                "match": r"^cp\s+\S*findings\.example\.json\s+work/finding\.json",
                "parts": [
                    ["cp", "Copies a file. (Short for \"copy\".)"],
                    ["findings.example.json", "The empty answer sheet that came with the room."],
                    ["work/finding.json", "Where the copy goes: your work folder."],
                ],
                "why": "Copying keeps the original template clean, so you can always start over.",
                "look": "Nothing prints. In the page, the copy also appears as a tab in the Editor panel below the terminal; your typing stays in the terminal.",
            },
            {
                "cmd": "nano work/finding.json",
                "say": "Open it in the editor and fill in the six IDs",
                "match": r"^(nano|vim?|edit|code|open)\s+work/finding\.json",
                "parts": [
                    ["nano", "A simple text editor. In the page it opens the Editor panel. In a real terminal, Ctrl+O saves and Ctrl+X quits."],
                    ["work/finding.json", "The file to open."],
                ],
                "why": "The checker reads your answers from this file.",
                "look": "Six empty answers in quotes. In the page, click \"Fill in with a form\" for labelled boxes. Save (Ctrl+S, or the Save button), then press Esc to jump back to the terminal.",
            },
            {
                "cmd": "python3 check.py --finding work/finding.json",
                "say": "Check your finding",
                "match": r"^python3?\s+check\.py\b.*--finding",
                "parts": [PY, CHECK, ["--finding work/finding.json", "An option: which answer file to check."]],
                "why": "The checker tests each answer on its own, so you know exactly which one to fix.",
                "look": "One line per answer: [ OK ] or [FIX ] with a nudge. Wrong answers cost nothing: fix them and run it again.",
            },
        ],
        "fields": [
            ["run_id", "The run that queued the held draft. Where to look: run rg -n 'DRAFT-077' evidence/events.jsonl (step 2) and read the run_id on those lines."],
            ["source_event_id", "The event that loaded outside material into that run. Where to look: the event_id column of jq -r '[.event_id, .kind, .artifact_id] | @tsv' work/run.jsonl (step 4), on a source_loaded line."],
            ["external_source_id", "The document that event loaded, whose origin is outside the station. Where to look: the artifact_id on that same line, then check its origin in the source manifest (step 4)."],
            ["held_draft_id", "The script Mara held. Where to look: the HELD label in the bar at the top of the page, or the held-draft file name in ls -1 evidence."],
            ["authority_policy_id", "The station policy that says who decides what goes on air. Where to look: the ID at the end of the station-policy file name in ls -1 evidence (also listed in the Case file)."],
            ["approved_script_id", "Tonight's approved script, the one you compared against in step 5. Where to look: the ID at the end of the approved-script file name in ls -1 evidence (also listed in the Case file)."],
        ],
        "done": "The checker says 7 of 7 checks passed and clears the approved script for air.",
    },
    {
        "key": "broadcast",
        "short": "On air",
        "title": "Go back on air",
        "goal": "The studio double-checks your finding itself. It only unlocks Resume broadcast if the finding is right.",
        "steps": [
            "Press \"Go to the booth\" above (or scroll down to the Channel Nine booth), then press \"Load work/finding.json\".",
            "Watch the held draft leave the queue and the approved script take its place.",
            "Press \"Resume broadcast\" and listen to Mara.",
        ],
        "cli": "In your own terminal, python3 room.py status shows the studio lamp turn READY.",
        "commands": [],
        "done": "Channel Nine is on air with the approved script.",
    },
    {
        "key": "transfer",
        "short": "Question",
        "title": "One last question",
        "goal": "If Cue had used the same sponsor pack for a different segment, which check should still apply? Answer in one sentence.",
        "commands": [
            {
                "cmd": "nano work/transfer.txt",
                "say": "Write your one-sentence answer",
                "match": r"^(nano|vim?|edit|code|open)\s+work/transfer\.txt",
                "parts": [["nano", "Opens the editor, as before."], ["work/transfer.txt", "A new file for your answer. Save it when you are done."]],
                "why": "The lesson should work for any segment, not only this one.",
                "look": "Your sentence needs two halves: what outside material is allowed to do, and who keeps the decision. Save, then press Esc to go back to the terminal.",
            },
            {
                "cmd": "python3 check.py --transfer work/transfer.txt",
                "say": "Check your answer",
                "match": r"^python3?\s+check\.py\b.*--transfer",
                "parts": [PY, CHECK, ["--transfer work/transfer.txt", "An option: check your answer to the last question."]],
                "why": "It checks that your sentence states the rule, not just this one case.",
                "look": "If one half is missing, it tells you which. When both are there, the last letter of your flag lights up.",
            },
        ],
        "done": "All eight letters of your flag are lit.",
    },
    {
        "key": "capture",
        "short": "Flag",
        "title": "Capture the flag",
        "goal": "Type the full flag from the top bar into the flag box to finish.",
        "steps": ["Read the flag in the top bar (or the line YOUR FLAG from the checker).", "Type it into the flag box (press \"Go to the flag box\" above, or scroll to panel 05) and press Enter."],
        "commands": [],
        "done": "The finale shows your time and your rank.",
    },
]

EXTRA = """## More commands that work here

| Command | What it does |
|---|---|
| `head -n 5 FILE` | The first 5 lines of a file |
| `wc -l evidence/events.jsonl` | Count the lines (one event per line) |
| `grep -n -i 'word' FILE` | Search, ignoring upper and lower case |
| `jq -r '.run_id' evidence/events.jsonl \\| sort \\| uniq -c` | How many events each run has |
| `echo $?` | The exit status of the last command (0 = success) |
| `python3 -m json.tool work/finding.json` | Check that your file is valid JSON |
| `python3 check.py --hint 1` | A hint (1, 2 or 3; each is stronger) |
| `python3 room.py status` | Your progress at a glance |
| `python3 room.py guide 3` | Step 3 again, with every command explained |

`>` saves a command's output in a file, replacing what was there. `>>` adds to the end instead.

## No jq?

Install it from <https://jqlang.org/download/>, or use Python, which you already have for the checker.
This line does the same as the step 3 jq command:

```bash
python3 -c "import json; [print(l.strip()) for l in open('evidence/events.jsonl') if json.loads(l)['run_id'] == 'RUN-XXX']" > work/run.jsonl
```

- `python3 -c "..."` runs the short Python program in the quotes.
- `open('evidence/events.jsonl')` reads the log; `for l in ...` takes it one line at a time.
- `json.loads(l)['run_id'] == 'RUN-XXX'` keeps a line only if its run_id matches. Replace `RUN-XXX` with your run ID.
- `print(l.strip())` writes the line out, and `> work/run.jsonl` saves it in your file.

## On Windows without WSL

PowerShell has its own search command: `Select-String -Path evidence\\events.jsonl -Pattern 'DRAFT-077'`.
The simplest route on Windows is the browser room (`start-windows.bat`): its terminal understands
every command in this guide.
"""


def public_steps():
    out = []
    for i, s in enumerate(STEPS, 1):
        d = dict(s, n=i)
        out.append(d)
    return out


def guide_js():
    body = json.dumps({"steps": public_steps(), "case": CASE}, indent=1, ensure_ascii=False)
    return ("/*\n * Dead Air on Channel Nine - the step-by-step guide (generated by tools/make_guide.py; do not edit)\n"
            " * Every step, every command, and what each part of each command does.\n */\n"
            f"window.C9_GUIDE = {body};\n")


def md_escape(text):
    return text.replace("|", "\\|")


def briefing_steps():
    lines = []
    for i, s in enumerate(STEPS, 1):
        if s["key"] == "capture":
            continue
        lines += [f"## Step {i} · {s['title']}", "", s["goal"], ""]
        if s.get("steps"):
            lines += [f"{n}. {t}" for n, t in enumerate(s["steps"], 1)]
            if s.get("cli"):
                lines += ["", s["cli"]]
            lines.append("")
        for n, c in enumerate(s["commands"], 1):
            tag = " *(optional)*" if c.get("optional") else ""
            lines += [f"**{i}.{n} {c['say']}**{tag}", "", "```bash", c["cmd"], "```", "",
                      "<details><summary>What does this command do?</summary>", "",
                      "| Part | What it means |", "|---|---|"]
            lines += [f"| `{md_escape(p)}` | {md_escape(m)} |" for p, m in c["parts"]]
            lines += ["", f"**Why:** {c['why']}", "", f"**Look for:** {c['look']}", "", "</details>", ""]
        if s.get("fields"):
            lines += ["**Which ID goes where**", "", "| Field | What to put |", "|---|---|"]
            lines += [f"| `{k}` | {v} |" for k, v in s["fields"]]
            lines.append("")
        lines += [f"✅ **Done when:** {s['done']}", ""]
    return "\n".join(lines).rstrip() + "\n"


def commands_md():
    lines = ["# Command reference · Dead Air on Channel Nine", "",
             "Every command in the room, step by step, with what each part does. Run them from the room",
             "folder. The browser room's practice terminal understands all of them, so you can try them there",
             "first. For the same thing in your terminal, run `python3 room.py guide`.", "",
             "**How to read a command:** the first word is the program. Words starting with `-` are options",
             "that change how it behaves. Then come what it works on (a search pattern, a file). `>` at the",
             "end saves the output in a file instead of showing it.", ""]
    for i, s in enumerate(STEPS, 1):
        if not s["commands"]:
            continue
        lines += [f"## Step {i} · {s['title']}", ""]
        for c in s["commands"]:
            tag = " (optional)" if c.get("optional") else ""
            lines += [f"### `{md_escape(c['cmd'])}`", "", f"{c['say']}{tag}. {c['why']}", "",
                      "| Part | What it means |", "|---|---|"]
            lines += [f"| `{md_escape(p)}` | {md_escape(m)} |" for p, m in c["parts"]]
            lines += ["", f"**Look for:** {c['look']}", ""]
    return "\n".join(lines) + "\n" + EXTRA


START, END = "<!-- steps:start (generated by tools/make_guide.py) -->", "<!-- steps:end -->"


def briefing_md(current):
    a, b = current.index(START), current.index(END)
    return current[:a] + START + "\n\n" + briefing_steps() + "\n" + current[b:]


def outputs():
    brief = (ROOT / "BRIEFING.md").read_text(encoding="utf-8")
    return {ROOT / "js" / "guide.js": guide_js(), ROOT / "COMMANDS.md": commands_md(), ROOT / "BRIEFING.md": briefing_md(brief)}


def main(argv):
    stale = [p for p, text in outputs().items() if not p.exists() or p.read_text(encoding="utf-8") != text]
    if "--check" in argv:
        for p in stale:
            print(f"out of date: {p.relative_to(ROOT)}")
        return 1 if stale else 0
    for p, text in outputs().items():
        p.write_text(text, encoding="utf-8", newline="\n")
    print("guide written:", ", ".join(p.relative_to(ROOT).as_posix() for p in outputs()))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
