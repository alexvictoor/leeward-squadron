/* All sound is synthesised: radial engine, guns, explosions and a small marching band. */
const R = Math.random;
export const A = {ctx: null, on: true, step: 0, next: 0, mode: () => 'title', key: () => 45, boss: () => false};
export const now = () => A.ctx?.currentTime ?? 0;
export function audioStart() {
  if (A.ctx) { A.ctx.resume(); return; }
  try {
    const c = A.ctx = new (window.AudioContext || window.webkitAudioContext)(); A.out = c.createGain(); A.out.gain.value = A.on ? .5 : 0; A.out.connect(c.createDynamicsCompressor()).connect(c.destination);
    A.mus = c.createGain(); A.mus.gain.value = .5; A.mus.connect(A.out);
    const dl = c.createDelay(1), fb = c.createGain(), wet = c.createGain(); dl.delayTime.value = .21; fb.gain.value = .3; wet.gain.value = .3; A.echo = c.createGain(); A.echo.connect(dl); dl.connect(fb).connect(dl); dl.connect(wet).connect(A.mus);
    const b = A.noise = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1;
    /* Engine: two detuned saws chopped at the firing rate of the cylinders */
    const f = A.engF = c.createBiquadFilter(), g = A.engG = c.createGain(), am = c.createGain(), lfo = A.lfo = c.createOscillator(), lg = c.createGain(); f.type = 'lowpass'; f.frequency.value = 300; g.gain.value = 0; am.gain.value = .6; lg.gain.value = .4; lfo.type = 'square'; lfo.frequency.value = 27; lfo.connect(lg).connect(am.gain); lfo.start();
    A.eng = [54, 54.9, 108.6].map(h => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = h; o.connect(f); o.start(); return [o, h]; }); f.connect(am).connect(g).connect(A.out);
    A.next = c.currentTime + .1; setInterval(music, 30);
  } catch { A.ctx = null; }
}
export const mute = on => { A.on = on; if (A.out) A.out.gain.value = on ? .5 : 0; };
export function engine(level, pitch) { if (!A.engG) return; const t = now(); A.engG.gain.setTargetAtTime(level, t, .1); A.lfo.frequency.setTargetAtTime(27 * pitch, t, .1); for (const [o, h] of A.eng) o.frequency.setTargetAtTime(h * pitch, t, .1); A.engF.frequency.setTargetAtTime(280 * pitch * pitch, t, .1); }
const hz = n => 440 * 2 ** ((n - 69) / 12);
function tone(n, t, len, type, vol, {to, cut, echo, bus, soft = .006} = {}) {
  const c = A.ctx; if (!c) return; const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(n, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + soft); g.gain.exponentialRampToValueAtTime(.0001, t + len); let l = o;
  if (cut) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(cut * .5, t); f.frequency.linearRampToValueAtTime(cut, t + .04); f.frequency.exponentialRampToValueAtTime(Math.max(cut * .3, 60), t + len); o.connect(f); l = f; }
  l.connect(g); g.connect(bus || A.out); if (echo) g.connect(A.echo); o.start(t); o.stop(t + len + .03);
}
function hiss(t, len, vol, freq, to, bus, type = 'bandpass') { const c = A.ctx; if (!c) return; const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = A.noise; s.loop = true; f.type = type; f.frequency.setValueAtTime(freq, t); if (to) f.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + len); s.connect(f).connect(g).connect(bus || A.out); s.start(t, R() * .5); s.stop(t + len + .02); }
export const sfx = {
  gun() { const t = now(); hiss(t, .055, .17, 2600, 700); tone(190, t, .05, 'square', .07, {to: 70, cut: 1600}); },
  boom(k = 1) { const t = now(); hiss(t, .75 * k, .55, 1500, 70, null, 'lowpass'); tone(110, t, .5 * k, 'sine', .5, {to: 28}); hiss(t + .05, .25, .2, 3200, 600); },
  tick() { tone(1500, now(), .03, 'square', .035, {to: 700}); }, splash() { hiss(now(), .7, .22, 900, 3200); },
  hit() { const t = now(); hiss(t, .4, .6, 800, 120); tone(230, t, .4, 'sawtooth', .22, {to: 60, cut: 1500}); },
  loop() { const t = now(); hiss(t, .9, .25, 400, 2400); tone(140, t, .9, 'sawtooth', .1, {to: 330, cut: 900}); },
  drop() { tone(1500, now(), .75, 'sine', .11, {to: 420}); }, flak() { const t = now(); hiss(t, .22, .3, 700, 120, null, 'lowpass'); },
  crate() { [0, 4, 7, 12].forEach((n, i) => tone(hz(70 + n), now() + i * .07, .22, 'sawtooth', .09, {cut: 2600, echo: true})); }, thunder() { const t = now() + .25; hiss(t, 2.2, .5, 420, 45, null, 'lowpass'); },
};
/* A march in minor: snare cadence, tuba, off-beat horns and a trumpet line in two eight-bar halves */
const BASS = [0, 0, 5, 0, 8, 3, 7, 7], TUNE = [[0, 4, 12], [4, 2, 12], [6, 2, 15], [8, 6, 19], [14, 2, 17], [16, 4, 15], [20, 4, 12], [24, 6, 14], [32, 4, 17], [36, 2, 17], [38, 2, 20], [40, 6, 24], [46, 2, 22], [48, 4, 19], [52, 4, 15], [56, 7, 12],
  [64, 3, 20], [67, 1, 20], [68, 4, 24], [72, 4, 20], [76, 4, 15], [80, 3, 15], [83, 1, 17], [84, 4, 19], [88, 6, 22], [96, 4, 19], [100, 4, 23], [104, 4, 26], [108, 4, 23], [112, 10, 19]];
