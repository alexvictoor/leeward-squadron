/* The shaders of the scenery. All of them include COMMON, so that shallows, surf, shadows and fog agree. */
import { SEA } from '../game/state';

/* Height of the cloud layer */
const CLOUD_LO = 16;
const CLOUD_HI = 78;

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
/* Noise is turned away from the flight direction, otherwise its grid shows up as streaks running to the horizon */
#define TURN mat2(.857,.515,-.515,.857)
float cover(vec2 p){vec2 s=TURN*vec2(p.x+uTime*1.4,p.y-uDist);return textureLod(uNoise,s*.0021,0.).r*.62+textureLod(uNoise,s*.0074+.37,0.).g*.38;}
/* Shade cast on the ground by the clouds overhead */
float cloudShade(vec3 p){vec2 q=p.xz+uSunDir.xz/uSunDir.y*(mix(CLO,CHI,.35)-p.y);return 1.-.62*min(uDens,1.2)*smoothstep(.62-uCover*.35,.8-uCover*.3,cover(q));}
/* Shade cast by mountains, by walking towards the sun across the height maps */
float hillShade(vec3 p,float h){if(uIsH[0]+uIsH[1]+uIsH[2]<=0.)return 1.;float s=1.;vec3 d=uSunDir;float t=1.6;
 for(int i=0;i<HILL;i++){vec3 q=p+d*t;s=min(s,1.-clamp((ground(q.xz)-(q.y-SEA))*.55/(1.+t*.07),0.,1.));t*=HILLK;}return s;}
/* The sky in any direction. Haze takes its colour from the sky at the horizon, which is what joins sea and sky */
vec3 sky(vec3 d){float y=max(d.y,0.),mu=max(dot(d,uSunDir),0.);vec3 c=mix(uLow,uTop,pow(smoothstep(0.,.8,y),.62));return c+uSun*(pow(mu,6.)*.05+pow(mu,48.)*.14)+uFlash*vec3(.25,.3,.42);}
float clear_(float L){float q=L*uHaze/760.;return exp(-q*q*q);}
vec3 ambient(float up){return mix(uLow*.35,uTop,.55)*mix(.35,1.,up)+uFlash*vec3(.5,.6,.8);}
`;

export const WORLD_VS = `varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;

export const SKY_FS = `varying vec3 vW;${COMMON}
void main(){vec3 d=normalize(vW-cameraPosition);vec3 c=sky(d);float mu=dot(d,uSunDir);
 /* High thin cloud, streaked by the wind */
 if(d.y>.02){vec2 q=d.xz/(d.y+.12);float n=texture2D(uNoise,q*vec2(.05,.13)+uTime*.0006).r*.6+texture2D(uNoise,q*vec2(.16,.42)+.3).g*.4;c=mix(c,uLow*1.05+uSun*.12*pow(max(mu,0.),3.),smoothstep(.46,.8,n)*.5*smoothstep(.02,.22,d.y));}
 c+=uSun*(smoothstep(.9992,.9996,mu)*5.*step(uCover,.6)+pow(max(mu,0.),700.)*.7);gl_FragColor=vec4(c,1.);}`;

export const SEA_FS = `varying vec3 vW;${COMMON}
void main(){
 vec2 s=TURN*vec2(vW.x,vW.z-uDist);vec3 V=cameraPosition-vW;float dist=length(V);V/=dist;float fade=smoothstep(60.,700.,dist),fine=smoothstep(170.,20.,dist);
 vec2 wind=vec2(.35,.9)*uTime;
 /* Bend the coordinates so that the repeating wave texture never lines up into rows */
 vec2 k=s+(textureLod(uNoise,s*.0027,4.).rg-.5)*30.;
 vec3 a=texture2D(uWave,(k+wind*3.)*.0061).xyz*2.-1.,b=texture2D(uWave,(mat2(.8,.6,-.6,.8)*k+wind*2.4)*.0173).xyz*2.-1.,c=texture2D(uWave,(mat2(.6,-.8,.8,.6)*k-wind*1.5)*.049).xyz*2.-1.;
 float h=ground(vW.xz),depth=-h,near=smoothstep(16.,1.,depth);
 vec2 sl=a.xy*(.17+uChop*.2)+b.xy*(.2+uChop*.16)+c.xy*.17;sl+=(texture2D(uWave,(mat2(.9,.43,-.43,.9)*k+wind*1.2)*.16).xy*2.-1.)*.2*fine;sl*=(1.-near*.5)*(1.-.72*fade);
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
 vec3 r=reflect(-V,N);r.y=abs(r.y);
 float fr=.02+.98*pow(1.-max(dot(N,V),0.),5.);
 col=mix(col,sky(r)*.8,clamp(fr,0.,.62)*mix(.7,1.,shade));
 vec3 H=normalize(uSunDir+V);float nh=max(dot(N,H),0.);
 col+=uSun*shade*(min(pow(nh,mix(700.,160.,fade))*mix(.9,.35,fade),.8)*smoothstep(.42,.7,texture2D(uNoise,s*.037+uTime*.01).b)+pow(nh,26.)*.06);
 /* Surf rolls in towards the beach, whitecaps follow the wind */
 float fn=texture2D(uNoise,s*.055+uTime*.004).b*.6+texture2D(uNoise,s*.017).g*.5;
 float roll=sin(depth*1.7+uTime*1.25+texture2D(uNoise,s*.009).g*16.);
 float surf=smoothstep(3.6,.2,depth)*smoothstep(-.1,.9,roll)*smoothstep(.36,.62,fn)+smoothstep(.8,.0,depth)*.75;
 float gust=texture2D(uNoise,s*.0043+.5).g;float cap=smoothstep(.3-uChop*.12,.62,b.z*.5+c.z*.55)*smoothstep(.45-uChop*.15,.75,gust)*smoothstep(.42,.66,texture2D(uNoise,mat2(.8,.6,-.6,.8)*s*.041).b*.6+texture2D(uNoise,s*.0137).b*.4)*(.05+uChop*.85);
 col=mix(col,(uSun*.3*shade+ambient(1.)*.85)*vec3(.95,1.,1.),clamp(surf+cap*.8,0.,.92));
 col=mix(col,sky(normalize(vec3(-V.x,0.,-V.z))),smoothstep(900.,2200.,dist));
 gl_FragColor=vec4(col,1.);}`;

