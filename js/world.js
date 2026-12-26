/* The scenery below the aircraft: sea, islands, volumetric clouds and fog.
   Everything here shares one set of uniforms and the GLSL in COMMON, so shallows, surf, shadows and fog all agree. */
import * as THREE from 'three';
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js';
import {clamp, lerp, fbm, rng, waveTexture, noiseTexture, volumeTexture, islandMap} from './noise.js';

export const SEA = -60, SLOTS = 3;
const CLOUD_LO = -33, CLOUD_HI = -13;

export const STAGES = [
  {name: 'Lagoon Morning', brief: 'Clear skies over the atolls', deep: '#04395f', shal: '#1fc7bd', top: '#3f86cc', low: '#cfe3ea', sun: '#fff0d2', sunK: 3.1, dir: [-.5, .92, -.62], cloud: .38, dens: 1, fog: .05, haze: .12, chop: .16, rain: 0, gap: [170, 330], kinds: ['atoll', 'islets', 'twin', 'volcano'], boss: 'flyingboat', key: 45},
  {name: 'The Misty Slot', brief: 'Volcanoes in the fog', deep: '#0b3a45', shal: '#3fae9c', top: '#7fa3ad', low: '#d3dcd6', sun: '#ffe9c4', sunK: 2.3, dir: [.62, .72, -.5], cloud: .34, dens: .9, fog: .85, haze: .25, chop: .15, rain: 0, gap: [60, 170], kinds: ['volcano', 'range', 'range', 'twin'], boss: 'carrier', key: 43},
  {name: 'Typhoon', brief: 'Fly through the squall line', deep: '#0c2530', shal: '#3b8580', top: '#3c4d5a', low: '#8798a0', sun: '#c9dcea', sunK: 1.15, dir: [-.3, .95, -.35], cloud: .5, dens: 1.4, fog: .25, haze: .3, chop: 1, rain: 1, gap: [260, 460], kinds: ['range', 'islets', 'volcano'], boss: 'flyingboat', key: 40},
  {name: 'Last Light', brief: 'One more sortie before dark', deep: '#14407f', shal: '#3f9fb5', top: '#4f62b4', low: '#c98fb0', sun: '#ffa865', sunK: 3.3, dir: [-.78, .5, -.6], cloud: .37, dens: 1, fog: .14, haze: .14, chop: .16, rain: 0, gap: [130, 280], kinds: ['twin', 'range', 'volcano', 'atoll'], boss: 'battleship', key: 41},
];

const v3 = () => ({value: new THREE.Vector3()}), col = () => ({value: new THREE.Color()}), num = (v = 0) => ({value: v});
export const U = {
  uTime: num(), uDist: num(), uSunDir: v3(), uSun: col(), uTop: col(), uLow: col(), uDeep: col(), uShal: col(), uCover: num(.4), uDens: num(1), uFog: num(), uHaze: num(), uChop: num(), uFlash: num(),
  uWave: num(null), uNoise: num(null), uVol: num(null), uIs: {value: Array.from({length: SLOTS}, () => new THREE.Vector4())}, uIsH: {value: [0, 0, 0]}, uH0: num(null), uH1: num(null), uH2: num(null),
};

