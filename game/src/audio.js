// Synthesized sound: no audio files, no network. WebAudio only.
'use strict';

const Sound = (() => {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    const osc = ac.createOscillator();
    const amp = ac.createGain();
    const now = ac.currentTime;
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    amp.gain.setValueAtTime(gain || 0.08, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(amp).connect(ac.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function noise(dur, gain, filterFreq) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    const len = Math.floor(ac.sampleRate * dur);
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq || 900;
    const amp = ac.createGain();
    amp.gain.value = gain || 0.12;
    src.connect(filter).connect(amp).connect(ac.destination);
    src.start();
  }

  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
    cast() { noise(0.35, 0.05, 2400); tone(520, 0.3, 'sine', 0.03, 180); },
    splash(big) { noise(big ? 0.5 : 0.28, big ? 0.2 : 0.11, 700); },
    plip() { tone(880, 0.12, 'sine', 0.05, 420); },
    bite() { tone(1180, 0.14, 'triangle', 0.09, 1560); setTimeout(() => tone(1560, 0.18, 'triangle', 0.09, 1180), 110); },
    reelTick() { tone(2100, 0.03, 'square', 0.015); },
    strain() { tone(140, 0.2, 'sawtooth', 0.035, 110); },
    snap() { noise(0.18, 0.22, 3200); tone(900, 0.25, 'square', 0.06, 90); },
    catchFanfare(rarity) {
      const base = [523, 587, 659, 784, 1047];
      const notes = rarity >= 3 ? [523, 659, 784, 1047, 1319] : base.slice(0, 3 + Math.min(2, rarity));
      notes.forEach((f, i) => setTimeout(() => tone(f, 0.34, 'triangle', 0.09), i * 105));
    },
    coin() { tone(1568, 0.1, 'square', 0.05); setTimeout(() => tone(2093, 0.22, 'square', 0.05), 70); },
    release() { tone(660, 0.4, 'sine', 0.06, 990); noise(0.4, 0.06, 600); },
    bell() { tone(1047, 0.9, 'sine', 0.07); tone(1568, 0.7, 'sine', 0.04); },
    ui() { tone(740, 0.06, 'triangle', 0.04); },
    denied() { tone(220, 0.18, 'square', 0.05, 180); },
  };
})();
