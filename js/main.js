import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {Pass} from 'three/addons/postprocessing/Pass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {clamp, lerp, damp} from './noise.js';
import {World, STAGES, SEA, U} from './world.js';
import {buildModels, makeModel, makeShadows, spin} from './models.js';
import {Particles, Rounds, Tracers, screenH, wake, wakeTick, rain} from './fx.js';
import {A, audioStart, mute, engine, sfx} from './audio.js';

const $ = i => document.getElementById(i), R = Math.random, rr = (a, b) => a + R() * (b - a), TAU = Math.PI * 2;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer:coarse)').matches;
const KEY = 'leeward.', store = {get(k, d) { try { return JSON.parse(localStorage.getItem(KEY + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch {} }};
if (coarse) document.body.classList.add('touch');

/* ---------- Renderer, the two scenes and post-processing ----------
   `world` holds sky, sea, land and ships and is drawn first, then clouds and fog, then `air` with aircraft, gunfire and smoke, which mountains can hide. */
const host = $('game'), renderer = new THREE.WebGLRenderer({antialias: false, powerPreference: 'high-performance'});
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .92; renderer.autoClear = false; host.appendChild(renderer.domElement);
const camera = new THREE.PerspectiveCamera(58, 1, 1.5, 5000), world = new World(coarse), air = new THREE.Scene();
const key = new THREE.DirectionalLight(0xffffff, 2.6), fill = new THREE.HemisphereLight(0xffffff, 0x35506a, .9); air.add(key, fill); air.fog = new THREE.FogExp2(0xffffff, .001);
const pmrem = new THREE.PMREMGenerator(renderer), envScene = new THREE.Scene(); let envRT = null;
envScene.add(new THREE.Mesh(new THREE.SphereGeometry(60, 24, 16), new THREE.ShaderMaterial({side: THREE.BackSide, uniforms: U, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 d;uniform vec3 uTop,uLow,uSun,uSunDir,uDeep;void main(){vec3 n=normalize(d);vec3 c=n.y>0.?mix(uLow,uTop,smoothstep(0.,.7,n.y)):mix(uLow*.6,uDeep,smoothstep(0.,.3,-n.y));c+=uSun*pow(max(dot(n,uSunDir),0.),40.)*1.6;gl_FragColor=vec4(c,1.);}'})));
function refreshEnv() { const n = pmrem.fromScene(envScene, .02, .1, 100); air.environment = n.texture; envRT?.dispose(); envRT = n; }

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, {type: THREE.HalfFloatType, samples: coarse ? 2 : 4}));
class ScenePass extends Pass { constructor() { super(); this.needsSwap = false; } render(r, w, read) { world.render(r, read, camera); r.setRenderTarget(read); r.render(air, camera); } }
composer.addPass(new ScenePass());
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .34, .5, 1.05); composer.addPass(bloom);
const lens = new ShaderPass({uniforms: {tDiffuse: {value: null}, uHit: {value: 0}, uWarm: {value: 0}}, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'varying vec2 vUv;uniform sampler2D tDiffuse;uniform float uHit;void main(){vec2 c=vUv-.5;float r=dot(c,c);vec2 o=c*r*.005;vec3 s=vec3(texture2D(tDiffuse,vUv-o).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv+o).b);s*=1.-r*.62;s=mix(s,s*vec3(1.4,.4,.3)+vec3(.22,0.,0.),uHit*smoothstep(.03,.45,r));gl_FragColor=vec4(s,1.);}'});
composer.addPass(lens); composer.addPass(new OutputPass());


let ratio = Math.min(devicePixelRatio || 1, coarse ? 1.5 : 1.75);
/* The aircraft stays at z = 0 and moves in x and y; everything else comes towards it. X and LOW..HIGH bound where it can fly */
const V = {por: false, X: 36, LOW: -46, HIGH: 12, far: -460, fov: 58};
const MID = -20;
function resize() {
  const w = Math.max(host.clientWidth, 1), h = Math.max(host.clientHeight, 1), asp = w / h; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); composer.setPixelRatio(ratio); composer.setSize(w, h); world.resize(Math.round(w * ratio), Math.round(h * ratio));
  V.por = asp < 1; V.fov = V.por ? 72 : 58; V.X = V.por ? 28 : 36; camera.aspect = asp; camera.fov = V.fov; camera.updateProjectionMatrix(); screenH.value = h * ratio / (2 * Math.tan(V.fov / 114.59));
}

/* ---------- State ---------- */
const S = {mode: 'title', stage: 0, loop: 0, sd: 0, speed: 80, score: 0, chain: 0, armor: 5, power: 1, bombs: 3, bombT: 0, stunt: 100, roll: 0, rollDir: 1, inv: 0, fire: 0, wave: 0, boss: null, bossDone: false, clearT: 0, over: 0, shake: 0, hit: 0, best: store.get('best', 0), wing: 0, len: 5600, flip: store.get('flip', false)};
const P = {x: 0, y: MID, vx: 0, vy: 0, tx: 0, ty: MID}, K = {}, IN = {mode: 'keys', down: false}, E = [];
const stage = () => STAGES[S.stage], hard = () => 1 + S.stage * .14 + S.loop * .4, mult = () => 1 + Math.floor(S.chain / 10);
let rounds, tracers, fire, smoke, rainFx, shadows, player, shadowGeo, wingmen = [], sight, reticle, lockRing, locked = null, palT = 0, T = 0, ready = false;
const landY = (x, z) => SEA + Math.max(world.groundAt(x, z), 0), inX = v => clamp(v, -V.X, V.X), nearY = d => clamp(P.y + rr(-d, d), V.LOW + 8, V.HIGH);
const alive = e => !e.gone && e.hp !== undefined && e.dying === undefined && e.fall === undefined && e.t >= 0;

/* ---------- Effects ---------- */
function blast(x, y, z, k = 1) {
  for (let i = 0; i < 16 * k; i++) { const a = R() * TAU, v = R() * 13 * k; fire.put(x, y, z, Math.cos(a) * v, Math.sin(a) * v, rr(-9, 9), i % 3 ? '#ff7a1e' : '#ffe2a0', 2.4 * k, 7 * k, rr(.25, .7), 1.5); }
  for (let i = 0; i < 20 * k; i++) { const a = R() * TAU, v = rr(16, 50); fire.put(x, y, z, Math.cos(a) * v, Math.sin(a) * v, rr(-25, 25), '#ffc25a', .7, .2, rr(.35, .9), 2.2, 30); }
  for (let i = 0; i < 12 * k; i++) { const a = R() * TAU, v = R() * 9 * k; smoke.put(x, y, z, Math.cos(a) * v, Math.sin(a) * v, rr(-4, 4), i % 2 ? '#1c1a1a' : '#3c3632', 2 * k, 10 * k, rr(.9, 2.2), .62); }
}
function surfaceBlast(x, y, z, k, water) {
  for (let i = 0; i < 20 * k; i++) { const a = R() * TAU, v = R() * 17 * k; fire.put(x, y + 1, z, Math.cos(a) * v, rr(3, 26), Math.sin(a) * v, i % 3 ? '#ff7a1e' : '#ffe2a0', 4 * k, 11 * k, rr(.3, .8), 1.4); }
  for (let i = 0; i < 16 * k; i++) { const a = R() * TAU, v = R() * 9; smoke.put(x, y + 1, z, Math.cos(a) * v, rr(4, 18), Math.sin(a) * v, water && i % 2 ? '#e3eef0' : '#26211f', 4 * k, 17 * k, rr(1.2, 3), .7); }
}
function splash(x, z, k = 1) { for (let i = 0; i < 26 * k; i++) { const a = R() * TAU, v = R() * 6; smoke.put(x, SEA + 1, z, Math.cos(a) * v, rr(12, 44) * k, Math.sin(a) * v, '#eef6f6', 1.6, 6 * k, rr(.6, 1.3), .5, 34); } sfx.splash(); }
let toastT = 0; function toast(a, b = '', t = 2.4) { const e = $('toast'); e.textContent = a; if (b) { const s = document.createElement('small'); s.textContent = b; e.append(s); } e.style.opacity = 1; toastT = t; }

/* ---------- Entities ---------- */
const pool = {};
function take(name) { const m = (pool[name] ??= []).pop() ?? makeModel(name); m.visible = true; m.position.set(0, 0, 0); m.rotation.set(0, 0, 0, 'YXZ'); m.userData.inner?.rotation.set(0, 0, 0); if (m.userData.flash) m.userData.flash.value = 0; return m; }
function give(e) { e.m.visible = false; e.m.parent?.remove(e.m); if (e.sh) world.scene.remove(e.sh); (pool[e.kind] ??= []).push(e.m); e.gone = true; }
function shadow(name) { const s = shadows[name], m = new THREE.Mesh(shadowGeo, s.mat); m.scale.setScalar(s.size * 1.25); m.renderOrder = 3; world.scene.add(m); return m; }
const FOES = {zero: {hp: 4, r: 3.4, score: 100, model: 'zero'}, green: {hp: 7, r: 3.4, score: 160, model: 'green'}, ace: {hp: 36, r: 3.6, score: 900, model: 'ace'}, bomber: {hp: 52, r: 7, score: 800, model: 'bomber'}};
function foe(type, path, o = {}) {
  const f = FOES[type], m = take(f.model); air.add(m); const e = {type, kind: f.model, m, path, hp: f.hp * (type === 'zero' ? 1 : lerp(1, hard(), .5)), r: f.r, score: f.score, t: -(o.delay || 0), x: 0, y: 0, z: -999, yaw: 0, pitch: 0, bank: 0, gun: rr(.3, 1.2), sh: shadow(f.model), team: o.team, n: 0};
  if (o.team) { o.team.n++; o.team.left++; } m.visible = e.sh.visible = false; E.push(e); return e;
}
/* Flight paths return a position for a time in seconds, or nothing once finished */
const PATH = {
  /* Straight at you from the horizon */
  head: (x0, y0, amp, v, ph = 0) => t => { const z = V.far + t * v; return z > 30 ? null : [x0 + Math.sin(t * 1.5 + ph) * amp, y0 + Math.cos(t * 1.1 + ph) * amp * .4, z]; },
  /* Slicing across from one side to the other */
  cross: (s, y0, dur) => t => { const q = t / dur, i = 1 - q; return q > 1 ? null : [s * 210 * (i * i - q * q), i * i * (y0 + 34) + 2 * i * q * (y0 - 8) + q * q * (y0 + 26), -(i * i * 330 + 2 * i * q * 10 + q * q * 260)]; },
  /* Overtakes low over your head, runs ahead, then wheels round and comes back at you */
  back: (x0, s, y0, cycles = 1) => t => { const k = Math.floor(t / 6.6), u = t - k * 6.6; if (k >= cycles) return null; const r = 24; if (u < 2.4) return [x0, y0 + 9 * (1 - u / 2.4), 34 - u * 139]; if (u < 3.4) { const a = (u - 2.4) * Math.PI; return [x0 + s * r * (1 - Math.cos(a)), y0 + Math.sin(a) * 10, -300 - Math.sin(a) * r]; } const q = (u - 3.4) / 3.2; return [x0 + s * 2 * r * (1 - q), y0, -300 + q * 345]; },
  /* Dives past you from behind and weaves just ahead, then pulls up and away */
  tail: (x0, y0, d, hold, ph) => t => { const q = 1 - Math.exp(-t * 1.5), up = Math.max(0, t - hold); return up > 2.4 ? null : [x0 + Math.sin(t * 1.25 + ph) * 13 * q, lerp(y0 + 26, y0, q) + Math.sin(t * 1.9 + ph) * 5 + up * up * 26, lerp(36, -d, q) - up * 40]; },
  heavy: (x0, y0, hold) => t => { const up = Math.max(0, t - hold); return up > 3.2 ? null : [x0 + Math.sin(t * .5) * 12, y0 + Math.sin(t * .7) * 4 + up * up * 14, -125 - 330 * Math.exp(-t * .9) - up * 25]; },
};
const team = (drop) => ({n: 0, left: 0, hit: 0, drop});
const WAVES = {
  vee(d) { const x = inX(P.x + rr(-16, 16)) * .8, y = nearY(9), g = team(d), n = V.por ? 1 : 2, a = rr(3, 8), v = rr(105, 122); for (let i = -n; i <= n; i++) foe('zero', PATH.head(x + i * 11, y + Math.abs(i) * 2, a, v), {delay: Math.abs(i) * .22, team: g}); return 3; },
  tail(d) { const g = team(d), x = P.x * .5, y = nearY(8); for (let i = 0; i < 3; i++) foe('zero', PATH.tail(x + (i - 1) * 14, y, 74 + i * 14, 6.5, i * 2.1), {delay: i * .5, team: g}); return 4.6; },
  swoop(d) { const s = R() < .5 ? 1 : -1, g = team(d), y = nearY(8); for (let i = 0; i < 5; i++) foe('zero', PATH.cross(s, y, 5.4), {delay: i * .4, team: g}); return 3.4; },
  pincer(d) { const g = team(d), y = nearY(6); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) foe('zero', PATH.cross(s, y + s * 7, 5.6), {delay: i * .5, team: g}); return 4; },
  turn(d) { const g = team(d), y = nearY(7); for (const s of [-1, 1]) for (let i = 0; i < 2; i++) foe('green', PATH.back(P.x * .6 + s * (12 + i * 9), s, y + i * 5), {delay: i * .5, team: g}); return 4.6; },
  line(d) { const g = team(d), n = V.por ? 4 : 6, y = nearY(8); for (let i = 0; i < n; i++) foe(i % 2 ? 'green' : 'zero', PATH.head(lerp(-1, 1, i / (n - 1)) * V.X * 1.1, y + (i % 2) * 7, 3, 108, i), {delay: i * .2, team: g}); return 3.6; },
  bomber() { foe('bomber', PATH.heavy(P.x * .5, nearY(7), 12), {team: team(pick())}); return 5; },
  ace() { const s = R() < .5 ? 1 : -1; foe('ace', PATH.back(P.x * .5 - s * 14, s, nearY(5), 3), {team: team('gun')}).ace = true; return 5.5; },
  ship() { return ship() ? 2.8 : .4; },
};
const PLAN = [['vee', 'tail', 'vee', 'swoop', 'line', 'ship', 'turn', 'bomber'], ['swoop', 'tail', 'turn', 'ship', 'vee', 'bomber', 'ace'], ['pincer', 'line', 'turn', 'ace', 'bomber', 'ship', 'tail'], ['pincer', 'tail', 'turn', 'ship', 'ship', 'ace', 'bomber', 'line']];
const pick = () => S.armor < 3 && R() < .6 ? 'fix' : S.power < 4 && R() < .55 ? 'gun' : !S.wing && R() < .5 ? 'wing' : R() < .5 ? 'fix' : 'bomb';

/* Ships live on the water. They are placed only where there is sea room */
function floater(name, o) { const m = take(name), d = m.userData.def; world.scene.add(m); const w = m.userData.wake ??= (() => { const q = wake(d.L * d.scale, d.B * d.scale); m.add(q); return q; })(); w.visible = true; const e = {type: name, kind: name, m, sea: true, x: 0, y: SEA + 4, z: 0, t: 0, yaw: 0, L: d.L * d.scale, B: d.B * d.scale, gun: 1.2, guns: d.guns, scale: d.scale, ...o}; E.push(e); return e; }
function ship() {
  for (let k = 0; k < 10; k++) { const x = clamp(P.x + rr(-34, 34), -V.X, V.X), z = -720, yaw = rr(-.6, .6) + (R() < .5 ? Math.PI : 0); let ok = true; for (let i = -2; i < 3; i++) for (let j = -2; j < 3; j++) if (world.groundAt(x + i * 14, z + j * 16) > -.9) ok = false; if (!ok) continue;
    floater('destroyer', {x, z, yaw, hp: 46 * lerp(1, hard(), .5), score: 1200, vx: -Math.sin(yaw) * 7, vz: -Math.cos(yaw) * 7}); return true; }
  return false;
}
function startBoss() {
  const b = stage().boss, h = hard();
  if (b === 'flyingboat') { const m = take(b); air.add(m); S.boss = {type: b, kind: b, m, hp: 1300 * h, r: 11, x: 0, y: -8, z: -520, t: 0, yaw: 0, pitch: 0, bank: 0, score: 8000, sh: shadow(b), boss: true, gun: 2.5, vx: 0, vy: 0, vz: 0}; E.push(S.boss); }
  else S.boss = floater(b, {hp: (b === 'carrier' ? 1300 : 1550) * h, score: 12000, boss: true, x: 0, z: -900, yaw: .3, gun: 2.5});
  S.boss.max = S.boss.hp; toast({flyingboat: 'Flying boat ahead', carrier: 'Enemy carrier', battleship: 'Enemy battleship'}[b], S.boss.sea ? 'Bombs do the most damage' : 'Watch its turrets', 3); $('bname').textContent = {flyingboat: 'Flying boat', carrier: 'Carrier', battleship: 'Battleship'}[b];
}
const LABEL = {gun: ['Guns', '#ffcf3f'], fix: ['Repair', '#7fe08a'], wing: ['Wingman', '#8fd0ff'], bomb: ['Bombs', '#ff8d5c']};
function crateModel(kind) {
  const g = new THREE.Group(), [text, c] = LABEL[kind], std = (color, r = .8) => new THREE.MeshStandardMaterial({color, roughness: r, side: THREE.DoubleSide});
  const ch = new THREE.Mesh(new THREE.SphereGeometry(3, 20, 8, 0, TAU, 0, 1.25), std(c)); ch.position.y = 1.4; const b = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.7, 1.9), std('#8a6a43')); b.position.set(0, -2.4, 0); g.add(ch, b);
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 2, 3].flatMap(i => { const a = i * 1.571 + .785; return [Math.cos(a) * 2.8, 2.3, Math.sin(a) * 2.8, Math.cos(a) * .9, -1.6, Math.sin(a) * .9]; }), 3)), new THREE.LineBasicMaterial({color: '#e8e2d2'})));
  const v = document.createElement('canvas'); v.width = 256; v.height = 72; const q = v.getContext('2d'); q.font = '800 50px "Big Shoulders Display",Impact,sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.lineWidth = 11; q.lineJoin = 'round'; q.strokeStyle = '#0b1a26'; q.strokeText(text, 128, 38); q.fillStyle = c; q.fillText(text, 128, 38);
  const t = new THREE.CanvasTexture(v); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({map: t, depthTest: false, fog: false})); s.scale.set(9.4, 2.64, 1); s.position.set(0, 6.4, 0); s.renderOrder = 21; g.add(s); g.userData = {}; return g;
}
function crate(kind, x, y, z) { const k = 'crate-' + kind, m = (pool[k] ??= []).pop() ?? crateModel(kind); m.visible = true; air.add(m); E.push({type: 'crate', kind: k, item: kind, m, x: clamp(x, -V.X + 4, V.X - 4), y: clamp(y, V.LOW + 6, V.HIGH - 2), z: Math.min(z, -70), t: 0}); }
function collect(e) {
  sfx.crate(); const k = e.item; if (k === 'gun') { S.power = Math.min(4, S.power + 1); toast(S.power === 4 ? 'Full guns' : 'More guns', '', 1.2); } if (k === 'fix') { S.armor = Math.min(5, S.armor + 2); toast('Repaired', '', 1.2); } if (k === 'bomb') { S.bombs = Math.min(5, S.bombs + 3); toast('Bombs loaded', '', 1.2); }
  if (k === 'wing') { S.wing = 2; for (const w of wingmen) { w.x = P.x + w.s * 40; w.y = P.y + 14; w.z = 26; w.on = true; } toast('Wingmen on station', 'They stay until you are hit', 1.8); } S.score += 250;
}
/* A fan of rounds towards the player */
function aimed(x, y, z, n, spread, v, size) { const lead = rr(0, .75) * Math.max(-z, 20) / v, dx = inX(P.x + P.vx * lead) - x, dy = clamp(P.y + P.vy * lead, V.LOW, V.HIGH) - y, dz = Math.max(-z, 20), l = Math.hypot(dx, dy, dz), a = Math.atan2(dx, dz), c = Math.hypot(dx, dz) / l * v; for (let i = 0; i < n; i++) { const b = a + (i - (n - 1) / 2) * spread; rounds.fire(x, y, z, Math.sin(b) * c, dy / l * v, Math.cos(b) * c, size); } }
/* A cone of rounds that opens into a ring around where the player is now */
function cone(x, y, z, n, wide, v, turn = 0) { const dz = Math.max(-z, 20), t = Math.hypot(P.x - x, P.y - y, dz) / v; for (let i = 0; i < n; i++) { const a = i / n * TAU + turn; rounds.fire(x, y, z, (P.x + Math.cos(a) * wide - x) / t, (P.y + Math.sin(a) * wide - y) / t, dz / t, 1.8); } }