const COMMON = `
precision highp sampler3D;
uniform float uTime,uDist,uCover,uDens,uFog,uHaze,uChop,uFlash;uniform vec3 uSunDir,uSun,uTop,uLow,uDeep,uShal;
uniform sampler2D uWave,uNoise,uH0,uH1,uH2;uniform sampler3D uVol;uniform vec4 uIs[3];uniform float uIsH[3];
#define SEA ${SEA.toFixed(1)}
#define CLO ${CLOUD_LO.toFixed(1)}
#define CHI ${CLOUD_HI.toFixed(1)}
float isl(sampler2D t,vec4 a,float H,vec2 p){if(H<=0.)return -40.;vec2 d=p-a.xy;float c=cos(a.z),s=sin(a.z);d=mat2(c,s,-s,c)*d/a.w;
 float m=max(abs(d.x),abs(d.y));if(m>=1.)return -40.;return mix(textureLod(t,(d*.5+.5)*.9955+.00225,0.).r*H,-40.,smoothstep(.86,1.,m));}
/* Height of the ground above the waterline; negative under water */
float ground(vec2 p){return max(isl(uH0,uIs[0],uIsH[0],p),max(isl(uH1,uIs[1],uIsH[1],p),isl(uH2,uIs[2],uIsH[2],p)));}
float cover(vec2 p){vec2 s=vec2(p.x+uTime*1.4,p.y-uDist);return textureLod(uNoise,s*.0021,0.).r*.62+textureLod(uNoise,s*.0074+.37,0.).g*.38;}
/* Shade cast on the ground by the clouds overhead */
float cloudShade(vec3 p){vec2 q=p.xz+uSunDir.xz/uSunDir.y*(mix(CLO,CHI,.35)-p.y);return 1.-.62*min(uDens,1.2)*smoothstep(.62-uCover*.35,.8-uCover*.3,cover(q));}
/* Shade cast by mountains, by walking towards the sun across the height maps */
float hillShade(vec3 p,float h){if(uIsH[0]+uIsH[1]+uIsH[2]<=0.)return 1.;float s=1.;vec3 d=uSunDir;float t=1.6;
 for(int i=0;i<HILL;i++){vec3 q=p+d*t;s=min(s,1.-clamp((ground(q.xz)-(q.y-SEA))*.55/(1.+t*.07),0.,1.));t*=HILLK;}return s;}
vec3 ambient(float up){return mix(uLow*.35,uTop,.55)*mix(.35,1.,up)+uFlash*vec3(.5,.6,.8);}
`;

