/*
 * Dead Air on Channel Nine - the booth, the radio deck, Glasswater by night and the finale
 * Purely visual: original vector artwork built with createElement/createElementNS only.
 * The booth follows the investigation state (muted, reviewing, verified, broadcasting).
 * With reduced motion, every change is instant.
 */
window.C9Scene = (() => {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const calmQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const calm = () => calmQuery.matches;

  function el(tag, cls, parent, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    if (parent) parent.append(node);
    return node;
  }
  function svg(tag, attrs, parent, text) {
    const node = document.createElementNS(NS, tag);
    Object.entries(attrs || {}).forEach(([k, v]) => node.setAttribute(k, v));
    if (text != null) node.textContent = text;
    if (parent) parent.append(node);
    return node;
  }
  // Deterministic "random" so the artwork is identical on every load.
  const rnd = (i, salt = 1) => { const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453; return x - Math.floor(x); };

  // ---------- the studio sign (dot-matrix board) ----------
  const FACES = {
    muted: {top: "CHANNEL NINE · 01:47", main: "FEED MUTED · SCRIPT HELD", icon: "mute", stamp: "DEAD AIR", status: "held"},
    reviewing: {top: "CHANNEL NINE · TRACE", main: "TRACING THE HELD SCRIPT", icon: "search", stamp: "REVIEW", status: "held"},
    verified: {top: "CHANNEL NINE · CLEARED", main: "APPROVED SCRIPT READY", icon: "check", stamp: "READY", status: "draft"},
    broadcasting: {top: "CHANNEL NINE · LIVE", main: "BACK ON AIR", icon: "wave", stamp: "ON AIR", status: "published"},
  };
  const ICONS = {
    mute: "M20 6a5 5 0 0 0-5 5v8a5 5 0 0 0 10 0v-8a5 5 0 0 0-5-5zM10 18a10 10 0 0 0 20 0M20 28v6M8 6l24 28",
    search: "M17 7a10 10 0 1 0 0 20a10 10 0 0 0 0-20zM24 24l9 9",
    check: "M8 21l8 8 16-17",
    wave: "M4 20h4l3-8 4 16 4-22 4 26 4-18 3 6h4",
  };
  function board(root) {
    root.replaceChildren();
    const frame = el("div", "board-frame", root);
    const head = el("div", "board-head", frame);
    el("span", "board-id", head, "CH9 · GLASSWATER");
    el("span", "board-clock", head, "01:47");
    const face = el("div", "board-face", frame);
    const iconBox = el("span", "board-arrow", face);
    const iconSvg = svg("svg", {viewBox: "0 0 40 40"}, iconBox);
    const iconPath = svg("path", {d: ICONS.mute}, iconSvg);
    const lines = el("div", "board-lines", face);
    const top = el("div", "board-line board-top", lines);
    const main = el("div", "board-line board-main", lines);
    const stamp = el("span", "board-stamp", frame);
    el("span", "board-scan", frame);
    let current = null;
    function write(line, text, animate) {
      line.replaceChildren();
      let i = 0;
      text.split(" ").forEach((word, w) => {
        if (w) { el("span", "cell gap", line, " "); i += 1; }
        const group = el("span", "word", line);
        [...word].forEach((ch) => {
          const cell = el("span", "cell", group, ch);
          cell.style.setProperty("--i", String(i));
          if (animate) cell.classList.add("flip");
          i += 1;
        });
      });
    }
    return {
      set(state, animate = true) { this.show(Object.assign({key: state}, FACES[state] || FACES.muted), animate); },
      show(f, animate = true) {
        const key = f.key || f.main;
        const go = animate && !calm() && current !== null && current !== key;
        root.dataset.status = f.status || "held";
        write(top, f.top, go);
        write(main, f.main, go);
        iconPath.setAttribute("d", ICONS[f.icon] || ICONS.mute);
        stamp.textContent = f.stamp;
        if (go) { root.classList.remove("changed"); void root.offsetWidth; root.classList.add("changed"); }
        current = key;
      },
      clock(text) { head.querySelector(".board-clock").textContent = text; },
      text() { return `${top.textContent.replace(/ /g, " ")}. ${main.textContent.replace(/ /g, " ")}. ${stamp.textContent}.`; },
    };
  }

  // ---------- shared pieces ----------
  function rain(parent, x, y, w, h, count, cls = "rain") {
    const g = svg("g", {class: cls}, parent);
    for (let i = 0; i < count; i += 1) {
      const rx = x + rnd(i, 3) * w;
      const ry = y + rnd(i, 5) * h;
      const len = 8 + rnd(i, 7) * 14;
      const line = svg("line", {x1: rx, y1: ry, x2: rx - len * 0.18, y2: ry + len}, g);
      line.style.setProperty("--d", `${(rnd(i, 9) * 1.6).toFixed(2)}s`);
      line.style.setProperty("--t", `${(0.7 + rnd(i, 11) * 0.7).toFixed(2)}s`);
    }
    return g;
  }
  function mast(parent, x, y, h, cls = "") {
    const g = svg("g", {class: `mast ${cls}`, transform: `translate(${x} ${y})`}, parent);
    svg("path", {d: `M-${h * 0.12} 0L0 -${h}L${h * 0.12} 0M-${h * 0.08} -${h * 0.33}H${h * 0.08}M-${h * 0.05} -${h * 0.62}H${h * 0.05}`, class: "mast-frame"}, g);
    [1, 2, 3].forEach((n) => {
      const r = n * 13;
      svg("path", {d: `M${-r} ${-h - r * 0.2}A${r} ${r} 0 0 1 ${-r * 0.2} ${-h - r}M${r} ${-h - r * 0.2}A${r} ${r} 0 0 0 ${r * 0.2} ${-h - r}`, class: `mast-wave w${n}`}, g);
    });
    svg("circle", {cx: 0, cy: -h - 3, r: 4, class: "mast-light"}, g);
    return g;
  }

  // ---------- welcome: Glasswater harbour at 01:47 ----------
  function intro(root) {
    root.replaceChildren();
    const s = svg("svg", {viewBox: "0 0 1200 700", preserveAspectRatio: "xMidYMax slice", class: "intro-svg", focusable: "false"}, root);
    const narrow = window.matchMedia ? window.matchMedia("(max-width: 640px)") : null;
    const fit = () => {
      const small = Boolean(narrow && narrow.matches);
      s.setAttribute("viewBox", small ? "300 240 700 460" : "0 0 1200 700");
      s.setAttribute("preserveAspectRatio", small ? "xMidYMax meet" : "xMidYMax slice");
    };
    fit();
    if (narrow && narrow.addEventListener) narrow.addEventListener("change", fit);

    const moon = svg("g", {class: "moon"}, s);
    svg("circle", {cx: 1010, cy: 120, r: 120, class: "moon-glow"}, moon);
    svg("circle", {cx: 1010, cy: 120, r: 30, class: "moon-disc"}, moon);
    // Far hills and the skyline across the harbour.
    svg("path", {d: "M0 470 C140 430 260 455 380 440 S640 420 760 450 S1020 430 1200 455 V560 H0Z", class: "hills"}, s);
    const city = svg("g", {class: "skyline"}, s);
    [[30, 60, 90], [96, 44, 130], [146, 70, 70], [700, 54, 110], [760, 80, 80], [846, 46, 150], [900, 70, 96], [1060, 64, 120], [1130, 60, 84]].forEach(([x, w, h], b) => {
      svg("rect", {x, y: 520 - h, width: w, height: h, class: "bld"}, city);
      for (let yy = 520 - h + 12; yy < 510; yy += 16) {
        for (let xx = x + 8; xx < x + w - 8; xx += 14) {
          const lit = (xx * 7 + yy * 13 + b) % 6 === 0;
          const win = svg("rect", {x: xx, y: yy, width: 6, height: 8, class: lit ? "win lit" : "win"}, city);
          if (lit) win.style.setProperty("--d", `${((xx + yy) % 17) * 0.12}s`);
        }
      }
    });
    // The record shop with the pirate studio upstairs.
    const shop = svg("g", {class: "shop", transform: "translate(380 300)"}, s);
    svg("rect", {x: 0, y: 40, width: 260, height: 180, rx: 4, class: "shop-body"}, shop);
    svg("path", {d: "M-12 44 L130 -6 L272 44Z", class: "shop-roof"}, shop);
    svg("rect", {x: 26, y: 64, width: 92, height: 56, rx: 3, class: "studio-win"}, shop);
    svg("rect", {x: 142, y: 64, width: 92, height: 56, rx: 3, class: "studio-win dark"}, shop);
    svg("rect", {x: 44, y: 76, width: 56, height: 14, rx: 3, class: "lamp-sign"}, shop);
    svg("text", {x: 72, y: 87, "text-anchor": "middle", class: "lamp-text"}, shop, "ON AIR");
    svg("rect", {x: 20, y: 150, width: 220, height: 58, class: "shop-front"}, shop);
    svg("rect", {x: 20, y: 136, width: 220, height: 16, class: "shop-sign"}, shop);
    svg("text", {x: 130, y: 148, "text-anchor": "middle", class: "shop-sign-text"}, shop, "TIDE RECORDS · CLOSED");
    svg("rect", {x: 112, y: 168, width: 36, height: 40, class: "shop-door"}, shop);
    mast(shop, 210, -2, 120, "intro-mast");
    svg("text", {x: 590, y: 548, "text-anchor": "middle", class: "i-label"}, s, "CHANNEL NINE · GLASSWATER");
    // Harbour water, reflections and the night ferry.
    svg("rect", {x: 0, y: 520, width: 1200, height: 200, class: "water"}, s);
    const refl = svg("g", {class: "reflections"}, s);
    for (let i = 0; i < 26; i += 1) {
      const r = svg("rect", {x: 40 + i * 44 + rnd(i) * 20, y: 540 + rnd(i, 2) * 140, width: 14 + rnd(i, 4) * 30, height: 2, rx: 1}, refl);
      r.style.setProperty("--d", `${(rnd(i, 6) * 3).toFixed(2)}s`);
    }
    const ferry = svg("g", {class: "ferry"}, s);
    svg("path", {d: "M0 0 H120 L106 18 H10Z", class: "ferry-hull"}, ferry);
    svg("rect", {x: 22, y: -16, width: 72, height: 16, rx: 3, class: "ferry-deck"}, ferry);
    [30, 44, 58, 72].forEach((x) => svg("rect", {x, y: -12, width: 8, height: 6, class: "ferry-win"}, ferry));
    svg("circle", {cx: 116, cy: 4, r: 3, class: "ferry-light"}, ferry);
    rain(s, 0, 0, 1200, 700, 140, "rain intro-rain");
    return {
      play() { root.classList.remove("play"); void root.offsetWidth; root.classList.add("play"); },
      stop() {},
    };
  }

  // ---------- the booth ----------
  const LAMP = {muted: "MUTED", reviewing: "MUTED", verified: "READY", broadcasting: "ON AIR"};
  function booth(root) {
    root.replaceChildren();
    const s = svg("svg", {viewBox: "0 0 440 260", class: "booth-svg", focusable: "false", "aria-hidden": "true"}, root);
    const defs = svg("defs", null, s);
    const sky = svg("linearGradient", {id: "c9-sky", x1: 0, y1: 0, x2: 0, y2: 1}, defs);
    svg("stop", {offset: "0", "stop-color": "#0a1418"}, sky);
    svg("stop", {offset: "1", "stop-color": "#15241f"}, sky);
    svg("rect", {x: 0, y: 0, width: 440, height: 260, class: "b-wall"}, s);
    // Acoustic panels.
    for (let i = 0; i < 4; i += 1) svg("rect", {x: 222 + (i % 2) * 34, y: 18 + Math.floor(i / 2) * 34, width: 28, height: 28, rx: 3, class: "b-foam"}, s);
    // The rain-streaked window.
    const win = svg("g", {class: "b-window"}, s);
    svg("rect", {x: 18, y: 16, width: 186, height: 118, rx: 6, fill: "url(#c9-sky)"}, win);
    const lights = svg("g", {class: "b-city"}, win);
    for (let i = 0; i < 18; i += 1) {
      const lx = 26 + rnd(i, 13) * 170;
      svg("rect", {x: lx, y: 96 - rnd(i, 17) * 40, width: 10 + rnd(i, 19) * 16, height: 120, class: "b-bld"}, lights);
    }
    for (let i = 0; i < 24; i += 1) {
      const c = svg("circle", {cx: 24 + rnd(i, 23) * 176, cy: 70 + rnd(i, 29) * 52, r: 1.3, class: i % 4 ? "b-dot" : "b-dot amber"}, lights);
      c.style.setProperty("--d", `${(rnd(i, 31) * 4).toFixed(2)}s`);
    }
    const ferry = svg("g", {class: "b-ferry"}, win);
    svg("rect", {x: 0, y: 0, width: 26, height: 5, rx: 2}, ferry);
    svg("circle", {cx: 26, cy: 2, r: 1.6, class: "b-ferry-light"}, ferry);
    const clip = svg("clipPath", {id: "c9-win"}, defs);
    svg("rect", {x: 18, y: 16, width: 186, height: 118, rx: 6}, clip);
    const r = rain(win, 18, 4, 190, 130, 46, "rain b-rain");
    r.setAttribute("clip-path", "url(#c9-win)");
    svg("path", {d: "M111 16V134M18 75H204", class: "b-mullion"}, win);
    svg("rect", {x: 18, y: 16, width: 186, height: 118, rx: 6, class: "b-frame"}, win);
    // ON AIR lamp.
    const lamp = svg("g", {class: "b-lamp"}, s);
    svg("rect", {x: 300, y: 20, width: 122, height: 40, rx: 8, class: "b-lamp-case"}, lamp);
    svg("rect", {x: 306, y: 26, width: 110, height: 28, rx: 5, class: "b-lamp-glass"}, lamp);
    const lampText = svg("text", {x: 361, y: 46, "text-anchor": "middle", class: "b-lamp-text"}, lamp, "MUTED");
    svg("rect", {x: 300, y: 20, width: 122, height: 40, rx: 8, class: "b-lamp-halo"}, lamp);
    // Mic on an arm.
    const mic = svg("g", {class: "b-mic"}, s);
    svg("path", {d: "M430 70 L372 98 L332 128", class: "b-arm"}, mic);
    svg("rect", {x: 318, y: 118, width: 22, height: 40, rx: 11, transform: "rotate(-28 329 138)", class: "b-capsule"}, mic);
    svg("path", {d: "M322 126l14 26M326 120l16 22", class: "b-grille", transform: "rotate(-28 329 138)"}, mic);
    // Desk.
    svg("rect", {x: 0, y: 172, width: 440, height: 88, class: "b-desk"}, s);
    svg("rect", {x: 0, y: 172, width: 440, height: 5, class: "b-desk-edge"}, s);
    // Waveform screen.
    svg("rect", {x: 18, y: 186, width: 232, height: 56, rx: 6, class: "b-screen"}, s);
    const wave = svg("g", {class: "b-wave"}, s);
    for (let i = 0; i < 30; i += 1) {
      const hgt = 6 + Math.abs(Math.sin(i * 0.7) * 22) + rnd(i, 37) * 10;
      const bar = svg("rect", {x: 26 + i * 7.4, y: 214 - hgt / 2, width: 4, height: hgt, rx: 2, class: "b-bar"}, wave);
      bar.style.setProperty("--i", String(i));
    }
    svg("line", {x1: 24, y1: 214, x2: 244, y2: 214, class: "b-flat"}, s);
    svg("text", {x: 26, y: 198, class: "b-screen-label"}, s, "PGM OUT");
    // Sponsor phone line.
    const phone = svg("g", {class: "b-phone"}, s);
    svg("rect", {x: 262, y: 186, width: 82, height: 56, rx: 7, class: "b-phone-body"}, phone);
    svg("path", {d: "M276 206c0-8 26-8 26 0l-4 5c-4-3-14-3-18 0z", class: "b-handset"}, phone);
    svg("circle", {cx: 328, cy: 202, r: 5, class: "b-led"}, phone);
    svg("text", {x: 303, y: 228, "text-anchor": "middle", class: "b-phone-label"}, phone, "LINE 2");
    svg("text", {x: 303, y: 238, "text-anchor": "middle", class: "b-phone-sub"}, phone, "VAULTSIDE");
    // The mute switch.
    const sw = svg("g", {class: "b-switch"}, s);
    svg("rect", {x: 356, y: 182, width: 68, height: 66, rx: 9, class: "b-plate"}, sw);
    svg("text", {x: 390, y: 196, "text-anchor": "middle", class: "b-sw-top"}, sw, "LIVE");
    svg("text", {x: 390, y: 244, "text-anchor": "middle", class: "b-sw-bot"}, sw, "MUTE");
    svg("rect", {x: 381, y: 202, width: 18, height: 30, rx: 9, class: "b-slot"}, sw);
    const lever = svg("g", {class: "b-lever"}, sw);
    svg("rect", {x: 384, y: 205, width: 12, height: 24, rx: 6, class: "b-lever-base"}, lever);
    svg("circle", {cx: 390, cy: 210, r: 7, class: "b-knob"}, lever);
    let state = null;
    return {
      set(next) {
        if (next === state) return;
        root.dataset.state = next;
        lampText.textContent = LAMP[next] || "MUTED";
        if (state && !calm()) { root.classList.remove("flash"); void root.offsetWidth; root.classList.add("flash"); }
        state = next;
      },
      describe(next) {
        return {
          muted: "The studio is silent. The ON AIR lamp is a muted amber, the mute switch is down, the waveform is flat and the sponsor's line keeps blinking.",
          reviewing: "The studio is still muted while you trace the held script. The sponsor's line keeps blinking.",
          verified: "Your finding is verified. The lamp reads READY and the approved script waits in the broadcast deck.",
          broadcasting: "Channel Nine is back on air. The lamp is red, the mute switch is up and the waveform is moving.",
        }[next || state] || "";
      },
    };
  }

  // ---------- the radio deck replay ----------
  // Three stations: Mara's desk, Cue's source tray, the broadcast queue. pos runs from 0 to 1.
  function deck(root) {
    root.replaceChildren();
    const s = svg("svg", {viewBox: "0 0 640 150", class: "deck-svg", focusable: "false", "aria-hidden": "true"}, root);
    const X = [70, 320, 570];
    svg("path", {d: `M${X[0]} 92 H${X[2]}`, class: "dk-track"}, s);
    const fill = svg("path", {d: `M${X[0]} 92 H${X[0]}`, class: "dk-fill"}, s);
    // Station 1: Mara's desk with a microphone.
    const st1 = svg("g", {class: "dk-st", transform: `translate(${X[0]} 92)`}, s);
    svg("rect", {x: -40, y: -60, width: 80, height: 40, rx: 8, class: "dk-box"}, st1);
    svg("path", {d: "M-6 -52a6 6 0 0 1 12 0v10a6 6 0 0 1-12 0zM-12 -44a12 12 0 0 0 24 0M0 -32v6", class: "dk-icon"}, st1);
    // Station 2: Cue's source tray with two slots.
    const st2 = svg("g", {class: "dk-st", transform: `translate(${X[1]} 92)`}, s);
    svg("rect", {x: -56, y: -62, width: 112, height: 44, rx: 8, class: "dk-box"}, st2);
    const cards = [-30, 10].map((x, i) => {
      const g = svg("g", {class: `dk-card c${i + 1}`, transform: `translate(${x} -56)`}, st2);
      svg("rect", {x: 0, y: 0, width: 22, height: 30, rx: 3}, g);
      svg("path", {d: "M5 8h12M5 13h12M5 18h8", class: "dk-lines"}, g);
      return g;
    });
    // Station 3: the broadcast queue (a cartridge slot).
    const st3 = svg("g", {class: "dk-st", transform: `translate(${X[2]} 92)`}, s);
    svg("rect", {x: -44, y: -60, width: 88, height: 40, rx: 8, class: "dk-box"}, st3);
    svg("rect", {x: -26, y: -50, width: 52, height: 20, rx: 4, class: "dk-cart"}, st3);
    svg("circle", {cx: -12, cy: -40, r: 5, class: "dk-reel"}, st3);
    svg("circle", {cx: 12, cy: -40, r: 5, class: "dk-reel"}, st3);
    X.forEach((x) => svg("circle", {cx: x, cy: 92, r: 7, class: "dk-node"}, s));
    // The moving packet: a request slip that becomes a script.
    const packet = svg("g", {class: "dk-packet"}, s);
    svg("rect", {x: -11, y: -14, width: 22, height: 28, rx: 3, class: "dk-slip"}, packet);
    svg("path", {d: "M-6 -6h12M-6 0h12M-6 6h7", class: "dk-lines"}, packet);
    const nodes = [...s.querySelectorAll(".dk-node")];
    const stations = [st1, st2, st3];
    return {
      set(pos) {
        const p = Math.max(0, Math.min(1, pos));
        const x = X[0] + (X[2] - X[0]) * p;
        packet.setAttribute("transform", `translate(${x.toFixed(1)} ${(92 + Math.sin(p * Math.PI * 2) * -6).toFixed(1)})`);
        fill.setAttribute("d", `M${X[0]} 92 H${x.toFixed(1)}`);
        const reached = p >= 0.999 ? 2 : p >= 0.5 ? 1 : 0;
        nodes.forEach((n, i) => n.classList.toggle("on", i <= reached));
        stations.forEach((g, i) => g.classList.toggle("active", i === Math.round(p * 2)));
        cards.forEach((c, i) => c.classList.toggle("in", p >= 0.42 + i * 0.04));
        packet.classList.toggle("script", p > 0.55);
      },
    };
  }

  // ---------- finale banner ----------
  function finale(root) {
    root.replaceChildren();
    const s = svg("svg", {viewBox: "0 0 1200 170", preserveAspectRatio: "xMidYMid slice", class: "finale-svg", focusable: "false"}, root);
    const stars = svg("g", {class: "f-stars"}, s);
    for (let i = 0; i < 40; i += 1) svg("circle", {cx: (i * 157) % 1200, cy: 8 + ((i * 53) % 84), r: i % 4 === 0 ? 1.6 : 1}, stars);
    svg("rect", {x: 0, y: 128, width: 1200, height: 42, class: "f-water"}, s);
    const city = svg("g", {class: "f-city"}, s);
    [[80, 50, 40], [140, 36, 62], [900, 44, 52], [960, 60, 34], [1040, 40, 58]].forEach(([x, w, h]) => svg("rect", {x, y: 128 - h, width: w, height: h}, city));
    const shop = svg("g", {transform: "translate(520 64)", class: "f-shop"}, s);
    svg("rect", {x: 0, y: 14, width: 160, height: 50, rx: 3}, shop);
    svg("rect", {x: 18, y: 26, width: 54, height: 16, rx: 3, class: "f-lamp"}, shop);
    svg("text", {x: 45, y: 38, "text-anchor": "middle", class: "f-lamp-text"}, shop, "ON AIR");
    mast(shop, 130, 14, 58, "f-mast");
    const waves = svg("g", {class: "f-waves", transform: "translate(650 20)"}, s);
    [1, 2, 3, 4].forEach((n) => { const c = svg("circle", {r: n * 26, cx: 0, cy: 0}, waves); c.style.setProperty("--n", String(n)); });
    return {
      play() { root.classList.remove("play"); void root.offsetWidth; root.classList.add("play"); },
      stop() {},
    };
  }

  function confetti(root, count = 60) {
    root.replaceChildren();
    if (calm()) return;
    const colours = ["g", "a", "s", "w"];
    for (let i = 0; i < count; i += 1) {
      const c = el("i", `confetti c-${colours[i % 4]}`, root);
      c.style.setProperty("--x", `${(i * 37) % 100}%`);
      c.style.setProperty("--d", `${((i * 7) % 20) / 10}s`);
      c.style.setProperty("--t", `${2.4 + (i % 5) * 0.5}s`);
      c.style.setProperty("--r", `${(i * 53) % 360}deg`);
      c.style.setProperty("--s", `${(i % 2 ? 1 : -1) * (40 + (i % 7) * 12)}px`);
    }
  }

  function decode(node, text, done, glyphs = "ABCDEF0123456789#%$") {
    if (calm()) { node.textContent = text; if (done) done(); return; }
    let frame = 0;
    const timer = window.setInterval(() => {
      frame += 1;
      const settled = Math.floor(frame / 2);
      node.textContent = [...text].map((ch, i) => (i < settled || "{}- ?".includes(ch) ? ch : glyphs[(frame * 7 + i * 13) % glyphs.length])).join("");
      if (settled >= text.length) { window.clearInterval(timer); node.textContent = text; if (done) done(); }
    }, 45);
  }

  // Type text into a node one character at a time (instant with reduced motion).
  function typeOut(node, text, done, speed = 28) {
    window.clearInterval(node._typer);
    if (calm()) { node.textContent = text; if (done) done(); return; }
    let i = 0;
    node.textContent = "";
    node._typer = window.setInterval(() => {
      i += 1;
      node.textContent = text.slice(0, i);
      if (i >= text.length) { window.clearInterval(node._typer); if (done) done(); }
    }, speed);
  }

  return {board, intro, booth, deck, finale, confetti, decode, typeOut, calm};
})();