function kill(e) {
  S.chain = Math.min(S.chain + 1, 90); S.score += e.score * mult(); S.shake = Math.max(S.shake, e.boss ? 1 : e.r > 4 || e.sea ? .4 : .12); sfx.boom(e.boss ? 2.2 : e.r > 4 || e.sea ? 1.5 : .8); if (locked === e) locked = null;
  if (e.team) { e.team.left--; e.team.hit++; if (!e.team.left && e.team.hit === e.team.n) { if (e.team.n > 1) S.score += 500 * mult(); if (e.team.drop) crate(e.team.drop, e.x, e.y, e.z); } }
  if (e.sea) { e.dying = 0; e.hp = 0; surfaceBlast(e.x, SEA + 4, e.z, e.boss ? 3.4 : 2); if (!e.boss && R() < .6) crate(pick(), e.x, P.y, -190); }
  else { blast(e.x, e.y, e.z, e.boss ? 3 : e.r > 4 ? 2.1 : 1.25); e.fall = 0; e.fv = 2; e.spinv = rr(2, 6) * (R() < .5 ? 1 : -1); e.hvx = e.vx || 0; e.hvz = e.vz || 0; }
  if (e.boss) { S.bossDone = true; S.clearT = 5.5; S.boss = null; rounds.list.length = 0; toast('Sector clear', 'Climbing out to the next one', 3.5); }
}
function damage(e, n) { if (e.dying !== undefined || e.fall !== undefined) return; e.hp -= n; e.flash = 1; if (e.hp <= 0) kill(e); }
function hurt() {
  if (S.inv > 0 || S.roll > 0 || S.mode !== 'play') return; S.armor--; S.inv = 1.8; S.hit = 1; S.shake = .8; S.chain = 0; sfx.hit(); for (let i = 0; i < 12; i++) fire.put(P.x, P.y, 0, rr(-20, 20), rr(-10, 20), rr(-25, 5), '#ffc25a', .8, .3, .6, 2);
  if (S.wing) { S.wing--; const w = wingmen.find(w => w.on); if (w) w.on = false; }
  if (S.armor <= 0) { S.mode = 'dying'; S.over = 2.6; P.fall = 0; blast(P.x, P.y, 0, 1); sfx.boom(1.6); engine(0, 1); }
}
function stunt() { if (S.mode !== 'play' || S.roll > 0) return; if (S.stunt < 50) { toast('Roll needs half a bar', '', 1); return; } S.stunt -= 50; S.roll = 1; S.rollDir = P.vx < 0 ? -1 : 1; sfx.loop(); }
/* Where a bomb released now would land, as a point on the surface that drifts past with the sea. A ship close to it is snapped to */
const FUSE = 1.15;
function bombPoint() {
  const z = -(150 + S.speed * FUSE), p = {x: P.x, z, e: null}; let best = 1;
  for (const e of E) if (e.sea && alive(e)) { const c = Math.cos(e.yaw), s = Math.sin(e.yaw), dx = p.x - e.x, dz = z - e.z, u = dx * c - dz * s, v = dx * s + dz * c, hu = e.B / 2, hv = e.L / 2 - 4, cu = clamp(u, -hu * .5, hu * .5), cv = clamp(v, -hv, hv), qx = e.x + cu * c + cv * s, qz = e.z - cu * s + cv * c, d = Math.hypot((qx - p.x) / 15, (qz - z) / 34); if (d < best) { best = d; p.e = e; p.sx = qx; p.sz = qz; } }
  if (p.e) { p.x = p.sx; p.z = p.sz; } return p;
}
function bomb() {
  if (S.mode !== 'play' || S.bombT > 0) return; if (S.bombs < 1) { toast('Reloading bombs', '', .9); return; } S.bombs--; S.bombT = .35; sfx.drop();
  const m = (pool.bomb ??= []).pop() ?? bombModel(), p = bombPoint(); m.visible = true; air.add(m); E.push({type: 'bomb', kind: 'bomb', m, t: 0, x0: P.x, y0: P.y - 1, ax: p.x, az: p.z, on: p.e, ox: p.e ? p.x - p.e.x : 0, oz: p.e ? p.z - p.e.z : 0});
}
function bombModel() { const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({color: '#3d4a3a', roughness: .5}); const b = new THREE.Mesh(new THREE.CapsuleGeometry(.5, 2, 6, 12).rotateX(Math.PI / 2), m); const f = new THREE.Mesh(new THREE.BoxGeometry(1.6, .1, .7), m); f.position.z = 1.5; const h = f.clone(); h.rotation.z = Math.PI / 2; g.add(b, f, h); g.userData = {}; return g; }