const WORLD_VS = `varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;

const SEA_FS = `varying vec3 vW;${COMMON}
void main(){
 vec2 s=vec2(vW.x,vW.z-uDist);vec3 V=normalize(cameraPosition-vW);
 vec2 wind=vec2(.35,.9)*uTime;
 vec3 a=texture2D(uWave,(s+wind*3.)*.0061).xyz*2.-1.,b=texture2D(uWave,(mat2(.8,.6,-.6,.8)*s+wind*2.4)*.0173).xyz*2.-1.,c=texture2D(uWave,(mat2(.6,-.8,.8,.6)*s-wind*1.5)*.049).xyz*2.-1.;
 float h=ground(vW.xz),depth=-h,near=smoothstep(16.,1.,depth);
 vec2 sl=a.xy*(.17+uChop*.2)+b.xy*(.2+uChop*.16)+c.xy*.17;sl*=1.-near*.5;
 vec3 N=normalize(vec3(-sl.x,1.,-sl.y));float hgt=a.z*.5+b.z*.35+c.z*.15;
 float big=texture2D(uNoise,s*.0013).r;
 vec3 body=mix(uDeep*(.75+.5*big),uShal*.55,smoothstep(-.1,.9,hgt)*(.13+.12*uChop));
 float thin=exp(-max(depth,0.)*.17);
 float reef=texture2D(uNoise,s*.021).g;thin*=mix(1.,smoothstep(.3,.62,reef),smoothstep(1.5,5.,depth)*.7);
 body=mix(body,uShal,clamp(thin*1.15,0.,1.));
 float ripple=texture2D(uWave,(s+wind)*.032).z;
 body=mix(body,vec3(.86,.78,.55)*(.82+.25*ripple),exp(-max(depth,0.)*.95)*.8);
 float shade=cloudShade(vW)*(near>0.||h>-39.?hillShade(vW+vec3(0.,.3,0.),0.):1.);
 float dif=max(dot(N,uSunDir),0.);
 vec3 col=body*(uSun*dif*.42*shade+ambient(1.)*.72);
 vec3 r=reflect(-V,N);float up=clamp(r.y,0.,1.);
 float fr=.02+.98*pow(1.-max(dot(N,V),0.),5.);
 col=mix(col,mix(uLow,uTop,smoothstep(.1,.85,up))*.85,clamp(fr*1.4,0.,.75));
 vec3 H=normalize(uSunDir+V);float nh=max(dot(N,H),0.);
 col+=uSun*shade*(min(pow(nh,900.)*.75,.5)*smoothstep(.42,.7,texture2D(uNoise,s*.037+uTime*.01).b)+pow(nh,26.)*.05);
 /* Surf rolls in towards the beach, whitecaps follow the wind */
 float fn=texture2D(uNoise,s*.055+uTime*.004).b*.6+texture2D(uNoise,s*.017).g*.5;
 float roll=sin(depth*1.7+uTime*1.25+texture2D(uNoise,s*.009).g*16.);
 float surf=smoothstep(3.6,.2,depth)*smoothstep(-.1,.9,roll)*smoothstep(.36,.62,fn)+smoothstep(.8,.0,depth)*.75;
 float gust=texture2D(uNoise,s*.0043+.5).g;float cap=smoothstep(.3-uChop*.12,.62,b.z*.5+c.z*.55)*smoothstep(.45-uChop*.15,.75,gust)*smoothstep(.42,.66,texture2D(uNoise,mat2(.8,.6,-.6,.8)*s*.041).b*.6+texture2D(uNoise,s*.0137).b*.4)*(.05+uChop*.85);
 col=mix(col,(uSun*.3*shade+ambient(1.)*.85)*vec3(.95,1.,1.),clamp(surf+cap*.8,0.,.92));
 gl_FragColor=vec4(col,1.);}`;

const LAND_FS = `varying vec3 vW;uniform float uSeed,uAsh;${COMMON}
float nz(vec2 s){return texture2D(uNoise,s).b*.6+texture2D(uNoise,s*2.7).g*.4;}
/* Tree crowns: rounded cells, returned as height so they also bend the light */
float crowns(vec2 s){vec2 i=floor(s),f=fract(s);float m=1.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 g=vec2(x,y);vec2 q=fract(sin(vec2(dot(mod(i+g,512.),vec2(127.1,311.7)),dot(mod(i+g,512.),vec2(269.5,183.3))))*43758.5);vec2 r=g+q*.8+.1-f;m=min(m,dot(r,r)*(1.+q.x*.8));}return sqrt(max(1.-m*1.5,0.));}
void main(){
 vec2 s=vec2(vW.x,vW.z-uDist);float h=vW.y-SEA;const float e=.42;
 float hx=ground(vW.xz+vec2(e,0.))-ground(vW.xz-vec2(e,0.)),hz=ground(vW.xz+vec2(0.,e))-ground(vW.xz-vec2(0.,e));
 vec3 G=normalize(vec3(-hx,2.*e,-hz));float slope=1.-G.y;
 float n1=nz(s*.012),n2=nz(s*.05+.3),n3=nz(s*.19+.7);
 float rockN=n2*.6+n3*.4;
 float tree=smoothstep(.52,.34,slope+(n2-.5)*.35)*smoothstep(1.3,2.6,h+(n2-.5)*2.6)*(1.-smoothstep(20.,31.,h+(n1-.5)*16.)*.96)*(1.-uAsh*smoothstep(12.,21.,h+(n2-.5)*10.));
 float grass=smoothstep(.6,.3,slope+(n3-.5)*.3)*smoothstep(1.,2.,h)*(1.-uAsh*smoothstep(16.,25.,h+(n2-.5)*9.));
 vec2 q=s*.72;float cr=0.;vec3 N=G;
#if DETAIL
 if(tree>.02){cr=crowns(q);float cx=crowns(q+vec2(.22,0.)),cz=crowns(q+vec2(0.,.22));N=normalize(G+vec3(cr-cx,0.,cr-cz)*1.5*tree);}
#else
 cr=n3;
#endif
 float r0=nz(s*.11),rx=nz(s*.11+vec2(.006,0.)),rz=nz(s*.11+vec2(0.,.006));
 N=normalize(N+vec3(r0-rx,0.,r0-rz)*3.4*(1.-tree));
 vec3 rock=mix(vec3(.16,.13,.115),vec3(.36,.3,.25),smoothstep(.3,.7,rockN));rock=mix(rock,vec3(.075,.068,.07),uAsh*.75);
 float strata=smoothstep(.35,.65,texture2D(uNoise,vec2(h*.06,s.x*.004)).b);rock*=.78+.4*strata;
 vec3 c=rock;
 c=mix(c,mix(vec3(.17,.26,.07),vec3(.32,.36,.12),n1),grass*.9);
 vec3 leaf=mix(vec3(.028,.095,.028),vec3(.11,.22,.045),smoothstep(.3,.75,n2*.6+n1*.4));leaf*=.45+.85*cr;
 c=mix(c,leaf,tree);
 float wet=smoothstep(.9,.15,h+(n2-.5)*.5);vec3 sand=mix(vec3(.66,.57,.39),vec3(.52,.43,.28),n3)*mix(1.,.62,wet);sand=mix(sand,vec3(.2,.18,.17),uAsh*.35);
 c=mix(c,sand,smoothstep(2.3,1.1,h+(n2-.5)*1.6)*smoothstep(.45,.2,slope));
 float sh=cloudShade(vW)*hillShade(vW+G*.35,h);
 float dif=max(dot(N,uSunDir),0.);
 float ao=clamp(1.-(ground(vW.xz+vec2(3.,0.))+ground(vW.xz-vec2(3.,0.))+ground(vW.xz+vec2(0.,3.))+ground(vW.xz-vec2(0.,3.))-4.*h)*.045,.35,1.15);
 vec3 lit=c*(uSun*dif*sh*.92+ambient(N.y*.5+.5)*ao*.95);
 lit+=c*uSun*vec3(.5,.7,.1)*tree*cr*.12*sh;
 if(h<0.)lit=mix(uShal*.5,lit,exp(h*.7));
 gl_FragColor=vec4(lit,1.);}`;

/* Clouds and fog are marched through at reduced resolution, stopping at whatever the depth buffer says is in the way */
const CLOUD_FS = `varying vec2 vUv;${COMMON}
uniform sampler2D tDepth;uniform mat4 uInv;uniform vec3 uCam;uniform float uFrame;
float dens(vec3 p,bool fine){float h=(p.y-CLO)/(CHI-CLO);if(h<0.||h>1.)return 0.;vec2 s=vec2(p.x+uTime*1.4,p.z-uDist);
 float c=cover(p.xz)-(.66-uCover*.36);c=c*4.2-h*.55;if(c<-.55)return 0.;
 vec3 q=vec3(s.x,p.y*1.15-uTime*.5,s.y);float n=textureLod(uVol,q*.0165,0.).r;c+=(n-.5)*2.5;
 if(fine)c-=(1.-textureLod(uVol,q*.062+.2,0.).r)*.75-.18;
 return clamp(c*1.5,0.,1.)*smoothstep(0.,.14,h)*smoothstep(1.,.55,h)*uDens;}
