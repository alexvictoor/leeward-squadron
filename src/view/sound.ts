/* All sound is synthesised: radial engine, guns, explosions and a small marching band. */
const R = Math.random;
type Music = 'title' | 'play' | 'silent';
/** What the music follows. */
export const tune: { mode: Music; key: number; boss: boolean } = { mode: 'title', key: 45, boss: false };

/** Everything that exists once sound has started. */
interface Deck {
  ctx: AudioContext;
  out: GainNode;
  music: GainNode;
  echo: GainNode;
  noise: AudioBuffer;
  engine: {
    gain: GainNode;
    filter: BiquadFilterNode;
    chop: OscillatorNode;
    voices: [OscillatorNode, number][];
  };
}
let deck: Deck | null = null,
  on = true,
  beat = 0,
  next = 0;
const now = () => deck?.ctx.currentTime ?? 0;
export const soundOn = () => on;
/** Must run from a tap or a key press, or browsers refuse to play sound. */
export function startSound() {
  if (deck) {
    void deck.ctx.resume();
    return;
  }
  try {
    deck = createDeck();
    next = now() + 0.1;
    setInterval(march, 30);
  } catch {
    deck = null;
  }
}
function createDeck(): Deck {
  const c = new AudioContext(),
    out = c.createGain();
  out.gain.value = on ? 0.5 : 0;
  out.connect(c.createDynamicsCompressor()).connect(c.destination);
  const music = c.createGain();
  music.gain.value = 0.5;
  music.connect(out);
  const dl = c.createDelay(1),
    fb = c.createGain(),
    wet = c.createGain(),
    echo = c.createGain();
  dl.delayTime.value = 0.21;
  fb.gain.value = 0.3;
  wet.gain.value = 0.3;
  echo.connect(dl);
  dl.connect(fb).connect(dl);
  dl.connect(wet).connect(music);
  const noise = c.createBuffer(1, c.sampleRate, c.sampleRate),
    d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1;
  /* Engine: two detuned saws chopped at the firing rate of the cylinders */
  const filter = c.createBiquadFilter(),
    gain = c.createGain(),
    am = c.createGain(),
    chop = c.createOscillator(),
    lg = c.createGain();
  filter.type = 'lowpass';
  filter.frequency.value = 300;
  gain.gain.value = 0;
  am.gain.value = 0.6;
  lg.gain.value = 0.4;
  chop.type = 'square';
  chop.frequency.value = 27;
  chop.connect(lg).connect(am.gain);
  chop.start();
  const voices = [54, 54.9, 108.6].map((h): [OscillatorNode, number] => {
    const o = c.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = h;
    o.connect(filter);
    o.start();
    return [o, h];
  });
  filter.connect(am).connect(gain).connect(out);
  return { ctx: c, out, music, echo, noise, engine: { gain, filter, chop, voices } };
}
export const setSound = (value: boolean) => {
  on = value;
  if (deck) deck.out.gain.value = on ? 0.5 : 0;
};
export function engine(level: number, pitch: number) {
  if (!deck) return;
  const t = now(),
    { gain, chop, voices, filter } = deck.engine;
  gain.gain.setTargetAtTime(level, t, 0.1);
  chop.frequency.setTargetAtTime(27 * pitch, t, 0.1);
  for (const [o, h] of voices) o.frequency.setTargetAtTime(h * pitch, t, 0.1);
  filter.frequency.setTargetAtTime(280 * pitch * pitch, t, 0.1);
}
const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);
interface Shape {
  to?: number;
  cut?: number;
  echo?: boolean;
  bus?: AudioNode;
  soft?: number;
}
function tone(
  n: number,
  t: number,
  len: number,
  type: OscillatorType,
  vol: number,
  { to, cut, echo, bus, soft = 0.006 }: Shape = {},
) {
  if (!deck) return;
  const c = deck.ctx;
  const o = c.createOscillator(),
    g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(n, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + soft);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  let l: AudioNode = o;
  if (cut) {
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(cut * 0.5, t);
    f.frequency.linearRampToValueAtTime(cut, t + 0.04);
    f.frequency.exponentialRampToValueAtTime(Math.max(cut * 0.3, 60), t + len);
    o.connect(f);
    l = f;
  }
  l.connect(g);
  g.connect(bus ?? deck.out);
  if (echo) g.connect(deck.echo);
  o.start(t);
  o.stop(t + len + 0.03);
}
function hiss(
  t: number,
  len: number,
  vol: number,
  freq: number,
  to: number,
  bus?: AudioNode,
  type: BiquadFilterType = 'bandpass',
) {
  if (!deck) return;
  const c = deck.ctx;
  const s = c.createBufferSource(),
    f = c.createBiquadFilter(),
    g = c.createGain();
  s.buffer = deck.noise;
  s.loop = true;
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  f.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(f)
    .connect(g)
    .connect(bus ?? deck.out);
  s.start(t, R() * 0.5);
  s.stop(t + len + 0.02);
}
export const sfx = {
  gun() {
    const t = now();
    hiss(t, 0.055, 0.17, 2600, 700);
    tone(190, t, 0.05, 'square', 0.07, { to: 70, cut: 1600 });
  },
  boom(k = 1) {
    const t = now();
    hiss(t, 0.75 * k, 0.55, 1500, 70, undefined, 'lowpass');
    tone(110, t, 0.5 * k, 'sine', 0.5, { to: 28 });
    hiss(t + 0.05, 0.25, 0.2, 3200, 600);
  },
  tick() {
    tone(1500, now(), 0.03, 'square', 0.035, { to: 700 });
  },
  splash() {
    hiss(now(), 0.7, 0.22, 900, 3200);
  },
  hit() {
    const t = now();
    hiss(t, 0.4, 0.6, 800, 120);
    tone(230, t, 0.4, 'sawtooth', 0.22, { to: 60, cut: 1500 });
  },
  roll() {
    const t = now();
    hiss(t, 0.9, 0.25, 400, 2400);
    tone(140, t, 0.9, 'sawtooth', 0.1, { to: 330, cut: 900 });
  },
  drop() {
    tone(1500, now(), 0.75, 'sine', 0.11, { to: 420 });
  },
  flak() {
    const t = now();
    hiss(t, 0.22, 0.3, 700, 120, undefined, 'lowpass');
  },
  crate() {
    [0, 4, 7, 12].forEach((n, i) =>
      tone(hz(70 + n), now() + i * 0.07, 0.22, 'sawtooth', 0.09, { cut: 2600, echo: true }),
    );
  },
  thunder() {
    const t = now() + 0.25;
    hiss(t, 2.2, 0.5, 420, 45, undefined, 'lowpass');
  },
};
/* A march in minor: snare cadence, tuba, off-beat horns and a trumpet line in two eight-bar halves */
const BASS = [0, 0, 5, 0, 8, 3, 7, 7],
  TUNE = [
    [0, 4, 12],
    [4, 2, 12],
    [6, 2, 15],
    [8, 6, 19],
    [14, 2, 17],
    [16, 4, 15],
    [20, 4, 12],
    [24, 6, 14],
    [32, 4, 17],
    [36, 2, 17],
    [38, 2, 20],
    [40, 6, 24],
    [46, 2, 22],
    [48, 4, 19],
    [52, 4, 15],
    [56, 7, 12],
    [64, 3, 20],
    [67, 1, 20],
    [68, 4, 24],
    [72, 4, 20],
    [76, 4, 15],
    [80, 3, 15],
    [83, 1, 17],
    [84, 4, 19],
    [88, 6, 22],
    [96, 4, 19],
    [100, 4, 23],
    [104, 4, 26],
    [108, 4, 23],
    [112, 10, 19],
  ];