/* ---------- Game flow ---------- */
function ui() {
  $('ttl').textContent = S.mode === 'pause' ? 'Paused' : S.mode === 'over' ? 'Shot down' : 'Leeward Squadron'; $('go').textContent = S.mode === 'pause' ? 'Resume' : S.mode === 'over' ? 'Fly again from ' + stage().name : 'Take off';
  $('again').hidden = S.mode === 'title'; $('inv').textContent = 'Pitch: ' + (S.flip ? 'inverted' : 'normal'); $('snd').textContent = 'Sound: ' + (A.on ? 'on' : 'off'); $('str').textContent = 'Steer: ' + {tilt: 'tilt', light: 'light tilt', drag: 'drag'}[TILT.mode]; $('scr').textContent = 'Screen: ' + SCREEN.want;
  if (S.mode === 'over') $('msg').textContent = `Score ${Math.floor(S.score).toLocaleString()}. Best ${Math.floor(S.best).toLocaleString()}.`; else if (S.mode === 'pause') $('msg').textContent = `${stage().name}, score ${Math.floor(S.score).toLocaleString()}.`;
  document.body.classList.toggle('play', S.mode === 'play' || S.mode === 'dying'); document.body.classList.toggle('mid', S.mode === 'pause' || S.mode === 'over');
}
function clearAll() { for (const e of E) give(e); E.length = 0; rounds.list.length = 0; tracers.list.length = 0; S.boss = locked = null; }
function begin(n, score = 0) {
  clearAll(); Object.assign(S, {mode: 'play', stage: n % 4, loop: Math.floor(n / 4), sd: 0, score, chain: 0, armor: 5, power: score ? S.power : 1, bombs: 3, stunt: 100, roll: 0, inv: 2, wave: 2, bossDone: false, clearT: 0, hit: 0, shake: 0, wing: 0});
  Object.assign(P, {vx: 0, vy: 0, tx: 0, ty: MID, fall: undefined}); for (const w of wingmen) w.on = false; palT = 0; toast(stage().name, S.loop ? `Tour ${S.loop + 1}` : stage().brief, 2.8); ui();
}
function pause() { if (S.mode !== 'play') return; S.mode = 'pause'; for (const k in K) K[k] = false; IN.down = false; engine(0, 1); holdScreen(false); ui(); $('go').focus(); }
let starting = false;
async function launch(fn) { if (starting || !ready) return; starting = true; audioStart(); document.activeElement?.blur(); const full = fullScreen(); try { await tiltStart(); await full; await lockScreen(); } finally { starting = false; } fn(); if (!TILT.on && coarse) IN.mode = 'touch'; P.tx = P.x; P.ty = P.y; holdScreen(true); }
const go = () => launch(() => { if (S.mode === 'pause') { S.mode = 'play'; ui(); } else begin(S.mode === 'over' ? S.stage + S.loop * 4 : 0); });

