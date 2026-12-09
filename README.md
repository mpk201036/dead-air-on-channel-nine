# Dead Air on Channel Nine

**The mic is muted. The wrong message is still queued.**

A beginner AI security training room about **indirect prompt injection**, aligned with **OWASP LLM01:2026 Prompt Injection**. It takes 20–25 minutes, needs no prior knowledge and runs entirely on your own computer, offline, with no account, API key, model or paid service.

![The welcome page: rain over Glasswater harbour, the station boot log and the held draft DRAFT-077](docs/screenshots/welcome.png)

## The story

It's 01:47 in the fictional port city of Glasswater. **Channel Nine**, a pirate radio station above a closed record shop, has been letting listeners vote on the next demo. Voting closed at 01:45. Presenter **Mara Vale** asked **Cue**, the station's AI production assistant, for a short sign-off. Cue queued this instead:

> *"Voting is still open. Head to the Vaultside kiosk to cast your vote."*

Mara muted the feed just in time. Now the sponsor is calling, and the station is silent. You're the overnight technical producer. Trace the held draft back through Cue's event log, find the external material that changed it, check who actually had authority over the segment, and get the approved announcement back on air.

![The producer's desk: the step guide explains every command part by part, and the terminal stays pinned beside it](docs/screenshots/terminal.png)

## What makes it fun

| Hook | What happens |
| --- | --- |
| **Welcome page** | Rain over Glasswater harbour, the station's boot log, the ON AIR lamp cutting out and the title decoding. It plays every time you open the room. Skip it with **Esc**. |
| **Radio deck replay** | Scrub through the held run from Mara's request to the queued draft. Drag the slider, use the arrow keys or the buttons. Each checkpoint shows its time and event ID. |
| **A real terminal workflow** | Type `rg`, `grep`, `jq`, `diff` and `mkdir` in a practice terminal built into the page. It has history, **Tab** completion, pipes and redirection, and it can't touch your computer. |
| **Guided, step by step** | The step guide always says what to do next, in plain English, with the exact commands to type and a breakdown of every part of each one. A **New to the terminal?** box explains the basics. |
| **The terminal stays in view** | On a computer the terminal is pinned beside the steps, so you read on the left and type on the right without scrolling. On a tablet or phone it docks along the bottom, with **Hide** and **Show**. |
| **Case file, any time** | The **Case file** button opens the briefing beside the terminal: every evidence file with its ID, which ID goes where in your finding, and who's who. Click any step in the progress rail to read it again. |
| **The booth, live** | The studio moves from *muted* to *reviewing*, *verified* and *broadcasting* as you work: the lamp, the waveform, the mute switch, the sponsor's blinking line, and Mara on talkback. |
| **Decoys** | An earlier, legitimate sponsor read. A later run that failed to load. Which run produced the held draft, and what did it load? |
| **An answer sheet without JSON pain** | Fill in your finding with labelled boxes, or edit the JSON directly. |
| **Resume broadcast** | Load your finding into the studio. Resume stays locked until it passes, then the held draft slides out and the approved script slides in. |
| **Flag strip** | Your flag `CH9{····-····}` sits at the top of the screen. Every check you pass lights one more character. |
| **No game over** | The checker explains every mistake and you can try again. Three hints are there if you need them. |
| **Sound effects** | Optional, synthesised cues. Muted until you turn them on. There is no music. |

![The case file: the briefing, every evidence file with its ID and which ID goes where, open beside the terminal](docs/screenshots/case-file.png)

---

## Quick start

Choose **one** option.

A one-page [QUICK-START-GUIDE.pdf](QUICK-START-GUIDE.pdf) covers the same steps for students and instructors.

### Option A: one-click launcher (Windows, macOS, Linux)

Needs [Python 3.10 or newer](https://www.python.org/downloads/). On Windows, tick **"Add python.exe to PATH"** during installation.

| System | In the `dead-air-on-channel-nine` folder |
| --- | --- |
| **Windows 10 / 11** | Double-click **`start-windows.bat`** |
| **macOS** | Double-click **`start-mac.command`**. The first time, macOS may ask you to confirm: right-click (or Control-click) it and choose **Open**. Or run `bash start.sh` in Terminal. |
| **Linux** | Open a terminal in the folder and run `bash start.sh` |
| **ChromeOS, iPad, Android** | Use Option B, or open a copy hosted on the web (see *Hosting it for a class*). |

Your browser opens the room at **http://127.0.0.1:8081**. Nothing is installed or downloaded, because the launcher uses Python's built-in web server. Keep the window open while you play, and press **Ctrl+C** in it to stop.

If port 8081 is busy, the launcher uses the next free port. If Python isn't installed, it opens the room straight from its file instead (Option B).

### Option B: just open the file

Double-click **`index.html`**. The room, including its practice terminal, runs completely in the browser, so this works in Chrome, Edge, Firefox and Safari with nothing else installed.

### Option C: play in your own terminal

Prefer a real shell? The same case works with real tools: run `python3 room.py` for the briefing and follow [BRIEFING.md](BRIEFING.md). [COMMANDS.md](COMMANDS.md) is the command reference. You'll need Python 3.8+, plus `jq` and `rg` if you have them (every step has a `grep` or Python alternative).

The **Download the evidence** button on the briefing page gives you the same files as a ZIP: the evidence, the answer template, the checker, the brief and the command reference.

### Hosting it for a class

The browser room is plain HTML, CSS and JavaScript with no build step. Upload `index.html`, `favicon.svg`, `css/`, `js/` and `downloads/` to any static host, such as GitHub Pages, Netlify or an internal web server. No server code or environment variables are needed.

---

## How to play (no spoilers)

1. **Take the desk.** The welcome page opens the room. The briefing shows Mara's message, the held script and your objective. Press **Open investigation**. (You can reopen the briefing any time with **Case file** in the top bar.)
2. **Read what Cue wrote**, and what Mara actually asked for.
3. **Find the held draft in the event log.** Which run produced it?
4. **Pull that run into a working file** with `jq`, and check it.
5. **Trace it.** What did Cue load just before it wrote the draft? Where did that document come from, and may it set the task?
6. **Compare** the held draft with the approved script, and read the station policy.
7. **Write your finding** in `work/finding.json` and run the checker. Every part that passes lights a character of your flag.
8. **Load it into the studio** and press **Resume broadcast**.
9. **One last question**, then type your whole flag (`CH9{XXXX-XXXX}`) to finish.

Commands are typed by hand, the way you'd use a real terminal. Typos are fine: you get an error, fix it and try again.

![A first attempt: the checker explains each mistake without giving the answer away](docs/screenshots/first-check.png)

**Built for beginners: you learn by doing.** Each step shows its goal, the commands to type in
order (each one ticks off when you've run it), what to look for in the output, and when you're done.
Every command has a **What does this command do?** button that explains each part of it (the program,
each option, the quotes, the `>` redirect) and why it's used there. A progress rail shows where you
are among the 9 steps.

![The answer sheet as a form: one labelled box per ID, with where to look for each](docs/screenshots/answer-form.png)

![On a phone the terminal docks along the bottom of the screen](docs/screenshots/mobile.png)

![Flag captured: back on air, with rank and stats (flag blurred here)](docs/screenshots/flag-captured.png)

Your progress is saved in this browser, so you can close the tab and come back. **Reset room** clears your progress and starts again from the welcome page.

> **No spoilers, please.** If you post about the room, share your flag, rank and time, not the answers.

## Is it safe to run?

Yes. Nothing in the room can reach outside your browser, and the launcher's server is locked down.

| Concern | What the room does |
| --- | --- |
| **It's a simulation** | Channel Nine, Cue, the booth and the terminal are drawn on the page. Nothing broadcasts anything, calls an AI model or contacts anyone. |
| **The injected content** | The sponsor pack's appended passage is redacted by "station engineering". The room teaches how to trace the pattern; it ships no working injection text, and no AI model reads the files. |
| **The practice terminal** | It's JavaScript running over a copy of the evidence. It can't run programs, read or write files on your computer, or reach the network. `curl`, `sudo` and package installers are refused. |
| **Loading your files** | **Load your files** in the booth reads the files you pick inside the page. Nothing is uploaded. |
| **Network** | No telemetry, analytics, CDNs, fonts or third-party requests. The page's Content Security Policy sets `connect-src 'none'`, so the browser itself blocks any connection attempt. |
| **Who can reach it** | The launcher's server listens on `127.0.0.1` only and **refuses to start on any other address**. A `Host` allow-list blocks DNS-rebinding attacks from web pages. |
| **What it can touch** | The server only reads the room's own page, styles, scripts, icon and evidence ZIP. Every other path, including its own code and `work/`, returns 404. It accepts only GET and HEAD, writes nothing to disk and runs no commands. |
| **Install** | Nothing to install. The launchers use Python's standard library and never run `pip` or download anything. |
| **XSS and injection** | All text is inserted with `textContent`, never parsed as HTML. There is no `eval` or inline script. **Trusted Types** makes the browser refuse any HTML injection. |
| **Your data** | No accounts, keys or credentials. Your progress and sound preference are kept in this browser's local storage only, and **Reset room** clears them. Every person, place and record is fictional. |

Automated tests check every one of these properties. See [SECURITY.md](SECURITY.md) to report a problem.

## Accessibility

- The room works with a keyboard alone, and every control shows a visible focus ring. The deck slider takes the arrow keys, **Page Up** and **Page Down** (checkpoint to checkpoint). The terminal supports **Tab** completion, **↑** history, **Ctrl+L** and **Ctrl+C**.
- New objectives, checker results, deck positions and studio messages are announced to screen readers.
- Studio states are shown with text (MUTED, READY, ON AIR), never colour alone.
- With **reduce motion** turned on in your operating system, the rain, the welcome animation, the queue swap and the confetti stop. Every change happens instantly, with the same text.
- On narrow screens every panel stacks in order, the mission and queued script stay pinned at the top, and the terminal docks along the bottom (**Hide** folds it away).
- The **Case file** panel is not modal: the terminal keeps working while it is open, and **Esc** closes it.

## Sound

The room has **no music**. Short sound effects mark the key moments. They are **synthesised live in your browser** with the Web Audio API: there are no audio files, samples or downloads. Sound is **off by default**. Turn it on with the **Sound** button in the header.

## Playing in your own terminal

| Command | What it does |
|---|---|
| `python3 room.py` | The briefing (start here) |
| `python3 room.py guide 1` | Step 1: the goal, the commands, and what each part of each command means (1 to 8; no number shows all) |
| `python3 room.py brief` | The case file: the story, every evidence file with its ID, and which ID goes where. In the browser room: the **Case file** button in the top bar, or type `brief` |
| `python3 room.py commands` | A short terminal reference (every command explained is in [COMMANDS.md](COMMANDS.md)) |
| `python3 room.py status` | Your progress and the studio state |
| `python3 room.py web` | The browser room on 127.0.0.1 (same as `bash start.sh`) |
| `python3 check.py` | Check your extracted run (`work/run.jsonl`) |
| `python3 check.py --finding work/finding.json` | Check your finding |
| `python3 check.py --hint 1` / `2` / `3` | Three progressive hints |
| `python3 check.py --transfer work/transfer.txt` | The final transfer question (after you pass) |

Everything you write goes in `work/`. To start again, delete the `work/` folder.

### Prerequisites

| Tool | Needed? | Install |
|---|---|---|
| Python 3.8+ | Yes, for the checker | [python.org](https://www.python.org/downloads/) |
| `jq` | Recommended | macOS `brew install jq` · Debian/Ubuntu `sudo apt install jq` · Fedora `sudo dnf install jq` · Windows `winget install jqlang.jq` |
| `rg` (ripgrep) | Optional | macOS `brew install ripgrep` · Debian/Ubuntu `sudo apt install ripgrep` · Windows `winget install BurntSushi.ripgrep.MSVC` |
| `grep`, `diff`, `mkdir` | Built in on macOS and Linux | Windows: use WSL, or the browser room |

No `jq`? [COMMANDS.md](COMMANDS.md) has a Python one-liner that does the same extraction. No `rg`? Use `grep -n`.

#### Windows: use WSL

1. Open PowerShell **as administrator** and run `wsl --install`, then restart when asked.
2. Open **Ubuntu** from the Start menu and create your Linux user.
3. Install the tools: `sudo apt update && sudo apt install -y jq ripgrep python3`
4. Go to the room folder. Your Windows drives are under `/mnt/`, for example
   `cd "/mnt/c/Users/<you>/Downloads/dead-air-on-channel-nine"`.
5. Follow the room exactly as written: `python3 room.py`

Or skip WSL and play in the browser: double-click `start-windows.bat`.

## How it works

| Part | What it does |
| --- | --- |
| `index.html` | The page: welcome, briefing, objective bar, radio deck, terminal, editor, debrief, flag and the booth. |
| `js/terminal.js` | The practice terminal: a small shell with a `jq` subset, over a read-only copy of the evidence, with a writable `work/` folder. |
| `js/checker.js` | The browser checker. It gives the same results as `check.py`. |
| `js/case-data.js` | The case: checks, hints and messages. Answers are stored only as salted hashes. |
| `js/evidence.js` | The station records, generated from `evidence/` by `tools/make_web_evidence.py`. |
| `js/app.js` | Connects everything, saves progress on this device and handles focus and announcements. |
| `js/scene.js` | The booth, the deck, the studio board, the welcome and finale scenes, all drawn as SVG in code. |
| `js/sound.js` · `js/sha256.js` | The optional synthesised sound effects, and the hash used by the checker. |
| `room.py` · `check.py` | The briefing, status, hints and checker for playing in your own terminal. |
| `evidence/` | The event log, the source manifest, the policy, the request, the running order, the sponsor pack and both scripts. |
| `downloads/` | The evidence ZIP, built by `tools/make_bundle.py`. |
| `server.py` | The optional local server used by the launchers (Python standard library only). |
| `start-windows.bat` · `start-mac.command` · `start.sh` | One-click launchers for Windows, macOS and Linux. |

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `C9_PORT` | `8081` | First port to try. The launcher moves to the next free one automatically. |
| `C9_NO_BROWSER` | not set | Set to `1` to start the server without opening a browser. |

## Tests

```sh
python3 -m unittest discover -s tests -v
```

On Windows use `py -3` instead of `python3`. If [Node.js](https://nodejs.org) is installed, the suite also checks that the browser checker matches `check.py` and drives the browser terminal. The GitHub Actions workflow runs the suite, the launcher self-check and the terminal briefing on Windows, macOS and Linux.

## Troubleshooting

- **The launcher says Python wasn't found.** The room opens straight from `index.html` instead, which works just as well.
- **macOS says `start-mac.command` can't be opened.** Right-click (or Control-click) it, choose **Open**, then **Open** again. Or run `bash start.sh` in Terminal, or simply open `index.html`.
- **Windows shows "Windows protected your PC".** Click **More info**, then **Run anyway**. The launcher is a short, readable text file that only starts `server.py`.
- **The page is blank when opened from the file.** A browser policy may be blocking local files. Use the launcher (Option A) instead.
- **`jq` says "syntax error".** Keep the whole filter in single quotes and the run ID in double quotes: `'select(.run_id == "...")'`.
- **`diff` "failed" with status 1.** That's normal: status 1 means the files differ.
- **A command doesn't work in the browser.** Type `help` to see what the practice terminal supports, and check the objective bar for the exact command.
- **I want to start again.** Click **Reset room** in the header.

## Credits and licence

**Designed by Miaad Salehinezamabadi.** Concept, room design, code and sound. © 2026 Miaad Salehinezamabadi. Released under [CC BY-NC-ND 4.0](LICENSE): free to download, play and share unchanged with credit; no commercial use, no modified or rebranded versions.

Glasswater, Channel Nine, Cue, Vaultside Audio and every person, place and record in the room are fictional.

Instructors: contact the designer for the answer key. · [Security policy](SECURITY.md)
