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
   `world` holds everything at sea level and is drawn first, then clouds and fog, then `air` with the aircraft on top. */
const host = $('game'), renderer = new THREE.WebGLRenderer({antialias: false, powerPreference: 'high-performance'});
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .92; renderer.autoClear = false; host.appendChild(renderer.domElement);
const camera = new THREE.PerspectiveCamera(42, 1, 8, 900), world = new World(coarse), air = new THREE.Scene();
const key = new THREE.DirectionalLight(0xffffff, 2.6), fill = new THREE.HemisphereLight(0xffffff, 0x35506a, .9); air.add(key, fill);
const pmrem = new THREE.PMREMGenerator(renderer), envScene = new THREE.Scene(); let envRT = null;
envScene.add(new THREE.Mesh(new THREE.SphereGeometry(60, 24, 16), new THREE.ShaderMaterial({side: THREE.BackSide, uniforms: U, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 d;uniform vec3 uTop,uLow,uSun,uSunDir,uDeep;void main(){vec3 n=normalize(d);vec3 c=n.y>0.?mix(uLow,uTop,smoothstep(0.,.7,n.y)):mix(uLow*.6,uDeep,smoothstep(0.,.3,-n.y));c+=uSun*pow(max(dot(n,uSunDir),0.),40.)*1.6;gl_FragColor=vec4(c,1.);}'})));
function refreshEnv() { const n = pmrem.fromScene(envScene, .02, .1, 100); air.environment = n.texture; envRT?.dispose(); envRT = n; }

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, {type: THREE.HalfFloatType, samples: coarse ? 2 : 4}));
class ScenePass extends Pass { constructor() { super(); this.needsSwap = false; } render(r, w, read) { world.render(r, read, camera); r.setRenderTarget(read); r.clearDepth(); r.render(air, camera); } }
composer.addPass(new ScenePass());
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .34, .5, 1.05); composer.addPass(bloom);
const lens = new ShaderPass({uniforms: {tDiffuse: {value: null}, uHit: {value: 0}, uWarm: {value: 0}}, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'varying vec2 vUv;uniform sampler2D tDiffuse;uniform float uHit;void main(){vec2 c=vUv-.5;float r=dot(c,c);vec2 o=c*r*.005;vec3 s=vec3(texture2D(tDiffuse,vUv-o).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv+o).b);s*=1.-r*.62;s=mix(s,s*vec3(1.4,.4,.3)+vec3(.22,0.,0.),uHit*smoothstep(.03,.45,r));gl_FragColor=vec4(s,1.);}'});
composer.addPass(lens); composer.addPass(new OutputPass());

let ratio = Math.min(devicePixelRatio || 1, coarse ? 1.5 : 1.75);
/* What the camera can see at flight level: half widths at the top and bottom edges, and their z */
const V = {top: -40, bot: 30, wTop: 60, wBot: 40, X: 40, D: 82, por: false, far: -140};
const PITCH = 66 / 57.2958, T21 = Math.tan(21 / 57.2958);
function resize() {
  const w = Math.max(host.clientWidth, 1), h = Math.max(host.clientHeight, 1), asp = w / h; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); composer.setPixelRatio(ratio); composer.setSize(w, h); world.resize(Math.round(w * ratio), Math.round(h * ratio));
  camera.aspect = asp; camera.updateProjectionMatrix(); screenH.value = h * ratio * 1.3; V.por = asp < 1; V.D = clamp(20 / (T21 * asp), 82, 122);
  const cy = V.D * Math.sin(PITCH), cz = V.D * Math.cos(PITCH), hit = (a, y) => { const p = PITCH + a, t = (cy - y) / Math.sin(p); return [cz - Math.cos(p) * t, t * Math.cos(a) * T21 * asp]; };
  [V.top, V.wTop] = hit(-21 / 57.2958, 0); [V.bot, V.wBot] = hit(21 / 57.2958, 0); V.far = hit(-21 / 57.2958, SEA)[0]; V.X = Math.min((V.wBot - 3) / .78, 52);
}

/* ---------- State ---------- */
const S = {mode: 'title', stage: 0, loop: 0, sd: 0, speed: 34, score: 0, chain: 0, armor: 5, power: 1, bombs: 3, bombT: 0, stunt: 100, roll: 0, rollDir: 1, inv: 0, fire: 0, wave: 0, boss: null, bossDone: false, clearT: 0, over: 0, shake: 0, hit: 0, best: store.get('best', 0), wing: 0, len: 2300, slow: 1};
const P = {x: 0, z: 14, vx: 0, vz: 0, tx: 0, tz: 14}, K = {}, IN = {mode: 'keys', down: false}, E = [];
const stage = () => STAGES[S.stage], hard = () => 1 + S.stage * .14 + S.loop * .4, mult = () => 1 + Math.floor(S.chain / 10);
let rounds, tracers, fire, smoke, seaSmoke, seaFire, rainFx, shadows, player, shadowGeo, wingmen = [], sight, palT = 0, T = 0, ready = false;
const zMin = () => lerp(V.top, V.bot, .22), zMax = () => V.bot - 6;

/* Points on the sea are matched to flight level along the line of sight, so what lines up on screen is what gets hit */
const toAir = (x, y, z) => { const c = camera.position, t = c.y / (c.y - y); return {x: c.x + (x - c.x) * t, z: c.z + (z - c.z) * t}; };
const toGround = (x, z, y = SEA) => { const c = camera.position, t = (c.y - y) / c.y; return {x: c.x + (x - c.x) * t, z: c.z + (z - c.z) * t}; };

/* ---------- Effects ---------- */
function blast(x, z, k = 1, y = 0) {
  for (let i = 0; i < 16 * k; i++) { const a = R() * TAU, v = R() * 13 * k; fire.put(x, y, z, Math.cos(a) * v, rr(-3, 9), Math.sin(a) * v, i % 3 ? '#ff7a1e' : '#ffe2a0', 2.4 * k, 6 * k, rr(.22, .6), 1.5); }
  for (let i = 0; i < 18 * k; i++) { const a = R() * TAU, v = rr(20, 62); fire.put(x, y, z, Math.cos(a) * v, rr(-10, 25), Math.sin(a) * v, '#ffc25a', .8, .2, rr(.3, .8), 2.2, 30); }
  for (let i = 0; i < 11 * k; i++) { const a = R() * TAU, v = R() * 9 * k; smoke.put(x, y - 1, z, Math.cos(a) * v, rr(0, 5), Math.sin(a) * v, i % 2 ? '#1c1a1a' : '#3c3632', 2 * k, 9 * k, rr(.8, 1.9), .62); }
}
function surfaceBlast(x, y, z, k, water) {
  for (let i = 0; i < 20 * k; i++) { const a = R() * TAU, v = R() * 17 * k; seaFire.put(x, y + 1, z, Math.cos(a) * v, rr(3, 22), Math.sin(a) * v, i % 3 ? '#ff7a1e' : '#ffe2a0', 4 * k, 10 * k, rr(.25, .7), 1.4); }
  for (let i = 0; i < 16 * k; i++) { const a = R() * TAU, v = R() * 9; seaSmoke.put(x, y + 1, z, Math.cos(a) * v, rr(3, 12), Math.sin(a) * v, water && i % 2 ? '#e3eef0' : '#26211f', 4 * k, 15 * k, rr(1, 2.6), .7); }
}
function splash(x, z, k = 1) { for (let i = 0; i < 26 * k; i++) { const a = R() * TAU, v = R() * 8; seaSmoke.put(x, SEA + 1, z, Math.cos(a) * v, rr(8, 30) * k, Math.sin(a) * v, '#eef6f6', 2, 7 * k, rr(.7, 1.6), .85, 26); } sfx.splash(); }
let toastT = 0; function toast(a, b = '', t = 2.4) { const e = $('toast'); e.textContent = a; if (b) { const s = document.createElement('small'); s.textContent = b; e.append(s); } e.style.opacity = 1; toastT = t; }