/* ---------- Tilt steering: lean the phone to bank, tip it back to climb ---------- */
const TILT = {mode: store.get('steer', 'tilt'), side: 0, lean: 0, pitch: 0, zero: null, settle: 0, seen: 0, on: false, wait: 0}, DEG = 57.29578, wrap = d => ((d + 540) % 360 + 360) % 360 - 180;
function tiltEvent(e) { if (e.beta == null || e.gamma == null) return; const b = e.beta / DEG, g = e.gamma / DEG, a = SCREEN.angle / DEG, x = -Math.cos(b) * Math.sin(g), y = Math.sin(b), z = Math.cos(b) * Math.cos(g), sx = x * Math.cos(a) - y * Math.sin(a), sy = x * Math.sin(a) + y * Math.cos(a); TILT.side = x; TILT.lean = -Math.asin(clamp(sx, -1, 1)) * DEG; TILT.pitch = Math.atan2(sy, z) * DEG; TILT.seen = performance.now(); }
const recenter = () => { TILT.zero = null; TILT.settle = .35; };
/* Screen direction. The browser's own lock needs fullscreen or an installed app, and iPhones have none, so whenever the window
   still has the wrong shape the page is turned instead. `angle` is how far the picture is turned on the device, which tilt needs. */
const SCREEN = {want: store.get('screen', 'auto'), turn: 0, angle: 0}, isTouch = () => document.body.classList.contains('touch');
function applyScreen() {
  const a = ((screen.orientation?.angle ?? window.orientation ?? 0) + 360) % 360, wrong = isTouch() && SCREEN.want !== 'auto' && (innerWidth > innerHeight) !== (SCREEN.want === 'landscape'); let turn = 0;
  if (wrong) turn = a === 90 ? -90 : a === 270 ? 90 : Math.abs(TILT.side) > .35 ? (TILT.side > 0 === (a === 0) ? 90 : -90) : SCREEN.turn || 90;
  SCREEN.turn = turn; document.documentElement.classList.toggle('turnR', turn === 90); document.documentElement.classList.toggle('turnL', turn === -90);
  const angle = (a + turn + 360) % 360; if (angle !== SCREEN.angle) { SCREEN.angle = angle; recenter(); }
}
async function lockScreen() { try { if (SCREEN.want !== 'auto') await screen.orientation.lock(SCREEN.want); else if (S.mode === 'play') await screen.orientation.lock(screen.orientation.type); else screen.orientation.unlock(); } catch {} applyScreen(); }
/* Must run straight from a tap */
async function fullScreen() { if (!isTouch() || SCREEN.want === 'auto' || installed || document.fullscreenElement || !screen.orientation?.lock) return; try { await document.documentElement.requestFullscreen({navigationUI: 'hide'}); } catch {} }
/* A pointer position inside #app, whichever way it is turned */
const at = e => SCREEN.turn === 90 ? {x: e.clientY, y: innerWidth - e.clientX, w: innerHeight, h: innerWidth} : SCREEN.turn === -90 ? {x: innerHeight - e.clientY, y: e.clientX, w: innerHeight, h: innerWidth} : {x: e.clientX, y: e.clientY, w: innerWidth, h: innerHeight};
addEventListener('resize', applyScreen); addEventListener('orientationchange', applyScreen); screen.orientation?.addEventListener?.('change', applyScreen); document.addEventListener('fullscreenchange', lockScreen);
function tiltSteer(dt) {
  if (!TILT.on || S.mode !== 'play') return; if (!TILT.seen) { if ((TILT.wait += dt) > 1.5) { TILT.on = false; IN.mode = 'touch'; toast('Drag to steer', 'No motion sensor available here'); } return; }
  TILT.zero ??= {lean: TILT.lean, pitch: TILT.pitch}; if (TILT.settle > 0) { TILT.settle -= dt; if (SCREEN.turn) applyScreen(); TILT.zero ??= {lean: TILT.lean, pitch: TILT.pitch}; TILT.zero.lean = lerp(TILT.zero.lean, TILT.lean, .2); TILT.zero.pitch += wrap(TILT.pitch - TILT.zero.pitch) * .2; } if (IN.mode !== 'tilt') return;
  const k = TILT.mode === 'light' ? 1.6 : 1, soft = v => Math.sign(v) * Math.max(0, Math.abs(v) - 1.2), l = clamp(soft(wrap(TILT.lean - TILT.zero.lean) * k) / 22, -1, 1), p = clamp(soft(wrap(TILT.pitch - TILT.zero.pitch) * k * (S.flip ? -1 : 1)) / 18, -1, 1);
  P.tx = damp(P.tx, l * V.X, 16, dt); P.ty = damp(P.ty, p > 0 ? lerp(MID, V.HIGH, p) : lerp(MID, V.LOW, -p), 16, dt);
}
let listening = false;
async function tiltStart() {
  TILT.on = false; if (!document.body.classList.contains('touch') || TILT.mode === 'drag' || !window.DeviceOrientationEvent) return;
  try { if (DeviceOrientationEvent.requestPermission && await DeviceOrientationEvent.requestPermission() !== 'granted') { toast('Drag to steer', 'Motion access was refused'); return; } } catch { return; }
  if (!listening) { listening = true; addEventListener('deviceorientation', tiltEvent); } TILT.on = true; TILT.wait = 0; TILT.seen = 0; recenter(); IN.mode = 'tilt';
}
let wakeLock = null;
async function holdScreen(on) { try { if (on) { if (!wakeLock || wakeLock.released) wakeLock = await navigator.wakeLock?.request('screen'); if (S.mode !== 'play') { wakeLock?.release(); wakeLock = null; } } else { wakeLock?.release(); wakeLock = null; } } catch {} if (coarse) await lockScreen(); }


/* ---------- Input ---------- */
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; const c = e.code;
  if (S.mode === 'play') { if (/^Arrow|^Space$/.test(c)) e.preventDefault(); K[c] = true; if (/^Arrow|^Key[WASD]$/.test(c)) IN.mode = 'keys'; if (e.repeat) return; if (c === 'KeyE' || c === 'KeyQ') stunt(); if (c === 'KeyF' || c === 'KeyB' || c.startsWith('Shift')) bomb(); if (c === 'KeyP' || c === 'Escape') pause(); if (c === 'KeyM') $('snd').click(); }
  else if (!e.repeat && (c === 'KeyP' || (c === 'Enter' || c === 'Space') && e.target.tagName !== 'BUTTON') && S.mode !== 'dying') { e.preventDefault(); go(); }
});
addEventListener('keyup', e => { K[e.code] = false; });
let drag = null;
function aim(e) { const p = at(e), nx = p.x / p.w * 2 - 1, ny = (p.y / p.h * 2 - 1) * (S.flip ? 1 : -1); P.tx = clamp(nx * 1.3, -1, 1) * V.X; P.ty = lerp(V.LOW, V.HIGH, clamp(ny * .66 + .5, 0, 1)); }
host.addEventListener('contextmenu', e => e.preventDefault());
host.addEventListener('pointerdown', e => { if (S.mode !== 'play') return; e.preventDefault(); host.setPointerCapture?.(e.pointerId); if (e.pointerType === 'mouse') { if (e.button === 2) { bomb(); return; } IN.down = true; IN.mode = 'mouse'; aim(e); } else if (IN.mode !== 'tilt') { document.body.classList.add('touch'); IN.mode = 'touch'; const p = at(e); drag = {id: e.pointerId, x: p.x, y: p.y}; P.tx = P.x; P.ty = P.y; } });
host.addEventListener('pointermove', e => { if (S.mode !== 'play') return; if (e.pointerType === 'mouse') { if (e.movementX || e.movementY) { IN.mode = 'mouse'; aim(e); } } else if (drag?.id === e.pointerId) { const k = 88 / Math.min(innerWidth, innerHeight), p = at(e); P.tx = inX(P.tx + (p.x - drag.x) * k); P.ty = clamp(P.ty - (p.y - drag.y) * k * (S.flip ? -1 : 1), V.LOW, V.HIGH); drag.x = p.x; drag.y = p.y; } });
for (const n of ['pointerup', 'pointercancel']) host.addEventListener(n, e => { if (e.pointerType === 'mouse' ? e.button !== 2 : drag?.id === e.pointerId) { IN.down = false; drag = null; } });
for (const b of document.querySelectorAll('#touch button')) b.addEventListener('pointerdown', e => { e.preventDefault(); b.dataset.a === 'loop' ? stunt() : bomb(); });
addEventListener('blur', pause); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
$('go').onclick = go; $('again').onclick = () => launch(() => begin(0)); $('menuBtn').onclick = pause; $('inv').onclick = () => { S.flip = !S.flip; store.set('flip', S.flip); ui(); }; $('snd').onclick = () => { mute(!A.on); store.set('sound', A.on); ui(); }; $('scr').onclick = () => { SCREEN.want = {auto: 'portrait', portrait: 'landscape', landscape: 'auto'}[SCREEN.want] ?? 'auto'; store.set('screen', SCREEN.want); lockScreen(); ui(); }; $('str').onclick = () => { TILT.mode = {tilt: 'light', light: 'drag', drag: 'tilt'}[TILT.mode] ?? 'tilt'; store.set('steer', TILT.mode); ui(); };
const padPrev = {};
function pad() { let g = null; try { g = [...(navigator.getGamepads?.() ?? [])].find(Boolean); } catch {} if (!g) return null; const b = i => !!g.buttons[i]?.pressed, edge = i => { const v = b(i) && !padPrev[i]; padPrev[i] = b(i); return v; }, dz = v => Math.abs(v) < .16 ? 0 : v; if (edge(9) && S.mode !== 'dying') S.mode === 'play' ? pause() : go(); if (edge(1)) stunt(); if (edge(2)) bomb(); return {x: dz(g.axes[0] || 0), y: -dz(g.axes[1] || 0), fire: b(0) || b(7)}; }

