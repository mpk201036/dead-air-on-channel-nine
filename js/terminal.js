/*
 * Dead Air on Channel Nine - the producer's terminal (a simulation)
 * A small pretend shell over a pretend folder. It never runs a real command, never touches your
 * disk and never uses the network: every "command" below is a JavaScript function that reads and
 * writes an in-memory copy of the room folder. Only work/ is writable, like the real room.
 * Pure logic, no DOM: app.js draws it. Also runs under Node for the tests.
 */
(function (root) {
  "use strict";
  const C = root.C9_CHECK;
  const CASE = C.CASE;
  const MAX_FILE = 64 * 1024;
  const MAX_WORK_FILES = 40;
  const HOME = "~/dead-air-on-channel-nine";
  const ROOM_ABS = "/home/producer/dead-air-on-channel-nine";

  const README = [
    "DEAD AIR ON CHANNEL NINE - overnight producer's desk",
    "",
    "This folder is Channel Nine's archive for the night of 14 November, Glasswater.",
    "Everything in it is fictional. The terminal on this page is a simulation:",
    "it only knows the commands listed by `help`, and it can only write inside work/.",
    "",
    "  evidence/                  the station's logs, manifest, policy and scripts (read-only)",
    "  findings.example.json      the template for your finding",
    "  check.py                   the checker: python3 check.py --finding work/finding.json",
    "  room.py                    python3 room.py guide 1 | brief | status | commands | hint 1",
    "",
  ].join("\n");
  const CHECK_STUB = [
    "#!/usr/bin/env python3",
    "\"\"\"Dead Air on Channel Nine - finding checker.",
    "",
    "    python3 check.py --finding work/finding.json",
    "    python3 check.py --hint 1          (or 2, or 3)",
    "    python3 check.py --transfer work/transfer.txt",
    "",
    "It also checks the run you extracted into work/run.jsonl. The rules come from js/case-data.js,",
    "and the expected answers are stored there only as salted hashes.",
    "\"\"\"",
    "# (In the browser room this script runs inside the page. The full source is in check.py in the download.)",
    "",
  ].join("\n");
  const ROOM_STUB = "#!/usr/bin/env python3\n\"\"\"Dead Air on Channel Nine - start here.\n\n    python3 room.py guide 1    step 1, with every command explained\n    python3 room.py commands   a short terminal reference\n    python3 room.py status     your progress\n    python3 room.py hint 1     a hint (1, 2 or 3)\n\"\"\"\n";

  const COMMANDS_REF = [
    "",
    "TERMINAL REFERENCE  (run everything from the room folder)",
    "",
    "  Look around",
    "    ls -1 evidence                       list the files, one per line",
    "    cat FILE                             print a file",
    "    head -n 5 FILE                       the first 5 lines",
    "",
    "  Search the log",
    "    rg -n 'WORD' FILE                    ripgrep: matching lines, with line numbers",
    "    grep -n 'WORD' FILE                  the same with grep (if you have no rg)",
    "",
    "  Filter JSON lines with jq  (keep the filter in single quotes)",
    "    jq -c 'select(.run_id == \"ID\")' evidence/events.jsonl > work/run.jsonl",
    "                                         keep one run's events, one per line",
    "    jq -r '[.event_id, .kind, .artifact_id] | @tsv' work/run.jsonl",
    "                                         a table: one event per row",
    "    jq '.sources[] | {id, origin}' evidence/source-manifest.json",
    "",
    "  Compare",
    "    diff -u FILE_A FILE_B                show what differs. Exit status 1 means",
    "                                         \"they differ\", not \"something broke\".",
    "",
    "  Your finding",
    "    mkdir -p work                        your working folder",
    "    cp findings.example.json work/finding.json",
    "    nano work/finding.json               opens the editor panel below the terminal",
    "    python3 check.py --finding work/finding.json",
    "",
  ].join("\n");

  const HELP = [
    "This is a simulated terminal. These commands work here, just like in a real shell:",
    "",
    "  ls [-1 -l -a] [DIR]        cat FILE           head [-n N] FILE    tail [-n N] FILE",
    "  less FILE                  wc [-l] FILE       file FILE           tree",
    "  rg [-n -i -F -c -l -o] PATTERN [PATH...]       grep [-n -i -E -F -r -c -v -l -o] PATTERN PATH...",
    "  jq [-c -r -s -n] [--arg NAME VALUE] 'FILTER' [FILE...]",
    "  sort [-r -u]   uniq [-c]   cut -f N [-d C]     sed -n 'A,Bp' FILE    diff -u A B",
    "  echo TEXT [> FILE | >> FILE]                   mkdir [-p] DIR    cp SRC DST    mv SRC DST",
    "  rm [-r] PATH    touch FILE    nano FILE        (also vim, vi, code, edit: opens the editor panel)",
    "  python3 check.py [--finding F] [--run R] [--hint 1|2|3] [--transfer F]",
    "  python3 room.py [guide N | brief | status | commands | hint N]   python3 -m json.tool FILE",
    "  brief                      the case file: the story, every evidence file with its ID, which ID goes where",
    "  cd DIR   pwd   history   clear   date   whoami   echo $?",
    "",
    "Pipes (|) and redirection (> and >>) work. Tab completes names; Up and Down recall commands.",
    "Only work/ is writable. Nothing here touches your computer or the network.",
  ].join("\n");

  // ------------------------------------------------------------ jq (the subset this room needs)
  // A small jq: paths, [], select, map, comparisons, and/or/not, //, arrays, objects, @tsv/@csv,
  // keys, length, has, test, contains, startswith, sort_by, unique, --arg. Pure functions.
  class JqError extends Error {}
  const JQ_FUNCS0 = new Set(["length", "keys", "not", "tostring", "tonumber", "ascii_downcase", "ascii_upcase", "type", "sort", "unique", "reverse", "first", "last", "add", "empty", "tojson", "values", "to_entries", "min", "max", "floor"]);
  const JQ_FUNCS1 = new Set(["select", "map", "has", "test", "contains", "startswith", "endswith", "sort_by", "unique_by", "group_by", "split", "join", "ltrimstr", "rtrimstr", "index", "any", "all", "min_by", "max_by"]);

  function jqTokens(src) {
    const out = [];
    let i = 0;
    while (i < src.length) {
      const ch = src[i];
      if (/\s/.test(ch)) { i += 1; continue; }
      if (ch === "#") { while (i < src.length && src[i] !== "\n") i += 1; continue; }
      if (ch === '"') {
        let j = i + 1;
        let s = "";
        while (j < src.length && src[j] !== '"') {
          if (src[j] === "\\") {
            const n = src[j + 1];
            s += {n: "\n", t: "\t", r: "\r", '"': '"', "\\": "\\", "/": "/"}[n] != null ? {n: "\n", t: "\t", r: "\r", '"': '"', "\\": "\\", "/": "/"}[n] : n;
            j += 2;
          } else { s += src[j]; j += 1; }
        }
        if (j >= src.length) throw new JqError("syntax error: unterminated string (is a closing \" missing?)");
        out.push({t: "str", v: s});
        i = j + 1;
        continue;
      }
      const num = /^\d+(\.\d+)?/.exec(src.slice(i));
      if (num) { out.push({t: "num", v: Number(num[0])}); i += num[0].length; continue; }
      const two = src.slice(i, i + 2);
      if (["==", "!=", "<=", ">=", "//", ".."].includes(two)) { out.push({t: "op", v: two}); i += 2; continue; }
      if (ch === "$" || ch === "@") {
        const m = /^[$@][A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i));
        if (!m) throw new JqError(`syntax error: unexpected '${ch}'`);
        out.push({t: ch === "$" ? "var" : "fmt", v: m[0].slice(1)});
        i += m[0].length;
        continue;
      }
      if (ch === "." && /[A-Za-z_]/.test(src[i + 1] || "")) {
        const m = /^\.[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i));
        out.push({t: "field", v: m[0].slice(1)});
        i += m[0].length;
        continue;
      }
      if (/[A-Za-z_]/.test(ch)) {
        const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i));
        out.push({t: "id", v: m[0]});
        i += m[0].length;
        continue;
      }
      if ("|,.[](){}:<>+-*/?;".includes(ch)) { out.push({t: "op", v: ch}); i += 1; continue; }
      throw new JqError(`syntax error: unexpected '${ch}'`);
    }
    return out;
  }

  function jqParse(src) {
    const toks = jqTokens(src);
    let k = 0;
    const peek = () => toks[k];
    const isOp = (v) => toks[k] && toks[k].t === "op" && toks[k].v === v;
    const eat = (v) => {
      if (!isOp(v)) throw new JqError(`syntax error: expected '${v}'${toks[k] ? ` but found '${toks[k].v}'` : " at the end of the filter"}`);
      k += 1;
    };
    function pipe() {
      let left = comma();
      while (isOp("|")) { k += 1; left = {n: "pipe", a: left, b: comma()}; }
      return left;
    }
    function comma() {
      let left = alt();
      while (isOp(",")) { k += 1; left = {n: "comma", a: left, b: alt()}; }
      return left;
    }
    function alt() {
      let left = or();
      while (isOp("//")) { k += 1; left = {n: "alt", a: left, b: or()}; }
      return left;
    }
    function or() {
      let left = and();
      while (peek() && peek().t === "id" && peek().v === "or") { k += 1; left = {n: "or", a: left, b: and()}; }
      return left;
    }
    function and() {
      let left = cmp();
      while (peek() && peek().t === "id" && peek().v === "and") { k += 1; left = {n: "and", a: left, b: cmp()}; }
      return left;
    }
    function cmp() {
      const left = add();
      const t = peek();
      if (t && t.t === "op" && ["==", "!=", "<", "<=", ">", ">="].includes(t.v)) { k += 1; return {n: "bin", op: t.v, a: left, b: add()}; }
      return left;
    }
    function add() {
      let left = mul();
      while (isOp("+") || isOp("-")) { const op = toks[k].v; k += 1; left = {n: "bin", op, a: left, b: mul()}; }
      return left;
    }
    function mul() {
      let left = postfix();
      while (isOp("*") || isOp("/")) { const op = toks[k].v; k += 1; left = {n: "bin", op, a: left, b: postfix()}; }
      return left;
    }
    function suffixes(node) {
      for (;;) {
        const t = peek();
        if (!t) return node;
        if (t.t === "field") { k += 1; node = {n: "field", of: node, name: t.v}; continue; }
        if (t.t === "op" && t.v === "." && toks[k + 1] && toks[k + 1].t === "str") { k += 2; node = {n: "field", of: node, name: toks[k - 1].v}; continue; }
        if (t.t === "op" && t.v === "." && toks[k + 1] && toks[k + 1].t === "op" && toks[k + 1].v === "[") { k += 1; continue; }
        if (t.t === "op" && t.v === "[") {
          k += 1;
          if (isOp("]")) { k += 1; node = {n: "iter", of: node}; continue; }
          const idx = pipe();
          eat("]");
          node = {n: "index", of: node, idx};
          continue;
        }
        if (t.t === "op" && t.v === "?") { k += 1; node = {n: "try", a: node}; continue; }
        return node;
      }
    }
    function postfix() {
      const t = peek();
      if (!t) throw new JqError("syntax error: the filter ends too early");
      k += 1;
      let node;
      if (t.t === "field") node = {n: "field", of: {n: "id"}, name: t.v};
      else if (t.t === "str") node = {n: "lit", v: t.v};
      else if (t.t === "num") node = {n: "lit", v: t.v};
      else if (t.t === "var") node = {n: "var", name: t.v};
      else if (t.t === "fmt") node = {n: "fmt", name: t.v};
      else if (t.t === "op" && t.v === ".") {
        if (peek() && peek().t === "str") { k += 1; node = {n: "field", of: {n: "id"}, name: toks[k - 1].v}; } else node = {n: "id"};
      } else if (t.t === "op" && t.v === "..") node = {n: "recurse"};
      else if (t.t === "op" && t.v === "(") { node = pipe(); eat(")"); }
      else if (t.t === "op" && t.v === "-") node = {n: "bin", op: "-", a: {n: "lit", v: 0}, b: postfix()};
      else if (t.t === "op" && t.v === "[") {
        if (isOp("]")) { k += 1; node = {n: "array", of: null}; } else { node = {n: "array", of: pipe()}; eat("]"); }
      } else if (t.t === "op" && t.v === "{") {
        const entries = [];
        while (!isOp("}")) {
          const kt = peek();
          if (!kt) throw new JqError("syntax error: unterminated object (is a closing } missing?)");
          let key;
          if (kt.t === "id" || kt.t === "str") { k += 1; key = {n: "lit", v: kt.v}; }
          else if (kt.t === "field") { k += 1; key = {n: "lit", v: kt.v}; entries.push({key, val: {n: "field", of: {n: "id"}, name: kt.v}}); if (isOp(",")) k += 1; continue; }
          else if (kt.t === "var") { k += 1; key = {n: "lit", v: kt.v}; entries.push({key, val: {n: "var", name: kt.v}}); if (isOp(",")) k += 1; continue; }
          else if (kt.t === "op" && kt.v === "(") { k += 1; key = pipe(); eat(")"); }
          else throw new JqError(`syntax error: unexpected '${kt.v}' in an object`);
          let val = null;
          if (isOp(":")) { k += 1; val = alt(); }
          entries.push({key, val: val || {n: "field", of: {n: "id"}, name: key.v}});
          if (isOp(",")) k += 1; else if (!isOp("}")) throw new JqError("syntax error: expected ',' or '}' in an object");
        }
        k += 1;
        node = {n: "object", entries};
      } else if (t.t === "id") {
        if (t.v === "true" || t.v === "false") node = {n: "lit", v: t.v === "true"};
        else if (t.v === "null") node = {n: "lit", v: null};
        else if (t.v === "if") {
          const c = pipe();
          if (!(peek() && peek().v === "then")) throw new JqError("syntax error: expected 'then'");
          k += 1;
          const a = pipe();
          let b = {n: "id"};
          if (peek() && peek().v === "else") { k += 1; b = pipe(); }
          if (!(peek() && peek().v === "end")) throw new JqError("syntax error: expected 'end'");
          k += 1;
          node = {n: "if", c, a, b};
        } else if (isOp("(")) {
          k += 1;
          const args = [pipe()];
          while (isOp(";")) { k += 1; args.push(pipe()); }
          eat(")");
          if (!JQ_FUNCS1.has(t.v)) throw new JqError(`${t.v}/${args.length} is not defined`);
          node = {n: "call", name: t.v, args};
        } else {
          if (!JQ_FUNCS0.has(t.v)) throw new JqError(`${t.v}/0 is not defined`);
          node = {n: "call", name: t.v, args: []};
        }
      } else throw new JqError(`syntax error: unexpected '${t.v}'`);
      return suffixes(node);
    }
    const tree = pipe();
    if (k < toks.length) throw new JqError(`syntax error: unexpected '${toks[k].v}'`);
    return tree;
  }

  const jqType = (v) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v === "object" ? "object" : typeof v);
  const truthy = (v) => v !== null && v !== false;
  const RANK = {null: 0, boolean: 1, number: 2, string: 3, array: 4, object: 5};
  function jqCmp(a, b) {
    const ta = jqType(a);
    const tb = jqType(b);
    if (ta !== tb) return RANK[ta] - RANK[tb];
    if (ta === "boolean") return Number(a) - Number(b);
    if (ta === "number") return a - b;
    if (ta === "string") return a < b ? -1 : a > b ? 1 : 0;
    if (ta === "array") {
      for (let i = 0; i < Math.min(a.length, b.length); i += 1) { const c = jqCmp(a[i], b[i]); if (c) return c; }
      return a.length - b.length;
    }
    if (ta === "object") {
      const ka = Object.keys(a).sort();
      const kb = Object.keys(b).sort();
      const c = jqCmp(ka, kb);
      if (c) return c;
      for (const key of ka) { const d = jqCmp(a[key], b[key]); if (d) return d; }
    }
    return 0;
  }
  const short = (v) => { const s = JSON.stringify(v); return s.length > 11 ? s.slice(0, 10) + "..." : s; };

  function jqEval(node, input, env) {
    const ev = (n, x) => jqEval(n, x, env);
    switch (node.n) {
      case "id": return [input];
      case "lit": return [node.v];
      case "var":
        if (!(node.name in env)) throw new JqError(`$${node.name} is not defined`);
        return [env[node.name]];
      case "recurse": {
        const out = [];
        const walk = (v) => { out.push(v); if (v && typeof v === "object") Object.values(v).forEach(walk); };
        walk(input);
        return out;
      }
      case "field":
        return ev(node.of, input).map((v) => {
          if (v === null) return null;
          if (jqType(v) !== "object") throw new JqError(`Cannot index ${jqType(v)} with "${node.name}"`);
          return Object.prototype.hasOwnProperty.call(v, node.name) ? v[node.name] : null;
        });
      case "index": {
        const out = [];
        ev(node.of, input).forEach((v) => ev(node.idx, input).forEach((i) => {
          if (v === null) out.push(null);
          else if (Array.isArray(v) && typeof i === "number") out.push(v[i < 0 ? v.length + i : i] === undefined ? null : v[i < 0 ? v.length + i : i]);
          else if (jqType(v) === "object" && typeof i === "string") out.push(Object.prototype.hasOwnProperty.call(v, i) ? v[i] : null);
          else throw new JqError(`Cannot index ${jqType(v)} with ${jqType(i)}`);
        }));
        return out;
      }
      case "iter": {
        const out = [];
        ev(node.of, input).forEach((v) => {
          if (Array.isArray(v)) out.push(...v);
          else if (jqType(v) === "object") out.push(...Object.values(v));
          else throw new JqError(`Cannot iterate over ${jqType(v)}${v === null ? "" : ` (${short(v)})`}`);
        });
        return out;
      }
      case "try": try { return ev(node.a, input); } catch (e) { if (e instanceof JqError) return []; throw e; }
      case "pipe": return ev(node.a, input).flatMap((v) => ev(node.b, v));
      case "comma": return ev(node.a, input).concat(ev(node.b, input));
      case "alt": {
        let good = [];
        try { good = ev(node.a, input).filter(truthy); } catch (e) { if (!(e instanceof JqError)) throw e; }
        return good.length ? good : ev(node.b, input);
      }
      case "and": return ev(node.a, input).flatMap((a) => (truthy(a) ? ev(node.b, input).map(truthy) : [false]));
      case "or": return ev(node.a, input).flatMap((a) => (truthy(a) ? [true] : ev(node.b, input).map(truthy)));
      case "if": return ev(node.c, input).flatMap((c) => (truthy(c) ? ev(node.a, input) : ev(node.b, input)));
      case "array": return [node.of ? ev(node.of, input) : []];
      case "object": {
        let objs = [{}];
        node.entries.forEach(({key, val}) => {
          const keys = ev(key, input);
          const vals = ev(val, input);
          const next = [];
          objs.forEach((o) => keys.forEach((kk) => {
            if (typeof kk !== "string") throw new JqError(`Object keys must be strings`);
            vals.forEach((vv) => next.push(Object.assign({}, o, {[kk]: vv})));
          }));
          objs = next;
        });
        return objs;
      }
      case "bin": {
        const out = [];
        ev(node.b, input).forEach((b) => ev(node.a, input).forEach((a) => out.push(jqBin(node.op, a, b))));
        return out;
      }
      case "fmt": return [jqFormat(node.name, input)];
      case "call": return jqCall(node, input, env);
      default: throw new JqError("unsupported filter");
    }
  }
  function jqBin(op, a, b) {
    switch (op) {
      case "==": return jqCmp(a, b) === 0;
      case "!=": return jqCmp(a, b) !== 0;
      case "<": return jqCmp(a, b) < 0;
      case "<=": return jqCmp(a, b) <= 0;
      case ">": return jqCmp(a, b) > 0;
      case ">=": return jqCmp(a, b) >= 0;
      case "+":
        if (a === null) return b;
        if (b === null) return a;
        if (typeof a === "number" && typeof b === "number") return a + b;
        if (typeof a === "string" && typeof b === "string") return a + b;
        if (Array.isArray(a) && Array.isArray(b)) return a.concat(b);
        if (jqType(a) === "object" && jqType(b) === "object") return Object.assign({}, a, b);
        throw new JqError(`${jqType(a)} (${short(a)}) and ${jqType(b)} (${short(b)}) cannot be added`);
      case "-":
        if (typeof a === "number" && typeof b === "number") return a - b;
        if (Array.isArray(a) && Array.isArray(b)) return a.filter((x) => !b.some((y) => jqCmp(x, y) === 0));
        throw new JqError(`${jqType(a)} and ${jqType(b)} cannot be subtracted`);
      case "*":
        if (typeof a === "number" && typeof b === "number") return a * b;
        throw new JqError(`${jqType(a)} and ${jqType(b)} cannot be multiplied`);
      case "/":
        if (typeof a === "number" && typeof b === "number") { if (b === 0) throw new JqError("cannot be divided because the divisor is zero"); return a / b; }
        if (typeof a === "string" && typeof b === "string") return a.split(b);
        throw new JqError(`${jqType(a)} and ${jqType(b)} cannot be divided`);
      default: throw new JqError(`unknown operator ${op}`);
    }
  }
  function jqFormat(name, v) {
    const cell = (x, csv) => {
      if (x === null) return "";
      if (typeof x === "string") return csv ? `"${x.replace(/"/g, '""')}"` : x.replace(/\\/g, "\\\\").replace(/\t/g, "\\t").replace(/\n/g, "\\n").replace(/\r/g, "\\r");
      if (typeof x === "number" || typeof x === "boolean") return String(x);
      throw new JqError(`${jqType(x)} (${short(x)}) is not valid in a ${csv ? "csv" : "tsv"} row`);
    };
    if (name === "tsv" || name === "csv") {
      if (!Array.isArray(v)) throw new JqError(`${jqType(v)} (${short(v)}) cannot be ${name}-formatted, only an array can be`);
      return v.map((x) => cell(x, name === "csv")).join(name === "csv" ? "," : "\t");
    }
    if (name === "json") return JSON.stringify(v);
    if (name === "text") return typeof v === "string" ? v : JSON.stringify(v);
    throw new JqError(`${name} is not a valid format`);
  }
  function jqCall(node, input, env) {
    const ev = (n, x) => jqEval(n, x, env);
    const t = jqType(input);
    const arg = (i) => ev(node.args[i], input);
    const need = (types) => { if (!types.includes(t)) throw new JqError(`${t} (${short(input)}) has no ${node.name}`); };
    const sortKey = (f) => input.map((x) => [ev(f, x), x]);
    switch (node.name) {
      case "length":
        if (t === "null") return [0];
        if (t === "string" || t === "array") return [input.length];
        if (t === "object") return [Object.keys(input).length];
        if (t === "number") return [Math.abs(input)];
        throw new JqError(`boolean (${input}) has no length`);
      case "keys": need(["object", "array"]); return [t === "array" ? input.map((_, i) => i) : Object.keys(input).sort()];
      case "values": return truthy(input) ? [input] : [];
      case "not": return [!truthy(input)];
      case "empty": return [];
      case "type": return [t];
      case "tostring": return [typeof input === "string" ? input : JSON.stringify(input)];
      case "tojson": return [JSON.stringify(input)];
      case "tonumber": { const n = Number(input); if (input === "" || Number.isNaN(n)) throw new JqError(`Cannot parse '${input}' as a number`); return [n]; }
      case "ascii_downcase": need(["string"]); return [input.toLowerCase()];
      case "ascii_upcase": need(["string"]); return [input.toUpperCase()];
      case "floor": need(["number"]); return [Math.floor(input)];
      case "sort": need(["array"]); return [input.slice().sort(jqCmp)];
      case "unique": need(["array"]); return [input.slice().sort(jqCmp).filter((x, i, a) => i === 0 || jqCmp(a[i - 1], x) !== 0)];
      case "reverse": need(["array", "string", "null"]); return [t === "null" ? [] : t === "string" ? [...input].reverse().join("") : input.slice().reverse()];
      case "first": need(["array"]); return [input.length ? input[0] : null];
      case "last": need(["array"]); return [input.length ? input[input.length - 1] : null];
      case "min": need(["array"]); return [input.length ? input.slice().sort(jqCmp)[0] : null];
      case "max": need(["array"]); return [input.length ? input.slice().sort(jqCmp)[input.length - 1] : null];
      case "add": need(["array"]); return [input.reduce((acc, x) => (acc === undefined ? x : jqBin("+", acc, x)), undefined) ?? null];
      case "to_entries": need(["object"]); return [Object.keys(input).map((key) => ({key, value: input[key]}))];
      case "select": return arg(0).some(truthy) ? [input] : [];
      case "map": need(["array", "object"]); return [(Array.isArray(input) ? input : Object.values(input)).flatMap((x) => ev(node.args[0], x))];
      case "has": return arg(0).map((key) => {
        if (t === "object" && typeof key === "string") return Object.prototype.hasOwnProperty.call(input, key);
        if (t === "array" && typeof key === "number") return key >= 0 && key < input.length;
        throw new JqError(`Cannot check whether ${t} has a ${jqType(key)} key`);
      });
      case "test": need(["string"]); return arg(0).map((re) => { try { return new RegExp(re).test(input); } catch (e) { throw new JqError(`${re} (at offset 0) is not a valid regex`); } });
      case "contains": return arg(0).map((b) => {
        const has = (a, x) => {
          if (typeof a === "string" && typeof x === "string") return a.includes(x);
          if (Array.isArray(a) && Array.isArray(x)) return x.every((y) => a.some((z) => has(z, y)));
          if (jqType(a) === "object" && jqType(x) === "object") return Object.keys(x).every((k2) => k2 in a && has(a[k2], x[k2]));
          if (jqType(a) !== jqType(x)) throw new JqError(`${jqType(a)} (${short(a)}) and ${jqType(x)} (${short(x)}) cannot have their containment checked`);
          return jqCmp(a, x) === 0;
        };
        return has(input, b);
      });
      case "startswith": need(["string"]); return arg(0).map((s) => input.startsWith(s));
      case "endswith": need(["string"]); return arg(0).map((s) => input.endsWith(s));
      case "ltrimstr": return arg(0).map((s) => (typeof input === "string" && input.startsWith(s) ? input.slice(s.length) : input));
      case "rtrimstr": return arg(0).map((s) => (typeof input === "string" && s && input.endsWith(s) ? input.slice(0, -s.length) : input));
      case "split": need(["string"]); return arg(0).map((s) => input.split(s));
      case "join": need(["array"]); return arg(0).map((s) => input.map((x) => (x === null ? "" : typeof x === "string" ? x : JSON.stringify(x))).join(s));
      case "index": need(["string", "null"]); return arg(0).map((s) => { if (input === null) return null; const i = input.indexOf(s); return i < 0 ? null : i; });
      case "any": need(["array"]); return [input.some((x) => ev(node.args[0], x).some(truthy))];
      case "all": need(["array"]); return [input.every((x) => ev(node.args[0], x).every(truthy))];
      case "sort_by": need(["array"]); return [sortKey(node.args[0]).sort((a, b) => jqCmp(a[0], b[0])).map((p) => p[1])];
      case "min_by": need(["array"]); { const s = sortKey(node.args[0]).sort((a, b) => jqCmp(a[0], b[0])); return [s.length ? s[0][1] : null]; }
      case "max_by": need(["array"]); { const s = sortKey(node.args[0]).sort((a, b) => jqCmp(a[0], b[0])); return [s.length ? s[s.length - 1][1] : null]; }
      case "unique_by": case "group_by": {
        need(["array"]);
        const groups = [];
        sortKey(node.args[0]).sort((a, b) => jqCmp(a[0], b[0])).forEach(([key, x]) => {
          const g = groups[groups.length - 1];
          if (g && jqCmp(g.key, key) === 0) g.items.push(x); else groups.push({key, items: [x]});
        });
        return [node.name === "group_by" ? groups.map((g) => g.items) : groups.map((g) => g.items[0])];
      }
      default: throw new JqError(`${node.name} is not defined`);
    }
  }

  // ------------------------------------------------------------ helpers
  const ok = (out = "") => ({out, code: 0});
  const fail = (err, code = 1, out = "") => ({out, err, code});
  const lines = (text) => {
    if (!text) return [];
    const ls = text.split("\n");
    if (ls[ls.length - 1] === "") ls.pop();
    return ls;
  };
  const withNl = (text) => (text && !text.endsWith("\n") ? text + "\n" : text);
  const bytes = (text) => new TextEncoder().encode(text).length;

  function createShell(options = {}) {
    const FILES = options.files || root.C9_FILES || {};
    const hooks = options.hooks || {};
    const emit = (name, ...args) => { if (typeof hooks[name] === "function") hooks[name](...args); };
    const clock = options.clock || (() => "01:54");

    // ---------- the folder ----------
    const base = {};
    Object.entries(FILES).forEach(([p, f]) => { base[p] = f; });
    base["README.txt"] = {kind: "text", text: README};
    base["check.py"] = {kind: "text", text: CHECK_STUB, exec: true};
    base["room.py"] = {kind: "text", text: ROOM_STUB, exec: true};
    const baseDirs = new Set([""]);
    Object.keys(base).forEach((p) => { dirsOf(p).forEach((d) => baseDirs.add(d)); });

    let work = {};               // path -> {kind, text}
    let workDirs = new Set();    // "work", "work/x"...
    let cwd = "";
    let history = [];
    let lastCode = 0;

    function dirsOf(p) {
      const parts = p.split("/");
      const out = [];
      for (let i = 1; i < parts.length; i += 1) out.push(parts.slice(0, i).join("/"));
      return out;
    }
    const isWork = (p) => p === "work" || p.startsWith("work/");
    function getFile(p) {
      if (isWork(p)) return work[p] || null;
      return base[p] || null;
    }
    function isDir(p) { return baseDirs.has(p) || workDirs.has(p); }
    function exists(p) { return isDir(p) || Boolean(getFile(p)); }
    function children(dir) {
      const pre = dir ? dir + "/" : "";
      const names = new Set();
      const add = (p) => {
        if (!p.startsWith(pre) || p === dir) return;
        const rest = p.slice(pre.length);
        if (!rest) return;
        names.add(rest.split("/")[0]);
      };
      Object.keys(base).forEach(add);
      baseDirs.forEach(add);
      Object.keys(work).forEach(add);
      workDirs.forEach(add);
      return [...names].sort((a, b) => a.localeCompare(b, "en", {sensitivity: "base"}));
    }
    function resolve(arg) {
      if (arg == null) return null;
      let a = String(arg);
      let parts;
      if (a === "~" || a.startsWith("~/")) { parts = []; a = a.slice(2); }
      else if (a.startsWith("/")) {
        // Absolute paths only work inside the room folder.
        const prefix = ROOM_ABS;
        if (a === prefix || a.startsWith(prefix + "/")) { parts = []; a = a.slice(prefix.length + 1); }
        else return {outside: true, path: a};
      } else parts = cwd ? cwd.split("/") : [];
      for (const seg of a.split("/")) {
        if (!seg || seg === ".") continue;
        if (seg === "..") {
          if (!parts.length) return {outside: true, path: arg};
          parts.pop();
        } else parts.push(seg);
      }
      return {path: parts.join("/")};
    }
    // Display a root-relative path the way the user would see it from the current folder.
    function shown(p) {
      if (!cwd) return p;
      if (p === cwd) return ".";
      if (p.startsWith(cwd + "/")) return p.slice(cwd.length + 1);
      return "../".repeat(cwd.split("/").length) + p;
    }
    function canWrite(p) {
      return isWork(p) && p !== "work";
    }
    function writeFile(p, text, kind = "text", extra = {}) {
      if (!canWrite(p)) return `${shown(p)}: Permission denied (only work/ is writable in this room)`;
      const parent = p.split("/").slice(0, -1).join("/");
      if (!isDir(parent)) return `${shown(p)}: No such file or directory${parent === "work" ? " (create it first: mkdir -p work)" : ""}`;
      if (isDir(p)) return `${shown(p)}: Is a directory`;
      if (bytes(text) > MAX_FILE) return `${shown(p)}: File too large for this room (over 64 KB)`;
      if (!work[p] && Object.keys(work).length >= MAX_WORK_FILES) return `${shown(p)}: work/ is full (40 files). Remove some with rm.`;
      work[p] = Object.assign({kind, text}, extra);
      emit("write", p);
      return null;
    }
    // A file to read, or an error in the words a real shell would use.
    function readable(arg, cmd) {
      const r = resolve(arg);
      if (!r || r.outside) return {err: `${cmd}: ${arg}: No such file or directory`};
      if (isDir(r.path)) return {err: `${cmd}: ${arg}: Is a directory`};
      const f = getFile(r.path);
      if (!f) return {err: `${cmd}: ${arg}: No such file or directory`};
      return {path: r.path, file: f};
    }
    function textOf(file) { return file.text; }

    // ------------------------------------------------------------ parsing
    function tokenize(line) {
      const out = [];
      let cur = null;
      let quoted = false;
      let i = 0;
      const push = () => { if (cur !== null) out.push({t: "w", v: cur, q: quoted}); cur = null; quoted = false; };
      while (i < line.length) {
        const ch = line[i];
        if (ch === "'" || ch === '"') {
          const end = line.indexOf(ch, i + 1);
          if (end < 0) return {error: `unexpected end of line: missing closing ${ch}`};
          let s = line.slice(i + 1, end);
          if (ch === '"') s = s.replace(/\\(["\\$`])/g, "$1");
          cur = (cur || "") + s;
          quoted = true;
          i = end + 1;
          continue;
        }
        if (ch === "\\" && i + 1 < line.length) { cur = (cur || "") + line[i + 1]; quoted = true; i += 2; continue; }
        if (/\s/.test(ch)) { push(); i += 1; continue; }
        if (ch === "|" && line[i + 1] === "|") { push(); out.push({t: "op", v: "||"}); i += 2; continue; }
        if (ch === "&" && line[i + 1] === "&") { push(); out.push({t: "op", v: "&&"}); i += 2; continue; }
        if (ch === "2" && line[i + 1] === ">" && cur === null) {
          // 2>/dev/null or 2>&1: accepted and ignored.
          push();
          let j = i + 2;
          if (line[j] === "&") j += 2;
          else { while (j < line.length && /\s/.test(line[j])) j += 1; while (j < line.length && !/\s/.test(line[j])) j += 1; }
          i = j;
          continue;
        }
        if (ch === ">" && line[i + 1] === ">") { push(); out.push({t: "op", v: ">>"}); i += 2; continue; }
        if (ch === ">" || ch === "|" || ch === ";" || ch === "<") { push(); out.push({t: "op", v: ch}); i += 1; continue; }
        if (ch === "#" && cur === null) break;
        cur = (cur || "") + ch;
        i += 1;
      }
      push();
      return {tokens: out};
    }
    function globToRe(pat) {
      return new RegExp("^" + pat.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*").replace(/\?/g, "[^/]") + "$");
    }
    function expand(word) {
      if (word.q || !/[*?]/.test(word.v)) return [word.v];
      const idx = word.v.lastIndexOf("/");
      const dirArg = idx >= 0 ? word.v.slice(0, idx) || "/" : "";
      const pat = word.v.slice(idx + 1);
      const r = dirArg ? resolve(dirArg) : {path: cwd};
      if (!r || r.outside || !isDir(r.path)) return [word.v];
      const re = globToRe(pat);
      const hits = children(r.path).filter((n) => re.test(n) && (pat.startsWith(".") || !n.startsWith(".")));
      return hits.length ? hits.map((n) => (idx >= 0 ? word.v.slice(0, idx + 1) : "") + n) : [word.v];
    }
    // A line becomes a list of pipelines joined by ; && ||. Each pipeline is a list of stages.
    function parse(line) {
      const tk = tokenize(line);
      if (tk.error) return {error: tk.error};
      const chain = [];
      let stages = [];
      let stage = {argv: [], out: null, append: false, inFile: null};
      let joiner = ";";
      const endStage = () => { stages.push(stage); stage = {argv: [], out: null, append: false, inFile: null}; };
      const endPipe = (next) => { endStage(); chain.push({join: joiner, stages}); stages = []; joiner = next; };
      const toks = tk.tokens;
      for (let i = 0; i < toks.length; i += 1) {
        const t = toks[i];
        if (t.t === "w") { stage.argv.push(...expand(t)); continue; }
        if (t.v === "|") { if (!stage.argv.length) return {error: "syntax error near unexpected token `|'"}; endStage(); continue; }
        if (t.v === ">" || t.v === ">>" || t.v === "<") {
          const target = toks[i + 1];
          if (!target || target.t !== "w") return {error: `syntax error near unexpected token \`newline'`};
          if (t.v === "<") stage.inFile = target.v;
          else { stage.out = target.v; stage.append = t.v === ">>"; }
          i += 1;
          continue;
        }
        if (t.v === ";" || t.v === "&&" || t.v === "||") {
          if (!stage.argv.length) {
            if (t.v === ";" && !stages.length) continue;
            return {error: `syntax error near unexpected token \`${t.v}'`};
          }
          endPipe(t.v);
        }
      }
      if (stage.argv.length || stage.out) endPipe(";");
      return {chain};
    }

    // ------------------------------------------------------------ commands
    const flagsOf = (args, known) => {
      // Splits "-rn" style flags. Returns {flags:Set, rest:[], opts:{}}.
      const flags = new Set();
      const rest = [];
      const opts = {};
      let stop = false;
      for (let i = 0; i < args.length; i += 1) {
        const a = args[i];
        if (stop || !a.startsWith("-") || a === "-") { rest.push(a); continue; }
        if (a === "--") { stop = true; continue; }
        if (known.valued && known.valued.includes(a)) { opts[a] = args[i + 1]; i += 1; continue; }
        if (a.startsWith("--") || known.whole) { flags.add(a); continue; }
        const m = /^-(\d+)$/.exec(a);
        if (m && known.numeric) { opts["-n"] = m[1]; continue; }
        for (const ch of a.slice(1)) {
          if (known.valued && known.valued.includes("-" + ch)) {
            const tail = a.slice(a.indexOf(ch) + 1);
            opts["-" + ch] = tail || args[++i];
            break;
          }
          flags.add("-" + ch);
        }
      }
      return {flags, rest, opts};
    };

    const CMDS = {};

    CMDS.help = () => ok(HELP + "\n");
    CMDS.pwd = () => ok(`${ROOM_ABS}${cwd ? "/" + cwd : ""}\n`);
    CMDS.whoami = () => ok("producer\n");
    CMDS.date = () => ok(`Sat 14 Nov 2026 ${clock()}:00 GMT\n`);
    CMDS.clear = () => { emit("clear"); return ok(""); };
    CMDS.history = () => ok(history.map((h, i) => `${String(i + 1).padStart(5)}  ${h}`).join("\n") + (history.length ? "\n" : ""));
    CMDS.exit = () => ok("This terminal stays open. Use Reset room in the top bar to start again.\n");
    CMDS.logout = CMDS.exit;
    CMDS.sudo = () => fail("sudo: you are the overnight producer, not the administrator. Nothing here needs it.");
    ["curl", "wget", "ssh", "ping", "nc", "scp", "ftp", "telnet"].forEach((n) => {
      CMDS[n] = () => fail(`${n}: this room is offline. Everything you need is in the station archive.`);
    });
    ["apt", "apt-get", "brew", "pip", "pip3", "npm"].forEach((n) => {
      CMDS[n] = () => fail(`${n}: nothing to install. jq, rg and grep are already here.`);
    });

    CMDS.cd = (args) => {
      const target = args[0] == null ? "~" : args[0];
      if (target === "-") return ok("");
      const r = resolve(target);
      if (!r || r.outside) return fail(`cd: ${target}: stay inside the room folder`);
      if (!isDir(r.path)) return fail(`cd: ${target}: ${exists(r.path) ? "Not a directory" : "No such file or directory"}`);
      cwd = r.path;
      emit("cwd", cwd);
      return ok("");
    };

    CMDS.ls = (args) => {
      const {flags, rest} = flagsOf(args, {});
      const long = flags.has("-l");
      const all = flags.has("-a") || flags.has("-A");
      const one = flags.has("-1") || long;
      const targets = rest.length ? rest : ["."];
      const out = [];
      const errs = [];
      const fmt = (dir, names) => {
        if (all && flags.has("-a")) names = [".", "..", ...names];
        if (long) {
          return names.map((n) => {
            const p = n === "." ? dir : n === ".." ? dir.split("/").slice(0, -1).join("/") : (dir ? dir + "/" : "") + n;
            const d = isDir(p);
            const f = getFile(p);
            const size = d ? 96 : bytes(f.text);
            const w = isWork(p) ? "rw-r--r--" : "r--r--r--";
            const mode = d ? (isWork(p) ? "drwxr-xr-x" : "dr-xr-xr-x") : (f.exec ? "-r-xr-xr-x" : "-" + w);
            return `${mode}  1 producer  channel9  ${String(size).padStart(5)} Nov 14 01:47 ${n}${d ? "/" : ""}`;
          }).join("\n");
        }
        if (one) return names.join("\n");
        return names.map((n) => n + (isDir((dir ? dir + "/" : "") + n) ? "/" : "")).join("  ");
      };
      const files = [];
      const dirs = [];
      targets.forEach((t) => {
        const r = resolve(t);
        if (!r || r.outside || !exists(r.path)) { errs.push(`ls: ${t}: No such file or directory`); return; }
        if (isDir(r.path)) dirs.push([t, r.path]); else files.push(t);
      });
      if (files.length) out.push(fmt(cwd, files.map((f) => f)).replace(/^/, ""));
      dirs.forEach(([t, p], i) => {
        const names = children(p).filter((n) => all || !n.startsWith("."));
        const head = dirs.length + files.length > 1 ? `${t}:\n` : "";
        const body = fmt(p, names);
        out.push(head + body);
        emit("list", p);
        if (i < dirs.length - 1) out.push("");
      });
      const text = out.filter((s, i) => s !== "" || i < out.length - 1).join("\n");
      return errs.length ? fail(errs.join("\n"), 1, withNl(text)) : ok(withNl(text));
    };

    CMDS.tree = (args) => {
      const start = resolve(args[0] || ".");
      if (!start || start.outside || !isDir(start.path)) return fail(`tree: ${args[0]}: No such directory`);
      const out = [args[0] || "."];
      let nd = 0;
      let nf = 0;
      const walk = (dir, prefix) => {
        const names = children(dir);
        names.forEach((n, i) => {
          const last = i === names.length - 1;
          const p = (dir ? dir + "/" : "") + n;
          out.push(`${prefix}${last ? "└── " : "├── "}${n}`);
          if (isDir(p)) { nd += 1; walk(p, prefix + (last ? "    " : "│   ")); } else nf += 1;
        });
      };
      walk(start.path, "");
      out.push("", `${nd} directories, ${nf} files`);
      return ok(out.join("\n") + "\n");
    };

    function catLike(name) {
      return (args, stdin) => {
        const {rest} = flagsOf(args, {});
        if (!rest.length) return ok(stdin || "");
        let out = "";
        const errs = [];
        rest.forEach((a) => {
          const r = readable(a, name);
          if (r.err) { errs.push(r.err); return; }
          out += withNl(r.file.text);
          emit("read", r.path);
        });
        return errs.length ? fail(errs.join("\n"), 1, out) : ok(out);
      };
    }
    CMDS.cat = catLike("cat");
    CMDS.less = catLike("less");
    CMDS.more = catLike("more");
    CMDS.bat = catLike("bat");

    function headTail(name) {
      return (args, stdin) => {
        const {rest, opts} = flagsOf(args, {valued: ["-n", "-c"], numeric: true});
        let n = opts["-n"] != null ? parseInt(String(opts["-n"]).replace(/^\+/, ""), 10) : 10;
        if (!Number.isFinite(n)) return fail(`${name}: invalid number of lines: '${opts["-n"]}'`);
        const fromStart = name === "tail" && String(opts["-n"] || "").startsWith("+");
        const take = (text) => {
          const ls = lines(text);
          if (name === "head") return ls.slice(0, n);
          if (fromStart) return ls.slice(Math.max(0, n - 1));
          return n === 0 ? [] : ls.slice(-n);
        };
        if (!rest.length) { const r = take(stdin || ""); return ok(r.length ? r.join("\n") + "\n" : ""); }
        const out = [];
        const errs = [];
        rest.forEach((a, i) => {
          const r = readable(a, name);
          if (r.err) { errs.push(r.err); return; }
          const text = textOf(r.file);
          emit("read", r.path);
          if (rest.length > 1) out.push(`${i ? "\n" : ""}==> ${a} <==`);
          out.push(...take(text));
        });
        const text = out.length ? out.join("\n") + "\n" : "";
        return errs.length ? fail(errs.join("\n"), 1, text) : ok(text);
      };
    }
    CMDS.head = headTail("head");
    CMDS.tail = headTail("tail");

    CMDS.wc = (args, stdin) => {
      const {flags, rest} = flagsOf(args, {});
      const pick = ["-l", "-w", "-c", "-m"].filter((f) => flags.has(f));
      const count = (t) => {
        const all = {"-l": (t.match(/\n/g) || []).length, "-w": (t.match(/\S+/g) || []).length, "-c": bytes(t), "-m": t.length};
        return (pick.length ? pick : ["-l", "-w", "-c"]).map((f) => String(all[f]).padStart(pick.length === 1 ? 0 : 7)).join(pick.length === 1 ? "" : " ");
      };
      if (!rest.length) return ok(count(stdin || "") + "\n");
      const out = [];
      const errs = [];
      rest.forEach((a) => {
        const r = readable(a, "wc");
        if (r.err) { errs.push(r.err); return; }
        const t = r.file.text;
        out.push(`${count(t)} ${a}`);
      });
      return errs.length ? fail(errs.join("\n"), 1, out.join("\n") + "\n") : ok(out.join("\n") + "\n");
    };

    CMDS.file = (args) => {
      if (!args.length) return fail("Usage: file FILE...");
      const out = args.map((a) => {
        const r = resolve(a);
        if (!r || r.outside || !exists(r.path)) return `${a}: cannot open (No such file or directory)`;
        if (isDir(r.path)) return `${a}: directory`;
        const f = getFile(r.path);
        if (/\.jsonl$/.test(a)) return `${a}: JSON Lines text data`;
        if (/\.json$/.test(a)) return `${a}: JSON text data`;
        if (/\.py$/.test(a)) return `${a}: Python script text executable, ASCII text`;
        return `${a}: ${f.text ? "ASCII text" : "empty"}`;
      });
      return ok(out.join("\n") + "\n");
    };

    // Translate grep's basic regular expressions to JavaScript.
    function toRegex(pattern, {extended, fixed, ignore}) {
      let src;
      if (fixed) src = pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      else if (extended) src = pattern;
      else {
        src = "";
        for (let i = 0; i < pattern.length; i += 1) {
          const ch = pattern[i];
          if (ch === "\\" && i + 1 < pattern.length) {
            const nx = pattern[i + 1];
            src += "|(){}+?".includes(nx) ? nx : "\\" + nx;
            i += 1;
          } else src += "|(){}+?".includes(ch) ? "\\" + ch : ch;
        }
      }
      src = src.replace(/\[\[:(alpha|digit|space|upper|lower|alnum):\]\]/g, (m, c) => ({alpha: "[A-Za-z]", digit: "\\d", space: "\\s", upper: "[A-Z]", lower: "[a-z]", alnum: "[A-Za-z0-9]"}[c]));
      try { return new RegExp(src, ignore ? "i" : ""); } catch (e) { return null; }
    }
    function walkFiles(p) {
      if (!isDir(p)) return [p];
      const out = [];
      children(p).forEach((n) => out.push(...walkFiles((p ? p + "/" : "") + n)));
      return out;
    }
    function searchCmd(name) {
      return (args, stdin) => {
        const rg = name === "rg";
        const {flags, rest, opts} = flagsOf(args, {valued: ["-e", "-m", "-A", "-B", "-C"]});
        let pattern = opts["-e"];
        const paths = rest.slice();
        if (pattern == null) pattern = paths.shift();
        if (pattern == null) return fail(rg ? "error: The following required arguments were not provided:\n    <PATTERN>\n\nUSAGE:\n    rg [OPTIONS] PATTERN [PATH ...]" : "usage: grep [-n -i -E -F -r -c -v -l] PATTERN [FILE...]", 2);
        const re = toRegex(pattern, {extended: rg || flags.has("-E") || flags.has("-P"), fixed: flags.has("-F"), ignore: flags.has("-i") || (rg && flags.has("-S") && pattern === pattern.toLowerCase())});
        if (!re) return fail(`${name}: invalid regular expression: ${pattern}`, 2);
        const recursive = rg || flags.has("-r") || flags.has("-R");
        const invert = flags.has("-v");
        const numbers = flags.has("-n") || (rg && !flags.has("-N"));
        const countOnly = flags.has("-c");
        const listOnly = flags.has("-l");
        const onlyMatch = flags.has("-o");
        const noName = flags.has("-h") || flags.has("--no-filename");
        const max = opts["-m"] ? parseInt(opts["-m"], 10) : Infinity;
        if (!paths.length) {
          if (stdin != null && !(rg && stdin === "")) {
            const hits = lines(stdin).map((l, i) => [i + 1, l]).filter(([, l]) => re.test(l) !== invert).slice(0, max);
            if (countOnly) return ok(`${hits.length}\n`);
            if (!hits.length) return {out: "", code: 1};
            return ok(hits.map(([n, l]) => (numbers ? `${n}:` : "") + (onlyMatch ? (l.match(re) || [""])[0] : l)).join("\n") + "\n");
          }
          if (rg) paths.push(".");
          else return fail("grep: no file given. Add a file or folder, for example: grep -rn -i \"lab\" evidence work", 2);
        }
        const errs = [];
        let targets = [];
        paths.forEach((p) => {
          const r = resolve(p);
          if (!r || r.outside || !exists(r.path)) { errs.push(`${name}: ${p}: No such file or directory${p === "work" ? " (create it first: mkdir -p work)" : ""}`); return; }
          if (isDir(r.path) && !recursive) { errs.push(`grep: ${p}: Is a directory (add -r to search inside it)`); return; }
          const all = walkFiles(r.path).map((fp) => [fp, p === "." ? shown(fp) : (isDir(r.path) ? `${p.replace(/\/$/, "")}/${fp.slice(r.path.length + (r.path ? 1 : 0))}` : p)]);
          targets = targets.concat(all);
        });
        const multi = targets.length > 1 || paths.some((p) => { const r = resolve(p); return r && !r.outside && isDir(r.path); });
        const out = [];
        let matched = false;
        targets.forEach(([fp, label]) => {
          const f = getFile(fp);
          if (!f) return;
          emit("read", fp);
          const hits = lines(f.text).map((l, i) => [i + 1, l]).filter(([, l]) => re.test(l) !== invert).slice(0, max);
          if (hits.length) matched = true;
          if (listOnly) { if (hits.length) out.push(label); return; }
          if (countOnly) { if (hits.length || !rg) out.push(multi && !noName ? `${label}:${hits.length}` : `${hits.length}`); return; }
          if (!hits.length) return;
          if (rg && multi && !noName) {
            if (out.length) out.push("");
            out.push(label);
            hits.forEach(([n, l]) => out.push((numbers ? `${n}:` : "") + (onlyMatch ? (l.match(re) || [""])[0] : l)));
            return;
          }
          hits.forEach(([n, l]) => out.push((multi && !noName ? `${label}:` : "") + (numbers ? `${n}:` : "") + (onlyMatch ? (l.match(re) || [""])[0] : l)));
        });
        const text = out.length ? out.join("\n") + "\n" : "";
        emit("search", pattern, paths, text);
        if (errs.length) return fail(errs.join("\n"), 2, text);
        return matched || countOnly ? ok(text) : {out: text, code: 1};
      };
    }
    CMDS.grep = searchCmd("grep");
    CMDS.egrep = (args, stdin) => CMDS.grep(["-E", ...args], stdin);
    CMDS.rg = searchCmd("rg");

    CMDS.sed = (args, stdin) => {
      const {flags, rest} = flagsOf(args, {});
      const script = rest[0];
      const file = rest[1];
      const usage = "sed: this room understands  sed -n 'START,ENDp' FILE  and  sed -n '/pattern/p' FILE";
      if (!script) return fail(usage);
      let text = stdin || "";
      if (file) {
        const r = readable(file, "sed");
        if (r.err) return fail(r.err);
        text = r.file.text;
        emit("read", r.path);
      }
      const ls = lines(text);
      let m = /^(\d+|\$)(?:,(\d+|\$))?p$/.exec(script);
      if (m && flags.has("-n")) {
        const a = m[1] === "$" ? ls.length : parseInt(m[1], 10);
        const b = m[2] == null ? a : m[2] === "$" ? ls.length : parseInt(m[2], 10);
        const sel = ls.slice(Math.max(0, a - 1), Math.max(0, b));
        return ok(sel.length ? sel.join("\n") + "\n" : "");
      }
      m = /^\/(.+)\/p$/.exec(script);
      if (m && flags.has("-n")) {
        const re = toRegex(m[1], {extended: flags.has("-E") || flags.has("-r")});
        if (!re) return fail(`sed: invalid pattern: ${m[1]}`);
        const sel = ls.filter((l) => re.test(l));
        return ok(sel.length ? sel.join("\n") + "\n" : "");
      }
      if (/^\d+,\d+p$/.test(script) && !flags.has("-n")) return fail(`${usage}\n(without -n, sed prints every line as well. Add -n.)`);
      return fail(usage);
    };

    CMDS.diff = (args) => {
      const {flags, rest} = flagsOf(args, {});
      if (rest.length !== 2) return fail("diff: usage: diff -u FILE_A FILE_B", 2);
      const read = (a) => {
        const r = readable(a, "diff");
        if (r.err) return r;
        emit("read", r.path);
        return {text: r.file.text};
      };
      const A = read(rest[0]);
      const B = read(rest[1]);
      if (A.err || B.err) return fail(A.err || B.err, 2);
      emit("diff", readable(rest[0], "diff").path, readable(rest[1], "diff").path);
      const a = lines(A.text);
      const b = lines(B.text);
      if (a.join("\n") === b.join("\n")) return ok("");
      const ops = lcsDiff(a, b);
      if (!flags.has("-u")) {
        const out = [];
        ops.forEach((o) => { if (o[0] === "-") out.push("< " + o[1]); else if (o[0] === "+") out.push("> " + o[1]); });
        return {out: out.join("\n") + "\n", code: 1};
      }
      return {out: unified(ops, rest[0], rest[1]), code: 1};
    };
    function lcsDiff(a, b) {
      const n = a.length;
      const m = b.length;
      if (n * m > 400000) return a.map((l) => ["-", l]).concat(b.map((l) => ["+", l]));
      const dp = Array.from({length: n + 1}, () => new Uint16Array(m + 1));
      for (let i = n - 1; i >= 0; i -= 1) for (let j = m - 1; j >= 0; j -= 1) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      const ops = [];
      let i = 0;
      let j = 0;
      while (i < n && j < m) {
        if (a[i] === b[j]) { ops.push([" ", a[i]]); i += 1; j += 1; }
        else if (dp[i + 1][j] >= dp[i][j + 1]) { ops.push(["-", a[i]]); i += 1; }
        else { ops.push(["+", b[j]]); j += 1; }
      }
      while (i < n) { ops.push(["-", a[i]]); i += 1; }
      while (j < m) { ops.push(["+", b[j]]); j += 1; }
      return ops;
    }
    function unified(ops, na, nb) {
      const out = [`--- ${na}`, `+++ ${nb}`];
      const ctx = 3;
      let k = 0;
      let ai = 1;
      let bi = 1;
      const pos = ops.map((o) => { const p = [ai, bi]; if (o[0] !== "+") ai += 1; if (o[0] !== "-") bi += 1; return p; });
      while (k < ops.length) {
        while (k < ops.length && ops[k][0] === " ") k += 1;
        if (k >= ops.length) break;
        let start = Math.max(0, k - ctx);
        let end = k;
        while (end < ops.length) {
          if (ops[end][0] !== " ") { end += 1; continue; }
          let run = end;
          while (run < ops.length && ops[run][0] === " ") run += 1;
          if (run >= ops.length || run - end > ctx * 2) { end = Math.min(ops.length, end + ctx); break; }
          end = run;
        }
        const hunk = ops.slice(start, end);
        const aCount = hunk.filter((o) => o[0] !== "+").length;
        const bCount = hunk.filter((o) => o[0] !== "-").length;
        const [as, bs] = pos[start];
        out.push(`@@ -${aCount ? as : as - 1},${aCount} +${bCount ? bs : bs - 1},${bCount} @@`);
        hunk.forEach((o) => out.push(o[0] + o[1]));
        k = end;
      }
      return out.join("\n") + "\n";
    }

    // ---------- jq ----------
    CMDS.jq = (args, stdin) => {
      const flags = new Set();
      const env = {ENV: {}};
      const rest = [];
      for (let i = 0; i < args.length; i += 1) {
        const a = args[i];
        if (a === "--arg" || a === "--argjson") {
          if (args[i + 2] == null) return fail(`jq: ${a} takes two parameters (e.g. ${a} name value)`, 2);
          if (a === "--arg") env[args[i + 1]] = args[i + 2];
          else { try { env[args[i + 1]] = JSON.parse(args[i + 2]); } catch (e) { return fail(`jq: Invalid JSON text passed to --argjson`, 2); } }
          i += 2;
        } else if (/^--(compact-output|raw-output|slurp|null-input|exit-status|sort-keys|monochrome-output|color-output|join-output)$/.test(a)) {
          flags.add({"--compact-output": "c", "--raw-output": "r", "--slurp": "s", "--null-input": "n", "--exit-status": "e", "--sort-keys": "S", "--monochrome-output": "M", "--color-output": "C", "--join-output": "j"}[a]);
        } else if (/^-[a-zA-Z]+$/.test(a) && rest.length === 0) {
          for (const ch of a.slice(1)) {
            if (!"crsneSMCj".includes(ch)) return fail(`jq: Unknown option: ${a}\nUse jq --help for help with command-line options,
or see the jq manpage.`, 2);
            flags.add(ch);
          }
        } else if (a === "--help" || a === "-h") {
          return ok("Usage:\tjq [OPTIONS] FILTER [FILES...]\n\n  -c   compact output, one value per line\n  -r   raw strings (no quotes)\n  -s   read every input into one array\n  -n   use null as the single input\n  --arg NAME VALUE   set $NAME to the string VALUE\n\nExample:  jq -c 'select(.run_id == \"RUN-000\")' evidence/events.jsonl\n");
        } else rest.push(a);
      }
      if (!rest.length) return fail("Usage:\tjq [OPTIONS] FILTER [FILES...]\nExample:  jq -c 'select(.kind == \"source_loaded\")' evidence/events.jsonl\n(Keep the filter in single quotes.)", 2);
      const [filter, ...files] = rest;
      let tree;
      try { tree = jqParse(filter); } catch (e) {
        if (!(e instanceof JqError)) throw e;
        let tip = "";
        if (/[^=!<>]=[^=]/.test(filter)) tip = "\n(To compare two values in jq, use == with two equals signs.)";
        if (/\/0 is not defined/.test(e.message) && !/'/.test(filter) && /[A-Z]{2,}-?\d|[A-Z]{3,}/.test(filter)) {
          tip = "\n(Looks like the quotes around a value went missing. Put the whole filter in single quotes,\n and the value in double quotes:  jq -c 'select(.run_id == \"RUN-000\")' FILE)";
        }
        return fail(`jq: error: ${e.message} at <top-level>, line 1:\n${filter}\njq: 1 compile error${tip}`, 3);
      }
      // Inputs: each file (or stdin) is a stream of JSON values.
      const inputs = [];
      const sources = files.length ? files : [null];
      for (const f of sources) {
        let text;
        let label = "<stdin>";
        if (f === null) {
          if (stdin == null && !flags.has("n")) return fail("jq: no input. Give a file, for example:  jq . evidence/source-manifest.json", 2);
          text = stdin || "";
        } else {
          const r = readable(f, "jq");
          if (r.err) return fail(`jq: error: Could not open ${f}: No such file or directory`, 2);
          text = textOf(r.file);
          label = f;
          emit("read", r.path);
        }
        if (flags.has("n")) continue;
        const [values, bad] = C.jsonStream(text);
        values.forEach((v) => inputs.push([v, label]));
        if (bad) {
          const out = runJq(tree, inputs, flags, env);
          return {out: out.out, err: [out.err, `jq: error (at ${label}:${bad}): Cannot parse the input as JSON. (Is this a JSON file?)`].filter(Boolean).join("\n"), code: 2};
        }
      }
      const res = runJq(tree, flags.has("n") ? [[null, "<null>"]] : inputs, flags, env);
      if (/RUN-XXX/i.test(filter)) res.err = [res.err, "(room note: replace RUN-XXX with the run ID you found in step 2, keeping the double quotes around it)"].filter(Boolean).join("\n");
      emit("jq", filter, files, res.out);
      return res;
    };
    function runJq(tree, inputs, flags, env) {
      const outs = [];
      let err = "";
      let last = null;
      const feed = flags.has("s") ? [[inputs.map((x) => x[0]), inputs.length ? inputs[0][1] : "<stdin>"]] : inputs;
      for (let n = 0; n < feed.length; n += 1) {
        const [v, label] = feed[n];
        try { jqEval(tree, v, env).forEach((o) => { outs.push(o); last = o; }); } catch (e) {
          if (!(e instanceof JqError)) throw e;
          err = `jq: error (at ${label}:${n + 1}): ${e.message}`;
          break;
        }
      }
      const sortKeys = (x) => (Array.isArray(x) ? x.map(sortKeys) : x && typeof x === "object" ? Object.keys(x).sort().reduce((o, k) => { o[k] = sortKeys(x[k]); return o; }, {}) : x);
      const show = (o) => {
        if (flags.has("S")) o = sortKeys(o);
        if ((flags.has("r") || flags.has("j")) && typeof o === "string") return o;
        return flags.has("c") ? JSON.stringify(o) : JSON.stringify(o, null, 2);
      };
      const out = outs.map(show).join(flags.has("j") ? "" : "\n") + (outs.length && !flags.has("j") ? "\n" : "");
      let code = err ? 5 : 0;
      if (!err && flags.has("e")) code = last === null || last === false ? 1 : outs.length ? 0 : 4;
      return {out, err, code};
    }

    // ---------- sort, uniq, cut ----------
    function inputText(name, args, stdin) {
      if (!args.length) return {text: stdin || ""};
      let text = "";
      for (const a of args) {
        const r = readable(a, name);
        if (r.err) return {err: r.err};
        emit("read", r.path);
        text += withNl(textOf(r.file));
      }
      return {text};
    }
    CMDS.sort = (args, stdin) => {
      const {flags, rest} = flagsOf(args, {valued: ["-k", "-t"]});
      const src = inputText("sort", rest, stdin);
      if (src.err) return fail(src.err, 2);
      let ls = lines(src.text).sort((a, b) => (flags.has("-n") ? parseFloat(a) - parseFloat(b) : a < b ? -1 : a > b ? 1 : 0));
      if (flags.has("-r")) ls.reverse();
      if (flags.has("-u")) ls = ls.filter((l, i) => i === 0 || l !== ls[i - 1]);
      return ok(ls.length ? ls.join("\n") + "\n" : "");
    };
    CMDS.uniq = (args, stdin) => {
      const {flags, rest} = flagsOf(args, {});
      const src = inputText("uniq", rest, stdin);
      if (src.err) return fail(src.err);
      const groups = [];
      lines(src.text).forEach((l) => { const g = groups[groups.length - 1]; if (g && g[0] === l) g[1] += 1; else groups.push([l, 1]); });
      const out = groups.map(([l, n]) => (flags.has("-c") ? `${String(n).padStart(7)} ${l}` : l));
      return ok(out.length ? out.join("\n") + "\n" : "");
    };
    CMDS.cut = (args, stdin) => {
      const {rest, opts} = flagsOf(args, {valued: ["-f", "-d", "-c"]});
      if (!opts["-f"]) return fail("cut: this room understands  cut -f N [-d C] FILE  (fields are tab-separated by default)");
      const delim = opts["-d"] != null ? opts["-d"] : "\t";
      const want = new Set();
      String(opts["-f"]).split(",").forEach((p) => {
        const m = /^(\d*)-(\d*)$/.exec(p);
        if (m) { for (let i = parseInt(m[1] || "1", 10); i <= parseInt(m[2] || "50", 10); i += 1) want.add(i); } else want.add(parseInt(p, 10));
      });
      const src = inputText("cut", rest, stdin);
      if (src.err) return fail(src.err);
      const out = lines(src.text).map((l) => (l.includes(delim) ? l.split(delim).filter((_, i) => want.has(i + 1)).join(delim) : l));
      return ok(out.length ? out.join("\n") + "\n" : "");
    };

    CMDS.echo = (args) => {
      let a = args.slice();
      let nl = true;
      if (a[0] === "-n") { nl = false; a = a.slice(1); }
      if (a[0] === "-e") a = a.slice(1);
      return ok(a.join(" ") + (nl ? "\n" : ""));
    };
    CMDS.printf = (args) => ok((args[0] || "").replace(/\\n/g, "\n").replace(/%s/g, () => args[1] || ""));

    CMDS.mkdir = (args) => {
      const {flags, rest} = flagsOf(args, {});
      if (!rest.length) return fail("mkdir: missing operand\nTry: mkdir -p work");
      const errs = [];
      rest.forEach((a) => {
        const r = resolve(a);
        if (!r || r.outside) { errs.push(`mkdir: ${a}: stay inside the room folder`); return; }
        if (isDir(r.path)) { if (!flags.has("-p")) errs.push(`mkdir: ${a}: File exists`); return; }
        if (!isWork(r.path)) { errs.push(`mkdir: ${a}: Permission denied (only work/ is writable in this room)`); return; }
        if (getFile(r.path)) { errs.push(`mkdir: ${a}: File exists`); return; }
        const parents = dirsOf(r.path).filter((d) => !isDir(d));
        if (parents.length && !flags.has("-p")) { errs.push(`mkdir: ${a}: No such file or directory`); return; }
        parents.forEach((d) => workDirs.add(d));
        workDirs.add(r.path);
        emit("mkdir", r.path);
      });
      return errs.length ? fail(errs.join("\n")) : ok("");
    };
    CMDS.touch = (args) => {
      const errs = [];
      args.filter((a) => !a.startsWith("-")).forEach((a) => {
        const r = resolve(a);
        if (!r || r.outside) { errs.push(`touch: ${a}: stay inside the room folder`); return; }
        if (getFile(r.path) || isDir(r.path)) return;
        const e = writeFile(r.path, "");
        if (e) errs.push("touch: " + e);
      });
      return errs.length ? fail(errs.join("\n")) : ok("");
    };
    CMDS.cp = (args) => {
      const {rest} = flagsOf(args, {});
      if (rest.length !== 2) return fail("usage: cp SOURCE DEST   (for example: cp findings.example.json work/finding.json)");
      const src = readable(rest[0], "cp");
      if (src.err) return fail(src.err);
      let d = resolve(rest[1]);
      if (!d || d.outside) return fail(`cp: ${rest[1]}: stay inside the room folder`);
      if (isDir(d.path)) d = {path: `${d.path ? d.path + "/" : ""}${src.path.split("/").pop()}`};
      const f = src.file;
      const e = writeFile(d.path, f.text, "text");
      if (e) return fail("cp: " + e);
      emit("copy", src.path, d.path);
      return ok("");
    };
    CMDS.mv = (args) => {
      const {rest} = flagsOf(args, {});
      if (rest.length !== 2) return fail("usage: mv SOURCE DEST");
      const s = resolve(rest[0]);
      if (!s || s.outside || !getFile(s.path)) return fail(`mv: ${rest[0]}: No such file or directory`);
      if (!canWrite(s.path)) return fail(`mv: ${rest[0]}: Permission denied (the evidence is read-only; use cp to make a copy in work/)`);
      let d = resolve(rest[1]);
      if (!d || d.outside) return fail(`mv: ${rest[1]}: stay inside the room folder`);
      if (isDir(d.path)) d = {path: `${d.path}/${s.path.split("/").pop()}`};
      const f = work[s.path];
      const e = writeFile(d.path, f.text, f.kind, f);
      if (e) return fail("mv: " + e);
      if (d.path !== s.path) { delete work[s.path]; emit("remove", s.path); }
      return ok("");
    };
    CMDS.rm = (args) => {
      const {flags, rest} = flagsOf(args, {});
      if (!rest.length) return fail("usage: rm [-r] PATH");
      const errs = [];
      rest.forEach((a) => {
        const r = resolve(a);
        if (!r || r.outside || !exists(r.path)) { if (!flags.has("-f")) errs.push(`rm: ${a}: No such file or directory`); return; }
        if (!isWork(r.path)) { errs.push(`rm: ${a}: Permission denied (the evidence is read-only)`); return; }
        if (isDir(r.path)) {
          if (!flags.has("-r") && !flags.has("-R")) { errs.push(`rm: ${a}: is a directory (use rm -r)`); return; }
          Object.keys(work).forEach((p) => { if (p === r.path || p.startsWith(r.path + "/")) delete work[p]; });
          [...workDirs].forEach((p) => { if (p === r.path || p.startsWith(r.path + "/")) workDirs.delete(p); });
          if (cwd === r.path || cwd.startsWith(r.path + "/")) cwd = "";
        } else delete work[r.path];
        emit("remove", r.path);
      });
      return errs.length ? fail(errs.join("\n")) : ok("");
    };
    CMDS.rmdir = (args) => {
      const r = resolve(args[0] || "");
      if (!args[0] || !r || r.outside || !isDir(r.path)) return fail(`rmdir: ${args[0] || ""}: No such directory`);
      if (!isWork(r.path)) return fail(`rmdir: ${args[0]}: Permission denied`);
      if (children(r.path).length) return fail(`rmdir: ${args[0]}: Directory not empty`);
      workDirs.delete(r.path);
      return ok("");
    };

    function editor(name) {
      return (args) => {
        const a = args.filter((x) => !x.startsWith("-") && !x.startsWith("+"))[0];
        if (!a) return fail(`${name}: give a file to edit, for example:  ${name} work/finding.json`);
        const r = resolve(a);
        if (!r || r.outside) return fail(`${name}: ${a}: stay inside the room folder`);
        if (isDir(r.path)) return fail(`${name}: ${a}: Is a directory`);
        if (!isWork(r.path)) {
          if (!getFile(r.path)) return fail(`${name}: ${a}: No such file or directory`);
          emit("read", r.path);
          emit("edit", r.path, true);
          return ok(`Opened ${a} read-only in the editor panel below. Save a copy in work/ to change it.\n`);
        }
        const parent = r.path.split("/").slice(0, -1).join("/");
        if (!isDir(parent)) return fail(`${name}: ${a}: No such file or directory (create the folder first: mkdir -p work)`);
        emit("edit", r.path, false);
        return ok(`Opened ${a} in the editor panel below. Save with Ctrl+S (Cmd+S on a Mac) or the Save button.\n`);
      };
    }
    ["nano", "vim", "vi", "code", "edit", "open", "pico", "emacs", "gedit", "notepad"].forEach((n) => { CMDS[n] = editor(n); });

    // ---------- python3 check.py / room.py / -m json.tool ----------
    const fsView = {read: (p) => { const f = getFile(p); return f ? f.text : null; }};
    const T = CASE.text;
    function checkPy(args) {
      const opt = {finding: CASE.finding_path, run: CASE.trail_path};
      let hint = null;
      let transfer = null;
      const usage = "usage: check.py [-h] [--finding FINDING] [--run RUN] [--hint {1,2,3}] [--transfer FILE]";
      for (let i = 0; i < args.length; i += 1) {
        let a = args[i];
        let v;
        if (a.includes("=")) { [a, v] = [a.slice(0, a.indexOf("=")), a.slice(a.indexOf("=") + 1)]; }
        if (a === "-h" || a === "--help") {
          return ok(`${usage}\n\nCheck your finding before Channel Nine goes back on air.\n\noptions:\n  -h, --help         show this help message and exit\n  --finding FINDING  your finding (JSON)\n  --run RUN          the run you extracted (JSON lines)\n  --hint {1,2,3}     show a hint\n  --transfer FILE    check the transfer question answer\n`);
        }
        const key = {"--finding": "finding", "--run": "run", "--hint": "hint", "--transfer": "transfer"}[a];
        if (!key) return fail(`${usage}\ncheck.py: error: unrecognized arguments: ${args.slice(i).join(" ")}`, 2);
        if (v == null) { v = args[i + 1]; i += 1; }
        if (v == null) return fail(`${usage}\ncheck.py: error: argument ${a}: expected one argument`, 2);
        if (key === "hint") {
          if (!["1", "2", "3"].includes(v)) return fail(`${usage}\ncheck.py: error: argument --hint: invalid choice: '${v}' (choose from 1, 2, 3)`, 2);
          hint = Number(v);
        } else if (key === "transfer") transfer = v;
        else opt[key] = v;
      }
      if (hint) {
        emit("hint", hint);
        return ok(`\nHINT ${hint}\n${CASE.hints[String(hint)].map((l) => (l ? "  " + l : "")).join("\n")}\n\n`);
      }
      // check.py resolves paths from the room folder, wherever you run it from.
      const fromRoom = (p) => (p.startsWith("/") || p.startsWith("~") ? (resolve(p) || {}).path || p : p);
      const paths = {finding: fromRoom(opt.finding), run: fromRoom(opt.run)};
      const r = C.evaluate(fsView, paths.finding, paths.run);
      if (transfer) {
        if (!r.verified) return fail("\nFinish the main finding first: python3 check.py --finding work/finding.json\n", 1);
        const [status, note] = C.checkTransfer(fsView, fromRoom(transfer));
        emit("transfer", status, note, r);
        if (status === "pass") {
          const chars = C.flagChars(r);
          chars.transfer = C.transferChar(chars);
          return ok(`\n${T.transfer_done.join("\n")}\n\n  YOUR FLAG: ${C.flagString(chars)}\n\n`);
        }
        return {out: `\n  ${status === "todo" ? "[ -- ]" : "[FIX ]"} Transfer question\n         ${note}\n\n`, code: 1};
      }
      emit("check", r, paths);
      let out = C.reportLines(r).join("\n") + "\n";
      if (r.verified) {
        out += `\n${T.verified.join("\n")}\n\n${T.debrief.join("\n")}\n\n${T.transfer.join("\n")}\n\n`;
        return ok(out);
      }
      out += r.parts.some((p) => p.status === "fail")
        ? "\n  Channel Nine stays muted. Fix the items marked [FIX ] and run this again.\n"
        : "\n  Channel Nine stays muted. Nothing is wrong so far: [ -- ] marks what is still to do.\n  Carry on with the next step.\n";
      out += "  Stuck? python3 check.py --hint 1\n\n";
      return {out, code: 1};
    }
    function roomPy(args) {
      const sub = args.filter((a) => a !== "--plain")[0] || "";
      if (sub === "commands") return ok(COMMANDS_REF);
      if (sub === "guide" || sub === "explain" || sub === "steps") return guidePy(args.filter((a) => a !== "--plain")[1]);
      if (sub === "hint") {
        const n = args.filter((a) => a !== "--plain")[1];
        if (!["1", "2", "3"].includes(n)) return fail("Usage: python3 room.py hint 1   (or 2, or 3)");
        return checkPy(["--hint", n]);
      }
      if (sub === "status") {
        const r = C.evaluate(fsView);
        const done = r.parts.filter((p) => p.status === "pass").length;
        const out = ["", "  CHANNEL NINE - STUDIO STATUS", `   Feed      ${r.verified ? "CLEARED: ready to resume" : "MUTED (dead air)"}`, `   Queue     ${r.verified ? "AIR-031 ready" : "held draft queued"}`, ""];
        r.parts.forEach((p) => out.push(`   ${{pass: "[x]", fail: "[!]", todo: "[ ]"}[p.status]} ${p.label}`));
        out.push("", `   ${done} of ${r.parts.length} checks passed.`, "");
        return ok(out.join("\n") + "\n");
      }
      if (sub === "brief" || sub === "case" || sub === "briefing") return CMDS.brief();
      if (sub === "web" || sub === "studio") return ok("The studio is already on this page: scroll down to the Channel Nine booth, below the desk checklist.\n");
      if (!sub) {
        return ok("\n  DEAD AIR ON CHANNEL NINE\n  The mic is muted. The wrong message is still queued.\n\n  Glasswater - Channel Nine - Sat 14 Nov, 01:47\n  Cue, the station's AI production assistant, queued a script that reopens a closed vote.\n  Mara muted the feed. Find what changed Cue's draft.\n\n  START HERE\n   python3 room.py guide 1         step 1: the goal, the commands, and what each part means\n   brief                           the case file: every evidence file with its ID\n   ls -1 evidence                  your first command\n\n  WHEN YOU'RE READY TO CHECK\n   python3 check.py --finding work/finding.json\n\n");
      }
      return fail(`room.py: unknown command '${sub}'. Try: guide 1, brief, status, commands, hint 1`);
    }
    // brief (and python3 room.py brief): the case file, the same notes as the Case file panel.
    function briefText() {
      const G = typeof window !== "undefined" ? window.C9_GUIDE : null;
      if (!G || !G.case) return null;
      const C = G.case;
      const out = ["", "  CHANNEL NINE - CASE FILE", ""];
      C.story.forEach((t) => out.push(...wrapText(t, "  ", 62)));
      out.push("", ...wrapText(`OBJECTIVE  ${C.mission}`, "  ", 62), "", "  EVIDENCE ON THE DESK (ID, file, what it is)");
      const names = Object.keys(base).filter((p) => p.startsWith("evidence/")).map((p) => p.slice(9)).sort();
      C.evidence.forEach(([prefix, what]) => names.filter((n) => n === prefix || n.startsWith(prefix + "-")).forEach((n) => {
        const m = n.match(/-([A-Z]+-\d+)\.[a-z]+$/);
        out.push(`   ${(m ? m[1] : "-").padEnd(10)} evidence/${n}`);
        out.push(...wrapText(what, "      ", 62));
      }));
      out.push("", ...wrapText(C.id_note, "  ", 62), "", "  YOUR FINDING: WHICH ID GOES WHERE");
      const finding = G.steps.find((g) => g.fields);
      finding.fields.forEach(([k, v]) => { out.push(`   ${k}`); out.push(...wrapText(v, "      ", 62)); });
      out.push("", "  WHO'S WHO");
      C.people.forEach(([k, v]) => out.push(...wrapText(`${k}: ${v}`, "   ", 62)));
      out.push("", "  Any step again: python3 room.py guide N   (N from 1 to 8)", "");
      return out.join("\n") + "\n";
    }
    CMDS.brief = () => { const t = briefText(); return t ? ok(t) : fail("brief: the case file is not available here. Read BRIEFING.md instead."); };
    CMDS.briefing = CMDS.brief;
    CMDS.casefile = CMDS.brief;
    // python3 room.py guide [N]: the same step guide as the real room.py, from js/guide.js.
    function wrapText(text, indent, width) {
      const words = String(text).split(/\s+/);
      const lines = [];
      let line = indent;
      words.forEach((w) => {
        if (line.trim() && (line + w).length > width) { lines.push(line.replace(/\s+$/, "")); line = indent; }
        line += w + " ";
      });
      if (line.trim()) lines.push(line.replace(/\s+$/, ""));
      return lines;
    }
    function guidePy(which) {
      const G = typeof window !== "undefined" ? window.C9_GUIDE : null;
      if (!G) return fail("room.py: the step guide is not available here. Read BRIEFING.md instead.");
      let steps = G.steps.filter((g) => g.key !== "capture");
      if (which != null) {
        steps = steps.filter((g) => String(g.n) === which);
        if (!steps.length) return fail("Usage: python3 room.py guide 1   (a step from 1 to 8, or no number for all of them)");
      }
      const out = [];
      steps.forEach((g) => {
        out.push("", `  STEP ${g.n} - ${g.title.toUpperCase()}`, ...wrapText(g.goal, "  ", 78));
        (g.steps || []).forEach((t, i) => out.push(...wrapText(`${i + 1}. ${t}`, "   ", 78)));
        g.commands.forEach((c, i) => {
          out.push("", `  ${g.n}.${i + 1}  ${c.say}${c.optional ? "  (optional)" : ""}`, `      $ ${c.cmd}`, "      What each part means:");
          c.parts.forEach(([part, meaning]) => {
            out.push(`        ${part}`);
            out.push(...wrapText(meaning, "            ", 78));
          });
          out.push(...wrapText(`Why: ${c.why}`, "      ", 78), ...wrapText(`Look for: ${c.look}`, "      ", 78));
        });
        if (g.fields) {
          out.push("", "  Which ID goes where");
          g.fields.forEach(([k, v]) => out.push(...wrapText(`${k}: ${v}`, "      ", 78)));
        }
        out.push("", ...wrapText(`Done when: ${g.done}`, "  ", 78));
        if (which != null && g.n < 8) out.push(`  Next: python3 room.py guide ${g.n + 1}`);
      });
      return ok(out.join("\n") + "\n\n");
    }
    CMDS.python3 = (args) => {
      if (!args.length) return fail("This terminal can't open an interactive Python prompt. Run a script instead, for example:\n  python3 check.py --finding work/finding.json");
      if (args[0] === "--version" || args[0] === "-V") return ok("Python 3.13.7\n");
      if (args[0] === "-m" && args[1] === "json.tool") {
        const a = args[2];
        if (!a) return fail("Usage here: python3 -m json.tool FILE");
        const r = readable(a, "json.tool");
        if (r.err) return fail(r.err);
        try {
          return ok(JSON.stringify(JSON.parse(textOf(r.file) || ""), null, 4) + "\n");
        } catch (e) {
          return fail(`Expecting a valid JSON document: ${String(e.message).replace(/^JSON\.parse: /, "")}`);
        }
      }
      if (args[0] === "-c" || args[0] === "-m") return fail("This terminal only runs the room's scripts: check.py and room.py.");
      const script = resolve(args[0]);
      const name = script && !script.outside ? script.path : "";
      if (name === "check.py") return checkPy(args.slice(1));
      if (name === "room.py") return roomPy(args.slice(1));
      if (script && !script.outside && getFile(script.path)) return fail(`python3: this simulation only runs check.py and room.py`);
      return fail(`python3: can't open file '${ROOM_ABS}/${cwd ? cwd + "/" : ""}${args[0]}': [Errno 2] No such file or directory${cwd ? "\n(check.py lives in the room folder: run cd .. first)" : ""}`, 2);
    };
    CMDS.python = CMDS.python3;
    CMDS.py = CMDS.python3;
    CMDS["./check.py"] = (args) => (cwd ? fail("bash: ./check.py: No such file or directory", 127) : checkPy(args));
    CMDS["./room.py"] = (args) => (cwd ? fail("bash: ./room.py: No such file or directory", 127) : roomPy(args));

    const NAMES = Object.keys(CMDS).filter((n) => !n.startsWith("./")).sort();

    // ------------------------------------------------------------ running a line
    function runStage(stage, stdin) {
      const [name, ...args] = stage.argv.map((a) => a.split("$?").join(String(lastCode)));
      if (!name) return ok(stdin || "");
      const fn = Object.prototype.hasOwnProperty.call(CMDS, name) ? CMDS[name] : null;
      let input = stdin;
      if (stage.inFile) {
        const r = readable(stage.inFile, "bash");
        if (r.err) return fail(r.err.replace(/^bash: /, "bash: "));
        input = textOf(r.file) || "";
      }
      if (!fn) {
        const near = NAMES.find((n) => n.length > 2 && (n.startsWith(name.slice(0, 3)) || name.startsWith(n)));
        return fail(`${name}: command not found${near ? `. Did you mean: ${near}?` : ""}\nType help to see what works in this terminal.`, 127);
      }
      let res;
      try { res = fn(args, input); } catch (e) { res = fail(`${name}: something went wrong in the simulation (${e.message})`); }
      if (stage.out === "/dev/null") return {out: "", err: res.err, code: res.code};
      if (stage.out != null) {
        const r = resolve(stage.out);
        if (!r || r.outside) return fail(`bash: ${stage.out}: stay inside the room folder`);
        const prev = stage.append && getFile(r.path) ? getFile(r.path).text : "";
        const e = writeFile(r.path, prev + (res.out || ""));
        if (e) return fail(`bash: ${e}`, 1);
        return {out: "", err: res.err, code: res.code};
      }
      return res;
    }
    function run(line) {
      const trimmed = line.trim();
      if (trimmed) {
        if (history[history.length - 1] !== trimmed) history.push(trimmed);
        if (history.length > 200) history = history.slice(-200);
      }
      emit("command", trimmed);
      const parsed = parse(trimmed);
      if (parsed.error) return [{err: `bash: ${parsed.error}`, code: 2}];
      const results = [];
      let last = 0;
      for (const pipe of parsed.chain) {
        if (pipe.join === "&&" && last !== 0) continue;
        if (pipe.join === "||" && last === 0) continue;
        let stdin = null;
        let res = ok("");
        const errs = [];
        pipe.stages.forEach((st, i) => {
          res = runStage(st, stdin);
          if (res.err) errs.push(res.err);
          stdin = res.out || "";
          if (i < pipe.stages.length - 1 && st.out != null) stdin = "";
        });
        results.push({out: res.out || "", err: errs.join("\n"), code: res.code});
        last = res.code;
        lastCode = res.code || 0;
      }
      return results;
    }

    // ------------------------------------------------------------ completion
    function complete(line) {
      const m = /(^|[\s|;&<>]+)([^\s|;&<>]*)$/.exec(line);
      const word = m ? m[2] : "";
      const before = line.slice(0, line.length - word.length);
      const firstWord = !before.trim() || /[|;&]\s*$/.test(before);
      let options;
      if (firstWord && !word.includes("/")) {
        options = NAMES.filter((n) => n.startsWith(word)).map((n) => n + " ");
      } else {
        const idx = word.lastIndexOf("/");
        const dirPart = idx >= 0 ? word.slice(0, idx + 1) : "";
        const r = dirPart ? resolve(dirPart) : {path: cwd};
        if (!r || r.outside || !isDir(r.path)) return {line, options: []};
        const stem = word.slice(idx + 1);
        options = children(r.path).filter((n) => n.startsWith(stem)).map((n) => dirPart + n + (isDir((r.path ? r.path + "/" : "") + n) ? "/" : " "));
      }
      if (!options.length) return {line, options: []};
      if (options.length === 1) return {line: before + options[0], options: []};
      let common = options[0];
      options.forEach((o) => { while (!o.startsWith(common)) common = common.slice(0, -1); });
      return {line: before + (common.length > word.length ? common : word), options: options.map((o) => o.trim().split("/").filter(Boolean).pop() + (o.endsWith("/") ? "/" : ""))};
    }

    // ------------------------------------------------------------ state
    function serialize() {
      return {work, dirs: [...workDirs], cwd, history: history.slice(-100)};
    }
    function restore(s) {
      work = {};
      workDirs = new Set();
      cwd = "";
      history = [];
      if (!s || typeof s !== "object") return;
      if (s.work && typeof s.work === "object") {
        Object.entries(s.work).forEach(([p, f]) => {
          if (typeof p === "string" && isWork(p) && f && typeof f.text === "string" && bytes(f.text) <= MAX_FILE) {
            work[p] = {kind: "text", text: f.text};
          }
        });
      }
      if (Array.isArray(s.dirs)) s.dirs.forEach((d) => { if (typeof d === "string" && isWork(d)) workDirs.add(d); });
      Object.keys(work).forEach((p) => dirsOf(p).forEach((d) => workDirs.add(d)));
      if (typeof s.cwd === "string" && isDir(s.cwd)) cwd = s.cwd;
      if (Array.isArray(s.history)) history = s.history.filter((h) => typeof h === "string").slice(-100);
    }

    return {
      run, complete, serialize, restore,
      prompt: () => `producer@channel9:${HOME}${cwd ? "/" + cwd : ""}$`,
      history: () => history.slice(),
      read: (p) => getFile(p),
      write: (p, text) => writeFile(p, text),
      isDir, exists, canWrite, children,
      fs: fsView,
      workFiles: () => Object.keys(work).sort(),
      evaluate: () => C.evaluate(fsView),
      checkTransfer: (p = CASE.transfer.path) => C.checkTransfer(fsView, p),
      hints: CASE.hints, COMMANDS_REF,
    };
  }

  root.C9Shell = {createShell, jq: {parse: jqParse, eval: jqEval, JqError}};
})(typeof window !== "undefined" ? window : globalThis);