const SNARE = [1, 0, .35, .35, .8, 0, .35, 0, 1, 0, .35, .35, .8, .35, .5, .35];
function music() {
  const c = A.ctx; if (!c || c.state !== 'running') return; const mode = A.mode(); if (mode === 'pause') { A.next = c.currentTime + .05; return; } if (A.next < c.currentTime) A.next = c.currentTime + .03;
  const full = mode === 'play', len = 60 / (full ? (A.boss() ? 138 : 126) : 92) / 4;
  while (A.next < c.currentTime + .12) {
    const t = A.next, s = A.step++, b = s % 16, bar = (s >> 4) % 8, root = A.key() + BASS[bar] - (BASS[bar] > 6 ? 12 : 0), m = A.mus, maj = BASS[bar] === 8 || BASS[bar] === 3 || BASS[bar] === 7;
    if (b % 8 === 0) tone(hz(root - 12), t, len * 5, 'triangle', .32, {bus: m, cut: 700}); if (b % 8 === 4) tone(hz(root - 5), t, len * 3, 'triangle', .22, {bus: m, cut: 600});
    if (full && b % 4 === 2) for (const n of [12, maj ? 16 : 15, 19]) tone(hz(root + n), t, len * 1.5, 'sawtooth', .034, {cut: 1300, bus: m});
    if (full && SNARE[b]) hiss(t, .07 + SNARE[b] * .05, SNARE[b] * .15, 2400, 1500, m); if (full && b % 8 === 0) tone(120, t, .16, 'sine', .45, {to: 45, bus: m}); if (full && bar % 4 === 0 && b === 0) hiss(t, .9, .09, 7000, 4500, m, 'highpass');
    if (!full && b === 0) for (const n of [0, maj ? 4 : 3, 7]) tone(hz(root + 12 + n), t, len * 15, 'sawtooth', .025, {cut: 700, bus: m, soft: .3});
    if (A.boss() && b % 2 === 0) tone(hz(root + (b % 4 ? 0 : 1)), t, len * 1.4, 'sawtooth', .07, {cut: 600, bus: m});
    const w = s % 256, n = TUNE.find(n => n[0] === w % 128); if (n && (!full || w < 128 || s % 512 > 256)) tone(hz(A.key() + 12 + n[2]), t, len * n[1] * .95, 'sawtooth', full ? .085 : .05, {cut: full ? 2200 : 1100, bus: m, echo: true, soft: .025});
    A.next += len;
  }
}