/* ---------- Simulation ---------- */
function steer(dt, g) {
  let ax = 0, ay = 0;
  if (S.mode === 'title' || S.mode === 'over') { ax = clamp((Math.sin(T * .35) * 9 - P.x) * .06, -1, 1); ay = clamp((MID + 6 + Math.sin(T * .27) * 4 - P.y) * .06, -1, 1); }
  else { const kx = (K.ArrowRight || K.KeyD ? 1 : 0) - (K.ArrowLeft || K.KeyA ? 1 : 0), ky = ((K.ArrowUp || K.KeyW ? 1 : 0) - (K.ArrowDown || K.KeyS ? 1 : 0)) * (S.flip ? -1 : 1); if (g && (g.x || g.y)) { IN.mode = 'pad'; ax = g.x; ay = g.y * (S.flip ? -1 : 1); } else if (IN.mode === 'keys') { const l = kx && ky ? .8 : 1; ax = kx * l; ay = ky * l; } else if (IN.mode !== 'pad') { ax = clamp((P.tx - P.x) * .15, -1, 1); ay = clamp((P.ty - P.y) * .15, -1, 1); } }
  P.vx = damp(P.vx, ax * 52, 6.5, dt); P.vy = damp(P.vy, ay * 40, 6.5, dt); P.x += P.vx * dt; P.y += P.vy * dt; const cx = inX(P.x), cy = clamp(P.y, V.LOW, V.HIGH); if (cx !== P.x) { P.x = cx; P.vx *= .4; } if (cy !== P.y) { P.y = cy; P.vy *= .4; }
  /* Rising ground ahead nudges the aircraft up; flying into it anyway costs armor */
  const under = landY(P.x, 0), ahead = Math.max(landY(P.x, -14), landY(P.x, -28)), title = S.mode !== 'play';
  if (P.y < ahead + 7 && ahead > SEA + 1) P.y += Math.min(ahead + 7 - P.y, (title ? 60 : 24) * dt);
  if (P.y < under + 2.2) { if (S.inv <= 0 && !title) { hurt(); for (let i = 0; i < 14; i++) smoke.put(P.x, under + 1, 0, rr(-12, 12), rr(4, 18), rr(-10, 10), '#6d5a45', 2, 8, 1.2, .7); } P.y = under + 2.2; P.vy = Math.max(P.vy, 22); }
}
/* Guns are led on to the target nearest to the line of fire */
function findLock() {
  locked = null; let best = 1; for (const e of E) { if (!alive(e) || e.z > -26 || e.z < -400) continue; const d = -e.z, dx = e.x - P.x, dy = (e.sea ? SEA + 5 : e.y) - P.y, k = e.sea ? Math.hypot(dx / (13 + e.L * .25), Math.max(0, -dy / d - .1) * 2.6) + .35 : Math.hypot(dx, dy) / (e.r + 6 + d * .06); if (k + d * .0007 < best) { best = k + d * .0007; locked = e; } }
}
const SHOT = 380;
function shoot() {
  let ax = 0, ay = 0; if (locked) { const e = locked, y = e.sea ? SEA + 5 : e.y, t = -e.z / (SHOT + (e.vz ?? 0) + (e.sea && !e.boss ? S.speed : 0)); ax = (e.x + (e.vx ?? 0) * t - P.x) / t; ay = (y + (e.vy ?? 0) * t - P.y) / t; } else { ax = P.vx * .25; ay = P.vy * .25; }
  const b = -P.vx * .02, c = Math.cos(b), s = Math.sin(b), g = (x, a = 0) => tracers.fire(P.x + x * c, P.y - .3 + x * s, -3, ax - (a ? 0 : x * 1.1) + a, ay, -SHOT), set = [[1.95], [1.95, 2.35], [1.7, 2.1, 2.5], [1.5, 1.95, 2.4]][S.power - 1];
  for (const x of set) { g(x); g(-x); } if (S.power >= 3) { g(2.7, 24); g(-2.7, -24); } if (S.power >= 4) { g(2.9, 48); g(-2.9, -48); }
  for (const x of [1.95, -1.95]) fire.put(P.x + x * c, P.y - .3 + x * s, -2.6, P.vx, P.vy, -30, '#ffd27a', 1.1, .3, .05, 1.8); for (const w of wingmen) if (w.on) for (const x of [1.2, -1.2]) tracers.fire(w.x + x, w.y, w.z - 2, locked ? ax + (P.x - w.x) * SHOT / -locked.z : ax, ay, -SHOT); sfx.gun();
}
const gunAt = (e, p) => { const c = Math.cos(e.yaw), s = Math.sin(e.yaw), x = p[0] * e.scale, z = p[2] * e.scale; return [e.x + x * c + z * s, SEA + p[1] * e.scale + 1, e.z - x * s + z * c]; };
function muzzle(e, p) { const [x, y, z] = gunAt(e, p); for (let i = 0; i < 4; i++) fire.put(x, y, z, rr(-4, 4), rr(4, 14), rr(0, 9), '#ffb35a', 4, 1.5, .18, 2); }
function bossAct(b, dt) {
  const h = hard(), rage = b.hp < b.max * .5; b.gun -= dt; b.sub = (b.sub ?? 6) - dt;
  if (b.sub <= 0 && E.length < 16) { b.sub = b.type === 'carrier' ? 5 : 9; const d = R() < .5 ? pick() : null; WAVES[b.type === 'carrier' ? (R() < .5 ? 'swoop' : 'tail') : R() < .5 ? 'swoop' : 'vee'](d); }
  if (!b.sea) {
    const px = b.x, py = b.y; b.x = Math.sin(b.t * .55) * V.X * .75; b.y = damp(b.y, -14 + Math.sin(b.t * .8) * 13, 1.6, dt); b.z = damp(b.z, -100 + Math.sin(b.t * .4) * 12, 1.2, dt); b.vx = (b.x - px) / dt; b.vy = (b.y - py) / dt; b.vz = 0; b.bank = clamp(-b.vx * .02, -.4, .4); b.yaw = -b.vx * .008; b.pitch = b.vy * .008;
    if (b.gun <= 0 && b.t > 3) { b.n = (b.n ?? 0) + 1; const k = b.n % 6; if (k < 3) { aimed(b.x, b.y + 4, b.z + 12, rage ? 5 : 3, .1, 82 + h * 6); b.gun = .5 / Math.sqrt(h); } else if (k === 3) { cone(b.x, b.y, b.z + 6, 14, 11, 66, b.t); b.gun = 1.1; } else { for (const s of [-1, 1]) aimed(b.x + s * 13, b.y + 2, b.z, 3, .07, 92, 1.6); b.gun = (rage ? .75 : 1.25) / Math.sqrt(h); } }
  } else {
    const px = b.x; b.x = damp(b.x, Math.sin(b.t * .3) * V.X * .55, .6, dt); b.z = damp(b.z, -205 + Math.sin(b.t * .23) * 40, .75, dt); b.vx = (b.x - px) / dt; b.yaw = .2 + Math.sin(b.t * .3 + 1.2) * .28;
    if (b.gun <= 0 && b.t > 4) { b.n = (b.n ?? 0) + 1; const two = [0, 1].map(i => b.guns[(b.n * (i ? 3 : 1) + i * 4) % b.guns.length]); for (const p of two) { const a = gunAt(b, p); b.n % 5 === 4 ? cone(...a, 12, 10, 78, b.t) : aimed(...a, rage ? 4 : 3, .06, 88 + h * 6); muzzle(b, p); } if (b.type === 'battleship' && b.n % 3 === 0) for (let i = 0; i < (rage ? 3 : 2); i++) flak(P.x + rr(-14, 14), P.y + rr(-10, 10), i * .16); if (b.type === 'carrier' && b.n % 4 === 0) flak(P.x, P.y, 0); b.gun = (rage ? .6 : .9) / Math.sqrt(h); }
  }
}
/* Heavy shells: a ring marks the spot for a second before the burst */
const ringGeo = new THREE.RingGeometry(.96, 1, 48);
function flak(x, y, delay) { const m = (pool.flak ??= []).pop() ?? (() => { const g = new THREE.Group(), a = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({color: new THREE.Color(1.5, .12, .03), transparent: true, opacity: .5, depthTest: false, fog: false})), b = new THREE.Mesh(ringGeo, a.material); g.add(a, b); a.renderOrder = b.renderOrder = 19; g.userData = {b}; return g; })(); m.visible = false; air.add(m); E.push({type: 'flak', kind: 'flak', m, x: inX(x), y: clamp(y, V.LOW, V.HIGH), z: -1, t: -delay, R: 5.4}); }

