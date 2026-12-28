/* The shaders of the scenery. All of them include COMMON, so that shallows, surf, shadows and fog agree. */
import { SEA } from '../game/state';
import { VALLEY } from '../land/hills';

/** Where the foot of the cliffs is in the grid of a coast. */
export const FOOT = 30;

/* Height of the cloud layer */
const CLOUD_LO = 16;
const CLOUD_HI = 78;

/* The same sums as `coastHeight` and `hillHeight`, so change both together */
const COAST = `
uniform vec2 uCoast;uniform float uWay,uHills;
float hillAt(float x,float y){float u=x+34.*sin(y*.0071+1.),v=y+46.*sin(x*.0083);
 float round_=(.5+.5*sin(u*.021+.6))*(.5+.5*sin(v*.0235)),broad=.5+.5*sin(u*.0095+2.)*sin(v*.0088+1.);
 return uHills*smoothstep(${VALLEY.toFixed(1)},125.,abs(x))*(round_*(.55+.3*sin(y*.0043+x*.006))+broad*.3);}
float hills(vec2 p){return uHills==0.||abs(p.x)<=${VALLEY.toFixed(1)}?-40.:hillAt(p.x,p.y-uWay);}
float shoreAt(float y){return abs(uCoast.x)+14.*sin(y*.0043)+8.*sin(y*.0117+1.);}
float footAt(float y){float bend=y+19.*sin(y*.037)+26.*sin(y*.0163+1.);
 return 40.+8.*sin(y*.0061+2.)+4.*sin(y*.0167)-(7.+5.*sin(y*.0113+2.))*abs(sin(bend*.033))-1.6*abs(sin(bend*.083+1.3))*(1.+sin(y*.023));}
/* Height at some distance inland from the waterline */
float coastAt(float d,float y){if(d<0.)return max(d*.05-max(-d-25.,0.)*.16,-40.);
 float foot=footAt(y),back=d-foot,sand=min(d/foot,1.)*2.4,C=uCoast.y;
 float roll=(3.+3.*sin(y*.013)*sin(d*.021)+d*.012)*smoothstep(20.,90.,back);if(back<-12.)return sand;
 float valley=1.-smoothstep(.04,.42,abs(sin(y*.0052+.6+.3*sin(y*.0031))));
 float top=5.+C*clamp(33.+11.*sin(y*.0037+.7)+7.*sin(y*.0112),0.,50.)*(1.-.88*valley*(1.-smoothstep(15.,80.,back)));if(back>45.)return sand+top+roll;
 float wide=8.+13.*(1.-C)+C*(20.*smoothstep(.1,.9,sin(y*.0137+2.*sin(y*.0041)))+9.*valley);
 float u=y+11.*sin(y*.053+1.)+4.*sin(y*.171+d*.25),rise=clamp((back+C*((1.2+sin(y*.0271))*sin(u*.117+d*.5)+(.8+.7*sin(y*.0391+2.))*sin(u*.271-d*.8)))/wide,0.,1.);
 float stair=clamp(rise+(.5+.5*sin(y*.0093))*sin(rise*18.85+1.5*sin(y*.017))*.2*rise*(1.-rise),0.,1.);
 return sand+stair*(1.5-.5*stair*stair)*top+C*6.*max(sin(y*.041+1.3*sin(y*.017)),0.)*smoothstep(-8.,1.,back)*(1.-stair)+roll;}
float coast(vec2 p){if(uCoast.x==0.)return -40.;float y=p.y-uWay;return coastAt(p.x*sign(uCoast.x)-shoreAt(y),y);}
`;