export const LAND_FS = `varying vec3 vW;uniform float uSeed,uAsh;${COMMON}
float nz(vec2 s){return texture2D(uNoise,s).b*.6+texture2D(uNoise,s*2.7).g*.4;}
/* Tree crowns: rounded cells, returned as height so they also bend the light */
float crowns(vec2 s){vec2 i=floor(s),f=fract(s);float m=1.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 g=vec2(x,y);vec2 q=fract(sin(vec2(dot(mod(i+g,512.),vec2(127.1,311.7)),dot(mod(i+g,512.),vec2(269.5,183.3))))*43758.5);vec2 r=g+q*.8+.1-f;m=min(m,dot(r,r)*(1.+q.x*.8));}return sqrt(max(1.-m*1.5,0.));}
void main(){
 vec2 s=vec2(vW.x,vW.z-uDist);float h=vW.y-SEA,dist=distance(vW,cameraPosition),near=smoothstep(330.,60.,dist),hh=h*.5;float e=mix(1.4,.5,near);
 float hx=ground(vW.xz+vec2(e,0.))-ground(vW.xz-vec2(e,0.)),hz=ground(vW.xz+vec2(0.,e))-ground(vW.xz-vec2(0.,e));
 vec3 G=normalize(vec3(-hx,2.*e,-hz));float slope=1.-G.y;
 float n1=nz(s*.012),n2=nz(s*.05+.3),n3=nz(s*.19+.7);
 float rockN=n2*.6+n3*.4;
 float tree=smoothstep(.52,.34,slope+(n2-.5)*.35)*smoothstep(1.3,2.6,h+(n2-.5)*2.6)*(1.-smoothstep(22.,33.,hh+(n1-.5)*16.)*.96)*(1.-uAsh*smoothstep(12.,21.,hh+(n2-.5)*10.));
 float grass=smoothstep(.6,.3,slope+(n3-.5)*.3)*smoothstep(1.,2.,h)*(1.-uAsh*smoothstep(16.,25.,hh+(n2-.5)*9.));
 vec2 q=s*1.15;float cr=0.;s+=h*vec2(.55,.4);vec3 N=G;
#if DETAIL
 cr=.42;if(tree>.02&&near>0.){float c0=crowns(q);float cx=crowns(q+vec2(.22,0.)),cz=crowns(q+vec2(0.,.22));N=normalize(G+vec3(c0-cx,0.,c0-cz)*.95*tree*near);cr=mix(cr,c0,near);}
#else
 cr=n3;
#endif
 float r0=nz(s*.11),rx=nz(s*.11+vec2(.006,0.)),rz=nz(s*.11+vec2(0.,.006));
 N=normalize(N+vec3(r0-rx,0.,r0-rz)*3.4*(1.-tree));
 vec3 rock=mix(vec3(.16,.13,.115),vec3(.36,.3,.25),smoothstep(.3,.7,rockN));rock=mix(rock,vec3(.075,.068,.07),uAsh*.75);
 float strata=smoothstep(.35,.65,texture2D(uNoise,vec2(h*.06,s.x*.004)).b);rock*=.78+.4*strata;
 vec3 c=rock;
 c=mix(c,mix(vec3(.17,.26,.07),vec3(.32,.36,.12),n1),grass*.9);
 vec3 leaf=mix(vec3(.026,.075,.03),vec3(.1,.165,.05),smoothstep(.3,.75,n2*.6+n1*.4));leaf*=.45+.85*cr;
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
export const CLOUD_FS = `varying vec2 vUv;${COMMON}
uniform sampler2D tDepth;uniform mat4 uInv;uniform vec3 uCam;uniform float uFrame;
float dens(vec3 p,bool fine){float h=(p.y-CLO)/(CHI-CLO);if(h<0.||h>1.)return 0.;vec2 s=vec2(p.x+uTime*1.4,p.z-uDist);
 float c=cover(p.xz)-(.66-uCover*.36);c=c*4.6-h*.75;if(c<-.6)return 0.;
 vec3 q=vec3(s.x,p.y*1.2-uTime*.5,s.y);float n=textureLod(uVol,q*.0085,0.).r;c+=(n-.5)*2.5;
 if(fine)c-=(1.-textureLod(uVol,q*.031+.2,0.).r)*.8-.18;
 return clamp(c*1.4,0.,1.)*smoothstep(0.,.1,h)*smoothstep(1.,.5,h)*uDens;}