/* ---------- Entities ---------- */
const pool = {};
function take(name) { const m = (pool[name] ??= []).pop() ?? makeModel(name); m.visible = true; m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); if (m.userData.flash) m.userData.flash.value = 0; return m; }
function give(e) { e.m.visible = false; e.m.parent?.remove(e.m); if (e.sh) world.scene.remove(e.sh); (pool[e.kind] ??= []).push(e.m); e.gone = true; }
function shadow(name) { const s = shadows[name], m = new THREE.Mesh(shadowGeo, s.mat); m.scale.setScalar(s.size * 1.25); m.renderOrder = 3; world.scene.add(m); return m; }
const FOES = {zero: {hp: 3, r: 2.7, score: 100, model: 'zero'}, green: {hp: 6, r: 2.7, score: 160, model: 'green'}, ace: {hp: 34, r: 2.9, score: 900, model: 'ace'}, bomber: {hp: 48, r: 5, score: 800, model: 'bomber'}};
function foe(type, path, o = {}) {
  const f = FOES[type], m = take(f.model); air.add(m); const e = {type, kind: f.model, m, path, hp: f.hp * (type === 'zero' ? 1 : lerp(1, hard(), .5)), r: f.r, score: f.score, t: -(o.delay || 0), x: 0, z: -999, yaw: Math.PI, bank: 0, gun: rr(.7, 2.4), sh: shadow(f.model), team: o.team, n: 0};
  if (o.team) { o.team.n++; o.team.left++; } m.visible = e.sh.visible = false; E.push(e); return e;
}
/* Flight paths return a position for a time in seconds, or nothing once finished */
const PATH = {
  weave: (x0, amp, v, ph = 0) => t => { const z = V.top - 7 + t * v; return z > V.bot + 9 ? null : [clamp(x0 + Math.sin(t * 1.35 + ph) * amp, -V.X, V.X), z]; },
  swoop: (s, z1, dur) => t => { const q = t / dur; if (q > 1) return null; const a = [s * (V.wTop + 9), V.top * .8], b = [-s * V.X * .55, z1], c = [-s * (V.wTop + 8), V.top * .55], i = 1 - q; return [i * i * a[0] + 2 * i * q * b[0] * 1.3 + q * q * c[0], i * i * a[1] + 2 * i * q * z1 * 1.5 + q * q * c[1]]; },
  turnback: (x0, s, v) => t => { const r = 7, d = -V.top * .95 + 2, t1 = d / v, t2 = Math.PI * r / v; if (t < t1) return [x0, V.top - 6 + t * v]; if (t < t1 + t2) { const a = (t - t1) * v / r; return [x0 + s * r * (1 - Math.cos(a)), V.top - 6 + d + Math.sin(a) * r]; } const z = V.top - 6 + d - (t - t1 - t2) * v * 1.15; return z < V.top - 9 ? null : [x0 + s * 2 * r, z]; },
  heavy: (x0, hold) => t => { const y = V.top + 13; const z = t < 3 ? lerp(V.top - 14, y, 1 - (1 - t / 3) ** 2) : t < hold ? y : y + (t - hold) ** 2 * 3; return z > V.bot + 14 ? null : [x0 + Math.sin(t * .5) * 7, z]; },
};
const team = (drop) => ({n: 0, left: 0, hit: 0, drop});
const WAVES = {
  vee(d) { const x = rr(-.6, .6) * V.X, g = team(d), n = V.por ? 1 : 2, a = rr(3, 9), v = rr(17, 21); for (let i = -n; i <= n; i++) foe('zero', PATH.weave(x + i * 7.6, a, v), {delay: Math.abs(i) * .38, team: g}); return 3.1; },
  swoop(d) { const s = R() < .5 ? 1 : -1, g = team(d), z = rr(0, 14); for (let i = 0; i < 5; i++) foe('zero', PATH.swoop(s, z, 4.6), {delay: i * .42, team: g}); return 3; },
  pincer(d) { const g = team(d), z = rr(-2, 10); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) foe('zero', PATH.swoop(s, z, 4.8), {delay: i * .5, team: g}); return 3.8; },
  turn(d) { const g = team(d); for (const s of [-1, 1]) for (let i = 0; i < 2; i++) foe('green', PATH.turnback(s * V.X * .62, -s, 25), {delay: i * .55, team: g}); return 3.4; },
  line(d) { const g = team(d), n = V.por ? 4 : 6; for (let i = 0; i < n; i++) foe(i % 2 ? 'green' : 'zero', PATH.weave(lerp(-.8, .8, i / (n - 1)) * V.X, 2, 19, i), {delay: i * .22, team: g}); return 3.6; },
  bomber() { foe('bomber', PATH.heavy(rr(-.5, .5) * V.X, 12), {team: team(pick())}); return 4.4; },
  ace() { const e = foe('ace', null, {team: team('gun')}); e.ai = 'ace'; e.x = rr(-.5, .5) * V.X; e.z = V.top - 8; return 5; },
  ship() { return ship() ? 2.4 : .4; },
};
const PLAN = [['vee', 'vee', 'swoop', 'swoop', 'line', 'ship', 'turn', 'bomber'], ['swoop', 'pincer', 'turn', 'ship', 'vee', 'bomber', 'ace'], ['pincer', 'line', 'turn', 'ace', 'bomber', 'ship', 'swoop'], ['pincer', 'line', 'turn', 'ship', 'ship', 'ace', 'bomber', 'vee']];
const pick = () => S.armor < 3 && R() < .6 ? 'fix' : S.power < 4 && R() < .55 ? 'gun' : !S.wing && R() < .5 ? 'wing' : R() < .5 ? 'fix' : 'bomb';

/* Ships live on the water. They are placed only where there is sea room */
function floater(name, o) { const m = take(name), d = m.userData.def; world.scene.add(m); const w = m.userData.wake ??= (() => { const q = wake(d.L * d.scale, d.B * d.scale); m.add(q); return q; })(); w.visible = true; const e = {type: name, kind: name, m, sea: true, x: 0, z: 0, t: 0, yaw: 0, L: d.L * d.scale, B: d.B * d.scale, gun: 1.2, guns: d.guns, scale: d.scale, ...o}; E.push(e); return e; }
function ship() {
  for (let k = 0; k < 8; k++) { const q = toGround(rr(-.75, .75) * V.wTop, V.top - 12), yaw = rr(-.7, .7) + (R() < .5 ? Math.PI : 0); let ok = true; for (let i = -2; i < 3; i++) for (let j = -1; j < 3; j++) if (world.groundAt(q.x + i * 11, q.z + j * 14) > -.9) ok = false; if (!ok) continue;
    floater('destroyer', {x: q.x, z: q.z, yaw, hp: 46 * lerp(1, hard(), .5), score: 1200, vx: -Math.sin(yaw) * 5, vz: -Math.cos(yaw) * 5}); return true; }
  return false;
}
function startBoss() {
  const b = stage().boss, h = hard(); S.speed0 = S.speed;
  if (b === 'flyingboat') { const m = take(b); air.add(m); S.boss = {type: b, kind: b, m, hp: 700 * h, r: 7, x: 0, z: V.top - 24, t: 0, yaw: Math.PI, bank: 0, score: 8000, sh: shadow(b), boss: true, gun: 2.5, vx: 0}; E.push(S.boss); }
  else { S.boss = floater(b, {hp: (b === 'carrier' ? 720 : 860) * h, score: 12000, boss: true, sx: V.wTop * 1.7, sz: V.top * .3, yaw: Math.PI / 2 - .42, gun: 2.5}); }
  S.boss.max = S.boss.hp; toast({flyingboat: 'Flying boat ahead', carrier: 'Enemy carrier', battleship: 'Enemy battleship'}[b], S.boss.sea ? 'Bombs do the most damage' : 'Watch its turrets', 3); $('bname').textContent = {flyingboat: 'Flying boat', carrier: 'Carrier', battleship: 'Battleship'}[b];
}
const LABEL = {gun: ['Guns', '#ffcf3f'], fix: ['Repair', '#7fe08a'], wing: ['Wingman', '#8fd0ff'], bomb: ['Bombs', '#ff8d5c']};
function crateModel(kind) {
  const g = new THREE.Group(), [text, c] = LABEL[kind], std = (color, r = .8) => new THREE.MeshStandardMaterial({color, roughness: r, side: THREE.DoubleSide});
  const ch = new THREE.Mesh(new THREE.SphereGeometry(2.3, 20, 8, 0, TAU, 0, 1.25), std(c)); ch.position.y = .2; const b = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.3, 1.5), std('#8a6a43')); b.position.set(0, -2.4, 0); g.add(ch, b);
  const v = document.createElement('canvas'); v.width = 256; v.height = 72; const q = v.getContext('2d'); q.font = '800 50px "Big Shoulders Display",Impact,sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.lineWidth = 11; q.lineJoin = 'round'; q.strokeStyle = '#0b1a26'; q.strokeText(text, 128, 38); q.fillStyle = c; q.fillText(text, 128, 38);
  const t = new THREE.CanvasTexture(v); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({map: t, depthTest: false})); s.scale.set(8.4, 2.36, 1); s.position.set(0, 0, 3.6); s.renderOrder = 21; g.add(s); g.userData = {}; return g;
}
function crate(kind, x, z) { const k = 'crate-' + kind, m = (pool[k] ??= []).pop() ?? crateModel(kind); m.visible = true; air.add(m); E.push({type: 'crate', kind: k, item: kind, m, x: clamp(x, -V.X + 3, V.X - 3), z, t: 0}); }
function collect(e) {
  sfx.crate(); const k = e.item; if (k === 'gun') { S.power = Math.min(4, S.power + 1); toast(S.power === 4 ? 'Full guns' : 'More guns', '', 1.2); } if (k === 'fix') { S.armor = Math.min(5, S.armor + 2); toast('Repaired', '', 1.2); } if (k === 'bomb') { S.bombs = Math.min(5, S.bombs + 3); toast('Bombs loaded', '', 1.2); }
  if (k === 'wing') { S.wing = 2; for (const w of wingmen) { w.x = P.x + w.s * 30; w.z = V.bot + 12; w.on = true; } toast('Wingmen on station', 'They stay until you are hit', 1.8); } S.score += 250;
}
function aimed(x, z, n, spread, v, size) { const a = Math.atan2(P.x - x, P.z - z); for (let i = 0; i < n; i++) { const b = a + (i - (n - 1) / 2) * spread; rounds.fire(x, z, Math.sin(b) * v, Math.cos(b) * v, size); } }
const visible = e => Math.abs(e.x) < V.wTop && e.z > V.top && e.z < V.bot;