const COMMON = `
precision highp sampler3D;
uniform float uTime,uDist,uCover,uDens,uFog,uHaze,uChop,uFlash;uniform vec3 uSunDir,uSun,uTop,uLow,uDeep,uShal;
/* What the land is made of (0 tropic, 1 jungle, 2 desert, 3 snow, 4 coast, 5 fields, 6 town), whether the plain is dry (0 or 1), and the tint of beaches */
uniform float uLand,uDry,uRidge,uAurora,uIce;uniform vec3 uShore;
uniform sampler2D uWave,uNoise,uH0,uH1,uH2;uniform sampler3D uVol;uniform vec4 uIs[3];uniform float uIsH[3];
#define DESERT (uLand>1.5&&uLand<2.5)
#define SNOW (uLand>2.5&&uLand<3.5)
#define EUROPE (uLand>3.5)
${COAST}
#define SEA ${SEA.toFixed(1)}
#define CLO ${CLOUD_LO.toFixed(1)}
#define CHI ${CLOUD_HI.toFixed(1)}
float isl(sampler2D t,vec4 a,float H,vec2 p){if(H<=0.)return -40.;vec2 d=p-a.xy;float c=cos(a.z),s=sin(a.z);d=mat2(c,s,-s,c)*d/a.w;
 float m=max(abs(d.x),abs(d.y));if(m>=1.)return -40.;return mix(textureLod(t,(d*.5+.5)*.9955+.00225,0.).r*H,-40.,smoothstep(.86,1.,m));}
/* Height of the ground above the waterline; negative under water */
float ground(vec2 p){return max(max(coast(p),hills(p)),max(isl(uH0,uIs[0],uIsH[0],p),max(isl(uH1,uIs[1],uIsH[1],p),isl(uH2,uIs[2],uIsH[2],p))));}
/* Noise is turned away from the flight direction, otherwise its grid shows up as streaks running to the horizon */
#define TURN mat2(.857,.515,-.515,.857)
float cover(vec2 p){vec2 s=TURN*vec2(p.x+uTime*1.4,p.y-uDist);return textureLod(uNoise,s*.0021,0.).r*.62+textureLod(uNoise,s*.0074+.37,0.).g*.38;}
/* Shade cast on the ground by the clouds overhead */
float cloudShade(vec3 p){vec2 q=p.xz+uSunDir.xz/uSunDir.y*(mix(CLO,CHI,.35)-p.y);return 1.-.62*min(uDens,1.2)*smoothstep(.62-uCover*.35,.8-uCover*.3,cover(q));}
/* Shade cast by mountains, by walking towards the sun across the height maps */
float hillShade(vec3 p,float h){if(uIsH[0]+uIsH[1]+uIsH[2]<=0.&&uCoast.x==0.&&uHills==0.)return 1.;float s=1.;vec3 d=uSunDir;float t=1.6;
 for(int i=0;i<HILL;i++){vec3 q=p+d*t;s=min(s,1.-clamp((ground(q.xz)-(q.y-SEA))*.55/(1.+t*.07),0.,1.));t*=HILLK;}return s;}
/* The sky in any direction. Haze takes its colour from the sky at the horizon, which is what joins sea and sky */
vec3 sky(vec3 d){float y=max(d.y,0.),mu=max(dot(d,uSunDir),0.);vec3 c=mix(uLow,uTop,pow(smoothstep(0.,.8,y),.62));return c+uSun*(pow(mu,6.)*.05+pow(mu,48.)*.14)+uFlash*vec3(.25,.3,.42);}
float clear_(float L){float q=L*uHaze/760.;return exp(-q*q*q);}
vec3 ambient(float up){return mix(uLow*.35,uTop,.55)*mix(.35,1.,up)+uFlash*vec3(.5,.6,.8);}
`;