void main(){
 float z=texture2D(tDepth,vUv).r;bool isSky=z>.9999999;vec4 w=uInv*vec4(vUv*2.-1.,min(z,.99999)*2.-1.,1.);w/=w.w;vec3 D=w.xyz-uCam;float L=length(D);D/=L;if(isSky)L=1e5;
 float T=1.;vec3 C=vec3(0.),hz=sky(normalize(vec3(D.x,0.,D.z)));float mu=dot(D,uSunDir),phase=.7+1.*pow(max(mu,0.),7.);
 float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 /* Where the ray is inside the cloud layer. Steps grow with distance, since most rays graze it */
 float dy=abs(D.y)<1e-4?1e-4:D.y,ta=(CLO-uCam.y)/dy,tb=(CHI-uCam.y)/dy,t0=max(min(ta,tb),2.),t1=min(min(max(ta,tb),L),1500.);
 if(t1>t0){float k=pow(t1/t0,1./float(STEPS)),even=(t1-t0)/float(STEPS),t=t0,sumA=0.,sumT=0.;
  for(int i=0;i<STEPS;i++){float dt=mix(t*(k-1.),even,.5);float a0=t0*pow(k,float(i))*.5+(t0+even*float(i))*.5,a1=t0*pow(k,float(i+1))*.5+(t0+even*float(i+1))*.5;dt=a1-a0;t=a0+dt*j;vec3 p=uCam+D*t;float d=dens(p,t<420.);
   if(d>.01){float o=0.;for(int q=1;q<=LSTEPS;q++)o+=dens(p+uSunDir*float(q)*LLEN,false);
    float h=(p.y-CLO)/(CHI-CLO);float sun=exp(-o*LLEN*.075)*(1.-.4*exp(-d*3.));
    vec3 c=uSun*sun*phase*.4+mix(uLow,uTop,.4)*(.3+.42*h)+uFlash*vec3(1.2,1.4,1.9)*(.2+d);
    float a=1.-exp(-d*dt*.075);C+=T*a*c;sumA+=T*a;sumT+=T*a*t;T*=1.-a;if(T<.02)break;}}
  if(sumA>0.){float v=clear_(sumT/sumA*.72);C=mix(hz*(1.-T),C,v);}}
 /* Sea fog: the density falls off with height and is summed along the whole ray, broken into drifting banks */
 float B=.075,hc=max(uCam.y-SEA,0.),Lf=min(L,1600.),x=B*D.y*Lf;float path=exp(-B*hc)*(abs(x)<1e-3?Lf:(1.-exp(-clamp(x,-60.,60.)))/(B*D.y));
 vec2 fp=uCam.xz+D.xz*min(L,D.y<-.01?(hc-6.)/-D.y:260.);vec2 s=TURN*vec2(fp.x+uTime*1.1,fp.y-uDist);
 float bank=textureLod(uNoise,s*.0021,0.).g*.65+textureLod(uNoise,s*.0083+uTime*.002,0.).r*.5;
 float f=1.-exp(-uFog*path*.03*mix(smoothstep(.36,.8,bank)*1.6,.6,smoothstep(300.,900.,L)));
 vec3 fc=mix(hz,uLow,.4)*.86+uSun*pow(max(mu,0.),5.)*.08;
 if(!isSky){float v=clear_(L);C+=T*(1.-v)*hz;T*=v;}
 C=mix(C,fc,f);T*=1.-f;
 gl_FragColor=vec4(C,T);}`;

export const QUAD_VS = `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;

/* Lays the clouds over the scenery and passes its depth on, so that aircraft vanish behind mountains */
export const MIX_FS = `varying vec2 vUv;uniform sampler2D tWorld,tCloud;uniform highp sampler2D tDepth;uniform vec2 uPx;void main(){gl_FragDepth=texture2D(tDepth,vUv).r;vec4 c=texture2D(tCloud,vUv)*.28;c+=(texture2D(tCloud,vUv+uPx*vec2(1.,.4))+texture2D(tCloud,vUv+uPx*vec2(-.4,1.))+texture2D(tCloud,vUv+uPx*vec2(-1.,-.4))+texture2D(tCloud,vUv+uPx*vec2(.4,-1.)))*.18;gl_FragColor=vec4(texture2D(tWorld,vUv).rgb*c.a+c.rgb,1.);}`;