function kill(e) {
  S.chain = Math.min(S.chain + 1, 90); S.score += e.score * mult(); S.shake = Math.max(S.shake, e.boss ? 1 : e.r > 4 || e.sea ? .5 : .12); sfx.boom(e.boss ? 2.2 : e.r > 4 || e.sea ? 1.5 : .8);
  if (e.team) { e.team.left--; e.team.hit++; if (!e.team.left && e.team.hit === e.team.n) { if (e.team.n > 1) S.score += 500 * mult(); if (e.team.drop) crate(e.team.drop, e.x, e.z); } }
  if (e.sea) { e.dying = 0; e.hp = 0; surfaceBlast(e.x, SEA + 3, e.z, e.boss ? 2.4 : 1.3); if (!e.boss) { const q = toAir(e.x, SEA, e.z); if (R() < .6) crate(pick(), q.x, q.z); } }
  else { blast(e.x, e.z, e.boss ? 2.6 : e.r > 4 ? 1.8 : 1); e.fall = 0; e.fy = 0; e.fv = -4; e.spinv = rr(2, 6) * (R() < .5 ? 1 : -1); e.hvx = e.vx || 0; e.hvz = e.vz || 0; }
  if (e.boss) { S.bossDone = true; S.clearT = 5.5; S.boss = null; rounds.list.length = 0; toast('Sector clear', 'Climbing out to the next one', 3.5); }
}
function damage(e, n) { if (e.dying !== undefined || e.fall !== undefined) return; e.hp -= n; e.flash = 1; if (e.hp <= 0) kill(e); }
function hurt() {
  if (S.inv > 0 || S.roll > 0 || S.mode !== 'play') return; S.armor--; S.inv = 1.8; S.hit = 1; S.shake = .8; S.chain = 0; sfx.hit(); for (let i = 0; i < 12; i++) fire.put(P.x, 0, P.z, rr(-25, 25), rr(0, 20), rr(-25, 25), '#ffc25a', 1, .3, .6, 2);
  if (S.wing) { S.wing--; const w = wingmen.find(w => w.on); if (w) w.on = false; }
  if (S.armor <= 0) { S.mode = 'dying'; S.over = 2.6; P.fall = 0; blast(P.x, P.z, 1.3); sfx.boom(1.6); engine(0, 1); }
}
function stunt() { if (S.mode !== 'play' || S.roll > 0) return; if (S.stunt < 50) { toast('Loop needs half a bar', '', 1); return; } S.stunt -= 50; S.roll = 1; S.rollDir = P.vx < 0 ? -1 : 1; sfx.loop(); }
function bomb() {
  if (S.mode !== 'play' || S.bombT > 0) return; if (S.bombs < 1) { toast('Reloading bombs', '', .9); return; } S.bombs--; S.bombT = .35; sfx.drop();
  const m = (pool.bomb ??= []).pop() ?? bombModel(); m.visible = true; air.add(m); E.push({type: 'bomb', kind: 'bomb', m, t: 0, x: P.x, z: P.z, x0: P.x, z0: P.z, ax: P.x, az: P.z - 11});
}
function bombModel() { const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({color: '#3d4a3a', roughness: .5}); const b = new THREE.Mesh(new THREE.CapsuleGeometry(.42, 1.7, 6, 12).rotateX(Math.PI / 2), m); const f = new THREE.Mesh(new THREE.BoxGeometry(1.3, .08, .6), m); f.position.z = 1.3; const h = f.clone(); h.rotation.z = Math.PI / 2; g.add(b, f, h); g.userData = {}; return g; }

/* ---------- Game flow ---------- */
function ui() {
  $('ttl').textContent = S.mode === 'pause' ? 'Paused' : S.mode === 'over' ? 'Shot down' : 'Leeward Squadron'; $('go').textContent = S.mode === 'pause' ? 'Resume' : S.mode === 'over' ? 'Fly again from ' + stage().name : 'Take off';
  $('again').hidden = S.mode === 'title'; $('snd').textContent = 'Sound: ' + (A.on ? 'on' : 'off'); $('str').textContent = 'Steer: ' + {tilt: 'tilt', light: 'light tilt', drag: 'drag'}[TILT.mode];
  if (S.mode === 'over') $('msg').textContent = `Score ${Math.floor(S.score).toLocaleString()}. Best ${Math.floor(S.best).toLocaleString()}.`; else if (S.mode === 'pause') $('msg').textContent = `${stage().name}, score ${Math.floor(S.score).toLocaleString()}.`;
  document.body.classList.toggle('play', S.mode === 'play' || S.mode === 'dying'); document.body.classList.toggle('mid', S.mode === 'pause' || S.mode === 'over');
}
function clearAll() { for (const e of E) give(e); E.length = 0; rounds.list.length = 0; tracers.list.length = 0; S.boss = null; }
function begin(n, score = 0) {
  clearAll(); Object.assign(S, {mode: 'play', stage: n % 4, loop: Math.floor(n / 4), sd: 0, score, chain: 0, armor: 5, power: score ? S.power : 1, bombs: 3, stunt: 100, roll: 0, inv: 2, wave: 2.2, bossDone: false, clearT: 0, hit: 0, shake: 0, wing: 0, slow: 1});
  Object.assign(P, {x: 0, z: V.bot + 8, vx: 0, vz: -20, tx: 0, tz: lerp(V.top, V.bot, .72), fall: undefined}); for (const w of wingmen) w.on = false; palT = 0; toast(stage().name, S.loop ? `Tour ${S.loop + 1}` : stage().brief, 2.8); ui();
}
function pause() { if (S.mode !== 'play') return; S.mode = 'pause'; for (const k in K) K[k] = false; IN.down = false; engine(0, 1); holdScreen(false); ui(); $('go').focus(); }
let starting = false;
async function launch(fn) { if (starting || !ready) return; starting = true; audioStart(); document.activeElement?.blur(); try { await tiltStart(); } finally { starting = false; } fn(); if (!TILT.on && coarse) IN.mode = 'touch'; if (S.mode === 'play' && P.z < V.bot) { P.tx = P.x; P.tz = P.z; } holdScreen(true); }
const go = () => launch(() => { if (S.mode === 'pause') { S.mode = 'play'; ui(); } else begin(S.mode === 'over' ? S.stage + S.loop * 4 : 0); });