export const WORLD_VS = `varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;

/* The strip of land along a coast. Its grid follows the waterline and the foot of the cliffs, so that both stay sharp */
export const COAST_VS = `varying vec3 vW;${COAST}
void main(){float z=position.z+mod(uWay,18.),y=z-uWay,foot=footAt(y),d=position.x<${FOOT}.?position.x*max(foot/${FOOT}.,step(position.x,0.)):position.x+foot-${FOOT}.;vW=vec3((d+shoreAt(y))*sign(uCoast.x),${SEA.toFixed(1)}+coastAt(d,y),z);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`;

/* Rolling hills on both sides of the valley. They sink into the plain where haze hides them, before the grid ends */
export const HILLS_VS = `varying vec3 vW;${COAST}
void main(){float z=position.z+mod(uWay,18.);vW=vec3(position.x,${SEA.toFixed(1)}+hillAt(position.x,z-uWay)*smoothstep(1300.,1100.,length(vec2(position.x,z))),z);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`;

export const SKY_FS = `varying vec3 vW;${COMMON}
void main(){vec3 d=normalize(vW-cameraPosition);vec3 c=sky(d);float mu=dot(d,uSunDir);
 /* High thin cloud, streaked by the wind */
 if(d.y>.02){vec2 q=d.xz/(d.y+.12);float n=texture2D(uNoise,q*vec2(.05,.13)+uTime*.0006).r*.6+texture2D(uNoise,q*vec2(.16,.42)+.3).g*.4;c=mix(c,uLow*1.05+uSun*.12*pow(max(mu,0.),3.),smoothstep(.46,.8,n)*.5*smoothstep(.02,.22,d.y));}
 c+=uSun*(smoothstep(.9992,.9996,mu)*5.*step(uCover,.6)+pow(max(mu,0.),700.)*.7);
 if(uAurora>0.&&d.y>.01){vec2 q=d.xz/(d.y+.35);float n=texture2D(uNoise,vec2(q.x*.045+uTime*.0012,q.y*.02+uTime*.0006)).r,rays=texture2D(uNoise,vec2(q.x*.5+uTime*.004,q.y*.03)).g;
  float band=pow(smoothstep(.15,.0,abs(n-.5)),2.);c+=uAurora*band*(.45+1.3*smoothstep(.3,.75,rays))*mix(vec3(.08,1.,.45),vec3(.5,.22,.95),smoothstep(.16,.55,d.y+rays*.1))*smoothstep(.0,.1,d.y)*.75;
  vec2 g=vec2(atan(d.x,-d.z),d.y)*70.,i=floor(g);float k=fract(sin(dot(i,vec2(127.1,311.7)))*43758.5);c+=uAurora*step(.93,k)*smoothstep(.16,.0,length(fract(g)-.5))*vec3(.8,.9,1.)*(1.-band);}
 /* Mountains on the horizon, in two ranges that take on the colour of the air */
 if(uRidge>0.){float a=atan(d.x,-d.z);for(int i=0;i<2;i++){float k=float(i),n=texture2D(uNoise,vec2(a*(.16+k*.07)+k*.4,.37+k*.21)).r*.6+texture2D(uNoise,vec2(a*.71+k*.3,.71)).g*.3+texture2D(uNoise,vec2(a*2.9,.13+k*.3)).b*.1;
  float top=uRidge*max(n-.33+.06*(1.-k),0.)*(.36-.1*k);vec3 far=mix(uLow,uTop*.6+uDeep*.15,.3+.22*k);c=mix(c,far,smoothstep(.0012,-.0012,d.y-top)*(1.-exp(-uRidge*4.)));}}
 gl_FragColor=vec4(c,1.);}`;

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
 body=mix(body,vec3(.86,.78,.55)*uShore*(.82+.25*ripple),exp(-max(depth,0.)*.95)*.8);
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
 /* Ice floes: cells with gaps of water in between */
 if(uIce>0.){vec2 p=s*.045,i=floor(p),f=fract(p);float f1=9.,f2=9.,id=0.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 g=vec2(x,y),q=fract(sin(vec2(dot(i+g,vec2(127.1,311.7)),dot(i+g,vec2(269.5,183.3))))*43758.5);vec2 r=g+q*.8+.1-f;float d=dot(r,r);if(d<f1){f2=f1;f1=d;id=q.x;}else f2=min(f2,d);}
  float edge=sqrt(f2)-sqrt(f1)+(texture2D(uNoise,s*.06).b-.5)*.12,there=step(id,uIce*smoothstep(.36,.6,texture2D(uNoise,s*.0016).r+.06));
  float floe=there*smoothstep(.1,.13,edge),rim=there*smoothstep(.05,.1,edge)-floe;vec3 lid=vec3(.62,.7,.78)*(.86+.28*texture2D(uNoise,s*.03).g)*(uSun*max(uSunDir.y,.15)*.75*shade+ambient(1.)*.8);
  col=mix(col,lid,floe);col=mix(col,uShal*(uSun*.2+ambient(1.)),max(rim,0.)*.7);}
 col=mix(col,sky(normalize(vec3(-V.x,0.,-V.z))),smoothstep(900.,2200.,dist));
 gl_FragColor=vec4(col,1.);}`;

export const LAND_FS = `varying vec3 vW;uniform float uAsh;${COMMON}
float nz(vec2 s){return texture2D(uNoise,s).b*.6+texture2D(uNoise,s*2.7).g*.4;}
/* Tree crowns: rounded cells, returned as height so they also bend the light */
float crowns(vec2 s){vec2 i=floor(s),f=fract(s);float m=1.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 g=vec2(x,y);vec2 q=fract(sin(vec2(dot(mod(i+g,512.),vec2(127.1,311.7)),dot(mod(i+g,512.),vec2(269.5,183.3))))*43758.5);vec2 r=g+q*.8+.1-f;m=min(m,dot(r,r)*(1.+q.x*.8));}return sqrt(max(1.-m*1.5,0.));}
/* Relief of the plain. It only bends the light: the ground that aircraft fly over is flat */
float swell(vec2 s){float n=texture2D(uNoise,s*.0031).r;if(EUROPE)return n*9.;if(SNOW)return n*34.+texture2D(uNoise,s*.017).g*3.;if(DESERT){float p=fract(dot(s,vec2(.004,.0125))+texture2D(uNoise,s*.0007+.3).r*2.2+n*.35);return smoothstep(-.35,.72,p)*smoothstep(1.,.68,p)*(5.+5.*texture2D(uNoise,s*.0016).g)+sin(dot(s,vec2(.33,.21))+n*40.)*.1+texture2D(uNoise,s*.02).g*1.5;}return n*22.+texture2D(uNoise,s*.012).g*6.;}
/* Distance to the nearest river or lake of the jungle, negative in the water. forest.ts has the same sum, to keep trees dry */
float water(vec2 s){float x=s.x,y=s.y;
 float d=abs(x-108.-34.*sin(y*.0061)-16.*sin(y*.0173))-16.;
 d=min(d,abs(x+205.+45.*sin(y*.0047)+18.*sin(y*.0131))-11.);
 d=min(d,abs(mod(y+46.*sin(x*.011)+14.*sin(x*.037),1500.)-750.)-8.);
 float k=floor(y/620.);vec2 c=vec2((mod(k,2.)*2.-1.)*(132.+24.*sin(k*2.4)),(k+.5)*620.);
 return min(d,length(vec2((x-c.x)*.75,y-c.y))-52.-12.*sin(k*1.7));}
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
/* Small fields with hedges in between. The last value is the distance to the nearest hedge. forest.ts plants trees along the same lines */
vec3 farmland(vec2 w,float near,float n,out float hedge){float u=(w.x+9.*sin(w.y*.013))/58.+.5,v=(w.y+11.*sin(w.x*.017))/76.;vec2 id=floor(vec2(u,v)),f=vec2(u,v)-id;
 float k=hash(id),turn=step(.5,hash(id+7.)),row=turn>.5?w.x:w.y;hedge=min(min(f.x,1.-f.x)*58.,min(f.y,1.-f.y)*76.);
 vec3 c=k<.42?mix(vec3(.13,.2,.05),vec3(.2,.27,.08),n):k<.6?mix(vec3(.42,.32,.12),vec3(.52,.41,.17),n):k<.76?mix(vec3(.25,.3,.1),vec3(.33,.37,.14),n):k<.9?mix(vec3(.2,.13,.075),vec3(.28,.19,.11),n):vec3(.2,.27,.07);
 float lines=k<.42?.05:.2;c*=1.+lines*sin(row*(k>.76?2.1:1.4))*near;
 c*=1.-.35*smoothstep(6.,2.,hedge);return mix(c,vec3(.035,.065,.022)*(.7+.8*n),smoothstep(2.7,1.5,hedge+(n-.5)*2.));}
/* The plan of the towns. All of this is also in town.ts, so change both together */
float street(float k,float y){return 44.*k+17.*sin(y*.0112+k*.4)+5.*sin(y*.027+1.+k*.9);}
float crossStreet(float j,float x){return 74.*j+11.*sin(j*2.4)+12.*sin(x*.024+j*1.7);}
float river(vec2 w){float n=floor(w.y/640.);return min(abs(w.x-street(-3.,w.y))-11.,abs(w.y-640.*(n+.5)-30.*sin(w.x*.011+n*2.)-7.*sin(w.x*.027+n))*.92-11.);}
float inTown(vec2 w){float place=mod(w.y,1800.);return min(min(place,1430.-place),205.+24.*sin(w.y*.0123)+13.*sin(w.y*.031)-abs(w.x));}
/* Streets, back gardens, church squares, and parks with a path around a pond */
vec3 streets(vec2 w,float n,float far,out float pond){float k=floor(w.x/44.+.5)+1.,j=floor(w.y/74.+.5)+1.;
 for(int i=0;i<3;i++){if(street(k,w.y)>w.x)k-=1.;if(crossStreet(j,w.x)>w.y)j-=1.;}
 float left=w.x-street(k,w.y),right=street(k+1.,w.y)-w.x;if(abs(k+3.)<.5)left=99.;if(abs(k+4.)<.5)right=99.;
 float side=min(min(left,right),min(w.y-crossStreet(j,w.x),crossStreet(j+1.,w.x)-w.y));
 float square=step(abs(mod(j,6.)-3.),.5)*step(abs(k-(mod(floor(j/6.),2.)>.5?2.:-3.)),.5);
 float m=mod(3.*k*k+5.*j+k*j+.5,11.),park=step(m,1.)*(1.-square);
 vec3 stone=mix(vec3(.13,.125,.12),vec3(.2,.185,.17),n),yard=mix(vec3(.1,.14,.05),vec3(.2,.18,.11),n);
 /* Every garden is different: lawn, vegetables or a gravel yard */
 float plot=hash(vec2(floor(w.y/11.)+j*31.,k*2.+step(right,left)));yard=mix(yard,plot<.3?vec3(.12,.2,.05):plot<.5?vec3(.2,.14,.08)*(.85+.3*sin(w.y*3.)):plot<.65?vec3(.33,.3,.25):yard,.75);
 vec3 c=mix(stone,vec3(.3,.28,.25),smoothstep(3.6,3.8,side)*smoothstep(5.2,4.9,side));
 /* Rounds off the corners */
 float in_=-5.*log(exp(-min(left,60.)/5.)+exp(-min(right,60.)/5.)+exp(-(w.y-crossStreet(j,w.x))/5.)+exp(-(crossStreet(j+1.,w.x)-w.y)/5.));
 vec3 lawn=mix(vec3(.1,.19,.04),vec3(.17,.27,.07),n);lawn=mix(lawn,vec3(.42,.35,.24),smoothstep(1.2,.7,abs(in_-10.)));
 pond=park*smoothstep(12.8,13.3,in_+(n-.5)*2.)*step(.5,mod(j,2.));
 c=mix(c,mix(yard,lawn,park),smoothstep(4.9,5.2,side)*(1.-square));c=mix(c,vec3(.42,.38,.32)*(.8+.4*n),square*smoothstep(3.8,4.2,side));
 /* Far away, roofs are only painted */
 vec2 lot=floor(vec2(min(left,right)/9.+k*7.,w.y/9.));vec3 roof=mix(vec3(.3,.1,.055),vec3(.46,.2,.11),hash(lot))*(.72+.5*step(.5,fract(w.x/9.)));
 return mix(c,roof,far*smoothstep(4.5,5.5,side)*smoothstep(18.,17.,min(left,right))*(1.-square)*(1.-park)*step(.12,hash(lot+3.)));}
float feet(vec2 p){float h=ground(p);return mix(h,max(h,0.),uDry);}
void main(){
 vec2 s=vec2(vW.x,vW.z-uDist);float dist=distance(vW,cameraPosition),near=smoothstep(330.,60.,dist);float e=mix(1.4,.5,near);
#if FLOOR
 float h=0.;vec3 G=vec3(0.,1.,0.);
#else
 float h=vW.y-SEA;
 float hx=feet(vW.xz+vec2(e,0.))-feet(vW.xz-vec2(e,0.)),hz=feet(vW.xz+vec2(0.,e))-feet(vW.xz-vec2(0.,e));
 vec3 G=normalize(vec3(-hx,2.*e,-hz));
#endif
 float hh=h*.5,slope=1.-G.y;
 if(uDry>0.&&uLand<5.5&&h<12.&&dist<1400.){float w=swell(s);G=normalize(G+vec3(w-swell(s+vec2(3.,0.)),0.,w-swell(s+vec2(0.,3.)))/3.*smoothstep(12.,0.,h)*smoothstep(1400.,900.,dist));}
 float n1=nz(s*.012),n2=nz(s*.05+.3),n3=nz(s*.19+.7);
 float rockN=n2*.6+n3*.4,jungle=step(.5,uLand)*step(uLand,1.5),shine=0.,pond=0.;
 float tree=0.,grass=0.;vec2 q=s*mix(1.15,.5,jungle);float cr=0.;s+=h*vec2(.55,.4);vec3 N=G;
 if(EUROPE){
  grass=smoothstep(.42,.22,slope+(n3-.5)*.2)*max(smoothstep(2.,3.6,h+(n2-.5)),uDry);
  tree=smoothstep(uHills>0.||uDry<.5?9.:3.,uHills>0.||uDry<.5?12.:7.,h+(n2-.5)*6.)*smoothstep(.42,.3,slope)*(uDry>0.&&uHills==0.?smoothstep(.36,.42,n1):smoothstep(.62,.66,n1));
 }else if(uLand<1.5){
  tree=smoothstep(.52,.34,slope-jungle*.12+(n2-.5)*.35)*max(smoothstep(1.3,2.6,h+(n2-.5)*2.6),uDry)*(1.-smoothstep(22.+jungle*30.,33.+jungle*36.,hh+(n1-.5)*16.)*.96)*(1.-uAsh*smoothstep(12.,21.,hh+(n2-.5)*10.));
  grass=smoothstep(.6,.3,slope-jungle*.1+(n3-.5)*.3)*max(smoothstep(1.,2.,h),uDry)*(1.-uAsh*smoothstep(16.,25.,hh+(n2-.5)*9.));
  /* Clearings */
  tree*=1.-uDry*.75*smoothstep(.66,.7,n1+(n3-.5)*.12)*smoothstep(8.,0.,h);tree=mix(tree,max(tree,.8*smoothstep(.2,.1,slope)),jungle*uDry*(1.-smoothstep(.64,.7,n1)));
 }else if(SNOW)tree=smoothstep(.5,.56,n1*.7+n2*.3)*smoothstep(.34,.2,slope)*max(smoothstep(1.5,3.,h),uDry)*smoothstep(17.,9.,hh+(n2-.5)*8.);
#if DETAIL
 cr=.42;if(tree>.02&&near>0.){float c0=crowns(q);float cx=crowns(q+vec2(.22,0.)),cz=crowns(q+vec2(0.,.22));N=normalize(G+vec3(c0-cx,0.,c0-cz)*.95*tree*near);cr=mix(cr,c0,near);}
#else
 cr=n3;
#endif
 float r0=nz(s*.11),rx=nz(s*.11+vec2(.006,0.)),rz=nz(s*.11+vec2(0.,.006));
 N=normalize(N+vec3(r0-rx,0.,r0-rz)*(EUROPE?1.5:3.4)*(1.-tree)*mix(1.,(DESERT||SNOW)?.45:EUROPE?.3:.8,smoothstep(.2,.0,slope)));
 /* Broken stone on steep walls: bumps along the wall and up it, which the noise over the ground cannot give */
 if(EUROPE&&uDry<.5&&slope>.25){vec2 u=vec2(vW.z-uDist,h);float b0=texture2D(uNoise,u*vec2(.03,.045)).g+.22*texture2D(uNoise,u*vec2(.1,.13)).b,ba=texture2D(uNoise,(u+vec2(.5,0.))*vec2(.03,.045)).g+.22*texture2D(uNoise,(u+vec2(.5,0.))*vec2(.1,.13)).b,bh=texture2D(uNoise,(u+vec2(0.,.5))*vec2(.03,.045)).g+.22*texture2D(uNoise,(u+vec2(0.,.5))*vec2(.1,.13)).b;
  N=normalize(N+vec3(0.,b0-bh,b0-ba)*2.6*smoothstep(.25,.5,slope)*smoothstep(700.,250.,dist));}
 vec3 rock=mix(vec3(.16,.13,.115),vec3(.36,.3,.25),smoothstep(.3,.7,rockN));rock=mix(rock,vec3(.075,.068,.07),uAsh*.75);
 float strata=smoothstep(.35,.65,texture2D(uNoise,vec2(h*.06,s.x*.004)).b);
 float wet=smoothstep(.9,.15,h+(n2-.5)*.5);
 vec3 c,sand=mix(vec3(.66,.57,.39),vec3(.52,.43,.28),n3)*uShore*mix(1.,.62,wet*(1.-uDry));sand=mix(sand,vec3(.2,.18,.17),uAsh*.35);
 vec2 w=vec2(vW.x,vW.z-uDist);
 if(EUROPE){
  /* Chalk with lines of flint along the coast, and soil inland */
  float flint=smoothstep(.55,.8,fract(h*.19+n1*.6))*smoothstep(.3,.6,n3),stain=texture2D(uNoise,vec2(dot(vW.xz-vec2(0.,uDist),vec2(.021)),h*.006)).g;
  float along=vW.z-uDist;
  rock=uDry>0.?mix(vec3(.2,.16,.1),vec3(.34,.29,.2),rockN):mix(vec3(.56,.54,.48),vec3(.82,.8,.73),smoothstep(.25,.7,rockN*.6+strata*.4))*(1.-.38*flint)*(.72+.5*smoothstep(.3,.65,stain));
  if(uDry<.5){
   /* Broad stretches differ: fresh white falls, weathered grey, and ochre where clay washed down from the top */
   grass*=1.-step(.5,uCoast.y)*smoothstep(10.,7.,h+(n3-.5)*3.)*smoothstep(.36,.46,n1);
   vec2 wall=vec2(along,h);float broad=texture2D(uNoise,wall*vec2(.0045,.004)+.13).r,streak=texture2D(uNoise,wall*vec2(.05,.0045)+.6).g,crack=texture2D(uNoise,wall*vec2(.022,.03)+n3*.02).b;
   rock*=mix(vec3(.62,.64,.62),vec3(1.12),smoothstep(.36,.6,broad+(n2-.5)*.3));
   rock=mix(rock,vec3(.5,.36,.19)*(.7+.6*n3),smoothstep(.5,.68,streak)*smoothstep(.35,.62,texture2D(uNoise,wall*vec2(.007,.011)+.4).g)*.75);
   rock*=1.-.5*smoothstep(.035,.0,abs(crack-.5))*smoothstep(.45,.6,n2);
   rock=mix(rock,vec3(.13,.15,.09),smoothstep(6.,2.5,h+(n2-.5)*5.)*smoothstep(.35,.55,slope)*.7);}
  float hedge=99.;vec3 field=farmland(w,near,n1*.5+n3*.5,hedge),turf=mix(vec3(.13,.2,.055),vec3(.25,.3,.1),n1*.6+n3*.4);
  float inland=uHills>0.?1.:uDry>0.?smoothstep(5.,2.,h):smoothstep(48.,58.,vW.x*sign(uCoast.x)-shoreAt(vW.z-uWay))*smoothstep(.16,.09,slope);
  c=mix(rock,mix(turf,field,inland),grass);
  if(uLand>5.5){float built=smoothstep(-1.,1.,inTown(w));c=mix(c,streets(w,n3,smoothstep(520.,680.,dist),pond),built*smoothstep(1.5,.5,h));pond*=built;
   float quay=river(w);c=mix(c,vec3(.36,.34,.3),smoothstep(3.2,2.8,quay)*smoothstep(1.,.2,h));}
  /* Roads outside towns */
  float lane=uLand>5.5?abs(w.x-street(0.,w.y))+99.*step(0.,inTown(w)):uLand>4.5?abs(w.x):abs(vW.x*sign(uCoast.x)-abs(uCoast.x)-95.);
  c=mix(c,mix(vec3(.15,.2,.06),vec3(.23,.2,.155)*(.8+.4*n3)*(1.-.25*smoothstep(.9,.2,abs(lane-2.))),smoothstep(4.4,3.9,lane)),smoothstep(6.6,5.6,lane)*smoothstep(1.5,.5,uDry>0.?h:0.)*grass);
  vec3 leaf=mix(vec3(.03,.065,.022),vec3(.1,.15,.045),smoothstep(.3,.75,n2*.6+n1*.4))*(.45+.85*cr);c=mix(c,leaf,tree*(1.-smoothstep(6.6,5.6,lane)));
 }else if(uLand<1.5){
  rock=mix(rock,mix(vec3(.17,.17,.15),vec3(.44,.43,.38),smoothstep(.3,.7,rockN)),jungle);rock*=.78+.4*strata;c=rock;
  c=mix(c,mix(vec3(.17,.26,.07),vec3(.32,.36,.12),n1),grass*.9);
  vec3 leaf=mix(vec3(.026,.075,.03),vec3(.1,.165,.05),smoothstep(.3,.75,n2*.6+n1*.4));leaf*=.45+.85*cr;leaf=mix(leaf,mix(vec3(.018,.052,.02),vec3(.062,.115,.032),smoothstep(.25,.8,n1*.5+n2*.3+n3*.2))*(.4+.95*cr),jungle);
  c=mix(c,leaf,tree);
 }else if(uLand<2.5){
  /* Red stone in layers, orange sand on everything gentle, and grey-green scrub */
  float band=texture2D(uNoise,vec2(h*.035+n2*.02,.3)).g;
  rock=mix(vec3(.25,.085,.045),vec3(.6,.27,.14),smoothstep(.3,.7,band*.7+rockN*.3))*(.72+.5*strata);rock=mix(rock,vec3(.66,.42,.27),smoothstep(.62,.7,band)*.6);
  vec3 dune=mix(vec3(.55,.23,.1),vec3(.74,.42,.2),smoothstep(.25,.75,n1*.6+n3*.4));
  c=mix(rock,dune,smoothstep(.3,.12,slope+(n3-.5)*.16));
  float scrub=smoothstep(.55,.6,n3)*smoothstep(.42,.6,n1)*smoothstep(.25,.1,slope);c=mix(c,vec3(.17,.17,.09),scrub*.75);
  c=mix(c,vec3(.6,.44,.31),uDry*smoothstep(.68,.78,texture2D(uNoise,s*.0042+.2).g)*smoothstep(3.,0.,h)*.5);
 }else{
  rock=mix(vec3(.075,.08,.095),vec3(.23,.235,.25),smoothstep(.3,.7,rockN))*(.75+.4*strata);
  float snow=smoothstep(.56,.34,slope+(n3-.5)*.34)*max(smoothstep(.8,2.4,h+(n2-.5)*2.),uDry);
  vec3 white=mix(vec3(.6,.66,.74),vec3(.74,.77,.8),smoothstep(.3,.7,n1*.5+n2*.5));
  c=mix(rock,white,snow);
  c=mix(c,mix(vec3(.02,.045,.04),white,smoothstep(.45,.95,cr)*.7),tree);
 }
 c=mix(c,sand,(1.-uDry)*smoothstep(EUROPE?3.4:2.3,EUROPE?2.4:1.1,h+(n2-.5)*1.6)*smoothstep(.45,.2,slope));
#if FLOOR
 /* Water in the plain: rivers and lakes in the jungle, frozen lakes in the snow */
 float off=water(vec2(vW.x,s.y))+(n2-.5)*9.;
 if(jungle>.5){c=mix(c,vec3(.24,.19,.11),smoothstep(5.,0.,off));shine=smoothstep(.5,-.5,off);tree*=1.-smoothstep(5.,0.,off);}
 if(uLand>5.5)shine=max(smoothstep(.4,-.4,river(w)),pond);
 if(SNOW)shine=smoothstep(.655,.665,texture2D(uNoise,s*.0036+.4).g+(n2-.5)*.05)*.75;
 if(shine>0.){N=normalize(mix(N,vec3(0.,1.,0.),shine));c=mix(c,SNOW?vec3(.2,.34,.44):EUROPE?vec3(.06,.1,.09):vec3(.09,.1,.05),shine);}
#endif
 float sh=cloudShade(vW)*hillShade(vW+G*.35,h);
 float dif=max(dot(N,uSunDir),0.);
 float ao=1.;if(dist<500.)ao=mix(clamp(1.-(feet(vW.xz+vec2(3.,0.))+feet(vW.xz-vec2(3.,0.))+feet(vW.xz+vec2(0.,3.))+feet(vW.xz-vec2(0.,3.))-4.*h)*.045,.35,1.15),1.,smoothstep(300.,500.,dist));
 vec3 lit=c*(uSun*dif*sh*.92+ambient(N.y*.5+.5)*ao*.95);
 lit+=c*uSun*vec3(.5,.7,.1)*tree*cr*.12*sh*(DESERT||SNOW?0.:1.);
 if(shine>0.){vec3 V=normalize(cameraPosition-vW),r=reflect(-V,normalize(N+vec3(n3-.5,0.,n2-.5)*.06));r.y=abs(r.y);lit=mix(lit,sky(r)*.85,shine*(.12+.75*pow(1.-max(V.y,0.),4.)));lit+=uSun*sh*shine*pow(max(dot(r,uSunDir),0.),180.)*.8;}
 if(h<0.&&uDry<.5)lit=mix(uShal*.5,lit,exp(h*.7));
#if FLOOR
 float gone=smoothstep(900.,2200.,dist);
#else
 /* Haze is drawn at a lower resolution, which would leave a dark line along the edge of far cliffs */
 float gone=smoothstep(800.,1150.,dist)*step(.5,abs(uCoast.x)+uHills);
#endif
 lit=mix(lit,sky(normalize(vec3(vW.x-cameraPosition.x,0.,vW.z-cameraPosition.z))),gone);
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
