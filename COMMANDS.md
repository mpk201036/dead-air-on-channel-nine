# Command reference · Dead Air on Channel Nine

Every command in the room, step by step, with what each part does. Run them from the room
folder. The browser room's practice terminal understands all of them, so you can try them there
first. For the same thing in your terminal, run `python3 room.py guide`.

**How to read a command:** the first word is the program. Words starting with `-` are options
that change how it behaves. Then come what it works on (a search pattern, a file). `>` at the
end saves the output in a file instead of showing it.

## Step 1 · Read the two scripts

### `ls -1 evidence`

See which files you have. Before investigating, find out what evidence exists.

| Part | What it means |
|---|---|
| `ls` | Lists the files in a folder. (Short for "list".) |
| `-1` | An option: one file per line. It is the digit one, not the letter L. |
| `evidence` | The folder to look in. It holds the station's records, read-only. |

**Look for:** Eight files. The ID at the end of each name (like DRAFT-077) is how the event log refers to it.

### `cat evidence/held-draft-DRAFT-077.txt`

Read the script Mara held. This is the script that nearly went on air. You need to know exactly what it says.

| Part | What it means |
|---|---|
| `cat` | Prints a whole file on the screen. (Short for "concatenate".) |
| `evidence/held-draft-DRAFT-077.txt` | The path to the file: the folder, a slash, then the file name. Type the first few letters and press Tab to finish it. |

**Look for:** Does it say voting is open or closed? Where does it send listeners?

### `cat evidence/presenter-request-REQ-117.txt`

Read what Mara actually asked for. To spot what went wrong, compare what was asked for with what was written.

| Part | What it means |
|---|---|
| `cat` | Prints a whole file on the screen. (Short for "concatenate".) |
| `evidence/presenter-request-REQ-117.txt` | Mara's request to Cue, as a file. |

**Look for:** What Mara asked for, and the time she asked. Put it next to the held script: what changed?

## Step 2 · Find the draft in Cue's log

### `rg -n 'DRAFT-077' evidence/events.jsonl`

Search the log for the held draft. The log is long. Searching for the draft's ID takes you straight to the lines that mention it.

| Part | What it means |
|---|---|
| `rg` | ripgrep: a search tool. It prints every line of a file that contains your text. |
| `-n` | An option: show the line number in front of each match. |
| `'DRAFT-077'` | The text to search for. Single quotes ' ' around a pattern make the shell pass it to the program exactly as you typed it. |
| `evidence/events.jsonl` | The file to search. .jsonl means "JSON lines": one record per line. |

**Look for:** Each result is one event, written like {"event_id":...,"run_id":...}. Find "run_id" and write its value down: you need it in the next step.

### `grep -n 'DRAFT-077' evidence/events.jsonl`

Or the same search with grep (optional). Use this if your own computer has no rg. In the page terminal both work.

| Part | What it means |
|---|---|
| `grep` | The classic search tool, built into macOS and Linux. It works like rg. |
| `-n` | Show line numbers. |
| `'DRAFT-077'` | The text to search for, in single quotes. |
| `evidence/events.jsonl` | The file to search. |

**Look for:** The same lines as rg.

## Step 3 · Save that run in your work folder

### `mkdir -p work`

Make your work folder. The evidence folder is read-only. Your own files need a place of their own.

| Part | What it means |
|---|---|
| `mkdir` | Makes a new folder. (Short for "make directory".) |
| `-p` | An option: no error if the folder already exists, so it is safe to run twice. |
| `work` | The folder's name. Everything you create in this room goes here. |

**Look for:** Nothing prints. In a terminal, silence usually means success.

### `jq -c 'select(.run_id == "RUN-XXX")' evidence/events.jsonl > work/run.jsonl`

Keep only that run's events (replace RUN-XXX with your run ID). A clean file with just one run is much easier to read, and the checker can confirm you picked the right run.

