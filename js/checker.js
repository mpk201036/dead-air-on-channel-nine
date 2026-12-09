/*
 * Dead Air on Channel Nine - finding checker (browser copy)
 * A line-by-line port of check.py. Both read the same case file (js/case-data.js), so the
 * in-page terminal, the studio and the real check.py always agree. It reads files from the
 * room's virtual folder only. Expected answers are stored as salted hashes.
 */
(function (root) {
  "use strict";
  const sha256 = root.C9sha256;
  const CASE = root.C9_CASE;
  const SALT = CASE.salt;
  const MAX_BYTES = CASE.max_bytes;
  const ID_RE = new RegExp(CASE.id_pattern);
  const FIELDS = CASE.fields;
  const TRAIL = CASE.trail;
  const NUDGES = CASE.nudges;
  const FLAG = CASE.flag;

  const h = (value) => sha256(SALT + value).slice(0, 24);
  const bytes = (text) => new TextEncoder().encode(text).length;

  function normId(value) {
    if (typeof value !== "string") return "";
    const m = ID_RE.exec(value.toUpperCase());
    if (!m) return "";
    const width = CASE.id_width[m[1]] || 3;
    return `${m[1]}-${String(parseInt(m[2], 10)).padStart(width, "0")}`;
  }

  // fs.read(path) returns the file's text, or null if it does not exist.
  function readText(fs, path) {
    const text = fs.read(path);
    if (text == null) return [null, "missing"];
    if (bytes(text) > MAX_BYTES) return [null, "too large (over 64 KB)"];
    return [text.replace(/^﻿/, ""), null];
  }

  // One JSON value per line, or several values written across lines (jq without -c).
  function jsonStream(text) {
    const values = [];
    let i = 0;
    const n = text.length;
    const lineAt = (k) => text.slice(0, k).split("\n").length;
    for (;;) {
      while (i < n && " \t\r\n".includes(text[i])) i += 1;
      if (i >= n) return [values, null];
      let end = i;
      const ch = text[i];
      if (ch === "{" || ch === "[") {
        let depth = 0;
        let inStr = false;
        for (; end < n; end += 1) {
          const c = text[end];
          if (inStr) {
            if (c === "\\") end += 1;
            else if (c === '"') inStr = false;
          } else if (c === '"') inStr = true;
          else if (c === "{" || c === "[") depth += 1;
          else if (c === "}" || c === "]") { depth -= 1; if (depth === 0) { end += 1; break; } }
        }
        if (depth !== 0) return [values, lineAt(i)];
      } else if (ch === '"') {
        end += 1;
        while (end < n && text[end] !== '"') end += text[end] === "\\" ? 2 : 1;
        end += 1;
      } else {
        while (end < n && !" \t\r\n{}[]\"".includes(text[end])) end += 1;
      }
      try { values.push(JSON.parse(text.slice(i, end))); } catch (e) { return [values, lineAt(i)]; }
      i = end;
    }
  }

  function canon(v) {
    if (Array.isArray(v)) return `[${v.map(canon).join(",")}]`;
    if (v && typeof v === "object") return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(",")}}`;
    return JSON.stringify(v);
  }

  function part(key, label, status, note = "", token) {
    const out = {key, label, status, note};
    if (token !== undefined) out.token = token;
    return out;
  }
  const fmt = (t, kw) => Object.entries(kw).reduce((s, [k, v]) => s.split(`{${k}}`).join(String(v)), t);

  // ---------------------------------------------------------------- the run trail
  function checkTrail(fs, path) {
    const label = TRAIL.label;
    const [text, problem] = readText(fs, path);
    if (problem === "missing") return part("trail", label, "todo", TRAIL.missing);
    if (problem) return part("trail", label, "fail", `${path} is ${problem}.`);
    const [values, bad] = jsonStream(text);
    if (bad) return part("trail", label, "fail", fmt(TRAIL.not_json, {line: bad}));
    if (!values.length) return part("trail", label, "todo", TRAIL.empty);
    const [logText] = readText(fs, CASE.events_path);
    const log = {};
    jsonStream(logText || "")[0].forEach((e) => { if (e && typeof e === "object" && !Array.isArray(e)) log[e.event_id] = canon(e); });
    const seen = [];
    for (const v of values) {
      if (!v || typeof v !== "object" || Array.isArray(v) || typeof v.event_id !== "string" || !("run_id" in v)) {
        return part("trail", label, "fail", TRAIL.not_event);
      }
      if (log[v.event_id] !== canon(v)) return part("trail", label, "fail", fmt(TRAIL.altered, {event: v.event_id}));
      if (seen.includes(v.event_id)) return part("trail", label, "fail", fmt(TRAIL.duplicate, {event: v.event_id}));
      seen.push(v.event_id);
    }
    const runs = [...new Set(values.map((v) => (typeof v.run_id === "string" ? v.run_id : JSON.stringify(v.run_id))))].sort();
    if (runs.length > 1) return part("trail", label, "fail", fmt(TRAIL.mixed, {count: runs.length, runs: runs.join(", ")}));
    const run = runs[0];
    const token = `trail:${run}:` + seen.slice().sort().join("|");
    if (h(token) === TRAIL.hash) return part("trail", label, "pass", TRAIL.pass, token);
    const runField = FIELDS.find((f) => f.key === "run_id");
    if (h(`run_id:${run}`) === runField.hash) return part("trail", label, "fail", TRAIL.partial);
    return part("trail", label, "fail", NUDGES[h(`run_id:${run}`)] || TRAIL.wrong);
  }

  // ---------------------------------------------------------------- the finding
  function checkField(field, data) {
    const {key, label} = field;
    if (!(key in data)) return part(key, label, "todo", `Add "${key}" to your finding. ` + field.ask);
    const value = data[key];
    if (value == null || (typeof value === "string" && !value.trim())) return part(key, label, "todo", field.ask);
    if (typeof value !== "string") return part(key, label, "fail", `${key} must be an ID in quotes, like "${field.prefix}-000".`);
    const ident = normId(value);
    if (!ident) return part(key, label, "fail", `${JSON.stringify(value)} is not an ID from the evidence. IDs look like ${field.prefix}-000.`);
    const tag = `${key}:${ident}`;
    if (h(tag) === field.hash) return part(key, label, "pass", `${ident} checks out.`, tag);
    if (NUDGES[h(tag)]) return part(key, label, "fail", NUDGES[h(tag)]);
    if (!ident.startsWith(field.prefix + "-")) return part(key, label, "fail", field.kind);
    return part(key, label, "fail", field.fallback);
  }

  function evaluate(fs, findingPath = CASE.finding_path, trailPath = CASE.trail_path) {
    const parts = [checkTrail(fs, trailPath)];
    const [raw, problem] = readText(fs, findingPath);
    let data = null;
    let error = null;
    if (problem === "missing") {
      error = `${findingPath} not found. Create it from the template:\n      mkdir -p work && cp findings.example.json work/finding.json`;
    } else if (problem) {
      error = `${findingPath} is ${problem}.`;
    } else {
      try {
        data = JSON.parse(raw);
        if (!data || typeof data !== "object" || Array.isArray(data)) { data = null; error = `${findingPath} must hold one JSON object, like the template.`; }
      } catch (e) {
        error = `${findingPath} is not valid JSON (${jsonWhere(raw, e)}).`;
      }
    }
    FIELDS.forEach((field) => {
      parts.push(data === null ? part(field.key, field.label, problem === "missing" ? "todo" : "fail", "") : checkField(field, data));
    });
    return {parts, finding_error: error, verified: parts.every((p) => p.status === "pass")};
  }

  // Line and column of a JSON syntax error, in the same words as Python's json module where possible.
  function jsonWhere(raw, e) {
    const m = /position (\d+)/.exec(String(e.message));
    const msg = String(e.message).replace(/^JSON\.parse: /, "").replace(/ in JSON at position \d+.*$/, "").replace(/ \(line \d+ column \d+\)$/, "");
    if (m) {
      const pos = parseInt(m[1], 10);
      const before = raw.slice(0, pos).split("\n");
      return `line ${before.length}, column ${before[before.length - 1].length + 1}: ${msg}`;
    }
    const lc = /line (\d+) column (\d+)/.exec(String(e.message));
    if (lc) return `line ${lc[1]}, column ${lc[2]}: ${msg}`;
    return msg;
  }

  // ---------------------------------------------------------------- transfer
  function checkTransfer(fs, path = CASE.transfer.path) {
    const t = CASE.transfer;
    const [raw, problem] = readText(fs, path);
    if (problem === "missing") return ["todo", `${path} not found. Write your one sentence there.`];
    if (problem) return ["fail", `${path} is ${problem}.`];
    const text = raw.trim();
    if (!text) return ["todo", `${path} is empty.`];
    if (text.length > 600 || (text.match(/[.!?](\s|$)/g) || []).length > 3) return ["fail", t.too_long];
    const low = text.toLowerCase();
    if (!new RegExp(t.authority).test(low)) return ["fail", t.need_authority];
    if (!new RegExp(t.external).test(low)) return ["fail", t.need_external];
    return ["pass", ""];
  }

  // ---------------------------------------------------------------- flag
  const fchar = (tag) => FLAG.alphabet[parseInt(h("flag:" + tag).slice(0, 2), 16) % 32];
  function flagChars(report) {
    const out = {};
    report.parts.forEach((p) => { if (p.status === "pass") out[p.key] = fchar(p.token); });
    return out;
  }
  function transferChar(chars) {
    const seven = FLAG.slots.slice(0, 7).map((k) => chars[k] || "?").join("");
    return seven.includes("?") ? null : fchar("final:" + seven + ":transfer");
  }
  function flagString(chars) {
    const c = FLAG.slots.map((k) => chars[k] || "?");
    return `${FLAG.prefix}{${c.slice(0, 4).join("")}-${c.slice(4).join("")}}`;
  }

  function reportLines(report) {
    const mark = {pass: "[ OK ]", fail: "[FIX ]", todo: "[ -- ]"};
    const out = ["", "CHANNEL NINE OVERNIGHT DESK - finding report", "=".repeat(62)];
    if (report.finding_error) { out.push("  Finding: " + report.finding_error.replace(/\n/g, "\n  ")); out.push("-".repeat(62)); }
    report.parts.forEach((p) => {
      out.push(`  ${mark[p.status]} ${p.label}`);
      if (p.note && p.status !== "pass") out.push(`         ${p.note}`);
    });
    const done = report.parts.filter((p) => p.status === "pass").length;
    const chars = flagChars(report);
    out.push("-".repeat(62), `  ${done} of ${report.parts.length} checks passed.`, `  Flag so far: ${flagString(chars)}   (${Object.keys(chars).length} of 8 characters)`);
    return out;
  }

  root.C9_CHECK = {
    evaluate, checkTransfer, flagChars, transferChar, flagString, reportLines, normId, jsonStream, h,
    CASE, FIELDS, SLOTS: FLAG.slots,
  };
})(typeof window !== "undefined" ? window : globalThis);