function stepEntity(e, dt) {
  const m = e.m;
  if (e.type === 'crate') { e.t += dt; e.z += 62 * dt; e.y = Math.max(e.y - 1.2 * dt, landY(e.x, e.z) + 8); if (e.z > -60) { e.x = damp(e.x, P.x, 1.1, dt); e.y = damp(e.y, P.y, 1.1, dt); } m.position.set(e.x, e.y, e.z); m.rotation.z = Math.sin(e.t * 1.6) * .16; if (S.mode === 'play' && Math.abs(e.z) < 4 && Math.hypot(P.x - e.x, P.y - e.y) < 7.5) { collect(e); give(e); } else if (e.z > 14) give(e); return; }
  if (e.type === 'flak') { e.t += dt; if (e.t < 0) return; m.visible = true; m.position.set(e.x, e.y, e.z); m.scale.setScalar(e.R); m.userData.b.scale.setScalar(clamp(1 - e.t / 1.05, .01, 1)); if (e.t > 1.05) { sfx.flak(); fire.put(e.x, e.y, e.z, 0, 0, 0, '#ff9a3c', 9, 3, .16, 1.6); for (let i = 0; i < 9; i++) { const a = R() * TAU, v = R() * 9; smoke.put(e.x, e.y, e.z - 4, Math.cos(a) * v, Math.sin(a) * v, 0, '#17171b', 3, 7, rr(.4, .9), .75); } if (Math.hypot(P.x - e.x, P.y - e.y) < e.R) hurt(); give(e); } return; }
  if (e.type === 'bomb') { e.t += dt / FUSE; if (e.on && !e.on.gone) { e.ax = e.on.x + e.ox; e.az = e.on.z + e.oz; } else e.az += S.speed * dt; const k = Math.min(e.t, 1), g = Math.max(world.groundAt(e.ax, e.az), 0); m.position.set(lerp(e.x0, e.ax, k), lerp(e.y0, SEA + g, k * k), lerp(-1, e.az, k)); m.rotation.x = -k * 1.1;
    if (e.t >= 1) { surfaceBlast(e.ax, SEA + g, e.az, 1.7, g <= 0); if (g <= 0) splash(e.ax, e.az, 1.3); sfx.boom(1.3); S.shake = Math.max(S.shake, .3); for (const o of E) if (o.sea && alive(o) && shipGap(o, e.ax, e.az) < 9) { damage(o, 46); S.score += 100; } give(e); } return; }
  if (e.flash > 0) e.flash = Math.max(0, e.flash - dt * 12);
  if (e.sea) return stepShip(e, dt);
  if (e.fall !== undefined) return stepFall(e, dt);
  /* Aircraft */
  e.t += dt; if (e.t < 0) return;
  if (e.boss) bossAct(e, dt);
  else {
    const first = !m.visible, p = e.path(e.t); if (!p) { if (e.team) e.team.left--; give(e); return; } let [x, y, z] = p;
    if (e.ace && z < -20) { e.hx = damp(e.hx ?? 0, P.x - x * .6, .9, dt); e.hy = damp(e.hy ?? 0, P.y - y, .9, dt); } if (e.ace) { x += (e.hx ?? 0) * .7; y += (e.hy ?? 0) * .8; }
    y = Math.max(y, landY(x, z) + 7, landY(x, z + 25) + 6); if (!first && z - e.z < 60 && e.z - z < 60) { const k = Math.min(1, dt * 14); e.vx = lerp(e.vx ?? 0, (x - e.x) / dt, k); e.vy = lerp(e.vy ?? 0, (y - e.y) / dt, k); e.vz = lerp(e.vz ?? (z - e.z) / dt, (z - e.z) / dt, k); } e.x = x; e.y = y; e.z = z; m.visible = e.sh.visible = true;
    /* The nose follows the flight path through the air, which is moving past at the player's own speed */
    const wx = e.vx ?? 0, wz = (e.vz ?? -20) - 82, face = Math.atan2(-wx, -wz), turn = Math.atan2(Math.sin(face - e.yaw), Math.cos(face - e.yaw)); e.yaw = first ? face : e.yaw + turn * Math.min(1, dt * 8); e.pitch = damp(e.pitch, Math.atan2(e.vy ?? 0, Math.hypot(wx, wz)), 6, dt); e.bank = damp(e.bank, clamp(turn * 6 - wx * .006 * Math.cos(e.yaw), -1.25, 1.25), 5, dt);
    e.gun -= dt; if (e.gun <= 0 && S.mode === 'play') { const h = hard(), near = Math.abs(e.x - P.x) < 90; e.gun = .3; if (e.type === 'bomber') { if (e.z > -260) { e.n++; aimed(e.x, e.y + 2, e.z + 6, e.n % 3 ? 2 : 4, .08, 74 + h * 6); e.gun = .95 / Math.sqrt(h); } } else if ((e.vz ?? 0) > 12 && e.z < -85 && e.z > -330 && near) { if (e.ace) { e.n++; aimed(e.x, e.y, e.z + 4, 2, .05, 190); e.gun = e.n % 4 ? .15 : .9; } else { aimed(e.x, e.y, e.z + 4, 1, 0, 165 + 10 * h); e.gun = rr(.7, 1.7) / h; } } }
  }
  m.position.set(e.x, e.y, e.z); m.rotation.set(e.pitch, e.yaw, 0); m.userData.inner.rotation.z = e.bank; m.userData.flash.value = e.flash || 0; if (e.boss && e.hp < e.max * .5 || e.type === 'bomber' && e.hp < 24) if (R() < .5) smoke.put(e.x + rr(-6, 6), e.y, e.z + 3, 0, 0, 0, '#2a2624', 1.5, 7, 1.2, .6);
  if (S.mode === 'play' && Math.abs(e.z) < 5 && Math.hypot(P.x - e.x, P.y - e.y) < e.r + .6 && S.inv <= 0 && S.roll <= 0) { hurt(); damage(e, 14); }
  placeShadow(e.sh, e.x, e.z, e.yaw);
}
function stepFall(e, dt) {
  const m = e.m; e.fall += dt; e.fv -= 34 * dt; e.y += e.fv * dt; e.hvx *= 1 - dt * .4; e.hvz = damp(e.hvz, S.speed * .4, .8, dt); e.x += e.hvx * dt; e.z += e.hvz * dt; const big = e.r > 5 ? 2 : 1;
  smoke.put(e.x + rr(-.5, .5), e.y, e.z, rr(-1, 1), 2, rr(-1, 1), '#1d1a19', 1.6 * big, 6 * big, rr(.9, 2), .6); if (R() < .8) fire.put(e.x, e.y, e.z, rr(-2, 2), 3, rr(-2, 2), '#ff8a2a', 2.4 * big, .8, .3, 1.4);
  m.position.set(e.x, e.y, e.z); m.rotation.set(-Math.min(e.fall * .6, 1), e.yaw + e.fall * e.spinv * .12, 0); m.userData.inner.rotation.z = e.bank + e.fall * e.spinv * .8; m.userData.flash.value = Math.max(0, .5 - e.fall * 4); placeShadow(e.sh, e.x, e.z, e.yaw);
  const g = Math.max(world.groundAt(e.x, e.z), 0); if (e.y < SEA + g) { g > 0 ? surfaceBlast(e.x, SEA + g, e.z, 1.2 * big) : splash(e.x, e.z, big); give(e); } else if (e.z > 25) give(e);
}
/* Distance from a point on the water to the hull */
function shipGap(e, x, z) { const c = Math.cos(e.yaw), s = Math.sin(e.yaw), dx = x - e.x, dz = z - e.z, u = Math.abs(dx * c - dz * s) - e.B / 2, v = Math.abs(dx * s + dz * c) - e.L / 2; return Math.max(u, v); }
function stepShip(e, dt) {
  const m = e.m; e.t += dt; if (e.boss && e.dying === undefined) bossAct(e, dt); else { e.x += (e.boss ? 0 : e.vx || 0) * dt; e.z += ((e.boss ? 0 : e.vz || 0) + S.speed * (e.boss ? .8 : 1)) * dt; }
  let y = SEA + Math.sin(e.t * 1.1) * .2, roll = Math.sin(e.t * .9) * .02;
  if (e.dying !== undefined) { e.dying += dt; y -= e.dying * e.dying * (e.boss ? .8 : 1.6); roll += e.dying * .1; m.userData.wake.visible = false; if (R() < (e.boss ? .8 : .35)) { const q = rr(-.45, .45) * e.L; surfaceBlast(e.x + Math.sin(e.yaw) * q, SEA + 5, e.z + Math.cos(e.yaw) * q, rr(.5, e.boss ? 1.6 : 1)); if (R() < .15) sfx.boom(.9); } if (e.dying > (e.boss ? 6 : 4) || e.z > 60) { give(e); return; } }
  m.position.set(e.x, y, e.z); m.rotation.set(0, e.yaw, 0); m.userData.inner.rotation.z = roll; m.userData.mat.emissive.setRGB(1, .7, .45).multiplyScalar((e.flash || 0) * .12);
  if (e.dying === undefined && e.hp < (e.boss ? e.max * .6 : 26) && R() < .5) smoke.put(e.x + rr(-3, 3), SEA + 12, e.z + rr(-9, 9), 2, 11, 3, '#1b1817', 4, 15, 2.2, .6);
  if (!e.boss) { if (e.z > 60) { give(e); return; } e.gun -= dt; if (e.gun <= 0 && e.dying === undefined && S.mode === 'play' && e.z > -430 && e.z < -90) { const p = e.guns[Math.floor(R() * 3)]; muzzle(e, p); if (R() < .4) flak(P.x + P.vx * .4, P.y + P.vy * .4, 0); else aimed(...gunAt(e, p), 3, .06, 105); e.gun = 1.5 / Math.sqrt(hard()); } }
}
function placeShadow(sh, x, z, yaw) { sh.position.set(x, landY(x, z) + .5, z); sh.rotation.y = yaw; }