/* ---------- Tilt steering: the aircraft rolls across the screen like a marble on a tray ---------- */
const TILT = {mode: store.get('steer', 'tilt'), lean: 0, pitch: 0, zero: null, settle: 0, seen: 0, on: false, wait: 0}, DEG = 57.29578, wrap = d => ((d + 540) % 360 + 360) % 360 - 180;
function tiltEvent(e) { if (e.beta == null || e.gamma == null) return; const b = e.beta / DEG, g = e.gamma / DEG, a = (screen.orientation?.angle ?? window.orientation ?? 0) / DEG, x = -Math.cos(b) * Math.sin(g), y = Math.sin(b), z = Math.cos(b) * Math.cos(g), sx = x * Math.cos(a) - y * Math.sin(a), sy = x * Math.sin(a) + y * Math.cos(a); TILT.lean = -Math.asin(clamp(sx, -1, 1)) * DEG; TILT.pitch = Math.atan2(sy, z) * DEG; TILT.seen = performance.now(); }
const recenter = () => { TILT.zero = null; TILT.settle = .35; }; addEventListener('orientationchange', recenter); screen.orientation?.addEventListener?.('change', recenter);
function tiltSteer(dt) {
  if (!TILT.on || S.mode !== 'play') return; if (!TILT.seen) { if ((TILT.wait += dt) > 1.5) { TILT.on = false; IN.mode = 'touch'; toast('Drag to steer', 'No motion sensor available here'); } return; }
  TILT.zero ??= {lean: TILT.lean, pitch: TILT.pitch}; if (TILT.settle > 0) { TILT.settle -= dt; TILT.zero.lean = lerp(TILT.zero.lean, TILT.lean, .2); TILT.zero.pitch += wrap(TILT.pitch - TILT.zero.pitch) * .2; } if (IN.mode !== 'tilt') return;
  const k = TILT.mode === 'light' ? 1.6 : 1, soft = v => Math.sign(v) * Math.max(0, Math.abs(v) - 1.2), l = clamp(soft(wrap(TILT.lean - TILT.zero.lean) * k) / 20, -1, 1), p = clamp(soft(wrap(TILT.pitch - TILT.zero.pitch) * k) / 16, -1, 1), mid = lerp(V.top, V.bot, .68);
  P.tx = damp(P.tx, l * V.X, 16, dt); P.tz = damp(P.tz, p < 0 ? lerp(mid, zMin(), -p) : lerp(mid, zMax(), p), 16, dt);
}
let listening = false;
async function tiltStart() {
  TILT.on = false; if (!document.body.classList.contains('touch') || TILT.mode === 'drag' || !window.DeviceOrientationEvent) return;
  try { if (DeviceOrientationEvent.requestPermission && await DeviceOrientationEvent.requestPermission() !== 'granted') { toast('Drag to steer', 'Motion access was refused'); return; } } catch { return; }
  if (!listening) { listening = true; addEventListener('deviceorientation', tiltEvent); } TILT.on = true; TILT.wait = 0; TILT.seen = 0; recenter(); IN.mode = 'tilt';
}
let wakeLock = null;
async function holdScreen(on) { try { if (on) { if (!wakeLock || wakeLock.released) wakeLock = await navigator.wakeLock?.request('screen'); if (S.mode !== 'play') { wakeLock?.release(); wakeLock = null; } } else { wakeLock?.release(); wakeLock = null; } } catch {} try { if (coarse) on ? await screen.orientation.lock(screen.orientation.type) : screen.orientation.unlock(); } catch {} }

/* ---------- Input ---------- */
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; const c = e.code;
  if (S.mode === 'play') { if (/^Arrow|^Space$/.test(c)) e.preventDefault(); K[c] = true; if (/^Arrow|^Key[WASD]$/.test(c)) IN.mode = 'keys'; if (e.repeat) return; if (c === 'KeyE' || c === 'KeyQ') stunt(); if (c === 'KeyF' || c === 'KeyB' || c.startsWith('Shift')) bomb(); if (c === 'KeyP' || c === 'Escape') pause(); if (c === 'KeyM') $('snd').click(); }
  else if (!e.repeat && (c === 'KeyP' || (c === 'Enter' || c === 'Space') && e.target.tagName !== 'BUTTON') && S.mode !== 'dying') { e.preventDefault(); go(); }
});
addEventListener('keyup', e => { K[e.code] = false; });
const ray = new THREE.Vector3(); let drag = null;
function aim(e) { ray.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1, .5).unproject(camera).sub(camera.position); const t = -camera.position.y / ray.y; P.tx = clamp(camera.position.x + ray.x * t, -V.X, V.X); P.tz = clamp(camera.position.z + ray.z * t, zMin(), zMax()); }
host.addEventListener('contextmenu', e => e.preventDefault());
host.addEventListener('pointerdown', e => { if (S.mode !== 'play') return; e.preventDefault(); host.setPointerCapture?.(e.pointerId); if (e.pointerType === 'mouse') { if (e.button === 2) { bomb(); return; } IN.down = true; IN.mode = 'mouse'; aim(e); } else if (IN.mode !== 'tilt') { document.body.classList.add('touch'); IN.mode = 'touch'; drag = {id: e.pointerId, x: e.clientX, y: e.clientY}; P.tx = P.x; P.tz = P.z; } });
host.addEventListener('pointermove', e => { if (S.mode !== 'play') return; if (e.pointerType === 'mouse') { if (e.movementX || e.movementY) { IN.mode = 'mouse'; aim(e); } } else if (drag?.id === e.pointerId) { const k = (V.bot - V.top) / innerHeight * 1.25; P.tx = clamp(P.tx + (e.clientX - drag.x) * k, -V.X, V.X); P.tz = clamp(P.tz + (e.clientY - drag.y) * k, zMin(), zMax()); drag.x = e.clientX; drag.y = e.clientY; } });
for (const n of ['pointerup', 'pointercancel']) host.addEventListener(n, e => { if (e.pointerType === 'mouse' ? e.button !== 2 : drag?.id === e.pointerId) { IN.down = false; drag = null; } });
for (const b of document.querySelectorAll('#touch button')) b.addEventListener('pointerdown', e => { e.preventDefault(); b.dataset.a === 'loop' ? stunt() : bomb(); });
addEventListener('blur', pause); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
$('go').onclick = go; $('again').onclick = () => launch(() => begin(0)); $('menuBtn').onclick = pause; $('snd').onclick = () => { mute(!A.on); store.set('sound', A.on); ui(); }; $('str').onclick = () => { TILT.mode = {tilt: 'light', light: 'drag', drag: 'tilt'}[TILT.mode] ?? 'tilt'; store.set('steer', TILT.mode); ui(); };
const padPrev = {};
function pad() { let g = null; try { g = [...(navigator.getGamepads?.() ?? [])].find(Boolean); } catch {} if (!g) return null; const b = i => !!g.buttons[i]?.pressed, edge = i => { const v = b(i) && !padPrev[i]; padPrev[i] = b(i); return v; }, dz = v => Math.abs(v) < .16 ? 0 : v; if (edge(9) && S.mode !== 'dying') S.mode === 'play' ? pause() : go(); if (edge(1)) stunt(); if (edge(2)) bomb(); return {x: dz(g.axes[0] || 0), z: dz(g.axes[1] || 0), fire: b(0) || b(7)}; }