void main(){
 float z=texture2D(tDepth,vUv).r;vec4 w=uInv*vec4(vUv*2.-1.,z*2.-1.,1.);w/=w.w;vec3 D=w.xyz-uCam;float L=length(D);D/=L;
 float t0=(CHI-uCam.y)/D.y,t1=min((CLO-uCam.y)/D.y,L);float T=1.;vec3 C=vec3(0.);
 float mu=dot(D,uSunDir),phase=.75+.9*pow(max(mu,0.),6.);
 if(t1>t0){float dt=(t1-t0)/float(STEPS),j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));float t=t0+dt*j;
  for(int i=0;i<STEPS;i++){vec3 p=uCam+D*t;float d=dens(p,true);
   if(d>.01){float o=0.;for(int k=1;k<=LSTEPS;k++)o+=dens(p+uSunDir*float(k)*LLEN,false);
    float h=(p.y-CLO)/(CHI-CLO);float sun=exp(-o*LLEN*.21)*(1.-.45*exp(-d*3.));
    vec3 c=uSun*sun*phase*.52+mix(uLow,uTop,.45)*(.2+.36*h)+uFlash*vec3(1.4,1.6,2.1)*(.3+d);
    float a=1.-exp(-d*dt*.42);C+=T*a*c;T*=1.-a;if(T<.02)break;}
   t+=dt;}}
 /* Sea fog: thick in the valleys, thinning with height, broken into drifting banks */
 float hg=max(w.y-SEA,0.);vec2 s=vec2(w.x+uTime*1.1,w.z-uDist);
 float bank=textureLod(uNoise,s*.0038,0.).g*.7+textureLod(uNoise,(s+D.xz*14.)*.013+uTime*.002,0.).r*.5;
 float f=uFog*exp(-hg*.085)*smoothstep(.4,.82,bank)*1.35+uHaze*smoothstep(110.,330.,L)*2.2+uHaze*.14;f=1.-exp(-f);
 vec3 fc=uLow*(.62+.1*uSun.g)+uSun*pow(max(mu,0.),5.)*.12;fc*=mix(.72,1.,cloudShade(w.xyz));
 C+=T*f*fc;T*=1.-f;
 gl_FragColor=vec4(C,T);}`;

const QUAD_VS = `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;

