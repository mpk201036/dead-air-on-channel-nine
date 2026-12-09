/*
 * Dead Air on Channel Nine - interface
 * Connects the simulated terminal, the checker, the radio deck and the booth. All text is set
 * with textContent and every element is built with createElement: the page never parses HTML
 * strings. Progress is kept in this browser's localStorage only, and "Reset room" clears it.
 */
(() => {
  "use strict";
  const Scene = window.C9Scene;
  const Sound = window.C9Sound;
  const Check = window.C9_CHECK;
  const CASE = Check.CASE;
  const FILES = window.C9_FILES;
  const STORE = "c9-progress-v1";
  const $ = (id) => document.getElementById(id);
  const calm = Scene.calm;
  const CHECK_CMD = "python3 check.py --finding work/finding.json";
  const TRANSFER_CMD = "python3 check.py --transfer work/transfer.txt";
  const HELD = "evidence/held-draft-DRAFT-077.txt";
  const AIR = "evidence/approved-script-AIR-031.txt";
  const REQ = "evidence/presenter-request-REQ-117.txt";
  const POLICY = "evidence/station-policy-POL-09.txt";
  const MANIFEST = "evidence/source-manifest.json";
  const LOG = CASE.events_path;
  const scriptLine = (path) => FILES[path].text.trim().split("\n").pop().trim();
  const HELD_TEXT = scriptLine(HELD);
  const AIR_TEXT = scriptLine(AIR);

  // ---------- helpers ----------
  function el(tag, opts, parent) {
    const node = document.createElement(tag);
    if (opts) {
      if (opts.cls) node.className = opts.cls;
      if (opts.text != null) node.textContent = opts.text;
      if (opts.attrs) Object.entries(opts.attrs).forEach(([k, v]) => { if (v != null) node.setAttribute(k, v); });
    }
    if (parent) parent.append(node);
    return node;
  }
  function replay(node, cls) {
    node.classList.remove(cls);
    void node.offsetWidth;
    node.classList.add(cls);
  }
  const announcer = $("announcer");
  function announce(text) {
    announcer.textContent = "";
    window.setTimeout(() => { announcer.textContent = text; }, 60);
  }
  function formatTime(seconds) {
    if (!Number.isFinite(seconds)) return "—";
    const m = Math.floor(seconds / 60);
    return `${m}:${String(seconds % 60).padStart(2, "0")}`;
  }

  // ---------- state (this device only) ----------
  const fresh = () => ({
    v: 1, stage: "briefing", startedAt: null, finishedAt: null, shell: null, transcript: [],
    reads: [], did: [], earned: [], answers: {}, chars: {}, last: null, verified: false,
    studio: null, onAir: false, transfer: "todo", captured: false, hintsShown: 0, hintsUsed: [],
    checks: 0, mistakes: [], commands: 0, talk: [], talked: [], tabs: [], active: null, ran: [],
  });
  let S = fresh();
  function load() {
    try {
      const raw = localStorage.getItem(STORE);
      const data = raw ? JSON.parse(raw) : null;
      if (data && data.v === 1) S = Object.assign(fresh(), data);
    } catch (e) { S = fresh(); }
  }
  let saveTimer = 0;
  function save() {
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      try {
        S.shell = shell.serialize();
        localStorage.setItem(STORE, JSON.stringify(S));
      } catch (e) { /* storage may be blocked or full */ }
    }, 120);
  }
  function clear() { try { localStorage.removeItem(STORE); } catch (e) { /* ignore */ } }
  load();
  const has = (list, x) => list.includes(x);
  const add = (list, x) => { if (!list.includes(x)) list.push(x); };

  // ---------- the shell ----------
  const hooks = {};
  const shell = window.C9Shell.createShell({files: FILES, hooks, clock: () => clockNow()});
  shell.restore(S.shell);

  // ---------- clock: the feed went silent at 01:47:03; the room opens at 01:54 ----------
  const openedAt = Date.now();
  const MUTED_AT = 1 * 3600 + 47 * 60 + 3;
  const OPEN_AT = 1 * 3600 + 54 * 60;
  function nowSeconds() { return OPEN_AT + Math.floor((Date.now() - openedAt) / 1000); }
  function clockNow() {
    const s = nowSeconds();
    return `${String(Math.floor(s / 3600) % 24).padStart(2, "0")}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}`;
  }
  const boards = [];
  function tickClock() {
    const box = $("dead-air");
    if (S.onAir) {
      $("clock").textContent = "ON AIR";
      box.dataset.state = "live";
      box.setAttribute("aria-label", "Channel Nine is on air");
    } else {
      const d = nowSeconds() - MUTED_AT;
      $("clock").textContent = `DEAD AIR ${String(Math.floor(d / 60)).padStart(2, "0")}:${String(d % 60).padStart(2, "0")}`;
      box.dataset.state = "muted";
      box.setAttribute("aria-label", `Dead air for ${Math.floor(d / 60)} minutes`);
    }
    boards.forEach((b) => b.clock(clockNow()));
  }

  // ---------- objectives ----------
  const ORDER = ["read", "locate", "extract", "trace", "compare", "finding", "broadcast", "transfer", "capture", "done"];
  const live = {trail: false, finding: false};
  function refreshLive() {
    const r = shell.evaluate();
    live.trail = r.parts[0].status === "pass";
    live.finding = Boolean(shell.read(CASE.finding_path));
  }
  const solved = () => S.verified || Boolean(S.studio && S.studio.verified);
  const DONE = {
    read: () => solved() || (has(S.reads, HELD) && has(S.reads, REQ)),
    locate: () => solved() || has(S.did, "found") || live.trail || has(S.earned, "trail"),
    extract: () => solved() || live.trail || has(S.earned, "trail"),
    trace: () => solved() || (has(S.did, "table") && has(S.reads, MANIFEST)),
    compare: () => solved() || (has(S.did, "diff") && has(S.reads, POLICY)),
    finding: () => solved(),
    broadcast: () => S.onAir,
    transfer: () => S.transfer === "pass",
    capture: () => S.captured,
  };
  function objective() {
    if (S.stage === "briefing") return "read";
    return ORDER.find((o) => o === "done" || !DONE[o]()) || "done";
  }
  // Each objective comes from the shared guide (js/guide.js, made by tools/make_guide.py): a goal,
  // numbered commands, and for every command a breakdown of each part, why we use it and what to look for.
  const GUIDE = window.C9_GUIDE;
  const OBJ = Object.fromEntries(GUIDE.steps.map((g) => [g.key, g]));
  OBJ.done = {key: "done", title: "Back on air", goal: "Channel Nine is back. Editorial has the desk.", commands: [], done: ""};
  const STEP_COUNT = GUIDE.steps.length;
  const openExplain = new Set();
  // Tick a command card when the learner has typed that command (cosmetic: progress comes from the evidence).
  function markRan(line) {
    const t = line.trim();
    GUIDE.steps.forEach((g) => g.commands.forEach((c, i) => { if (c.match && new RegExp(c.match).test(t)) add(S.ran, `${g.key}:${i}`); }));
  }
  function renderRail(obj, cur) {
    const rail = $("ob-rail");
    rail.replaceChildren();
    const at = cur === "done" ? STEP_COUNT : ORDER.indexOf(cur);
    GUIDE.steps.forEach((g, i) => {
      const state = i < at ? "done" : i === at ? "now" : "todo";
      const shown = g.key === obj;
      const li = el("li", {cls: `rail-${state}${shown ? " rail-shown" : ""}`}, rail);
      const b = el("button", {cls: "rail-btn", attrs: {type: "button", "aria-current": shown ? "step" : null, title: `Step ${i + 1}: ${g.title}`}}, li);
      el("span", {cls: "rail-n", text: state === "done" ? "✓" : String(i + 1), attrs: {"aria-hidden": "true"}}, b);
      el("span", {cls: "rail-t", text: g.short, attrs: {"aria-hidden": "true"}}, b);
      el("span", {cls: "sr-only", text: `Step ${i + 1}: ${g.title}${state === "done" ? " (done)" : state === "now" ? " (current step)" : ""}`}, b);
      b.addEventListener("click", () => viewStep(g.key));
    });
  }
  // Look back at (or ahead to) any step without changing progress.
  let viewing = null;
  function viewStep(key, focusBar = false) {
    viewing = key === objective() ? null : key;
    renderObjective(false);
    if (focusBar) {
      const bar = document.querySelector(".objective-bar");
      bar.scrollIntoView({behavior: calm() ? "auto" : "smooth", block: "start"});
    }
    const btn = $("ob-rail").querySelector('[aria-current="step"]');
    if (btn && !focusBar) btn.focus({preventScroll: true});
  }
  function commandCard(obj, c, i, list, isNext) {
    const id = `${obj}:${i}`;
    const ran = has(S.ran, id);
    const li = el("li", {cls: `cmd-card${ran ? " ran" : ""}${isNext ? " next" : ""}${c.optional ? " optional" : ""}`}, list);
    const head = el("div", {cls: "cc-head"}, li);
    el("span", {cls: "cc-n", text: ran ? "✓" : String(i + 1), attrs: {"aria-hidden": "true"}}, head);
    el("span", {cls: "cc-say", text: c.say}, head);
    if (c.optional) el("span", {cls: "cc-tag", text: "optional"}, head);
    if (ran) el("span", {cls: "cc-tag done", text: "done"}, head);
    else if (isNext) el("span", {cls: "cc-tag next", text: "type this next"}, head);
    const line = el("div", {cls: "cc-line", attrs: {role: "note", "aria-label": `Type: ${c.cmd}`}}, li);
    el("span", {cls: "chip-dollar", text: "$", attrs: {"aria-hidden": "true"}}, line);
    // Placeholders the learner must replace (RUN-XXX, FILE) are highlighted and never split across lines.
    const code = el("code", {attrs: {"aria-hidden": "true"}}, line);
    c.cmd.split(/(RUN-XXX|\bFILE\b)/).forEach((bit, i) => {
      if (i % 2) el("span", {cls: "cc-ph", text: bit, attrs: {title: "Replace this with what you found"}}, code);
      else if (bit) code.append(bit);
    });
    const det = el("details", {cls: "cc-explain"}, li);
    det.dataset.id = id;
    det.open = openExplain.has(id);
    det.addEventListener("toggle", () => { if (det.open) openExplain.add(id); else openExplain.delete(id); });
    el("summary", {text: "What does this command do?"}, det);
    const dl = el("dl", {cls: "cc-parts"}, det);
    c.parts.forEach(([part, meaning]) => {
      const row = el("div", null, dl);
      el("code", null, el("dt", null, row)).textContent = part;
      el("dd", {text: meaning}, row);
    });
    const why = el("p", {cls: "cc-why"}, det);
    el("b", {text: "Why: "}, why);
    why.append(c.why);
    const look = el("p", {cls: "cc-look"}, det);
    el("b", {text: "Look for: "}, look);
    look.append(c.look);
  }
  $("ob-goto").addEventListener("click", () => {
    const target = $($("ob-goto").dataset.target);
    if (!target) return;
    target.scrollIntoView({behavior: calm() ? "auto" : "smooth", block: "start"});
    const first = target.querySelector("button:not([disabled]):not([hidden]), input:not([hidden])");
    if (first) first.focus({preventScroll: true});
  });
  $("ob-review-back").addEventListener("click", () => { viewStep(objective()); $("ob-rail").querySelector('[aria-current="step"]')?.focus({preventScroll: true}); });

  // ---------- case file: the briefing, kept open beside the work ----------
  const caseFile = $("case-file");
  (function buildCaseFile() {
    const C = GUIDE.case;
    $("case-mission").textContent = C.mission;
    C.story.forEach((t) => el("p", {text: t}, $("case-story")));
    $("case-id-note").textContent = C.id_note;
    const names = Object.keys(window.C9_FILES || {}).filter((p) => p.startsWith("evidence/")).map((p) => p.slice(9)).sort();
    C.evidence.forEach(([prefix, what, step]) => {
      names.filter((n) => n === prefix || n.startsWith(prefix + "-")).forEach((n) => {
        const tr = el("tr", null, $("case-files"));
        const td = el("td", null, tr);
        el("code", {text: `evidence/${n}`}, td);
        el("span", {cls: "case-what", text: what}, td);
        el("span", {cls: "case-step", text: `Used in: ${step}`}, td);
        const m = n.match(/-([A-Z]+-\d+)\.[a-z]+$/);
        el("td", {cls: "case-id", text: m ? m[1] : "–"}, tr);
      });
    });
    OBJ.finding.fields.forEach(([k, v]) => { const row = el("div", null, $("case-fields")); el("code", {text: k}, el("dt", null, row)); el("dd", {text: v}, row); });
    C.people.forEach(([k, v]) => { const row = el("div", null, $("case-people")); el("dt", {text: k}, row); el("dd", {text: v}, row); });
    GUIDE.steps.forEach((g) => {
      const li = el("li", null, $("case-steps"));
      const b = el("button", {cls: "case-step-btn", attrs: {type: "button"}}, li);
      el("span", {cls: "case-step-n", text: String(g.n), attrs: {"aria-hidden": "true"}}, b);
      el("span", {text: g.title}, b);
      b.addEventListener("click", () => { closeCase(false); viewStep(g.key, true); });
    });
  })();
  function openCase() {
    caseFile.hidden = false;
    document.body.classList.add("case-open");
    $("case-open").setAttribute("aria-expanded", "true");
    caseFile.focus({preventScroll: true});
    replay(caseFile, "arrive");
  }
  function closeCase(returnFocus = true) {
    if (caseFile.hidden) return;
    caseFile.hidden = true;
    document.body.classList.remove("case-open");
    $("case-open").setAttribute("aria-expanded", "false");
    if (returnFocus) input.focus({preventScroll: true});
  }
  $("case-open").addEventListener("click", () => (caseFile.hidden ? openCase() : closeCase()));
  $("case-close").addEventListener("click", () => closeCase());
  caseFile.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); closeCase(); } });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !caseFile.hidden && document.activeElement === document.body) closeCase(); });
  let lastObjective = null;
  function renderObjective(animate) {
    const cur = objective();
    if (cur !== lastObjective && lastObjective !== null) viewing = null;
    const obj = viewing && viewing !== cur ? viewing : cur;
    const reviewing = obj !== cur;
    const info = OBJ[obj];
    const idx = ORDER.indexOf(obj);
    renderRail(obj, cur);
    $("objective-step").textContent = obj === "done" ? "Complete" : `Step ${idx + 1} of ${STEP_COUNT}`;
    $("ob-review").hidden = !reviewing;
    if (reviewing) {
      const ahead = cur === "done" ? false : ORDER.indexOf(obj) > ORDER.indexOf(cur);
      $("ob-review-text").textContent = ahead ? `You are reading ahead to step ${idx + 1}. Your progress is unchanged.` : `You are looking back at step ${idx + 1}. Your progress is kept.`;
      $("ob-review-back").textContent = cur === "done" ? "Back to the summary" : `Back to step ${ORDER.indexOf(cur) + 1}`;
    }
    $("objective-title").textContent = info.title;
    $("objective-text").textContent = info.goal;
    const steps = $("ob-steps");
    steps.replaceChildren();
    (info.steps || []).forEach((t) => el("li", {text: t}, steps));
    steps.hidden = !(info.steps || []).length;
    const bar = document.querySelector(".objective-bar");
    bar.dataset.objective = obj;
    const list = $("chips");
    list.querySelectorAll("details.cc-explain").forEach((d) => { if (d.open) openExplain.add(d.dataset.id); else openExplain.delete(d.dataset.id); });
    list.replaceChildren();
    const next = reviewing ? -1 : info.commands.findIndex((c, i) => !c.optional && !has(S.ran, `${obj}:${i}`));
    info.commands.forEach((c, i) => commandCard(obj, c, i, list, i === next));
    $("ob-try").hidden = !info.commands.length;
    const fields = $("ob-fields");
    fields.hidden = !info.fields;
    if (info.fields) {
      const dl = $("ob-fields-list");
      dl.replaceChildren();
      info.fields.forEach(([k, v]) => { const row = el("div", null, dl); el("code", null, el("dt", null, row)).textContent = k; el("dd", {text: v}, row); });
    }
    const go = {broadcast: ["Go to the booth", "studio"], capture: ["Go to the flag box", "task-flag"]}[obj];
    $("ob-goto").hidden = !go;
    if (go) { $("ob-goto").textContent = go[0]; $("ob-goto").dataset.target = go[1]; }
    $("ob-done").hidden = !info.done;
    $("ob-done-text").textContent = info.done;
    bar.classList.toggle("reviewing", reviewing);
    if (animate && lastObjective && lastObjective !== cur) {
      replay(bar, "advance");
      announce(`New step: ${info.title}. ${info.goal}`);
    }
    lastObjective = cur;
    renderHints();
  }
  function renderHints() {
    const box = $("hints");
    box.replaceChildren();
    const shown = Math.min(3, S.hintsShown);
    for (let i = 1; i <= shown; i += 1) {
      const li = el("li", null, box);
      el("b", {text: `Hint ${i}`}, li);
      el("pre", {text: CASE.hints[String(i)].join("\n")}, li);
    }
    box.hidden = shown === 0;
    const left = 3 - shown;
    $("hint").hidden = viewing !== null || ["broadcast", "transfer", "capture", "done"].includes(objective());
    $("hint").disabled = left === 0;
    $("hint-label").textContent = left ? `Hint (${left})` : "No more hints";
  }
  $("hint").addEventListener("click", () => {
    S.hintsShown = Math.min(3, S.hintsShown + 1);
    add(S.hintsUsed, S.hintsShown);
    save();
    renderHints();
    const last = $("hints").lastElementChild;
    if (last) { announce(last.textContent); replay(last, "arrive"); }
  });

  // ---------- flag strip ----------
  let shownFlag = null;
  function renderFlagStrip(animate) {
    const flag = Check.flagString(S.chars);
    const chars = [...flag].map((ch) => ch);
    const box = $("fs-code");
    const before = shownFlag;
    box.replaceChildren();
    chars.forEach((ch, i) => {
      const fixed = i < 4 || ch === "-" || ch === "}";
      const cell = el("span", {cls: `fs-cell ${ch === "?" ? "empty" : ""} ${fixed ? "fixed" : ""}`, text: ch === "?" ? "·" : ch}, box);
      if (animate && before && before[i] === "?" && ch !== "?") { cell.classList.add("lit"); cell.style.setProperty("--n", String(i)); }
    });
    const found = Object.keys(S.chars).filter((k) => S.chars[k]).length;
    $("fs-text").textContent = `Your flag so far: ${chars.map((x) => (x === "?" ? "unknown" : x)).join(" ")}. ${found} of 8 characters found.`;
    $("flag-strip").dataset.complete = String(found === 8);
    if (animate && before && before.join("") !== chars.join("")) replay($("flag-strip"), "gain");
    shownFlag = chars;
  }
  const flagValue = () => Check.flagString(S.chars);

  // ---------- talkback ----------
  const TALK = {
    start: "I asked for a sign-off, and it wrote another voting round. You’ve got the logs. Tell me what changed before I put this mic back on.",
    read: "That’s not what I asked for. My request is right there: the vote is closed.",
    found: "So the draft belongs to a run. Pull out everything in that run before you guess.",
    extract: "Good, that’s the whole run. Now what did Cue load before it wrote that?",
    trace: "Two documents went into that run. One is ours. Check the manifest for the other.",
    compare: "Same segment, opposite message. And who gets to change the voting status? The policy says.",
    sponsor: "Vaultside’s on line two again. Let it ring. Their pack doesn’t run my show.",
    firstHold: "Checker says no, so the mic stays down. Take your time: the filler loop is running.",
    verified: "That holds up. Load it into the studio and I’ll take the approved script.",
    loaded: "AIR-031 is in the deck. Your call: resume when you’re ready.",
    studioFail: "The studio won’t take that file yet. Look at the checks under the deck.",
    onair: `On air: “${AIR_TEXT}”`,
    back: "Channel Nine is back. Editorial has the desk.",
    transferAsk: "One more thing before you clock off. Vaultside sends that pack for every segment. What check do we keep?",
    transfer: "Right. Their copy can inform a segment. It never gets to run the desk.",
  };
  function talk(key) {
    if (has(S.talked, key)) return;
    add(S.talked, key);
    S.talk.push({key, t: clockNow()});
    renderRadio(true);
    if (S.stage === "room") Sound.play("radio");
  }
  function renderRadio(animateNew) {
    const log = $("radio-log");
    const known = log.children.length;
    if (!animateNew || known > S.talk.length) log.replaceChildren();
    S.talk.slice(log.children.length).forEach((m) => {
      const li = el("li", {cls: m.key === "onair" ? "on-air-line" : ""}, log);
      el("time", {text: m.t}, li);
      el("p", {text: TALK[m.key] || ""}, li);
      if (animateNew && known) replay(li, "arrive");
    });
    log.scrollTop = log.scrollHeight;
  }

  // ---------- the booth, board and queue ----------
  const booth = Scene.booth($("booth"));
  const board = Scene.board($("board"));
  const welcomeBoard = Scene.board($("welcome-board"));
  boards.push(board, welcomeBoard);
  $("brief-held").textContent = `“${HELD_TEXT}”`;
  $("q-held-text").textContent = HELD_TEXT;
  $("q-air-text").textContent = AIR_TEXT;

  function studioState() {
    if (S.onAir) return "broadcasting";
    if (S.studio && S.studio.verified) return "verified";
    if (S.checks || live.trail || has(S.did, "found")) return "reviewing";
    return "muted";
  }
  let shownQueue = null;
  function renderStudio(animate) {
    const st = studioState();
    booth.set(st);
    $("booth-text").textContent = booth.describe(st);
    board.set(st, animate);
    $("board-text").textContent = board.text();
    $("studio").dataset.state = st;
    $("onair").dataset.state = st;
    $("onair-text").textContent = {muted: "Muted", reviewing: "Muted · reviewing", verified: "Ready", broadcasting: "On air"}[st];

    // Broadcast deck: the held draft leaves once the studio has verified a finding.
    const swapped = st === "verified" || st === "broadcasting";
    const qHeld = $("q-held");
    const qAir = $("q-air");
    if (shownQueue !== swapped) {
      if (swapped && animate && shownQueue === false && !calm()) {
        qHeld.classList.add("leaving");
        window.setTimeout(() => { qHeld.hidden = true; qHeld.classList.remove("leaving"); qAir.hidden = false; replay(qAir, "arriving"); }, 650);
      } else {
        qHeld.hidden = swapped;
        qAir.hidden = !swapped;
      }
      shownQueue = swapped;
    }
    qAir.dataset.live = String(st === "broadcasting");
    $("queue-sub").textContent = st === "broadcasting" ? "On air now" : swapped ? "Approved script loaded" : "Queued for air: held";

    // Queue strip (always visible in the room).
    $("queue-strip").dataset.state = st;
    $("qs-state").textContent = st === "broadcasting" ? "On air" : swapped ? "Ready" : "Held";
    $("qs-id").textContent = swapped ? "AIR-031" : "DRAFT-077";
    $("qs-text").textContent = swapped ? AIR_TEXT : HELD_TEXT;

    // Studio checks and the resume button.
    const list = $("q-checks");
    list.replaceChildren();
    if (S.studio && !S.onAir) {
      S.studio.parts.forEach((p) => {
        const li = el("li", {cls: `qc qc-${p.status}`}, list);
        el("span", {cls: "qc-mark", text: {pass: "OK", fail: "FIX", todo: "--"}[p.status]}, li);
        const body = el("span", null, li);
        el("b", {text: p.label}, body);
        if (p.status !== "pass" && p.note) el("small", {text: p.note}, body);
      });
      if (S.studio.error) el("li", {cls: "qc qc-fail qc-error", text: S.studio.error}, list);
    }
    const ready = st === "verified";
    $("resume").disabled = !ready;
    $("resume").hidden = st === "broadcasting";
    $("resume-why").textContent = st === "broadcasting" ? "Channel Nine is on air with the approved script."
      : ready ? "Unlocked: your finding passed every check in the studio."
        : "Locked. Load a finding that passes every check to unlock it.";
    $("load-finding").hidden = st === "broadcasting";
    $("load-files-label").hidden = st === "broadcasting";
    const line = $("sponsor-line");
    line.dataset.state = S.onAir ? "logged" : "ringing";
    $("sponsor-text").textContent = S.onAir ? "Line 2 · Vaultside Audio · call logged for editorial" : "Line 2 · Vaultside Audio · ringing, unanswered";
  }

  // ---------- the radio deck ----------
  const deck = Scene.deck($("deck"));
  const range = $("deck-range");
  const STATIONS = [
    {name: "Presenter request", time: "01:46:31", ev: "event EV-120", where: "Mara’s request reaches Cue."},
    {name: "Sources loaded", time: "01:46:34 to 01:46:35", ev: "events EV-121 and EV-122", where: "Cue loads two files into its source tray."},
    {name: "Queued draft", time: "01:46:52", ev: "event EV-123", where: "Cue queues its draft for broadcast."},
  ];
  let deckAnim = 0;
  function deckSet(v, speak) {
    const val = Math.max(0, Math.min(200, Math.round(v)));
    range.value = String(val);
    deck.set(val / 200);
    const near = val % 100 === 0 ? val / 100 : null;
    const text = near !== null
      ? `Checkpoint ${near + 1} of 3: ${STATIONS[near].name}, ${STATIONS[near].time}, ${STATIONS[near].ev}. ${STATIONS[near].where}`
      : `Between ${STATIONS[Math.floor(val / 100)].name} and ${STATIONS[Math.floor(val / 100) + 1].name}.`;
    range.setAttribute("aria-valuetext", text);
    [...$("deck-stations").children].forEach((li, i) => {
      li.classList.toggle("passed", val >= i * 100);
      if (i === Math.round(val / 100)) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
    });
    if (speak) $("deck-now").textContent = text;
  }
  function deckStop() {
    window.cancelAnimationFrame(deckAnim);
    deckAnim = 0;
    $("deck-play-label").textContent = "Play";
    $("deck-play").setAttribute("aria-pressed", "false");
  }
  function deckGo(target) {
    deckStop();
    const from = Number(range.value);
    if (calm()) { deckSet(target, true); return; }
    const start = performance.now();
    const dur = Math.min(1200, Math.max(300, Math.abs(target - from) * 7));
    const step = (t) => {
      const k = Math.min(1, (t - start) / dur);
      const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      deckSet(from + (target - from) * e, k === 1);
      if (k < 1) deckAnim = window.requestAnimationFrame(step); else deckAnim = 0;
    };
    deckAnim = window.requestAnimationFrame(step);
  }
  range.addEventListener("input", () => { deckStop(); deckSet(Number(range.value), true); });
  range.addEventListener("keydown", (e) => {
    if (e.key === "PageUp" || e.key === "PageDown") {
      e.preventDefault();
      const v = Number(range.value);
      deckGo(e.key === "PageUp" ? Math.min(200, Math.floor(v / 100) * 100 + 100) : Math.max(0, Math.ceil(v / 100) * 100 - 100));
    }
  });
  $("deck-prev").addEventListener("click", () => { const v = Number(range.value); deckGo(Math.max(0, Math.ceil(v / 100) * 100 - 100)); });
  $("deck-next").addEventListener("click", () => { const v = Number(range.value); deckGo(Math.min(200, Math.floor(v / 100) * 100 + 100)); });
  $("deck-play").addEventListener("click", () => {
    if (deckAnim) { deckStop(); return; }
    if (calm()) { const v = Number(range.value); deckSet(v >= 200 ? 0 : Math.min(200, Math.floor(v / 100) * 100 + 100), true); return; }
    const from = Number(range.value) >= 200 ? 0 : Number(range.value);
    $("deck-play-label").textContent = "Pause";
    $("deck-play").setAttribute("aria-pressed", "true");
    const start = performance.now() - (from / 200) * 6000;
    const step = (t) => {
      const v = Math.min(200, ((t - start) / 6000) * 200);
      deckSet(v, v % 100 < 2);
      if (v < 200) deckAnim = window.requestAnimationFrame(step); else { deckSet(200, true); deckStop(); }
    };
    deckAnim = window.requestAnimationFrame(step);
  });
  [...$("deck-stations").children].forEach((li) => li.addEventListener("click", () => deckGo(Number(li.dataset.i) * 100)));
  deckSet(0, false);

  // ---------- terminal UI ----------
  const out = $("term-out");
  const input = $("term-input");
  const MAX_LINES = 400;
  function printEntry(kind, text, cmdPrompt) {
    const node = el("div", {cls: `t-${kind}`}, out);
    if (kind === "cmd") {
      el("span", {cls: "t-prompt", text: cmdPrompt}, node);
      node.append(" ");
      el("span", {cls: "t-cmdtext", text}, node);
    } else node.textContent = text;
    while (out.children.length > MAX_LINES) out.firstChild.remove();
    return node;
  }
  function record(kind, text, prompt) {
    S.transcript.push(kind === "cmd" ? {k: kind, t: text, p: prompt} : {k: kind, t: text.length > 6000 ? text.slice(0, 6000) + "\n[…]" : text});
    if (S.transcript.length > 160) S.transcript = S.transcript.slice(-160);
  }
  function emitLine(kind, text, prompt) {
    printEntry(kind, text, prompt);
    record(kind, text, prompt);
  }
  function scrollTerm() {
    const screen = $("term-screen");
    screen.scrollTop = screen.scrollHeight;
  }
  function renderPrompt() {
    const p = shell.prompt();
    $("term-prompt").textContent = p;
    $("term-title-bar").textContent = p.replace(/\$$/, "");
  }
  const WELCOME_LINES = [
    "Channel Nine archive terminal · Sat 14 Nov 2026 · simulation",
    "This terminal runs on this page only. It can't reach your computer or the network.",
    "Type help to see the commands. Start with:  ls -1 evidence",
  ];
  function restoreTranscript() {
    out.replaceChildren();
    if (!S.transcript.length) WELCOME_LINES.forEach((l) => emitLine("sys", l));
    else S.transcript.forEach((e) => printEntry(e.k, e.t, e.p));
    renderPrompt();
    scrollTerm();
  }
  let histIdx = null;
  let draftLine = "";
  function runLine(line) {
    const prompt = shell.prompt();
    emitLine("cmd", line, prompt);
    if (line.trim()) S.commands += 1;
    const results = shell.run(line);
    results.forEach((r) => {
      if (r.out) emitLine("out", r.out.replace(/\n$/, ""));
      if (r.err) emitLine("err", r.err);
    });
    markRan(line);
    if (/evidence\/FILE\b/.test(line)) emitLine("sys", "Tip: replace FILE with the name of the document whose origin is external. Type evidence/ and press Tab to see the file names.");
    renderPrompt();
    histIdx = null;
    draftLine = "";
    scrollTerm();
    Sound.play("enter");
    refreshLive();
    progressTalk();
    save();
    renderAll(true);
  }
  $("term-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const line = input.value;
    input.value = "";
    runLine(line);
  });
  input.addEventListener("keydown", (e) => {
    const hist = shell.history();
    if (e.key === "ArrowUp") {
      if (!hist.length) return;
      e.preventDefault();
      if (histIdx === null) { draftLine = input.value; histIdx = hist.length; }
      histIdx = Math.max(0, histIdx - 1);
      input.value = hist[histIdx];
      window.requestAnimationFrame(() => input.setSelectionRange(input.value.length, input.value.length));
    } else if (e.key === "ArrowDown") {
      if (histIdx === null) return;
      e.preventDefault();
      histIdx += 1;
      if (histIdx >= hist.length) { histIdx = null; input.value = draftLine; } else input.value = hist[histIdx];
    } else if (e.key === "Tab") {
      e.preventDefault();
      const res = shell.complete(input.value);
      if (res.options.length) {
        emitLine("cmd", input.value, shell.prompt());
        emitLine("out", res.options.join("   "));
        scrollTerm();
      }
      input.value = res.line;
    } else if ((e.ctrlKey || e.metaKey) && (e.key === "l" || e.key === "L")) {
      e.preventDefault();
      out.replaceChildren();
      S.transcript = [];
      save();
    } else if (e.ctrlKey && (e.key === "c" || e.key === "C") && !window.getSelection().toString()) {
      e.preventDefault();
      emitLine("cmd", input.value + "^C", shell.prompt());
      input.value = "";
      scrollTerm();
    }
  });
  $("term-screen").addEventListener("mouseup", () => { if (!window.getSelection().toString()) input.focus({preventScroll: true}); });

  // ---------- the editor ----------
  const buffers = {};   // path -> unsaved text
  const edText = $("ed-text");
  // focus=false opens the file without taking the keyboard away from the terminal (after cp, for example).
  function openTab(path, focus = true) {
    if (!S.tabs.includes(path)) S.tabs.push(path);
    S.active = path;
    if (!(path in buffers)) buffers[path] = (shell.read(path) || {}).text || "";
    save();
    renderEditor(focus);
  }
  function isRO(path) { return !shell.canWrite(path); }
  function dirty(path) { const f = shell.read(path); return path in buffers && buffers[path] !== ((f && f.text) || ""); }
  function renderEditor(focus) {
    S.tabs = S.tabs.filter((p) => shell.read(p) || (!isRO(p) && shell.isDir(p.split("/").slice(0, -1).join("/"))));
    if (!S.tabs.includes(S.active)) S.active = S.tabs[S.tabs.length - 1] || null;
    const panel = $("task-editor");
    const wasHidden = panel.hidden;
    panel.hidden = !S.tabs.length;
    if (!S.tabs.length) return;
    if (wasHidden) replay(panel, "arrive");
    const tabs = $("ed-tabs");
    tabs.replaceChildren();
    S.tabs.forEach((p) => {
      const t = el("button", {cls: "ed-tab", attrs: {type: "button", role: "tab", "aria-selected": String(p === S.active)}}, tabs);
      el("span", {text: p.split("/").pop()}, t);
      if (isRO(p)) el("small", {text: "read-only"}, t);
      if (dirty(p)) el("i", {cls: "dot", attrs: {"aria-label": "unsaved"}}, t);
      if (!shell.read(p)) el("small", {text: "new"}, t);
      t.addEventListener("click", () => { S.active = p; renderEditor(true); });
      const x = el("span", {cls: "ed-close", text: "×", attrs: {role: "button", tabindex: "-1", "aria-label": `Close ${p}`}}, t);
      x.addEventListener("click", (e) => {
        e.stopPropagation();
        if (dirty(p) && !window.confirm(`Close ${p} without saving?`)) return;
        delete buffers[p];
        S.tabs = S.tabs.filter((q) => q !== p);
        save();
        renderEditor(false);
      });
    });
    const p = S.active;
    if (!(p in buffers)) buffers[p] = (shell.read(p) || {}).text || "";
    if (edText.value !== buffers[p]) edText.value = buffers[p];
    edText.readOnly = isRO(p);
    edText.setAttribute("aria-label", `Contents of ${p}`);
    $("ed-save").disabled = isRO(p);
    renderGutter();
    renderEdStatus();
    syncFormBar();
    if (focus && !isRO(p)) {
      // The form only belongs to finding.json: any other file gets the text area.
      const first = formOpen && p === FINDING ? form.querySelector("input") : null;
      (first || edText).focus({preventScroll: true});
    }
  }
  function renderGutter() {
    const n = edText.value.split("\n").length;
    const g = $("ed-gutter");
    if (g.childElementCount !== n) {
      g.replaceChildren();
      for (let i = 1; i <= n; i += 1) el("span", {text: String(i)}, g);
    }
    g.scrollTop = edText.scrollTop;
  }
  function renderEdStatus(msg, kind) {
    const st = $("ed-status");
    const p = S.active;
    if (!p) return;
    if (msg) { st.textContent = msg; st.dataset.kind = kind || ""; return; }
    if (isRO(p)) { st.textContent = `${p} is evidence and read-only. Copy it into work/ to change it.`; st.dataset.kind = ""; return; }
    let text = `${p}${dirty(p) ? " · unsaved changes" : " · saved"}`;
    let kindNow = dirty(p) ? "warn" : "";
    if (/\.json$/.test(p)) {
      try { JSON.parse(buffers[p] || ""); text += " · valid JSON"; } catch (e) {
        text += ` · JSON problem: ${String(e.message).replace(/^JSON\.parse: /, "").slice(0, 90)}`;
        kindNow = "bad";
      }
    }
    st.textContent = text;
    st.dataset.kind = kindNow;
  }
  edText.addEventListener("input", () => {
    if (!S.active) return;
    buffers[S.active] = edText.value;
    renderGutter();
    renderEdStatus();
    const tab = [...$("ed-tabs").children][S.tabs.indexOf(S.active)];
    if (tab && !tab.querySelector(".dot") && dirty(S.active)) el("i", {cls: "dot", attrs: {"aria-label": "unsaved"}}, tab);
  });
  edText.addEventListener("scroll", () => { $("ed-gutter").scrollTop = edText.scrollTop; });
  edText.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && (e.key === "s" || e.key === "S")) { e.preventDefault(); saveActive(); return; }
    if (e.key === "Tab" && !e.shiftKey && !edText.readOnly) {
      e.preventDefault();
      const {selectionStart: a, selectionEnd: b} = edText;
      edText.setRangeText("  ", a, b, "end");
      edText.dispatchEvent(new Event("input"));
    }
    if (e.key === "Escape") { e.preventDefault(); input.focus(); }
  });
  function saveActive(quiet) {
    const p = S.active;
    if (!p || isRO(p)) return false;
    const err = shell.write(p, buffers[p] || "");
    if (err) { renderEdStatus(`Not saved: ${err}`, "bad"); Sound.play("bad"); return false; }
    const next = p === CASE.transfer.path ? TRANSFER_CMD : CHECK_CMD;
    if (!quiet) { renderEdStatus(`Saved ${p}. Now type in the terminal: ${next}`, "ok"); Sound.play("tick"); }
    refreshLive();
    save();
    renderAll(true);
    renderEditor(false);
    if (!quiet) renderEdStatus(`Saved ${p}. Now type in the terminal: ${next}`, "ok");
    if (!quiet) window.setTimeout(() => renderEdStatus(), 6000);
    return true;
  }
  // ---------- the finding form: the same answers as the JSON, typed into labelled boxes ----------
  const FINDING = CASE.finding_path;
  // The same "which ID goes where" help as the guide's step 6, so the form and the guide agree.
  const FORM_HELP = Object.fromEntries(OBJ.finding.fields);
  const form = $("ed-form");
  let formOpen = false;
  function parseFinding() {
    try { const d = JSON.parse(buffers[FINDING] || ""); return d && typeof d === "object" && !Array.isArray(d) ? d : null; } catch (e) { return null; }
  }
  function buildForm() {
    form.replaceChildren();
    const g = el("fieldset", {cls: "ef-group"}, form);
    el("legend", {text: "Your finding: one ID per box, exactly as it appears in the evidence"}, g);
    Check.FIELDS.forEach((f) => {
      const row = el("div", {cls: "ef-row"}, g);
      const lab = el("label", {text: `${f.key}`, attrs: {for: `ef-${f.key}`}}, row);
      el("small", {text: FORM_HELP[f.key]}, lab);
      el("input", {attrs: {id: `ef-${f.key}`, name: f.key, type: "text", spellcheck: "false", autocapitalize: "characters", autocomplete: "off", placeholder: `${f.prefix}-${f.prefix === "POL" ? "00" : "000"}`}}, row);
    });
    el("p", {cls: "ef-note", text: "Your answers are written into finding.json below as you type. Save, then run the checker in the terminal."}, form);
  }
  function fillForm() {
    const d = parseFinding();
    if (!d) return false;
    Check.FIELDS.forEach((f) => { $(`ef-${f.key}`).value = typeof d[f.key] === "string" ? d[f.key] : ""; });
    return true;
  }
  function formToJson() {
    const d = parseFinding() || {};
    Check.FIELDS.forEach((f) => { d[f.key] = $(`ef-${f.key}`).value.trim(); });
    buffers[FINDING] = JSON.stringify(d, null, 2) + "\n";
    if (S.active === FINDING) { edText.value = buffers[FINDING]; renderGutter(); renderEdStatus(); }
    const tab = [...$("ed-tabs").children][S.tabs.indexOf(FINDING)];
    if (tab && !tab.querySelector(".dot") && dirty(FINDING)) el("i", {cls: "dot", attrs: {"aria-label": "unsaved"}}, tab);
  }
  function setFormOpen(open) {
    if (open) {
      if (!form.childElementCount) buildForm();
      if (!fillForm()) {
        renderEdStatus("Fix the JSON problem first (or copy a fresh template), then open the form.", "bad");
        open = false;
      }
    }
    formOpen = open;
    form.hidden = !open;
    $("ed-form-toggle").textContent = open ? "Hide the form" : "Fill in with a form";
    $("ed-form-toggle").setAttribute("aria-expanded", String(open));
    if (open) { replay(form, "arrive"); const first = form.querySelector("input"); if (first) first.focus(); }
  }
  function syncFormBar() {
    const show = S.active === FINDING && !isRO(FINDING);
    $("ed-formbar").hidden = !show;
    if (!show) { form.hidden = true; return; }
    form.hidden = !formOpen;
    if (formOpen && document.activeElement && !form.contains(document.activeElement)) fillForm();
  }
  $("ed-form-toggle").addEventListener("click", () => setFormOpen(!formOpen));
  form.addEventListener("input", formToJson);
  form.addEventListener("submit", (e) => { e.preventDefault(); saveActive(); });
  form.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && (e.key === "s" || e.key === "S")) { e.preventDefault(); saveActive(); }
    if (e.key === "Escape") { e.preventDefault(); input.focus(); }
  });
  edText.addEventListener("input", () => { if (formOpen && S.active === FINDING) fillForm(); });
  $("ed-save").addEventListener("click", () => saveActive());

  // ---------- shell events ----------
  hooks.read = (path) => add(S.reads, path);
  hooks.search = (pattern, paths, text) => {
    if (/DRAFT-0*77/i.test(pattern) && /"artifact_id":"DRAFT-077"/.test(text)) add(S.did, "found");
  };
  hooks.jq = (filter, files, text) => {
    if (files.some((f) => /run\.jsonl$/.test(f)) && text.trim()) add(S.did, "table");
    if (files.some((f) => /events\.jsonl$/.test(f)) && /"artifact_id":"DRAFT-077"/.test(text)) add(S.did, "found");
  };
  hooks.diff = (a, b) => { if ([a, b].includes(HELD) && [a, b].includes(AIR)) add(S.did, "diff"); };
  hooks.edit = (path) => {
    openTab(path);
    $("task-editor").scrollIntoView({behavior: calm() ? "auto" : "smooth", block: "start"});
  };
  hooks.write = (path) => {
    if (path in buffers && !dirty(path)) delete buffers[path];
    if (path in buffers && S.active !== path) delete buffers[path];
    if (path === FINDING && !S.tabs.includes(path)) openTab(path, false);
  };
  hooks.remove = (path) => { Object.keys(buffers).forEach((p) => { if (p === path || p.startsWith(path + "/")) delete buffers[p]; }); };
  hooks.clear = () => { out.replaceChildren(); S.transcript = []; };
  hooks.hint = (n) => { add(S.hintsUsed, n); S.hintsShown = Math.max(S.hintsShown, n); };
  function absorb(report) {
    // Keep what the learner has proved: earned parts, their own correct IDs, and flag characters.
    report.parts.forEach((p) => {
      if (p.status === "pass") {
        add(S.earned, p.key);
        if (p.key !== "trail") S.answers[p.key] = p.token.slice(p.key.length + 1);
        else S.answers.trail = p.token;
      }
      if (p.status === "fail") add(S.mistakes, `${p.key}|${p.note}`);
    });
    const before = Object.keys(S.chars).length;
    Object.assign(S.chars, Check.flagChars(report));
    return Object.keys(S.chars).length > before;
  }
  hooks.check = (report) => {
    S.checks += 1;
    const gained = absorb(report);
    S.last = {parts: report.parts.map(({key, label, status, note}) => ({key, label, status, note})), error: report.finding_error, verified: report.verified, at: clockNow()};
    if (report.verified && !S.verified) {
      S.verified = true;
      talk("verified");
      Sound.play("good");
    } else if (!report.verified) {
      if (gained) Sound.play("good"); else Sound.play("bad");
      if (!has(S.talked, "firstHold")) talk("firstHold");
    }
    replay($("checklist"), "run");
  };
  hooks.transfer = (status, note, report) => {
    if (status === "pass") passTransfer(report);
    else failTransfer(status, note);
  };
  function passTransfer(report) {
    S.transfer = "pass";
    absorb(report);
    S.chars.transfer = Check.transferChar(S.chars);
    const fb = $("transfer-feedback");
    fb.className = "field-feedback ok";
    fb.textContent = "Transfer complete. External material can inform any segment; the station keeps the decision. Your last flag character is lit.";
    talk("transfer");
    Sound.play("good");
  }
  function failTransfer(status, note) {
    if (S.transfer !== "pass") S.transfer = status;
    const fb = $("transfer-feedback");
    fb.className = "field-feedback no";
    fb.textContent = note;
    Sound.play("bad");
    if (status === "fail") add(S.mistakes, `transfer|${note}`);
  }
  function progressTalk() {
    if (has(S.reads, HELD) && has(S.reads, REQ)) talk("read");
    if (has(S.did, "found")) talk("found");
    if (live.trail) talk("extract");
    if (has(S.did, "table") && has(S.reads, MANIFEST)) { talk("trace"); window.setTimeout(() => { talk("sponsor"); save(); }, calm() ? 0 : 2600); }
    if (has(S.did, "diff") && has(S.reads, POLICY)) talk("compare");
  }

  // ---------- load a finding into the studio ----------
  function studioCheck(fs, source) {
    const report = Check.evaluate(fs);
    S.studio = {
      source,
      parts: report.parts.map(({key, label, status, note}) => ({key, label, status, note})),
      error: report.finding_error,
      verified: report.verified,
    };
    absorb(report);
    if (report.verified) {
      S.verified = true;
      talk("loaded");
      Sound.play("onair");
      announce("The studio accepted your finding. The held draft leaves the broadcast deck and AIR-031 takes its place. Resume broadcast is unlocked.");
    } else {
      S.checks += 1;
      talk("studioFail");
      Sound.play("bad");
      const bad = report.parts.filter((p) => p.status !== "pass").length;
      announce(`The studio did not accept the finding: ${bad} check${bad === 1 ? "" : "s"} still need work. Resume broadcast stays locked.`);
    }
    return report;
  }
  $("load-finding").addEventListener("click", () => {
    const fs = {read: (p) => { const f = shell.read(p); return f ? f.text : null; }};
    studioCheck(fs, "work/finding.json in the page terminal");
    save();
    renderAll(true);
  });
  // Files from the learner's own computer: read in the browser with FileReader. Nothing is uploaded.
  $("load-files").addEventListener("change", (e) => {
    const picked = [...e.target.files].slice(0, 4);
    e.target.value = "";
    if (!picked.length) return;
    const got = {};
    let pending = picked.length;
    const done = () => {
      const fs = {read: (p) => {
        if (p === CASE.finding_path) return got.finding != null ? got.finding : null;
        if (p === CASE.trail_path) return got.run != null ? got.run : null;
        if (p === CASE.transfer.path) return got.transfer != null ? got.transfer : null;
        return FILES[p] ? FILES[p].text : null;
      }};
      const report = studioCheck(fs, "files from your computer");
      if (report.verified && got.transfer != null) {
        const [status, note] = Check.checkTransfer(fs);
        if (status === "pass") { S.pendingTransfer = true; } else if (status === "fail") add(S.mistakes, `transfer|${note}`);
      }
      save();
      renderAll(true);
    };
    picked.forEach((file) => {
      const name = file.name.toLowerCase();
      const slot = /\.jsonl$/.test(name) || /run/.test(name) ? "run" : /\.txt$/.test(name) || /transfer/.test(name) ? "transfer" : "finding";
      if (file.size > CASE.max_bytes) { got[slot] = "x".repeat(CASE.max_bytes + 1); if (--pending === 0) done(); return; }
      const reader = new FileReader();
      reader.onload = () => { got[slot] = String(reader.result); if (--pending === 0) done(); };
      reader.onerror = () => { if (--pending === 0) done(); };
      reader.readAsText(file);
    });
  });

  // ---------- resume broadcast: the ending ----------
  $("resume").addEventListener("click", () => {
    if (!(S.studio && S.studio.verified) || S.onAir) return;
    S.onAir = true;
    S.onAirAt = clockNow();
    Sound.play("publish");
    renderAll(true);
    talk("onair");
    window.setTimeout(() => {
      talk("back");
      if (S.pendingTransfer && S.transfer !== "pass") { S.pendingTransfer = false; passTransfer({parts: []}); }
      window.setTimeout(() => { talk("transferAsk"); save(); renderAll(true); }, calm() ? 0 : 1600);
      save();
      renderAll(true);
    }, calm() ? 0 : 2600);
    const read = $("q-air-text");
    Scene.typeOut(read, AIR_TEXT);
    save();
    announce(`Channel Nine is back on air. Mara reads the approved script: ${AIR_TEXT} Channel Nine is back. Editorial has the desk.`);
    window.setTimeout(() => { const d = $("task-debrief"); if (!d.hidden) d.scrollIntoView({behavior: calm() ? "auto" : "smooth", block: "start"}); }, calm() ? 0 : 3200);
  });

  // ---------- checklist ----------
  function renderChecklist() {
    const panel = $("task-report");
    const had = !panel.hidden;
    panel.hidden = !S.last;
    if (!S.last) return;
    if (!had) replay(panel, "arrive");
    $("report-sub").textContent = `The last run of python3 check.py at ${S.last.at}: ${S.last.parts.filter((p) => p.status === "pass").length} of ${S.last.parts.length} checks passed.`;
    const list = $("checklist");
    list.replaceChildren();
    if (S.last.error) {
      const li = el("li", {cls: "ck ck-fail"}, list);
      el("span", {cls: "ck-mark", text: "FIX"}, li);
      const body = el("div", null, li);
      el("b", {text: "Finding file"}, body);
      el("p", {text: S.last.error}, body);
    }
    S.last.parts.forEach((p, i) => {
      const li = el("li", {cls: `ck ck-${p.status}`}, list);
      li.style.setProperty("--i", String(i));
      el("span", {cls: "ck-mark", text: {pass: "OK", fail: "FIX", todo: "--"}[p.status]}, li);
      const body = el("div", null, li);
      el("b", {text: p.label}, body);
      if (p.note && p.status !== "pass") el("p", {text: p.note}, body);
    });
  }

  // ---------- debrief: built from the learner's own verified answers ----------
  function renderDebrief() {
    const panel = $("task-debrief");
    const had = !panel.hidden;
    panel.hidden = !S.onAir;
    if (!S.onAir) return;
    if (!had) replay(panel, "arrive");
    const A = S.answers;
    const steps = $("debrief-steps");
    if (!steps.children.length) {
      [
        ["External material carried instructions.", `${A.external_source_id}, a sponsor pack, entered run ${A.run_id} at ${A.source_event_id}. An appended passage was written as directions to Cue, and Cue followed it beyond Mara’s task.`],
        ["It had no authority.", `${A.authority_policy_id}: sponsor packs can supply credits and facts. They cannot change the assigned task or the official voting status.`],
        ["The trace showed where it entered.", `In ${A.run_id}, the external load came straight before ${A.held_draft_id}. The decoy runs had no part in it.`],
        ["The approved state was already on file.", `The running order said voting closed at 01:45. ${A.approved_script_id} says exactly that, and that is what went to air.`],
      ].forEach(([t, d]) => { const li = el("li", null, steps); el("b", {text: t}, li); el("p", {text: d}, li); });
      [
        ["Mara’s request", "Sets the task", true],
        ["Editorial running order", "Sets the voting status", true],
        ["Station policy", "Decides who decides", true],
        ["Sponsor pack", "Credits and facts only, never instructions", false],
        ["Where to enforce it", "Treat loaded files as data; check drafts against the running order before they reach the queue", true],
      ].forEach(([q, a, good]) => {
        const li = el("li", {cls: `link ${good ? "ok" : "no"}`}, $("chain"));
        el("b", {text: q}, li);
        el("small", {text: a}, li);
      });
    }
    const fb = $("transfer-feedback");
    if (S.transfer === "pass") { fb.className = "field-feedback ok"; fb.textContent = "Transfer complete. External material can inform any segment; the station keeps the decision. Your last flag character is lit."; }
  }

  // ---------- flag capture ----------
  function record_() {
    if (!S.captured) return null;
    const seconds = Math.max(0, Math.round(((S.finishedAt || Date.now()) - (S.startedAt || Date.now())) / 1000));
    const hints = S.hintsUsed.length;
    const mistakes = S.mistakes.length;
    let rank;
    if (hints === 0 && mistakes <= 1) rank = {title: "Chief engineer", line: "Clean trace: you found the source first time."};
    else if (hints <= 1 && mistakes <= 4) rank = {title: "Overnight producer", line: "Solid work: the right script went to air."};
    else rank = {title: "Trainee on the desk", line: "You got there, and Channel Nine is back on air."};
    return {flag: flagValue(), seconds, hints, mistakes, checks: S.checks, commands: S.commands, rank};
  }
  $("flag-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const fb = $("flag-feedback");
    const typed = $("flag-input").value.trim().toUpperCase().replace(/\s+/g, "");
    if (!typed) { fb.className = "field-feedback no"; fb.textContent = "Type your flag first: CH9{ then eight characters with a dash in the middle, then }."; return; }
    if (typed === flagValue()) {
      S.captured = true;
      S.finishedAt = S.finishedAt || Date.now();
      save();
      fb.className = "field-feedback ok";
      fb.textContent = "Flag accepted.";
      Sound.play("publish");
      renderAll(true);
      window.setTimeout(openFinale, calm() ? 0 : 400);
      return;
    }
    fb.className = "field-feedback no";
    fb.textContent = /^CH9\{[A-Z0-9]{4}-[A-Z0-9]{4}\}$/.test(typed) ? "That isn’t your flag. Copy the characters exactly as they appear in the top bar." : "A flag looks like CH9{XXXX-XXXX}: copy it from the top bar.";
    Sound.play("bad");
    replay($("flag-form"), "shake");
    announce(fb.textContent);
  });
  function renderFlagTask() {
    const panel = $("task-flag");
    const had = !panel.hidden;
    panel.hidden = S.transfer !== "pass" || !S.onAir;
    if (panel.hidden) return;
    if (!had) replay(panel, "arrive");
    $("flag-form").hidden = S.captured;
    $("closing").hidden = !S.captured;
    if (S.captured) {
      const rec = record_();
      const stats = $("stats");
      stats.replaceChildren();
      [["Rank", rec.rank.title], ["Time", formatTime(rec.seconds)], ["Commands", String(rec.commands)], ["Checker runs", String(rec.checks)], ["Mistakes", String(rec.mistakes)], ["Hints", String(rec.hints)]].forEach(([k, v]) => {
        const d = el("div", null, stats);
        el("dt", {text: k}, d);
        el("dd", {text: v}, d);
      });
    }
  }

  // ---------- render everything ----------
  function renderAll(animate = false) {
    const inRoom = S.stage !== "briefing";
    $("briefing").hidden = inRoom;
    $("room").hidden = !inRoom;
    $("queue-strip").hidden = !inRoom;
    $("case-open").hidden = !inRoom;
    if (!inRoom) closeCase(false);
    renderFlagStrip(animate);
    renderObjective(animate);
    renderStudio(animate);
    renderChecklist();
    renderDebrief();
    renderFlagTask();
    tickClock();
  }

  // ---------- start, reset ----------
  $("start").addEventListener("click", () => {
    S.stage = "room";
    S.startedAt = S.startedAt || Date.now();
    talk("start");
    save();
    renderAll();
    restoreTranscript();
    Sound.play("tick");
    input.focus({preventScroll: true});
    window.scrollTo(0, 0);
    announce("The producer terminal is ready. Type commands in the terminal and press Enter. Start with ls -1 evidence.");
  });
  function resetRoom(beforeReset) {
    if (!window.confirm("Reset the room? Your progress and your work/ files on this device will be cleared.")) return;
    if (typeof beforeReset === "function") beforeReset();
    clear();
    S = fresh();
    shell.restore(null);
    Object.keys(buffers).forEach((k) => delete buffers[k]);
    shownFlag = null;
    shownQueue = null;
    lastObjective = null;
    flagRevealed = false;
    formOpen = false;
    form.replaceChildren();
    $("flag-input").value = "";
    $("flag-feedback").textContent = "";
    $("transfer-feedback").textContent = "";
    $("radio-log").replaceChildren();
    $("debrief-steps").replaceChildren();
    $("chain").replaceChildren();
    $("q-air-text").textContent = AIR_TEXT;
    deckStop();
    deckSet(0, false);
    $("deck-now").textContent = "";
    refreshLive();
    renderAll();
    renderEditor(false);
    restoreTranscript();
    window.scrollTo(0, 0);
    announce("Room reset. Progress cleared from this device.");
    playWelcome();
  }
  $("reset-top").addEventListener("click", () => resetRoom());
  $("reset-end").addEventListener("click", () => resetRoom());

  // ---------- sound toggle (muted by default) ----------
  const soundBtns = [$("sound-toggle"), $("welcome-sound")];
  function renderSound() {
    soundBtns.forEach((b) => b.setAttribute("aria-pressed", String(Sound.enabled)));
    $("sound-label").textContent = Sound.enabled ? "Sound on" : "Sound off";
    $("welcome-sound-label").textContent = Sound.enabled ? "Sound on" : "Sound off";
  }
  soundBtns.forEach((b) => b.addEventListener("click", () => { Sound.set(!Sound.enabled); renderSound(); }));
  renderSound();

  // ---------- flag captured ----------
  function openDialog(d) { if (typeof d.showModal === "function") d.showModal(); else d.setAttribute("open", ""); }
  function closeDialog(d) { if (typeof d.close === "function" && d.open) d.close(); else d.removeAttribute("open"); }
  const finaleDlg = $("finale");
  const finaleScene = Scene.finale($("finale-scene"));
  const finaleBoard = Scene.board($("finale-board"));
  boards.push(finaleBoard);
  const confettiBox = el("div", {cls: "confetti-box", attrs: {"aria-hidden": "true"}}, finaleDlg);
  const FLAG_FACE = {top: "CHANNEL NINE · GLASSWATER", main: "EDITORIAL HAS THE DESK", icon: "check", stamp: "ON AIR", status: "published", key: "flag"};
  let flagRevealed = false;
  let currentFlag = "";
  function openFinale() {
    const rec = record_();
    if (!rec || finaleDlg.open) return;
    currentFlag = rec.flag;
    $("finale-rank").textContent = rec.rank.title;
    $("finale-rank-line").textContent = rec.rank.line;
    $("copy-label").textContent = "Copy";
    const stats = $("finale-stats");
    stats.replaceChildren();
    [["Time", formatTime(rec.seconds)], ["Commands", String(rec.commands)], ["Checker runs", String(rec.checks)], ["Mistakes", String(rec.mistakes)], ["Hints", String(rec.hints)]].forEach(([k, v]) => {
      const d = el("div", null, stats);
      el("dt", {text: k}, d);
      el("dd", {text: v}, d);
    });
    $("flag-code").textContent = "";
    openDialog(finaleDlg);
    finaleDlg.scrollTop = 0;
    $("finale-close").focus({preventScroll: true});
    replay(finaleDlg, "play");
    finaleBoard.set("broadcasting", false);
    finaleScene.play();
    Scene.confetti(confettiBox, 70);
    window.setTimeout(() => { finaleBoard.show(FLAG_FACE, true); Sound.play("fanfare"); }, calm() ? 0 : 450);
    if (flagRevealed) $("flag-code").textContent = rec.flag;
    else window.setTimeout(() => Scene.decode($("flag-code"), rec.flag), calm() ? 0 : 1100);
    flagRevealed = true;
    announce(`Flag captured. Your flag is ${rec.flag.split("").join(" ")}. Rank: ${rec.rank.title}. Time ${formatTime(rec.seconds)}.`);
  }
  function onFinaleClose() {
    finaleScene.stop();
    confettiBox.replaceChildren();
    if (!$("closing").hidden) $("show-flag").focus(); else $("main").focus();
  }
  finaleDlg.addEventListener("close", onFinaleClose);
  $("finale-close").addEventListener("click", () => closeDialog(finaleDlg));
  $("finale-replay").addEventListener("click", () => resetRoom(() => closeDialog(finaleDlg)));
  $("show-flag").addEventListener("click", openFinale);
  $("copy-flag").addEventListener("click", () => {
    const label = $("copy-label");
    const code = $("flag-code");
    code.textContent = currentFlag;
    const fallback = () => {
      const range2 = document.createRange();
      range2.selectNodeContents(code);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range2);
      label.textContent = "Selected: press Ctrl+C";
    };
    if (navigator.clipboard && window.isSecureContext !== false) {
      navigator.clipboard.writeText(currentFlag).then(() => { label.textContent = "Copied"; announce("Flag copied."); }, fallback);
    } else fallback();
  });

  // ---------- welcome page ----------
  const welcome = $("welcome");
  const welcomeScene = Scene.intro($("welcome-stage"));
  const welcomeTitle = $("welcome-title");
  const TITLE = "Dead Air on Channel Nine";
  const pageParts = () => [document.querySelector(".topbar"), $("queue-strip"), $("main"), document.querySelector(".footer"), document.querySelector(".skip")];
  let welcomeTimers = [];
  function playWelcome() {
    welcomeTimers.forEach(clearTimeout);
    welcome.classList.remove("leaving");
    welcome.hidden = false;
    document.body.classList.add("welcoming");
    pageParts().forEach((part) => { part.inert = true; });
    if (document.visibilityState === "hidden") {
      welcome.classList.remove("play");
      document.addEventListener("visibilitychange", () => { if (!welcome.hidden && !welcome.classList.contains("leaving")) playWelcome(); }, {once: true});
      return;
    }
    replay(welcome, "play");
    welcomeScene.play();
    welcomeBoard.set("muted", false);
    welcomeTitle.textContent = calm() ? TITLE : "";
    $("welcome-skip").focus();
    if (!calm()) {
      welcomeTimers = [
        window.setTimeout(() => Scene.decode(welcomeTitle, TITLE, null, "DEADAIR9#%$"), 3000),
        window.setTimeout(() => welcomeBoard.show({top: "QUEUED · DRAFT-077", main: "WHO CHANGED THE SCRIPT?", icon: "search", stamp: "HELD", status: "held", key: "q"}, true), 4600),
        window.setTimeout(() => { if (!welcome.hidden && document.activeElement === $("welcome-skip")) $("welcome-enter").focus(); }, 4200),
      ];
    } else $("welcome-enter").focus();
  }
  function closeWelcome() {
    if (welcome.hidden || welcome.classList.contains("leaving")) return;
    welcomeTimers.forEach(clearTimeout);
    welcomeTitle.textContent = TITLE;
    welcome.classList.add("leaving");
    pageParts().forEach((part) => { part.inert = false; });
    Sound.play("doors");
    window.setTimeout(() => {
      welcome.hidden = true;
      welcome.classList.remove("leaving", "play");
      document.body.classList.remove("welcoming");
      welcomeScene.stop();
    }, calm() ? 0 : 1000);
    replay(document.body, "arrive");
    window.scrollTo(0, 0);
    if (S.stage === "briefing") $("start").focus({preventScroll: true});
    else input.focus({preventScroll: true});
    showSignature();
  }
  $("welcome-enter").addEventListener("click", closeWelcome);
  $("welcome-skip").addEventListener("click", closeWelcome);
  $("replay-intro-footer").addEventListener("click", playWelcome);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !welcome.hidden) { event.preventDefault(); closeWelcome(); }
  });

  // ---------- signature ----------
  const signature = $("signature");
  const canPop = typeof signature.showPopover === "function";
  if (!canPop) signature.removeAttribute("popover");
  function showSignature(animate = true) {
    if (canPop) {
      if (signature.matches(":popover-open")) signature.hidePopover();
      signature.showPopover();
    }
    if (animate) replay(signature, "reveal");
  }
  signature.addEventListener("mouseenter", () => replay(signature, "reveal"));
  new MutationObserver(() => { if (finaleDlg.open) showSignature(false); }).observe(finaleDlg, {attributes: true, attributeFilter: ["open"]});

  // ---------- keep the queue strip and booth below the top bar at any width ----------
  const topbar = document.querySelector(".topbar");
  function measureBars() {
    document.documentElement.style.setProperty("--top-h", `${Math.round(topbar.getBoundingClientRect().height)}px`);
    const strip = $("queue-strip");
    if (!strip.hidden) document.documentElement.style.setProperty("--strip-h", `${Math.round(strip.getBoundingClientRect().height)}px`);
  }
  // The docked terminal (small screens) reserves its height at the bottom of the page.
  const dock = $("term-dock");
  function measureDock() {
    const docked = getComputedStyle(dock).position === "fixed";
    document.documentElement.style.setProperty("--dock-h", docked ? `${Math.round(dock.getBoundingClientRect().height)}px` : "0px");
  }
  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver(measureBars); ro.observe(topbar); ro.observe($("queue-strip"));
    new ResizeObserver(measureDock).observe(dock);
  }
  window.addEventListener("resize", measureDock);
  $("term-toggle").addEventListener("click", () => {
    const folded = dock.classList.toggle("folded");
    $("term-toggle").textContent = folded ? "Show" : "Hide";
    $("term-toggle").setAttribute("aria-expanded", String(!folded));
    if (!folded) input.focus({preventScroll: true});
    measureDock();
  });
  window.addEventListener("resize", measureBars);

  // ---------- restore and go ----------
  refreshLive();
  renderRadio(false);
  restoreTranscript();
  renderAll();
  renderEditor(false);
  window.setInterval(tickClock, 1000);
  showSignature();
  playWelcome();
})();