/* ---------- Simulation ---------- */
function steer(dt, g) {
  let ax = 0, az = 0;
  if (S.mode === 'title' || S.mode === 'over') { ax = clamp((Math.sin(T * .35) * 12 - P.x) * .06, -1, 1); az = clamp((lerp(V.top, V.bot, .55) - P.z) * .06, -1, 1); }
  else { const kx = (K.ArrowRight || K.KeyD ? 1 : 0) - (K.ArrowLeft || K.KeyA ? 1 : 0), kz = (K.ArrowDown || K.KeyS ? 1 : 0) - (K.ArrowUp || K.KeyW ? 1 : 0); if (g && (g.x || g.z)) { IN.mode = 'pad'; ax = g.x; az = g.z; } else if (IN.mode === 'keys') { const l = kx && kz ? .75 : 1; ax = kx * l; az = kz * l; } else if (IN.mode !== 'pad') { ax = clamp((P.tx - P.x) * .19, -1, 1); az = clamp((P.tz - P.z) * .19, -1, 1); } }
  P.vx = damp(P.vx, ax * 60, 8.5, dt); P.vz = damp(P.vz, az * 44, 8.5, dt); P.x += P.vx * dt; P.z += P.vz * dt; const cx = clamp(P.x, -V.X, V.X); if (cx !== P.x) { P.x = cx; P.vx *= .4; }
  if (P.z > zMax()) P.z = Math.max(zMax(), P.z - 30 * dt); if (P.z < zMin()) { P.z = zMin(); P.vz = 0; }
}
function shoot() {
  const v = -165, g = (x, a = 0, z = 0) => tracers.fire(P.x + x, P.z - 3 + z, a, v); S.gun = !S.gun; const s = [[1.95], [1.95, 2.35], [1.7, 2.1, 2.5], [1.5, 1.95, 2.4]][S.power - 1]; for (const x of s) { g(x); g(-x); } if (S.power >= 3) { g(2.7, 26); g(-2.7, -26); } if (S.power >= 4) { g(2.9, 52); g(-2.9, -52); }
  for (const x of [1.95, -1.95]) fire.put(P.x + x, 0, P.z - 2.6, 0, 0, -30, '#ffd27a', 1.5, .4, .06, 2); for (const w of wingmen) if (w.on) { tracers.fire(w.x + 1.2, w.z - 2, 0, v); tracers.fire(w.x - 1.2, w.z - 2, 0, v); } sfx.gun();
}
function bossAct(b, dt) {
  const h = hard(), rage = b.hp < b.max * .5; b.t += dt; b.gun -= dt; b.sub = (b.sub ?? 6) - dt;
  if (b.sub <= 0 && E.length < 16) { b.sub = b.type === 'carrier' ? 4.2 : 8; const d = R() < .5 ? pick() : null; b.type === 'carrier' ? WAVES.swoop(d) : R() < .5 ? WAVES.swoop(d) : WAVES.vee(d); }
  if (!b.sea) {
    const px = b.x; b.x = Math.sin(b.t * .55) * V.X * (V.por ? .35 : .62); b.z = damp(b.z, V.top + (V.por ? 22 : 20) + Math.sin(b.t * .9) * 3, 1.3, dt); b.vx = (b.x - px) / dt; b.bank = clamp(b.vx * .02, -.4, .4); b.vz = 0;
    if (b.gun <= 0 && b.t > 2.6) { b.n = (b.n ?? 0) + 1; const k = b.n % 6; if (k < 3) { aimed(b.x, b.z + 9, rage ? 5 : 3, .2, 25 + h * 2); b.gun = .55; } else if (k === 3) { for (let i = 0; i < 22; i++) { const a = i / 22 * TAU + b.t; rounds.fire(b.x, b.z, Math.sin(a) * 19, Math.cos(a) * 19, 1.7); } b.gun = 1.1; } else { for (const s of [-1, 1]) aimed(b.x + s * 11, b.z + 2, 3, .13, 30, 1.6); b.gun = (rage ? .7 : 1.2) / Math.sqrt(h); } }
  } else {
    b.sx = damp(b.sx, Math.sin(b.t * .28) * V.X * .3, .55, dt); const q = toGround(b.sx, lerp(V.top, V.bot, V.por ? .27 : .33) + Math.sin(b.t * .4) * 2, SEA); b.x = q.x; b.z = q.z;
    if (b.gun <= 0 && b.t > 3) { b.n = (b.n ?? 0) + 1; const pick = [0, 1].map(i => b.guns[(b.n * (i ? 3 : 1) + i * 4) % b.guns.length]); for (const p of pick) { const a = gunAt(b, p); if (b.n % 5 === 4) for (let i = 0; i < 12; i++) { const r = i / 12 * TAU + b.t; rounds.fire(a.x, a.z, Math.sin(r) * 17, Math.cos(r) * 17, 1.7); } else aimed(a.x, a.z, rage ? 4 : 3, .16, 23 + h * 2); muzzle(b, p); } if (b.type === 'battleship' && b.n % 3 === 0) for (let i = 0; i < (rage ? 4 : 3); i++) flak(P.x + rr(-14, 14), P.z + rr(-9, 7), i * .16); if (b.type === 'carrier' && b.n % 4 === 0) flak(P.x, P.z, 0); b.gun = (rage ? .62 : .95) / Math.sqrt(h); }
  }
}
const gunAt = (e, p) => { const c = Math.cos(e.yaw), s = Math.sin(e.yaw), x = p[0] * e.scale, z = p[2] * e.scale; return toAir(e.x + x * c + z * s, SEA + p[1] * e.scale, e.z - x * s + z * c); };
function muzzle(e, p) { const c = Math.cos(e.yaw), s = Math.sin(e.yaw), x = p[0] * e.scale, z = p[2] * e.scale; for (let i = 0; i < 4; i++) seaFire.put(e.x + x * c + z * s, SEA + p[1] * e.scale + 1, e.z - x * s + z * c, rr(-4, 4), rr(4, 14), rr(-4, 4), '#ffb35a', 4, 1.5, .16, 2); }
/* Heavy shells: a ring marks the spot for a second before the burst */
const ringGeo = new THREE.RingGeometry(.9, 1, 48).rotateX(-Math.PI / 2);
function flak(x, z, delay) { const m = (pool.flak ??= []).pop() ?? (() => { const g = new THREE.Group(), a = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({color: new THREE.Color(2.6, .5, .15), transparent: true, depthTest: false})), b = new THREE.Mesh(ringGeo, a.material); g.add(a, b); a.renderOrder = b.renderOrder = 19; g.userData = {b}; return g; })(); m.visible = false; air.add(m); E.push({type: 'flak', kind: 'flak', m, x: clamp(x, -V.X, V.X), z: clamp(z, V.top, V.bot), t: -delay, R: 5.2}); }