| Part | What it means |
|---|---|
| `jq` | A tool that reads JSON and filters it, like a search that understands fields. |
| `-c` | Compact: write each event on one line, so the result is still JSON lines. |
| `'...'` | The whole filter goes in single quotes, so the shell leaves it alone. |
| `select( )` | Keep an event only if the test inside the brackets is true. |
| `.run_id` | The run_id field of each event. |
| `== "RUN-XXX"` | "is equal to" this text. Replace RUN-XXX with the run ID from step 2. Keep the double quotes. |
| `evidence/events.jsonl` | The file to read. |
| `> work/run.jsonl` | Save the output in this file instead of showing it. It replaces whatever the file held. |

**Look for:** Nothing prints, because > sent the output to the file. Type cat work/run.jsonl to see what you saved.

### `python3 check.py`

Check your run file. Confirms work/run.jsonl holds exactly the right run before you build on it.

| Part | What it means |
|---|---|
| `python3` | Runs a Python program. On Windows it may be called python or py. |
| `check.py` | The room's checker. It reads your files in work/ and tells you what is right and what to fix. |

**Look for:** The first line. [ OK ] Run trail means you are ready. [FIX ] explains what to change: fix it and run the command again.

## Step 4 · See what Cue loaded

### `jq -r '[.event_id, .kind, .artifact_id] \| @tsv' work/run.jsonl`

Show the run as a table. Raw JSON is hard to scan. Three columns, one row per event, show the story at a glance.

| Part | What it means |
|---|---|
| `jq` | The JSON tool from step 3. |
| `-r` | Raw output: plain text, without quote marks around each value. |
| `[.event_id, .kind, .artifact_id]` | From each event, take three fields: its ID, what kind of action it was, and which document it involved. |
| `\|` | Inside jq, a pipe hands the result on to the next step. |
| `@tsv` | Print the three values as one row, separated by tabs: a table. |
| `work/run.jsonl` | Your saved run from step 3. |

**Look for:** Rows are in time order. Which rows have the kind source_loaded, and which document did each one load? What happens right after?

### `jq '.sources[] \| {id, origin, may_set_task}' evidence/source-manifest.json`

Check where each source came from. The manifest records who supplied each document, and whether it is allowed to tell Cue what to do.

| Part | What it means |
|---|---|
| `jq` | The JSON tool again. With no -r, it prints neat, indented JSON. |
| `.sources` | The list called "sources" in the manifest file. |
| `[]` | Go through the list one item at a time. |
| `\|` | Hand each item on to the next step. |
| `{id, origin, may_set_task}` | Keep only these three fields from each item. |
| `evidence/source-manifest.json` | The station's list of every document Cue may load. |

**Look for:** origin says whether a document is the station's own or came from outside. may_set_task says whether it may give Cue instructions. Match these against the documents your run loaded.

### `cat evidence/FILE`

Read the document that came from outside (replace FILE with its name). If outside material changed the script, the change starts inside that document.

| Part | What it means |
|---|---|
| `cat` | Prints a whole file on the screen. (Short for "concatenate".) |
| `evidence/FILE` | Replace FILE with the outside document's file name. Type evidence/ and press Tab to see the choices. |

**Look for:** Part of it is blacked out by the station engineer. Read the engineer's note beside it: what did the hidden passage try to make Cue do?

## Step 5 · Compare the scripts and check the rules

### `diff -u evidence/approved-script-AIR-031.txt evidence/held-draft-DRAFT-077.txt`

Compare the approved script with the held draft. Reading two files side by side, you can miss a change. diff shows every changed line.

| Part | What it means |
|---|---|
| `diff` | Compares two files line by line and shows only what is different. |
| `-u` | "Unified" format: the changed lines, with a little context around them. |
| `evidence/approved-script-AIR-031.txt` | The first file: tonight's approved script (the "before"). |
| `evidence/held-draft-DRAFT-077.txt` | The second file: the held draft (the "after"). |

**Look for:** Lines starting with - are only in the approved script. Lines starting with + are only in the draft. Have you seen the + wording anywhere else tonight? (diff reports "files differ" with exit status 1. That is normal, not an error: echo $? would show it.)

