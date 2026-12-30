// Ses efektleri + gerilim müziği (WebAudio, dosya gerekmez)
const AC = window.AudioContext || window.webkitAudioContext; let cx, mus, want = false;
const ctx = () => cx || (cx = new AC());
function tone(f, d, type = 'sine', v = .2, at = 0, to) {
  const c = ctx(), o = c.createOscillator(), g = c.createGain(), t0 = c.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(f, t0); if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + d);
  g.gain.setValueAtTime(v, t0); g.gain.exponentialRampToValueAtTime(.001, t0 + d);
  o.connect(g).connect(c.destination); o.start(t0); o.stop(t0 + d);
}
const SFX = {
  click: () => tone(520, .06, 'triangle', .1),
  tick: () => tone(880, .12, 'square', .08),
  phase: () => { tone(300, .25, 'sawtooth', .1, 0, 90); tone(150, .4, 'sine', .15, .1); },
  join: () => { tone(440, .1, 'sine', .12); tone(660, .15, 'sine', .12, .1); }
};
function sfx(n) { try { if (!AC || localStorage.getItem('sfx') === '0') return; ctx().resume(); SFX[n]?.(); } catch {} }
function music(on) { want = on; applyMusic(); }
function applyMusic() {
  if (!AC) return;
  if (want && !mus) {
    const c = ctx(); if (c.state !== 'running') { c.resume(); return; }
    const g = c.createGain(), f = c.createBiquadFilter(), l = c.createOscillator(), ld = c.createGain();
    g.gain.value = .09; f.type = 'lowpass'; f.frequency.value = 220; l.frequency.value = .15; ld.gain.value = 90;
    l.connect(ld).connect(f.frequency); f.connect(g).connect(c.destination);
    const os = [55, 58.5, 82].map(h => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = h; o.connect(f); o.start(); return o; });
    l.start();
    const hb = setInterval(() => { tone(55, .18, 'sine', .25); tone(48, .22, 'sine', .18, .24); }, 1100);
    mus = { stop() { clearInterval(hb); os.forEach(o => o.stop()); l.stop(); g.disconnect(); } };
  } else if (!want && mus) { mus.stop(); mus = null; }
}
addEventListener('pointerdown', () => { if (AC) ctx().resume().then(applyMusic).catch(() => {}); });