function stepEntity(e, dt) {
  const m = e.m;
  if (e.type === 'crate') { e.t += dt; e.z += 9 * dt; m.position.set(e.x + Math.sin(e.t * 1.6) * 1.2, 0, e.z); m.rotation.z = Math.sin(e.t * 1.6) * .16; if (S.mode === 'play' && Math.hypot(P.x - e.x, P.z - e.z) < 5.2) { collect(e); give(e); } else if (e.z > V.bot + 8) give(e); return; }
  if (e.type === 'flak') { e.t += dt; if (e.t < 0) return; m.visible = true; m.position.set(e.x, 0, e.z); m.scale.setScalar(e.R); m.userData.b.scale.setScalar(clamp(1 - e.t / 1.05, .01, 1)); if (e.t > 1.05) { sfx.flak(); fire.put(e.x, 0, e.z, 0, 0, 0, '#ff9a3c', 9, 3, .16, 1.6); for (let i = 0; i < 9; i++) { const a = R() * TAU, v = R() * 9; smoke.put(e.x, 0, e.z, Math.cos(a) * v, rr(0, 3), Math.sin(a) * v, '#17171b', 3, 7, rr(.6, 1.4), .75); } if (Math.hypot(P.x - e.x, P.z - e.z) < e.R) hurt(); give(e); } return; }
  if (e.type === 'bomb') { e.t += dt / .8; const q = toGround(e.ax, e.az), k = e.t * e.t, g = Math.max(world.groundAt(q.x, q.z), 0); e.x = lerp(e.x0, q.x, k); e.z = lerp(e.z0, q.z, k); m.position.set(e.x, lerp(-1, SEA + g, k), e.z); m.rotation.x = -k * 1.1;
    if (e.t >= 1) { surfaceBlast(q.x, SEA + g, q.z, 1.25, g <= 0); if (g <= 0) splash(q.x, q.z, 1.2); sfx.boom(1.3); S.shake = Math.max(S.shake, .35); for (const o of E) if (o.sea && o.dying === undefined && shipGap(o, q.x, q.z) < 8.5) { damage(o, 46); S.score += 100; } give(e); } return; }
  if (e.flash > 0) e.flash = Math.max(0, e.flash - dt * 12);
  if (e.sea) return stepShip(e, dt);
  if (e.fall !== undefined) return stepFall(e, dt);
  /* Aircraft */
  if (e.boss) bossAct(e, dt);
  else { e.t += dt; if (e.t < 0) return; const px = e.x, pz = e.z, first = !m.visible;
    if (e.ai === 'ace') { const leave = e.t > 13; e.vx = damp(e.vx ?? 0, leave ? 0 : clamp((P.x + Math.sin(e.t * 1.7) * 13 - e.x) * 1.6, -32, 32), 3, dt); e.vz = damp(e.vz ?? 20, leave ? 34 : (V.top + 14 + Math.sin(e.t * 1.1) * 7 - e.z) * 1.4, 3, dt); e.x += e.vx * dt; e.z += e.vz * dt; if (e.z > V.bot + 10) { e.gone = true; } }
    else { const p = e.path(e.t); if (!p) e.gone = true; else { [e.x, e.z] = p; if (!first) { e.vx = (e.x - px) / dt; e.vz = (e.z - pz) / dt; } } }
    if (e.gone) { e.gone = false; if (e.team) e.team.left--; give(e); return; } m.visible = e.sh.visible = true;
    const face = e.ai === 'ace' || e.type === 'bomber' ? Math.PI + clamp((e.vx ?? 0) * .014, -.5, .5) : first ? e.yaw : Math.atan2(-(e.vx ?? 0), -(e.vz ?? 1)), turn = Math.atan2(Math.sin(face - e.yaw), Math.cos(face - e.yaw)); e.yaw = first ? face : e.yaw + turn * Math.min(1, dt * 9); e.bank = damp(e.bank, clamp(e.ai === 'ace' ? -(e.vx ?? 0) * .035 : turn * 5, -1.15, 1.15), 6, dt);
    e.gun -= dt; if (e.gun <= 0 && visible(e) && S.mode === 'play') { const h = hard(); if (e.type === 'ace') { e.n++; aimed(e.x, e.z + 3, 2, .1, 34); e.gun = e.n % 4 ? .16 : 1.5 / Math.sqrt(h); } else if (e.type === 'bomber') { e.n++; if (e.n % 2) aimed(e.x, e.z + 5, 5, .2, 21); else for (const s of [-1, 1]) aimed(e.x + s * 4, e.z, 2, .12, 26); e.gun = 1.35 / Math.sqrt(h); } else if (e.z < P.z - 12) { aimed(e.x, e.z + 2, 1, 0, 22 + 3 * h); e.gun = rr(1.7, 4.2) / h; } else e.gun = .5; } }
  m.position.set(e.x, 0, e.z); m.rotation.set(0, e.yaw, 0); m.userData.inner.rotation.z = e.bank; m.userData.flash.value = e.flash || 0; if (e.boss && e.hp < e.max * .5 || e.type === 'bomber' && e.hp < 20) if (R() < .5) smoke.put(e.x + rr(-6, 6), 0, e.z, 0, 0, -6, '#2a2624', 1.5, 6, 1, .6);
  if (S.mode === 'play' && Math.hypot(P.x - e.x, P.z - e.z) < e.r + 1.1 && S.inv <= 0 && S.roll <= 0) { hurt(); damage(e, 14); }
  placeShadow(e.sh, e.x, 0, e.z, e.yaw);
}
function stepFall(e, dt) {
  const m = e.m; e.fall += dt; e.fv -= 21 * dt; e.fy += e.fv * dt; e.hvx *= 1 - dt * .4; e.hvz = damp(e.hvz, S.speed * .55, 1, dt); e.x += e.hvx * dt; e.z += e.hvz * dt;
  if (e.fy < -14 && m.parent === air) world.scene.add(m); const low = m.parent !== air, s = low ? seaSmoke : smoke, f = low ? seaFire : fire, big = e.r > 4 ? 2 : 1;
  s.put(e.x + rr(-.5, .5), e.fy, e.z, rr(-1, 1), 2, rr(-1, 1), '#1d1a19', 1.6 * big, 5 * big, rr(.9, 1.8), .6); if (R() < .8) f.put(e.x, e.fy, e.z, rr(-2, 2), 3, rr(-2, 2), '#ff8a2a', 2.2 * big, .8, .3, 1.4);
  m.position.set(e.x, e.fy, e.z); m.rotation.set(-Math.min(e.fall * .5, .9), e.yaw + e.fall * e.spinv * .25, 0); m.userData.inner.rotation.z = e.bank + e.fall * e.spinv; m.userData.flash.value = Math.max(0, .5 - e.fall * 4); placeShadow(e.sh, e.x, e.fy, e.z, e.yaw);
  const g = Math.max(world.groundAt(e.x, e.z), 0); if (e.fy < SEA + g) { g > 0 ? surfaceBlast(e.x, SEA + g, e.z, .9 * big) : splash(e.x, e.z, big); give(e); }
}
/* Distance from a point on the water to the hull */
function shipGap(e, x, z) { const c = Math.cos(e.yaw), s = Math.sin(e.yaw), dx = x - e.x, dz = z - e.z, u = Math.abs(dx * c - dz * s) - e.B / 2, v = Math.abs(dx * s + dz * c) - e.L / 2; return Math.max(u, v); }
function stepShip(e, dt) {
  const m = e.m; e.t += dt; if (e.boss && e.dying === undefined) bossAct(e, dt); else { e.x += (e.vx || 0) * dt; e.z += ((e.vz || 0) + S.speed) * dt; }
  let y = SEA + Math.sin(e.t * 1.1) * .15, roll = Math.sin(e.t * .9) * .025;
  if (e.dying !== undefined) { e.dying += dt; y -= e.dying * e.dying * (e.boss ? .55 : .8); roll += e.dying * .13; m.userData.wake.visible = false; if (R() < (e.boss ? .9 : .4)) { const q = rr(-.45, .45) * e.L; surfaceBlast(e.x + Math.sin(e.yaw) * q, SEA + 3, e.z + Math.cos(e.yaw) * q, rr(.3, e.boss ? 1.1 : .6)); if (R() < .15) sfx.boom(.9); } if (e.dying > (e.boss ? 6 : 4)) { give(e); return; } }
  m.position.set(e.x, y, e.z); m.rotation.set(0, e.yaw, 0); m.userData.inner.rotation.z = roll; m.userData.mat.emissive.setRGB(1, .7, .45).multiplyScalar((e.flash || 0) * .35);
  if (e.dying === undefined && e.hp < (e.boss ? e.max * .6 : 26) && R() < .6) seaSmoke.put(e.x + rr(-2, 2), SEA + 5, e.z + rr(-6, 6), 2, 9, 3, '#1b1817', 3, 11, 2, .6);
  if (!e.boss) { const a = toAir(e.x, SEA, e.z); if (a.z > V.bot + 22) { give(e); return; } e.gun -= dt; if (e.gun <= 0 && e.dying === undefined && S.mode === 'play' && Math.abs(a.x) < V.wTop && a.z > V.top && a.z < P.z - 8) { const p = e.guns[Math.floor(R() * 3)], q = gunAt(e, p); muzzle(e, p); if (R() < .45) flak(P.x + P.vx * .5, P.z + P.vz * .3, 0); else aimed(q.x, q.z, 3, .17, 22); e.gun = 1.7 / Math.sqrt(hard()); } }
}
/* The shadow falls down-sun of the aircraft, drawn in closer than life so that it stays on screen */
function placeShadow(sh, x, y, z, yaw) { const q = toGround(x + 4.5, z + 6.5), k = clamp(1 + y / 60, 0, 1); const gx = lerp(x, q.x, k), gz = lerp(z, q.z, k), g = Math.max(world.groundAt(gx, gz), 0); sh.position.set(gx, SEA + g + .3, gz); sh.rotation.y = yaw; }