function step(dt) {
  const g = pad(); if (S.mode === 'pause') return; tiltSteer(dt); T += dt; const live = S.mode === 'play';
  const want = S.boss?.sea ? 34 : 82; S.speed = damp(S.speed, want, .9, dt);
  if (live && !S.boss && !S.bossDone) { S.sd += S.speed * dt; S.wave -= dt; const near = S.len - S.sd; if (near < 1000 && stage().boss !== 'flyingboat') world.next = Math.max(world.next, 200); if (near <= 0) startBoss(); else if (S.wave <= 0 && near > 260) { const p = PLAN[S.stage], n = p[Math.min(Math.floor(R() * p.length), Math.floor(S.sd / 330) + 1)]; S.wave = WAVES[n](R() < .5 ? pick() : S.power < 2 ? 'gun' : null) / Math.min(hard(), 1.9); } }
  if (S.boss?.sea) world.next = Math.max(world.next, 150);
  if (S.clearT > 0 && live && (S.clearT -= dt) <= 0) { const n = S.stage + S.loop * 4 + 1; Object.assign(S, {stage: n % 4, loop: Math.floor(n / 4), sd: 0, wave: 2.5, bossDone: false, armor: Math.min(5, S.armor + 1), bombs: Math.max(3, S.bombs)}); palT = 0; toast(stage().name, S.loop ? `Tour ${S.loop + 1}` : stage().brief, 2.8); }
  world.update(dt, S.speed, stage());
  if (S.mode === 'dying') { S.over -= dt; P.fall += dt; if (S.over <= 0) { S.mode = 'over'; S.best = Math.max(S.best, S.score); store.set('best', S.best); P.fall = undefined; clearAll(); holdScreen(false); ui(); $('go').focus(); } } else steer(dt, g);
  S.inv = Math.max(0, S.inv - dt); S.hit = Math.max(0, S.hit - dt * 2); S.shake = Math.max(0, S.shake - dt * 1.7); S.roll = Math.max(0, S.roll - dt / .95); S.bombT -= dt; if (live) { S.stunt = Math.min(100, S.stunt + 9 * dt); if (S.bombs < 3) { S.load = (S.load ?? 0) + dt / (S.boss?.sea ? 1.9 : 4.5); if (S.load >= 1) { S.load = 0; S.bombs++; } } }
  findLock(); S.fire -= dt; const shootNow = live && S.roll <= 0 && (K.Space || IN.down || g?.fire || IN.mode === 'touch' || IN.mode === 'tilt'); if (shootNow && S.fire <= 0) { S.fire = .105; shoot(); }
  /* Rounds are fast, so hits are tested against the whole stretch covered since the last frame */
  tracers.update(dt, (b, dt) => {
    for (const e of E) { if (!alive(e)) continue; const back = b.z - b.vz * dt;
      if (e.sea) { if (b.y < SEA + 7 * e.scale / 1.7 && shipGap(e, b.x, b.z) < 1) { damage(e, 1); if (R() < .5) { fire.put(b.x, b.y, b.z, rr(-9, 9), rr(6, 18), rr(0, 9), '#ffd27a', 2.4, .5, .2, 2); sfx.tick(); } return true; } }
      else if (e.z > b.z - e.r * .6 && e.z < back + e.r * .6) { const q = (e.z - b.z) / -b.vz, x = b.x - b.vx * q, y = b.y - b.vy * q; if (Math.hypot((x - e.x) * (e.r > 5 ? .62 : .85), (y - e.y) * 1.15) < e.r) { damage(e, 1); fire.put(x, y, e.z + 1, rr(-12, 12), rr(-4, 10), 6, '#ffd27a', 2, .4, .16, 2); if (R() < .4) sfx.tick(); return true; } } }
    if (b.y < SEA + Math.max(world.groundAt(b.x, b.z), 0)) { if (R() < .4) smoke.put(b.x, b.y + 1, b.z, 0, 14, 0, world.groundAt(b.x, b.z) > 0 ? '#8a7355' : '#eef6f6', 1.2, 4, .5, .7, 24); return true; } return false;
  }, V.far - 30);
  for (let i = 0; i < E.length; i++) stepEntity(E[i], dt); for (let i = E.length - 1; i >= 0; i--) if (E[i].gone) E.splice(i, 1);
  rounds.update(dt, (b, dt) => { const back = b.z - b.vz * dt; if (b.z < -.8 || back > .8) return false; const q = clamp(b.z / b.vz, 0, dt); if (S.mode === 'play' && S.roll <= 0 && Math.hypot((b.x - b.vx * q - P.x) * .8, b.y - b.vy * q - P.y) < 1.2 + b.size * .2) { hurt(); return true; } return false; }, b => b.z > 16 || b.y < SEA);
  for (const w of wingmen) { const tx = P.x + w.s * (w.on ? V.por ? 7 : 15 : 80), ty = P.y + (w.on ? V.por ? 5 : 1.5 : 30), tz = w.on ? V.por ? -20 : -17 : 60, px = w.x; w.x = damp(w.x, tx, w.on ? 4 : 1, dt); w.y = Math.max(damp(w.y, ty, w.on ? 4 : 1, dt), landY(w.x, w.z) + 4); w.z = damp(w.z, tz, w.on ? 2 : .8, dt); w.bank = damp(w.bank, clamp(-(w.x - px) / dt * .02, -.8, .8), 7, dt); const show = w.z < 12 && S.mode !== 'title'; w.m.visible = w.sh.visible = show; w.m.position.set(w.x, w.y, w.z); w.m.userData.inner.rotation.z = w.bank; placeShadow(w.sh, w.x, w.z, 0); }
  fire.update(dt, S.speed * .5); smoke.update(dt, S.speed);
}

