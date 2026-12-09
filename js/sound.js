/*
 * Dead Air on Channel Nine · optional sound
 * Muted by default. Every sound is synthesised on the device with the Web Audio API:
 * no audio files, no downloads. The choice is remembered on this device only.
 */
window.C9Sound = (() => {
  "use strict";
  const KEY = "c9-sound";
  let enabled = false;
  try { enabled = localStorage.getItem(KEY) === "on"; } catch (e) { enabled = false; }
  let ctx = null;
  let out = null;

  function audio() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 8;
    out = ctx.createGain();
    out.gain.value = 0.32;
    out.connect(limiter).connect(ctx.destination);
    return ctx;
  }

  function tone(freq, start, dur, type = "sine", gain = 0.5, slide = 0) {
    const c = audio();
    if (!c) return;
    const t = c.currentTime + start;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(out);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  function noise(start, dur, gain = 0.15, freq = 1800) {
    const c = audio();
    if (!c) return;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const bp = c.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = freq;
    const g = c.createGain();
    g.gain.value = gain;
    src.connect(bp).connect(g).connect(out);
    src.start(c.currentTime + start);
  }

  const cues = {
    tick: () => tone(1400, 0, 0.04, "square", 0.08),
    open: () => { noise(0, 0.08, 0.12, 2400); tone(660, 0.02, 0.08, "triangle", 0.15); },
    good: () => { tone(660, 0, 0.12, "triangle", 0.3); tone(990, 0.09, 0.18, "triangle", 0.28); },
    bad: () => { tone(220, 0, 0.16, "sawtooth", 0.12, 0.8); },
    radio: () => { noise(0, 0.12, 0.18, 1200); tone(1800, 0.1, 0.05, "square", 0.05); },
    hold: () => { tone(440, 0, 0.14, "sine", 0.25); tone(440, 0.18, 0.14, "sine", 0.2); },
    flip: () => { for (let i = 0; i < 10; i += 1) noise(i * 0.035, 0.03, 0.1, 3000 + i * 120); },
    publish: () => { cues.flip(); [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.38 + i * 0.09, 0.32, "triangle", 0.22)); },
    found: () => { [880, 1175, 1568].forEach((f, i) => tone(f, i * 0.07, 0.22, "triangle", 0.2)); noise(0, 0.05, 0.06, 5000); },
    static: () => { noise(0, 0.28, 0.16, 900); noise(0.05, 0.2, 0.08, 3200); },
    key: () => tone(1250, 0, 0.06, "square", 0.07),
    granted: () => { tone(988, 0, 0.1, "square", 0.08); tone(1319, 0.1, 0.2, "square", 0.08); noise(0.25, 0.4, 0.08, 500); },
    stamp: () => { noise(0, 0.09, 0.35, 260); tone(110, 0, 0.12, "sine", 0.4, 0.6); },
    thread: () => tone(392, 0, 0.35, "triangle", 0.18, 1.5),
    doors: () => { noise(0, 0.7, 0.12, 400); tone(196, 0.05, 0.5, "sine", 0.15, 1.3); },
    onair: () => { tone(880, 0, 0.12, "sine", 0.22); tone(880, 0.16, 0.12, "sine", 0.22); tone(1320, 0.32, 0.4, "sine", 0.26); },
    enter: () => tone(900, 0, 0.03, "square", 0.04),
    fanfare: () => { cues.flip(); [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.35 + i * 0.11, 0.36, "triangle", 0.2)); },
  };

  return {
    get enabled() { return enabled; },
    set(on) {
      enabled = Boolean(on);
      try { localStorage.setItem(KEY, enabled ? "on" : "off"); } catch (e) { /* storage may be blocked */ }
      if (enabled) { const c = audio(); if (c && c.state === "suspended") c.resume(); cues.tick(); }
    },
    play(name) {
      if (!enabled || !cues[name]) return;
      try { const c = audio(); if (c && c.state === "suspended") c.resume(); cues[name](); } catch (e) { /* sound is optional */ }
    },
  };
})();