function step(dt) {
  const g = pad(); if (S.mode === 'pause') return; tiltSteer(dt); T += dt; const live = S.mode === 'play';
  const want = S.boss?.sea ? 15 : 34; S.speed = damp(S.speed, want, .9, dt);
  if (live && !S.boss && !S.bossDone) { S.sd += S.speed * dt; S.wave -= dt; const near = S.len - S.sd; if (near < 330 && stage().boss !== 'flyingboat') world.next = Math.max(world.next, 200); if (near <= 0) startBoss(); else if (S.wave <= 0 && near > 90) { const p = PLAN[S.stage], n = p[Math.min(Math.floor(R() * p.length), Math.floor(S.sd / 130) + 1)]; S.wave = WAVES[n](R() < .5 ? pick() : S.power < 2 ? 'gun' : null) / Math.min(hard(), 1.9); } }
  if (S.boss?.sea) world.next = Math.max(world.next, 120);
  if (S.clearT > 0 && live && (S.clearT -= dt) <= 0) { const n = S.stage + S.loop * 4 + 1; Object.assign(S, {stage: n % 4, loop: Math.floor(n / 4), sd: 0, wave: 2.5, bossDone: false, armor: Math.min(5, S.armor + 1), bombs: Math.max(3, S.bombs)}); palT = 0; toast(stage().name, S.loop ? `Tour ${S.loop + 1}` : stage().brief, 2.8); }
  world.update(dt, S.speed, stage(), V.far - 8);
  if (S.mode === 'dying') { S.over -= dt; P.fall += dt; if (S.over <= 0) { S.mode = 'over'; S.best = Math.max(S.best, S.score); store.set('best', S.best); P.fall = undefined; P.z = V.bot + 10; clearAll(); holdScreen(false); ui(); $('go').focus(); } } else steer(dt, g);
  S.inv = Math.max(0, S.inv - dt); S.hit = Math.max(0, S.hit - dt * 2); S.shake = Math.max(0, S.shake - dt * 1.7); S.roll = Math.max(0, S.roll - dt / 1.05); S.bombT -= dt; if (live) { S.stunt = Math.min(100, S.stunt + 9 * dt); const max = 3; if (S.bombs < max) { S.load = (S.load ?? 0) + dt / (S.boss?.sea ? 1.7 : 4.5); if (S.load >= 1) { S.load = 0; S.bombs++; } } }
  S.fire -= dt; const shootNow = live && S.roll <= 0 && (K.Space || IN.down || g?.fire || IN.mode === 'touch' || IN.mode === 'tilt'); if (shootNow && S.fire <= 0) { S.fire = .105; shoot(); }
  tracers.update(dt, b => { for (const e of E) { if (e.gone || e.hp === undefined || e.dying !== undefined || e.fall !== undefined || e.t < 0) continue; if (e.sea) { const q = toGround(b.x, b.z, SEA + 2); if (shipGap(e, q.x, q.z) < .4) { damage(e, 1); if (R() < .5) { seaFire.put(q.x, SEA + 5, q.z, rr(-9, 9), rr(6, 18), rr(-9, 9), '#ffd27a', 2.4, .5, .2, 2); sfx.tick(); } return true; } } else if (Math.abs(b.z - e.z) < e.r + 1 && Math.hypot(b.x - e.x, (b.z - e.z) * .85) < e.r) { damage(e, 1); fire.put(b.x, .5, b.z, rr(-12, 12), 6, rr(-12, 12), '#ffd27a', 1.8, .4, .16, 2); if (R() < .4) sfx.tick(); return true; } } return false; }, V.top - 6);
  for (let i = 0; i < E.length; i++) stepEntity(E[i], dt); for (let i = E.length - 1; i >= 0; i--) if (E[i].gone) E.splice(i, 1);
  rounds.update(dt, b => { if (S.mode === 'play' && S.roll <= 0 && Math.hypot(b.x - P.x, b.z - P.z) < .95 + b.size * .2) { hurt(); return true; } return false; }, b => b.z > V.bot + 4 || b.z < V.top - 8 || Math.abs(b.x) > V.wTop + 8);
  for (const w of wingmen) { const tx = w.on ? P.x + w.s * 8.5 : P.x + w.s * 90, tz = w.on ? P.z + 6 : V.bot + 40; const px = w.x; w.x = damp(w.x, tx, w.on ? 5 : 1, dt); w.z = damp(w.z, tz, w.on ? 5 : .7, dt); w.bank = damp(w.bank, clamp(-(w.x - px) / dt * .02, -.8, .8), 7, dt); const show = Math.abs(w.x) < V.wTop + 10 && w.z < V.bot + 11 && S.mode !== 'title'; w.m.visible = w.sh.visible = show; w.m.position.set(w.x, -1, w.z); w.m.userData.inner.rotation.z = w.bank; placeShadow(w.sh, w.x, 0, w.z, 0); }
  fire.update(dt, 0); smoke.update(dt, S.speed * .35); seaFire.update(dt, S.speed); seaSmoke.update(dt, S.speed);
}