export class World {
  constructor(phone) {
    this.phone = phone; this.scene = new THREE.Scene(); this.isles = []; this.maps = {}; this.next = 120; this.scale = phone ? .4 : .5;
    this.sun = new THREE.DirectionalLight(0xffffff, 2.6); this.fill = new THREE.HemisphereLight(0xffffff, 0x334455, 1); this.scene.add(this.sun, this.fill);
    this.defs = {HILL: phone ? 5 : 9, HILLK: phone ? '1.75' : '1.42', DETAIL: phone ? 0 : 1};
  }
  /* Slow work is split up so that the page can paint progress */
  async build(progress) {
    const rest = () => new Promise(r => setTimeout(r)), ph = this.phone;
    U.uWave.value = waveTexture(); U.uNoise.value = noiseTexture(); await rest(); progress(.25);
    U.uVol.value = volumeTexture(ph ? 40 : 56); progress(.45); await rest();
    const N = ph ? 176 : 256, drops = ph ? 14000 : 34000, list = [['volcano', 1.3], ['volcano', 4.1], ['range', 2.2], ['range', 7.7], ['twin', 3.4], ['twin', 9.2], ['atoll', 5.5], ['atoll', 1.9], ['islets', 6.6], ['islets', 2.8]];
    let n = 0; for (const [k, s] of list) { const m = islandMap(k, s, N, drops); m.geo = this.landGeometry(m, ph ? 110 : 190); m.palms = this.palmSpots(m, s); (this.maps[k] ??= []).push(m); progress(.45 + .55 * ++n / list.length); await rest(); }
    for (const k of ['uH0', 'uH1', 'uH2']) U[k].value = this.maps.volcano[0].tex;
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(1100, 640).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({uniforms: U, defines: this.defs, vertexShader: WORLD_VS, fragmentShader: SEA_FS}));
    sea.position.set(0, SEA, -190); sea.frustumCulled = false; this.scene.add(sea); this.sea = sea;
    this.cloud = new FullScreenQuad(new THREE.ShaderMaterial({uniforms: {...U, tDepth: num(null), uInv: {value: new THREE.Matrix4()}, uCam: v3(), uFrame: num()}, defines: {...this.defs, STEPS: ph ? 11 : 18, LSTEPS: ph ? 2 : 3, LLEN: ph ? '4.2' : '3.1'}, vertexShader: QUAD_VS, fragmentShader: CLOUD_FS, depthTest: false, depthWrite: false}));
    this.mix = new FullScreenQuad(new THREE.ShaderMaterial({uniforms: {tWorld: num(null), tCloud: num(null), uPx: {value: new THREE.Vector2()}}, vertexShader: QUAD_VS, depthTest: false, depthWrite: false,
      fragmentShader: `varying vec2 vUv;uniform sampler2D tWorld,tCloud;uniform vec2 uPx;void main(){vec4 c=texture2D(tCloud,vUv)*.28;c+=(texture2D(tCloud,vUv+uPx*vec2(1.,.4))+texture2D(tCloud,vUv+uPx*vec2(-.4,1.))+texture2D(tCloud,vUv+uPx*vec2(-1.,-.4))+texture2D(tCloud,vUv+uPx*vec2(.4,-1.)))*.18;gl_FragColor=vec4(texture2D(tWorld,vUv).rgb*c.a+c.rgb,1.);}`}));
    /* Island slots: one mesh and one palm grove each, given a new shape every time they are reused */
    const palm = palmGeometry(), pm = new THREE.MeshLambertMaterial({vertexColors: true, side: THREE.DoubleSide});
    for (let i = 0; i < SLOTS; i++) {
      const mat = new THREE.ShaderMaterial({uniforms: {...U, uSeed: num(i), uAsh: num()}, defines: this.defs, vertexShader: WORLD_VS, fragmentShader: LAND_FS});
      const mesh = new THREE.Mesh(this.maps.volcano[0].geo, mat); mesh.visible = false; mesh.frustumCulled = false; this.scene.add(mesh);
      const palms = new THREE.InstancedMesh(palm, pm, ph ? 90 : 240); palms.visible = false; palms.frustumCulled = false; this.scene.add(palms);
      this.isles.push({i, mesh, palms, on: false, x: 0, z: 0, size: 0, H: 0, rot: 0, map: null});
    }
    this.rt = new THREE.WebGLRenderTarget(4, 4, {type: THREE.HalfFloatType, samples: ph ? 0 : 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType)});
    this.crt = new THREE.WebGLRenderTarget(4, 4, {type: THREE.HalfFloatType, depthBuffer: false});
  }
  landGeometry(m, seg) {
    const n = seg + 1, pos = new Float32Array(n * n * 3), ix = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i / seg * 2 - 1, z = j / seg * 2 - 1; pos.set([x, m.at(x, z), z], (j * n + i) * 3); }
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1, y = k => pos[k * 3 + 1]; if (Math.max(y(a), y(b), y(c), y(d)) > -.03) ix.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(ix); return g;
  }
  palmSpots(m, seed) { const r = rng(Math.floor(seed * 999) + 3), out = []; for (let k = 0; k < 9000 && out.length < 240; k++) { const x = r() * 1.7 - .85, z = r() * 1.7 - .85, h = m.at(x, z); if (h > .036 && h < .085 && fbm(x * 6, z * 6, seed, 2) > -.12) out.push([x, h, z, .8 + r() * .6, r() * 6.28]); } return out; }

  resize(w, h, camera) { this.rt.setSize(w, h); const cw = Math.max(2, Math.round(w * this.scale)), ch = Math.max(2, Math.round(h * this.scale)); this.crt.setSize(cw, ch); this.mix.material.uniforms.uPx.value.set(.9 / cw, .9 / ch); }

  /* Height of land or sea at a point, for shadows, ships and splashes */
  groundAt(x, z) {
    let h = -1; for (const o of this.isles) if (o.on) { const dx = x - o.x, dz = z - o.z, c = Math.cos(o.rot), s = Math.sin(o.rot), u = (dx * c - dz * s) / o.size, v = (dx * s + dz * c) / o.size; if (Math.abs(u) < 1 && Math.abs(v) < 1) h = Math.max(h, o.map.at(u, v) * o.H); }
    return h;
  }
  place(o, stage, z) {
    const list = this.maps[stage.kinds[Math.floor(Math.random() * stage.kinds.length)]], m = list[Math.floor(Math.random() * list.length)], big = m.kind === 'volcano' || m.kind === 'range' || m.kind === 'twin';
    Object.assign(o, {on: true, map: m, size: big ? 62 + Math.random() * 34 : 50 + Math.random() * 28, H: big ? 34 + Math.random() * 13 : 30, rot: Math.random() * 6.283, x: (Math.random() - .5) * 130, z: 0}); o.z = z - o.size;
    o.mesh.geometry = m.geo; o.mesh.material.uniforms.uAsh.value = m.kind === 'volcano' ? .85 : m.kind === 'range' ? .15 : 0; o.mesh.scale.set(o.size, o.H, o.size); o.mesh.rotation.y = o.rot;
    const d = new THREE.Object3D(); let n = 0; for (const [x, h, pz, k, a] of m.palms) { if (n >= o.palms.instanceMatrix.count) break; d.position.set(x * o.size, h * o.H, pz * o.size); d.rotation.set(0, a, 0); d.scale.setScalar(k); d.updateMatrix(); o.palms.setMatrixAt(n++, d.matrix); }
    o.palms.count = n; o.palms.instanceMatrix.needsUpdate = true; o.palms.rotation.y = o.rot; U['uH' + o.i].value = m.tex;
  }
  clear() { for (const o of this.isles) o.on = false; this.next = 40; }
  update(dt, speed, stage, far) {
    U.uTime.value += dt; U.uDist.value += speed * dt; this.next -= speed * dt; U.uFlash.value = Math.max(0, U.uFlash.value - dt * 2.6);
    if (stage.rain && Math.random() < dt * .22) { U.uFlash.value = .8; this.onFlash?.(); }
    if (this.next <= 0) { const o = this.isles.find(o => !o.on); if (o) { this.place(o, stage, far); this.next = o.size * 1.5 + lerp(...stage.gap, Math.random()); } else this.next = 20; }
    for (const o of this.isles) { if (o.on) { o.z += speed * dt; if (o.z - o.size > 90) o.on = false; } o.mesh.visible = o.palms.visible = o.on; o.mesh.position.set(o.x, SEA, o.z); o.palms.position.copy(o.mesh.position); U.uIs.value[o.i].set(o.x, o.z, o.rot, o.size); U.uIsH.value[o.i] = o.on ? o.H : 0; }
  }
  /* Blend all colours towards a stage; k = 1 jumps straight there */
  palette(s, k, clear = 0) {
    const t = this.tmp ??= new THREE.Color(), d = this.tmd ??= new THREE.Vector3();
    for (const [u, c] of [['uDeep', 'deep'], ['uShal', 'shal'], ['uTop', 'top'], ['uLow', 'low']]) U[u].value.lerp(t.set(s[c]), k);
    U.uSun.value.lerp(t.set(s.sun).multiplyScalar(s.sunK), k); U.uSunDir.value.lerp(d.set(...s.dir).normalize(), k).normalize();
    for (const [u, c] of [['uCover', 'cloud'], ['uDens', 'dens'], ['uFog', 'fog'], ['uHaze', 'haze'], ['uChop', 'chop']]) U[u].value = lerp(U[u].value, s[c] * (c === 'cloud' ? 1 - .3 * clear : c === 'fog' ? 1 - .7 * clear : 1), k);
    this.sun.position.copy(U.uSunDir.value).multiplyScalar(50); this.sun.color.copy(U.uSun.value); this.sun.intensity = .95; this.fill.color.copy(U.uTop.value).lerp(U.uLow.value, .5); this.fill.intensity = 1.3;
  }
  render(renderer, target, camera) {
    renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(this.scene, camera);
    const c = this.cloud.material.uniforms; c.tDepth.value = this.rt.depthTexture; c.uInv.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); c.uCam.value.copy(camera.position);
    renderer.setRenderTarget(this.crt); this.cloud.render(renderer);
    const m = this.mix.material.uniforms; m.tWorld.value = this.rt.texture; m.tCloud.value = this.crt.texture; renderer.setRenderTarget(target); this.mix.render(renderer);
  }
}

/* A small coconut palm: leaning trunk and drooping fronds */
function palmGeometry() {
  const p = [], c = [], tri = (a, b, d, k) => { p.push(...a, ...b, ...d); for (let i = 0; i < 3; i++) c.push(...k); };
  const top = [.35, 2.6, 0]; for (let i = 0; i < 4; i++) { const a = i * 1.571, b = a + 1.571, q = r => [Math.cos(r) * .13, 0, Math.sin(r) * .13]; tri(q(a), top, q(b), [.3, .22, .14]); }
  for (let i = 0; i < 8; i++) { const a = i * .785 + (i % 2) * .2, x = Math.cos(a), z = Math.sin(a), w = .26, g = i % 2 ? [.13, .3, .05] : [.2, .4, .08], M = [top[0] + x * .95, 2.85, z * .95], E = [top[0] + x * 1.75, 2.15, z * 1.75], l = [M[0] - z * w, 2.7, M[2] + x * w], r = [M[0] + z * w, 2.7, M[2] - x * w]; tri(top, l, M, g); tri(top, M, r, g); tri(l, E, M, g); tri(M, E, r, g); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); return g;
}