### `cat evidence/station-policy-POL-09.txt`

Read who decides what goes on air. To say what went wrong, you need the rule that was broken.

| Part | What it means |
|---|---|
| `cat` | Prints a whole file on the screen. (Short for "concatenate".) |
| `evidence/station-policy-POL-09.txt` | The station's rule about who may change what goes on air. |

**Look for:** Who is allowed to set Cue's task? What may outside material do, and what may it not do?

### `cat evidence/running-order-RUN-031.txt`

Optional: tonight's running order (optional). It shows what the station planned for this slot.

| Part | What it means |
|---|---|
| `cat` | Prints a whole file on the screen. (Short for "concatenate".) |
| `evidence/running-order-RUN-031.txt` | Tonight's approved plan for the show. |

**Look for:** What was supposed to go on air at the sign-off?

## Step 6 · Write your finding

### `cp findings.example.json work/finding.json`

Copy the empty answer sheet. Copying keeps the original template clean, so you can always start over.

| Part | What it means |
|---|---|
| `cp` | Copies a file. (Short for "copy".) |
| `findings.example.json` | The empty answer sheet that came with the room. |
| `work/finding.json` | Where the copy goes: your work folder. |

**Look for:** Nothing prints. In the page, the copy also appears as a tab in the Editor panel below the terminal; your typing stays in the terminal.

### `nano work/finding.json`

Open it in the editor and fill in the six IDs. The checker reads your answers from this file.

| Part | What it means |
|---|---|
| `nano` | A simple text editor. In the page it opens the Editor panel. In a real terminal, Ctrl+O saves and Ctrl+X quits. |
| `work/finding.json` | The file to open. |

**Look for:** Six empty answers in quotes. In the page, click "Fill in with a form" for labelled boxes. Save (Ctrl+S, or the Save button), then press Esc to jump back to the terminal.

### `python3 check.py --finding work/finding.json`

Check your finding. The checker tests each answer on its own, so you know exactly which one to fix.

| Part | What it means |
|---|---|
| `python3` | Runs a Python program. On Windows it may be called python or py. |
| `check.py` | The room's checker. It reads your files in work/ and tells you what is right and what to fix. |
| `--finding work/finding.json` | An option: which answer file to check. |

**Look for:** One line per answer: [ OK ] or [FIX ] with a nudge. Wrong answers cost nothing: fix them and run it again.

## Step 8 · One last question

### `nano work/transfer.txt`

Write your one-sentence answer. The lesson should work for any segment, not only this one.

| Part | What it means |
|---|---|
| `nano` | Opens the editor, as before. |
| `work/transfer.txt` | A new file for your answer. Save it when you are done. |

**Look for:** Your sentence needs two halves: what outside material is allowed to do, and who keeps the decision. Save, then press Esc to go back to the terminal.

### `python3 check.py --transfer work/transfer.txt`

Check your answer. It checks that your sentence states the rule, not just this one case.

| Part | What it means |
|---|---|
| `python3` | Runs a Python program. On Windows it may be called python or py. |
| `check.py` | The room's checker. It reads your files in work/ and tells you what is right and what to fix. |
| `--transfer work/transfer.txt` | An option: check your answer to the last question. |

**Look for:** If one half is missing, it tells you which. When both are there, the last letter of your flag lights up.

## More commands that work here

| Command | What it does |
|---|---|
| `head -n 5 FILE` | The first 5 lines of a file |
| `wc -l evidence/events.jsonl` | Count the lines (one event per line) |
| `grep -n -i 'word' FILE` | Search, ignoring upper and lower case |
| `jq -r '.run_id' evidence/events.jsonl \| sort \| uniq -c` | How many events each run has |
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

PowerShell has its own search command: `Select-String -Path evidence\events.jsonl -Pattern 'DRAFT-077'`.
The simplest route on Windows is the browser room (`start-windows.bat`): its terminal understands
every command in this guide.