/* ---------- Frame visuals ---------- */
const look = new THREE.Vector3(), cam = {x: 0, y: 80, z: 40, lz: 0, shot: 1};
function visuals(dt) {
  const wantClear = S.boss?.sea ? 1 : 0; S.clear = damp(S.clear ?? 0, wantClear, .8, dt); if (palT >= 5 && Math.abs(S.clear - wantClear) > .01) world.palette(stage(), .2, S.clear);
  if (palT < 5) { const jump = palT === 0 && S.mode === 'title'; palT += dt; world.palette(stage(), jump || palT > 4.6 ? 1 : 1 - Math.exp(-1.5 * dt), S.clear); if (jump || (S.env = (S.env ?? 0) - dt) <= 0) { refreshEnv(); S.env = .9; } if (palT >= 5) refreshEnv(); key.color.copy(U.uSun.value).lerp(new THREE.Color(1, 1, 1).multiplyScalar(Math.max(U.uSun.value.r, .6)), .35); key.intensity = .85; key.position.copy(U.uSunDir.value).multiplyScalar(40).add(new THREE.Vector3(0, 12, 18)); fill.color.copy(U.uTop.value).lerp(U.uLow.value, .6); fill.groundColor.copy(U.uDeep.value); fill.intensity = 1.5; }
  spin(T); wakeTick(T, .35 + Math.min(U.uSun.value.g * .28, .75));
  const title = S.mode === 'title' || S.mode === 'over', inner = player.userData.inner, q = 1 - S.roll;
  player.visible = !(S.mode === 'play' && S.inv > 0 && S.inv < 1.8 && Math.sin(T * 42) > .4);
  if (P.fall !== undefined) { const f = P.fall, y = -11 * f * f; player.position.set(P.x, y, P.z + f * 5); player.rotation.set(-Math.min(f * .5, .8), f * 1.2, 0); inner.rotation.set(0, 0, f * 4); if (S.mode === 'dying') { smoke.put(P.x, y, P.z + f * 5, 0, 3, 0, '#1d1a19', 2, 7, 1.6, .7); fire.put(P.x, y, P.z + f * 5, rr(-2, 2), 3, rr(-2, 2), '#ff8a2a', 3, 1, .3, 1.5); } }
  else if (S.roll > 0) { const a = q * TAU; player.position.set(P.x, (1 - Math.cos(a)) * 9, P.z - Math.sin(a) * 8); player.rotation.set(a, 0, 0); inner.rotation.set(0, 0, Math.sin(q * Math.PI) * .25 * S.rollDir); }
  else { player.position.set(P.x, Math.sin(T * 2) * .15, P.z); player.rotation.set(P.vz * .006, -P.vx * .004, 0); inner.rotation.set(0, 0, -P.vx * .0165); }
  placeShadow(player.userData.sh, player.position.x, player.position.y > 0 ? 0 : player.position.y, player.position.z, 0); player.userData.sh.visible = player.visible;
  if (S.mode === 'play' && S.armor < 3 && R() < .5) smoke.put(P.x + .5, -.3, P.z + 3, rr(-1, 1), 0, 16, S.armor < 2 ? '#1f1b1a' : '#8b8b88', 1, 4, .9, .5);
  if (!calm && Math.abs(P.vx) > 34 && player.visible && S.roll <= 0) for (const s of [-1, 1]) smoke.put(P.x + s * 4 * Math.cos(P.vx * .0165), -s * 4 * Math.sin(P.vx * .0165), P.z, 0, 0, 34, '#ffffff', .25, .7, .3, .35);
  const target = E.some(e => e.sea && e.dying === undefined); sight.visible = S.mode === 'play' && target; if (sight.visible) { sight.position.set(P.x, 0, P.z - 11); const g = toGround(P.x, P.z - 11), lock = E.some(e => e.sea && e.dying === undefined && shipGap(e, g.x, g.z) < 8); sight.children[0].material.color.setRGB(...(lock ? [3.2, .8, .3] : [1.2, 1.1, .8])); sight.scale.setScalar(lock ? 2.4 + Math.sin(T * 14) * .2 : 2.2); }
  /* On the title the camera drops in behind the aircraft, then climbs overhead for play */
  cam.shot = damp(cam.shot, title ? 1 : 0, title ? 1 : 2.1, dt); const s = cam.shot * cam.shot * (3 - 2 * cam.shot), pitch = lerp(PITCH, .72 + Math.sin(T * .13) * .06, s), D = lerp(V.D, V.por ? 46 : 34, s), lx = lerp(0, V.por ? 0 : -9, s);
  const fx = lerp(0, P.x * .9 + lx, s), fz = lerp(0, P.z + (V.por ? 9 : 2), s), sway = P.x * .22 * (1 - s); camera.position.set(fx + sway + Math.sin(T * .11) * 14 * s, D * Math.sin(pitch), fz + D * Math.cos(pitch)); look.set(fx + sway, 0, fz);
  if (!calm && S.shake > 0) { const k = S.shake * S.shake * 1.6; camera.position.x += rr(-k, k); camera.position.z += rr(-k, k); } camera.lookAt(look); if (!calm) camera.rotateZ(-P.vx * .0006); camera.updateMatrixWorld();
  lens.uniforms.uHit.value = S.hit; rainFx(dt, (S.rainK = damp(S.rainK ?? 0, stage().rain, 1, dt))); composer.render(dt);
}
const last = {}, put = (k, v, f) => { if (last[k] !== v) { last[k] = v; f(v); } };
function hud(dt) {
  put('s', Math.floor(S.score), v => $('score').textContent = v.toLocaleString()); put('c', mult(), v => $('chain').textContent = v > 1 ? '×' + v : ''); put('n', stage().name, v => $('sname').textContent = v); put('p', clamp(S.sd / S.len, 0, 1).toFixed(3), v => $('prog').style.transform = `scaleX(${v})`);
  put('a', S.armor, v => { [...$('pips').children].forEach((e, i) => e.className = i < v ? 'on' : ''); $('pips').classList.toggle('hurt', v < 3); }); put('m', S.bombs, v => [...$('bombs').children].forEach((e, i) => e.className = i < v ? 'on' : '')); put('l', (S.stunt / 100).toFixed(2), v => $('lbar').style.transform = `scaleX(${v})`);
  put('b', S.boss ? Math.max(S.boss.hp / S.boss.max, 0).toFixed(2) : '', v => { $('boss').style.display = v === '' ? 'none' : 'block'; if (v !== '') $('bhp').style.transform = `scaleX(${v})`; }); if (toastT > 0 && (toastT -= dt) <= 0) $('toast').style.opacity = 0;
  if (S.mode !== 'pause') engine(S.mode === 'play' ? .13 : 0, 1 + Math.hypot(P.vx, P.vz) * .0035 + (S.roll > 0 ? .25 : 0));
}

/* ---------- Start ---------- */
let prev = 0, slow = .016, frames = 0;
function frame(t) {
  requestAnimationFrame(frame); const raw = (t - prev) / 1000; prev = t; const dt = clamp(raw, .0001, .05); step(dt); visuals(dt); hud(dt);
  /* Lower the resolution a notch when the machine cannot hold a smooth rate */
  if (raw < .25 && ++frames > 60) { slow = slow * .97 + raw * .03; if (slow > .0235 && ratio > .6 && frames > (coarse ? 80 : 150)) { ratio = Math.max(.6, ratio - .25); frames = 0; slow = .016; resize(); } }
}
async function boot() {
  mute(store.get('sound', true)); A.mode = () => S.mode; A.key = () => stage().key; A.boss = () => !!S.boss; ui();
  await world.build(p => $('load').firstElementChild.style.transform = `scaleX(${p})`); await document.fonts?.load?.('800 50px "Big Shoulders Display"').catch(() => {}); buildModels(); shadows = makeShadows(renderer); shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  seaSmoke = new Particles(world.scene, coarse ? 500 : 900, true, 5); seaFire = new Particles(world.scene, 700, false, 6); smoke = new Particles(air, coarse ? 500 : 900, true, 5); fire = new Particles(air, 1200, false, 8); rounds = new Rounds(air); tracers = new Tracers(air); rainFx = rain(air); world.onFlash = () => sfx.thunder();
  player = makeModel('player'); player.userData.sh = shadow('player'); air.add(player); wingmen = [-1, 1].map(s => { const m = makeModel('player'); m.scale.setScalar(.78); air.add(m); return {s, m, x: s * 90, z: 90, on: false, bank: 0, sh: shadow('player')}; });
  sight = new THREE.Group(); { const m = new THREE.MeshBasicMaterial({transparent: true, opacity: .85, depthTest: false}); sight.add(new THREE.Mesh(ringGeo, m)); for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.PlaneGeometry(.1, .6).rotateX(-Math.PI / 2), m); b.position.set(Math.sin(i * 1.571), 0, Math.cos(i * 1.571)); b.rotation.y = i * 1.571; sight.add(b); } sight.children.forEach(c => c.renderOrder = 18); air.add(sight); }
  new ResizeObserver(resize).observe(host); resize(); world.next = -30; for (let i = 0; i < 90; i++) world.update(.05, 34, stage(), V.far - 8); P.z = lerp(V.top, V.bot, .55); visuals(.016);
  ready = true; $('load').hidden = true; $('go').disabled = false; window.__ok = true; window.__game = {S, P, E, K, IN, V, TILT, U, world, begin, stunt, bomb, startBoss, WAVES, crate, rounds, camera, renderer, damage, step, ratio: () => ratio}; prev = performance.now(); requestAnimationFrame(frame);
}
boot().catch(e => { console.error(e); $('fail').style.display = 'block'; $('load').hidden = true; });

/* ---------- Install and offline ---------- */
const installed = matchMedia('(display-mode: standalone),(display-mode: fullscreen)').matches || navigator.standalone === true; let promptEv = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); promptEv = e; $('inst').hidden = false; }); addEventListener('appinstalled', () => { $('inst').hidden = true; $('note').textContent = 'Installed. It now plays without a connection.'; }); $('inst').onclick = async () => { const p = promptEv; promptEv = null; $('inst').hidden = true; await p?.prompt(); };
if ('serviceWorker' in navigator && self === top) navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => { const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1; if (!installed) $('note').textContent = ios ? 'Ready for offline play. To install it, tap Share, then Add to Home Screen.' : 'Ready for offline play.'; }).catch(() => {});