/* ---------- Frame visuals ---------- */
const look = new THREE.Vector3(), cam = {x: 0, y: MID, shot: 1, fov: 58};
function visuals(dt) {
  const wantClear = S.boss?.sea ? 1 : 0; S.clear = damp(S.clear ?? 0, wantClear, .8, dt); if (palT >= 5 && Math.abs(S.clear - wantClear) > .01) world.palette(stage(), .2, S.clear);
  if (palT < 5) { const jump = palT === 0 && S.mode === 'title'; palT += dt; world.palette(stage(), jump || palT > 4.6 ? 1 : 1 - Math.exp(-1.5 * dt), S.clear); if (jump || (S.env = (S.env ?? 0) - dt) <= 0) { refreshEnv(); S.env = .9; } if (palT >= 5) refreshEnv(); key.color.copy(U.uSun.value).lerp(new THREE.Color(1, 1, 1).multiplyScalar(Math.max(U.uSun.value.r, .6)), .35); key.intensity = .85; key.position.copy(U.uSunDir.value).multiplyScalar(40).add(new THREE.Vector3(0, 16, 26)); fill.color.copy(U.uTop.value).lerp(U.uLow.value, .6); fill.groundColor.copy(U.uDeep.value).lerp(U.uLow.value, .25); fill.intensity = 1.7; }
  air.fog.color.copy(U.uLow.value); air.fog.density = U.uHaze.value / 1050; spin(T); wakeTick(T, .35 + Math.min(U.uSun.value.g * .28, .75));
  const title = S.mode === 'title' || S.mode === 'over', inner = player.userData.inner, q = 1 - S.roll;
  player.visible = !(S.mode === 'play' && S.inv > 0 && S.inv < 1.8 && Math.sin(T * 42) > .4);
  if (P.fall !== undefined) { const f = P.fall, y = Math.max(P.y - 13 * f * f, landY(P.x, -f * 14)); player.position.set(P.x, y, -f * 14); player.rotation.set(-Math.min(f * .4, .7), f * .5, 0); inner.rotation.set(0, 0, f * 3.4); if (S.mode === 'dying') { smoke.put(P.x, y, -f * 14, 0, 3, 0, '#1d1a19', 2, 7, 1.4, .7); fire.put(P.x, y, -f * 14, rr(-2, 2), 3, rr(-2, 2), '#ff8a2a', 3, 1, .3, 1.5); } }
  else { const a = q * TAU * S.rollDir, on = S.roll > 0; player.position.set(P.x + (on ? Math.sin(a) * 2.6 : 0), P.y + Math.sin(T * 2) * .12 + (on ? (1 - Math.cos(a)) * 1.8 : 0), 0); player.rotation.set(P.vy * .0125, -P.vx * .0065, 0); inner.rotation.set(0, 0, -P.vx * .0175 - (on ? a : 0)); }
  placeShadow(player.userData.sh, player.position.x, player.position.z, 0); player.userData.sh.visible = player.visible;
  if (S.mode === 'play' && S.armor < 3 && R() < .5) smoke.put(P.x + .5, P.y - .3, 3, rr(-1, 1), 0, -40, S.armor < 2 ? '#1f1b1a' : '#8b8b88', .8, 2.4, .5, .4);
  if (!calm && (Math.abs(P.vx) > 30 || S.roll > 0) && player.visible && P.fall === undefined) { const b = inner.rotation.z; for (const s of [-1, 1]) smoke.put(player.position.x + s * 4.1 * Math.cos(b), player.position.y + s * 4.1 * Math.sin(b), .5, 0, 0, -S.speed * .3, '#ffffff', .16, .4, .28, .4); }
  /* Aiming marks */
  const live = S.mode === 'play'; reticle.visible = live && S.roll <= 0; if (reticle.visible) { const d = 80; reticle.position.set(P.x + P.vx * .05, P.y + P.vy * .05, -d); reticle.scale.setScalar(2.1); reticle.userData.m.opacity = locked ? .25 : .7; }
  lockRing.visible = live && !!locked && !locked.gone; if (lockRing.visible) { const e = locked, d = -e.z + 17; lockRing.position.set(e.x, e.sea ? SEA + 7 : e.y, e.z); lockRing.scale.setScalar(Math.max(e.sea ? 9 : e.r * 1.25, d * .024)); lockRing.userData.m.color.setRGB(1, .72, .2); lockRing.rotation.z = .785; }
  sight.visible = live && E.some(e => e.sea && alive(e) && e.z > -520 && e.z < -40); if (sight.visible) { const p = bombPoint(); sight.position.set(p.x, landY(p.x, p.z) + (p.e ? 9 : 1.2), p.z); sight.userData.m.color.setRGB(...(p.e ? [3.2, .8, .3] : [1.2, 1.1, .8])); sight.scale.setScalar(p.e ? 11 + Math.sin(T * 14) : 9); }
  /* The camera trails the aircraft, a little behind its moves. On the title it swings out to one side */
  cam.shot = damp(cam.shot, title ? 1 : 0, title ? 1 : 2.4, dt); const s = cam.shot * cam.shot * (3 - 2 * cam.shot); cam.x = damp(cam.x, P.x, 7, dt); cam.y = damp(cam.y, P.y, 7, dt);
  const back = V.por ? 20 : 17, az = lerp(0, .62 + Math.sin(T * .13) * .16, s), D = lerp(back, V.por ? 23 : 18, s), cx = lerp(cam.x * .9, cam.x, s), cy = cam.y + lerp(V.por ? 5.6 : 4.9, 2.6, s);
  camera.position.set(cx + Math.sin(az) * D, cy, Math.cos(az) * D); camera.position.y = Math.max(camera.position.y, landY(camera.position.x, camera.position.z) + 3, landY(camera.position.x, camera.position.z - 9) + 3);
  const L = 60, side = V.por ? 0 : 19 * s; look.set(camera.position.x - Math.sin(az) * L - Math.cos(az) * side + (cam.x - cx) * .8 * (1 - s), cy - lerp(V.por ? 7.5 : 6.4, V.por ? 27 : 1, s) , camera.position.z - Math.cos(az) * L + Math.sin(az) * side);
  if (!calm && S.shake > 0) { const k = S.shake * S.shake * .7; camera.position.x += rr(-k, k); camera.position.y += rr(-k, k); } camera.lookAt(look); if (!calm) camera.rotateZ(-P.vx * .0022 * (1 - s)); camera.updateMatrixWorld();
  lens.uniforms.uHit.value = S.hit; rainFx(dt, (S.rainK = damp(S.rainK ?? 0, stage().rain, 1, dt)), camera.position); composer.render(dt);
}
const last = {}, put = (k, v, f) => { if (last[k] !== v) { last[k] = v; f(v); } };
function hud(dt) {
  put('s', Math.floor(S.score), v => $('score').textContent = v.toLocaleString()); put('c', mult(), v => $('chain').textContent = v > 1 ? '×' + v : ''); put('n', stage().name, v => $('sname').textContent = v); put('p', clamp(S.sd / S.len, 0, 1).toFixed(3), v => $('prog').style.transform = `scaleX(${v})`);
  put('a', S.armor, v => { [...$('pips').children].forEach((e, i) => e.className = i < v ? 'on' : ''); $('pips').classList.toggle('hurt', v < 3); }); put('m', S.bombs, v => [...$('bombs').children].forEach((e, i) => e.className = i < v ? 'on' : '')); put('l', (S.stunt / 100).toFixed(2), v => $('lbar').style.transform = `scaleX(${v})`);
  put('b', S.boss ? Math.max(S.boss.hp / S.boss.max, 0).toFixed(2) : '', v => { $('boss').style.display = v === '' ? 'none' : 'block'; if (v !== '') $('bhp').style.transform = `scaleX(${v})`; }); if (toastT > 0 && (toastT -= dt) <= 0) $('toast').style.opacity = 0;
  if (S.mode !== 'pause') engine(S.mode === 'play' ? .13 : 0, 1 + Math.hypot(P.vx, P.vy) * .0035 + (S.roll > 0 ? .25 : 0));
}

/* ---------- Start ---------- */
let prev = 0, slow = .016, frames = 0;
function frame(t) {
  requestAnimationFrame(frame); const raw = (t - prev) / 1000; prev = t; const dt = clamp(raw, .0001, .05); step(dt); visuals(dt); hud(dt);
  /* Lower the resolution a notch when the machine cannot hold a smooth rate */
  if (raw < .25 && ++frames > 60) { slow = slow * .97 + raw * .03; if (slow > .0235 && ratio > .6 && frames > (coarse ? 80 : 150)) { ratio = Math.max(.6, ratio - .25); frames = 0; slow = .016; resize(); } }
}
async function boot() {
  mute(store.get('sound', true)); A.mode = () => S.mode; A.key = () => stage().key; A.boss = () => !!S.boss; lockScreen(); ui();
  await world.build(p => $('load').firstElementChild.style.transform = `scaleX(${p})`); await document.fonts?.load?.('800 50px "Big Shoulders Display"').catch(() => {}); buildModels(); shadows = makeShadows(renderer); shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  smoke = new Particles(air, coarse ? 700 : 1300, true, 5); fire = new Particles(air, 1700, false, 8); rounds = new Rounds(air); tracers = new Tracers(air); rainFx = rain(air); world.onFlash = () => sfx.thunder();
  player = makeModel('player'); player.userData.sh = shadow('player'); air.add(player); wingmen = [-1, 1].map(s => { const m = makeModel('player'); m.rotation.order = 'YXZ'; m.scale.setScalar(.85); air.add(m); return {s, m, x: s * 90, y: 0, z: 60, on: false, bank: 0, sh: shadow('player')}; });
  /* Aiming marks: a reticle ahead of the guns, a bracket on the target they are led to, and the bomb sight on the water */
  const mark = (inner, depth) => { const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({transparent: true, opacity: .8, depthTest: depth, fog: false, side: THREE.DoubleSide}); g.add(new THREE.Mesh(new THREE.RingGeometry(.95, 1, 48), m)); for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.PlaneGeometry(.05, inner), m); b.position.set(Math.sin(i * 1.571), Math.cos(i * 1.571), 0); b.rotation.z = -i * 1.571; g.add(b); } g.children.forEach(c => c.renderOrder = 18); g.userData.m = m; air.add(g); return g; };
  reticle = mark(.3, false); lockRing = mark(.2, false); sight = mark(.5, false); sight.rotation.x = -Math.PI / 2;
  new ResizeObserver(resize).observe(host); resize(); world.next = -950; for (let i = 0; i < 330; i++) world.update(.05, 80, stage()); visuals(.016);
  ready = true; $('load').hidden = true; $('go').disabled = false; window.__ok = true; window.__game = {SCREEN, A, FOES, bombPoint, cone, aimed, alive, lock: () => locked, tracers, S, P, E, K, IN, V, TILT, U, world, begin, stunt, bomb, startBoss, WAVES, crate, rounds, camera, renderer, damage, step, ratio: () => ratio}; prev = performance.now(); requestAnimationFrame(frame);
}
boot().catch(e => { console.error(e); $('fail').style.display = 'block'; $('load').hidden = true; });

/* ---------- Install and offline ---------- */
const installed = matchMedia('(display-mode: standalone),(display-mode: fullscreen)').matches || navigator.standalone === true; let promptEv = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); promptEv = e; $('inst').hidden = false; }); addEventListener('appinstalled', () => { $('inst').hidden = true; $('note').textContent = 'Installed. It now plays without a connection.'; }); $('inst').onclick = async () => { const p = promptEv; promptEv = null; $('inst').hidden = true; await p?.prompt(); };
if ('serviceWorker' in navigator && self === top) navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => { const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1; if (!installed) $('note').textContent = ios ? 'Ready for offline play. To install it, tap Share, then Add to Home Screen.' : 'Ready for offline play.'; }).catch(() => {});