const SNARE = [1, 0, 0.35, 0.35, 0.8, 0, 0.35, 0, 1, 0, 0.35, 0.35, 0.8, 0.35, 0.5, 0.35];
function march() {
  if (deck?.ctx.state !== 'running') return;
  const { ctx: c, music: m } = deck,
    { mode, key, boss } = tune;
  if (mode === 'silent') {
    next = c.currentTime + 0.05;
    return;
  }
  if (next < c.currentTime) next = c.currentTime + 0.03;
  const full = mode === 'play',
    len = 60 / (full ? (boss ? 138 : 126) : 92) / 4;
  while (next < c.currentTime + 0.12) {
    const t = next,
      s = beat++,
      b = s % 16,
      bar = (s >> 4) % 8,
      root = key + BASS[bar] - (BASS[bar] > 6 ? 12 : 0),
      maj = BASS[bar] === 8 || BASS[bar] === 3 || BASS[bar] === 7;
    if (b % 8 === 0) tone(hz(root - 12), t, len * 5, 'triangle', 0.32, { bus: m, cut: 700 });
    if (b % 8 === 4) tone(hz(root - 5), t, len * 3, 'triangle', 0.22, { bus: m, cut: 600 });
    if (full && b % 4 === 2)
      for (const n of [12, maj ? 16 : 15, 19])
        tone(hz(root + n), t, len * 1.5, 'sawtooth', 0.034, { cut: 1300, bus: m });
    if (full && SNARE[b]) hiss(t, 0.07 + SNARE[b] * 0.05, SNARE[b] * 0.15, 2400, 1500, m);
    if (full && b % 8 === 0) tone(120, t, 0.16, 'sine', 0.45, { to: 45, bus: m });
    if (full && bar % 4 === 0 && b === 0) hiss(t, 0.9, 0.09, 7000, 4500, m, 'highpass');
    if (!full && b === 0)
      for (const n of [0, maj ? 4 : 3, 7])
        tone(hz(root + 12 + n), t, len * 15, 'sawtooth', 0.025, { cut: 700, bus: m, soft: 0.3 });
    if (boss && b % 2 === 0)
      tone(hz(root + (b % 4 ? 0 : 1)), t, len * 1.4, 'sawtooth', 0.07, { cut: 600, bus: m });
    const w = s % 256,
      n = TUNE.find((n) => n[0] === w % 128);
    if (n && (!full || w < 128 || s % 512 > 256))
      tone(hz(key + 12 + n[2]), t, len * n[1] * 0.95, 'sawtooth', full ? 0.085 : 0.05, {
        cut: full ? 2200 : 1100,
        bus: m,
        echo: true,
        soft: 0.025,
      });
    next += len;
  }
}
