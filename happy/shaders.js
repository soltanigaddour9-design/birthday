// Every picture in the film is drawn with these small GPU programs.

export const NOISE = /* glsl */`
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float vn3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
`;

// p.x runs -1..1 across the flame, p.y runs 0..1 from wick to tip.
export const FLAME = /* glsl */`
vec3 flame(vec2 p,float seed,float t,float wind,float pw){
  float y=p.y/max(pw,.001);
  if(pw<.01||y<-.06||y>1.1||abs(p.x)>1.7) return vec3(0.);
  float n=vn(vec2(seed*17.+t*2.1,p.y*1.6-t*1.8))-.5;
  float yy=clamp(y,0.,1.);
  float x=p.x-n*.34*yy*yy-wind*yy*yy*1.3;
  float w=.62*pow(yy+.02,.5)*pow(1.-yy,.74)*mix(.6,1.,min(pw,1.));
  float d=abs(x)/max(w,.004);
  float body=smoothstep(1.,.3,d)*smoothstep(-.03,.05,y);
  float core=smoothstep(.8,0.,d)*smoothstep(.04,.34,yy)*smoothstep(1.02,.55,yy);
  vec3 c=mix(vec3(1.,.26,.03),vec3(1.,.66,.22),body)*body*2.4;
  c+=vec3(1.,.84,.56)*core*4.2;
  c*=mix(.28,1.,smoothstep(.02,.3,yy));
  c+=vec3(.05,.16,.95)*smoothstep(.24,0.,yy)*smoothstep(1.25,.5,d)*.55*step(0.,y);
  return c*smoothstep(0.,.18,pw);
}
// a thin ribbon of smoke; s is its age, 0 fresh to 1 gone
float wisp(vec2 p,float seed,float t,float s){
  if(s<=0.||s>=1.||p.y<0.||p.y>1.2||abs(p.x)>1.3) return 0.;
  float y=p.y;
  float wig=(vn(vec2(y*3.2-t*.9,seed*9.))-.5)*1.1*y+(vn(vec2(y*9.-t*1.7,seed*4.))-.5)*.28*y;
  float w=.018+.13*y;
  float a=exp(-pow((p.x-wig)/w,2.))*(.35+.65*vn(vec2(y*7.-t*1.4,seed)));
  float top=smoothstep(min(1.,s*3.2),min(1.,s*3.2)-.35,y);
  float tail=smoothstep(s*1.15-.45,s*1.15-.1,y);
  return a*top*tail*pow(1.-s,1.1)*smoothstep(0.,.03,y);
}
`;

const FS = /* glsl */`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;

/* ---------- the family photo, lit by its own candle ---------- */
export const photo = {
  vertexShader: FS,
  fragmentShader: /* glsl */`
precision highp float;varying vec2 vUv;
uniform sampler2D tPhoto,tPrint,tDepth;
uniform vec3 uCam;uniform float uAspect,uT,uPower,uGlow,uWind,uReach,uRing,uRingOn,uSmoke,uExpo;
uniform vec2 uPar;uniform vec4 uMatch;
${NOISE}${FLAME}
const vec2 SZ=vec2(1536.,1024.);
const vec2 WICK=vec2(910.,668.);
vec2 fold(vec2 q){q.x=1.-abs(1.-mod(q.x+2.,2.));q.y=q.y<0.?0.004:1.-abs(1.-mod(q.y,2.));return q;}
float dep(vec2 q){return texture2D(tDepth,vec2(q.x,1.-q.y)).r;}
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
float seg(vec2 p,vec2 a,vec2 b){vec2 e=b-a;return length(p-a-e*clamp(dot(p-a,e)/dot(e,e),0.,1.));}
void main(){
  vec2 px=uCam.xy+vec2(vUv.x-.5,.5-vUv.y)*vec2(uCam.z,uCam.z/uAspect);
  vec2 uv=px/SZ;
  float dc=dep(WICK/SZ);
  vec2 q=uv;float d=dc;
  for(int i=0;i<4;i++){d=dep(fold(q));q=uv-uPar*(d-.5);}
  vec2 out2=max(max(-q,q-1.),0.);
  float edge=smoothstep(-.004,.085,min(q.x,1.-q.x))*smoothstep(.20,.0,max(q.y-1.,0.))*smoothstep(.55,.0,max(-q.y,0.));
  vec2 f=fold(q);vec2 tx=vec2(f.x,1.-f.y);
  vec3 ph=lin(texture2D(tPhoto,tx).rgb),pr=lin(texture2D(tPrint,tx).rgb);
  vec2 qp=q*SZ;
  vec2 wick=WICK+uPar*(dc-.5)*SZ;               // where the wick lands on screen
  // colour comes back in a ring that starts at the flame
  float rr=length(qp-WICK)+(vn(qp*.02)-.5)*70.;
  float back=smoothstep(uRing,uRing-90.,rr);
  vec3 base=mix(pr,ph*ph/(ph+.12)*1.12+ph*.12,back);
  // soft shape from the depth map
  float e=.012;
  vec3 n=normalize(vec3(-(dep(f+vec2(e,0))-dep(f-vec2(e,0)))*.8,(dep(f+vec2(0,e))-dep(f-vec2(0,e)))*.8,.30));
  vec3 P=vec3(qp.x,-qp.y,d*420.);
  vec3 L=vec3(WICK.x,-WICK.y+34.,dc*420.+95.)-P;
  float r=length(L)/uReach;
  float sh=.42+.58*clamp(dot(n,normalize(L)),0.,1.);
  vec3 c=base*vec3(1.85,1.06,.52)*uGlow*sh/(1.+3.2*r*r);
  // the dark room, and the print with a tired blue cast
  c+=base*vec3(.030,.042,.075)*uExpo;
  float sheen=exp(-pow(length((vUv-vec2(.5+.34*sin(uT*.31),.80+.05*sin(uT*.23)))*vec2(uAspect,1.))/.30,2.));
  c+=(pr+.05)*vec3(.12,.16,.24)*sheen*(1.-back)*uExpo;
  // the match in your hand
  vec2 mp=uMatch.xy;
  float mr=length(qp-mp)/210.;
  c+=base*vec3(1.5,.86,.42)*uMatch.z*.75/(1.+5.*mr*mr);
  c*=edge;
  c+=vec3(1.,.42,.08)*exp(-pow((rr-uRing)/16.,2.))*uRingOn*1.5*edge;
  float st=seg(px,mp+vec2(3.,6.),mp+vec2(64.,128.));
  c=mix(c,mix(vec3(.02,.01,.01),vec3(.34,.17,.07),smoothstep(10.,60.,length(px-mp))),smoothstep(5.,3.4,st)*uMatch.w);
  // flames and smoke
  vec2 fp=(px-wick)*vec2(1.,-1.);
  c+=flame(fp/vec2(44.,64.),1.3,uT,uWind,uPower);
  c+=vec3(1.,.42,.12)*uPower*.30*exp(-length(fp-vec2(0.,28.))/70.);
  c+=flame((px-mp)*vec2(1.,-1.)/vec2(34.,52.),7.7,uT*1.2,uMatch.w*.12,uMatch.z);
  c+=vec3(.20,.21,.25)*wisp(fp/vec2(170.,520.),2.,uT,uSmoke);
  c+=vec3(1.,.25,.04)*2.5*smoothstep(5.,1.,length(fp-vec2(0.,2.)))*smoothstep(.55,.0,uSmoke)*step(.001,uSmoke);
  gl_FragColor=vec4(c,1.);
}`,
};

/* ---------- things lit by candles ---------- */
export const CANDLE = /* glsl */`
#define NL 14
uniform vec4 uL[NL];uniform vec3 uFlash,uFill;
vec3 candle(vec3 P,vec3 N,vec3 V,vec3 alb,float wrap,float spec,float gloss){
  vec3 D=vec3(0.),S=vec3(0.);
  for(int i=0;i<NL;i++){
    float I=uL[i].w;if(I<.002)continue;
    vec3 L=uL[i].xyz-P;float r2=dot(L,L);L*=inversesqrt(r2);
    float a=I/(.30+r2);
    D+=a*max((dot(N,L)+wrap)/(1.+wrap),0.);
    #ifndef MATTE
    S+=a*pow(max(dot(N,normalize(L+V)),0.),gloss);
    #endif
  }
  vec3 warm=vec3(1.,.50,.17);
  vec3 c=alb*D*warm+S*spec*vec3(1.,.72,.42);
  c+=alb*uFill*(.35+.65*max(dot(N,normalize(vec3(.35,.45,1.))),0.));
  c+=alb*uFlash*(.30+.70*max(dot(N,normalize(vec3(0.,1.,-.55))),0.));
  return c;
}`;

export const solidVert = /* glsl */`
attribute vec3 aCol;varying vec3 vP,vN,vC,vO;varying float vI;
void main(){
  vec4 p=vec4(position,1.);vec3 n=normal;vI=0.;
  #ifdef USE_INSTANCING
  p=instanceMatrix*p;n=mat3(instanceMatrix)*n;
  #endif
  #ifdef VCOL
  vC=aCol;
  #else
  vC=vec3(1.);
  #endif
  #ifdef USE_INSTANCING_COLOR
  vC*=instanceColor;
  #endif
  vO=position;vec4 w=modelMatrix*p;vP=w.xyz;vN=normalize(mat3(modelMatrix)*n);
  gl_Position=projectionMatrix*viewMatrix*w;
}`;

export const solidFrag = /* glsl */`
precision highp float;varying vec3 vP,vN,vC,vO;
uniform vec3 uCol;uniform float uSpec,uGloss,uWrap;
${CANDLE}
void main(){
  vec3 N=normalize(vN),V=normalize(cameraPosition-vP);
  if(!gl_FrontFacing)N=-N;
  gl_FragColor=vec4(candle(vP,N,V,uCol*vC,uWrap,uSpec,uGloss),1.);
}`;

// Wax lets the light of its own flame soak through.
export const waxFrag = /* glsl */`
precision highp float;varying vec3 vP,vN,vC,vO;
uniform vec3 uCol;uniform vec4 uOwn;
${NOISE}${CANDLE}
void main(){
  vec3 N=normalize(vN),V=normalize(cameraPosition-vP);
  N=normalize(N+(vec3(vn3(vO*9.),vn3(vO*9.+7.),vn3(vO*9.+13.))-.5)*.14);
  vec3 c=candle(vP,N,V,uCol,.55,.16,46.);
  float d=length(vP-uOwn.xyz);
  float soak=uOwn.w*exp(-d*2.1);
  c+=(uCol*vec3(2.5,1.7,1.25)+vec3(.09,.030,.0))*soak*1.35+uCol*uOwn.w*.085;
  float rim=pow(1.-max(dot(N,V),0.),3.);
  c+=uCol*rim*uOwn.w*.14;
  gl_FragColor=vec4(c,1.);
}`;

/* ---------- frosting ---------- */
export const frostBake = {
  vertexShader: FS,
  fragmentShader: /* glsl */`
precision highp float;varying vec2 vUv;uniform sampler2D tMarks;uniform float uHalf;
${NOISE}
float stroke(vec2 p,vec2 c,float k,float seed){
  vec2 q=p-c;float r=length(q),a=atan(q.y,q.x);
  float w=vn3(vec3(q*.9,seed))*1.3;
  float n=vn3(vec3((r+w)*k,cos(a)*1.4+seed,sin(a)*1.4));
  float m=vn3(vec3((r+w)*k*2.7,cos(a)*2.4,sin(a)*2.4+seed));
  return (1.-abs(n*2.-1.))*.72+(1.-abs(m*2.-1.))*.28;
}
void main(){
  vec2 p=(vUv*2.-1.)*uHalf;
  float s=smoothstep(.25,.75,vn(p*.55+3.));
  float h=mix(stroke(p,vec2(-1.2,2.6),1.5,1.),stroke(p,vec2(2.4,-1.4),1.7,5.),s);
  h=h*.30+vn(p*13.)*.014+vn(p*2.)*.06;
  vec3 m=texture2D(tMarks,vUv).rgb;
  gl_FragColor=vec4(h,m);
}`,
};
export const cakeFrag = /* glsl */`
precision highp float;varying vec3 vP,vN,vC,vO;
uniform sampler2D tFrost;uniform float uHalf,uMode;
${NOISE}${CANDLE}
void main(){
  vec3 N=normalize(vN),V=normalize(cameraPosition-vP);
  vec3 alb=vec3(.92,.76,.54);float shade=1.;
  float top=smoothstep(.55,.95,N.y);
  vec2 uv=vP.xz/uHalf*.5+.5;float e=1./900.;
  vec4 f=texture2D(tFrost,uv);
  float hx=texture2D(tFrost,uv+vec2(e,0)).r-texture2D(tFrost,uv-vec2(e,0)).r;
  float hz=texture2D(tFrost,uv+vec2(0,e)).r-texture2D(tFrost,uv-vec2(0,e)).r;
  float g=1./(2.*e*uHalf*2.);
  vec3 Nt=normalize(vec3(-hx*g,1.,-hz*g));
  float b0=.5;
  if(top<.98){
  float a=atan(vO.z,vO.x);
  vec3 sp=vec3(cos(a)*3.2,vP.y*5.2+vn(vec2(a*2.,2.))*1.2,sin(a)*3.2);
  b0=vn3(sp);float b1=vn3(sp+vec3(0.,.16,0.)),b2=vn3(sp+vec3(-sin(a),0.,cos(a))*.16);
  vec3 Ns=normalize(N+vec3(0.,1.,0.)*(b0-b1)*1.5+vec3(-sin(a),0.,cos(a))*(b0-b2)*.9);
  N=normalize(mix(Ns,Nt,top));
  }else N=Nt;
  shade*=1.-.78*mix(f.g,f.b,uMode)*top;
  shade*=mix(.82+.36*b0,.42+1.9*f.r,top);
  vec3 c=candle(vP,N,V,alb*shade,.12,.05,16.);
  gl_FragColor=vec4(c,1.);
}`;

/* ---------- words piped in chocolate on the side of the cake ---------- */
export const pipeVert = /* glsl */`
varying vec2 vU;varying vec3 vP,vN,vTn;
void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vN=normal;vTn=vec3(normal.z,0.,-normal.x);gl_Position=projectionMatrix*viewMatrix*w;}`;
export const pipeFrag = /* glsl */`
precision highp float;varying vec2 vU;varying vec3 vP,vN,vTn;uniform sampler2D tWord;uniform float uShow;${CANDLE}
void main(){
  float e=1./512.;float h=texture2D(tWord,vU).r;
  float a=smoothstep(.05,.16,h);if(a<.02)discard;
  float hx=texture2D(tWord,vU+vec2(e,0.)).r-texture2D(tWord,vU-vec2(e,0.)).r,hy=texture2D(tWord,vU+vec2(0.,e*2.)).r-texture2D(tWord,vU-vec2(0.,e*2.)).r;
  vec3 N=normalize(vN-vTn*hx*2.6-vec3(0.,1.,0.)*hy*2.6),V=normalize(cameraPosition-vP);
  vec3 c=candle(vP,N,V,vec3(.105,.014,.012),.30,.22,26.);
  gl_FragColor=vec4(c,a*uShow);
}`;

/* ---------- table ---------- */
export const tableFrag = /* glsl */`
precision highp float;varying vec3 vP,vN,vC,vO;uniform sampler2D tLace;uniform float uCakeR;
${CANDLE}
void main(){
  vec3 V=normalize(cameraPosition-vP);
  vec3 t=pow(texture2D(tLace,vP.xz*.16).rgb,vec3(2.2));
  float r=length(vP.xz);
  float ao=smoothstep(uCakeR*.98,uCakeR*1.35,r);
  vec3 c=candle(vP,vec3(0.,1.,0.),V,t,.0,.05,24.)*(.12+.88*ao);
  gl_FragColor=vec4(c,smoothstep(15.,6.5,r));
}`;

/* ---------- flames that always face you ---------- */
export const flameVert = /* glsl */`
attribute vec4 aPos;attribute vec4 aPar;   // xyz+size, power wind seed smoke
varying vec2 vQ;varying vec4 vA;varying vec4 vS;uniform float uSmokePass;
void main(){
  vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
  vec3 cup=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
  vec3 up=normalize(vec3(0.,1.,0.)*sign(aPos.w)+cup*.55*sign(aPos.w));
  float s=abs(aPos.w);
  vec2 q=position.xy;vQ=vec2(q.x*2.,q.y+.5);
  vec2 ext=mix(vec2(1.4,1.),vec2(1.5,4.6),uSmokePass)*s;
  vec3 w=aPos.xyz+right*q.x*ext.x+up*(q.y+.5)*ext.y;
  vA=aPar;vS=aPos;
  float on=mix(step(.01,aPar.x),step(.001,aPar.w)*step(aPar.w,.999),uSmokePass);
  gl_Position=on>.5?projectionMatrix*viewMatrix*vec4(w,1.):vec4(2.,2.,2.,1.);
}`;
export const flameFrag = /* glsl */`
precision highp float;varying vec2 vQ;varying vec4 vA;varying vec4 vS;uniform float uT,uSmokePass,uGain;
${NOISE}${FLAME}
void main(){
  vec3 c;
  if(uSmokePass>.5)c=vec3(.13,.13,.16)*wisp(vQ,vA.z,uT,vA.w);
  else c=flame(vec2(vQ.x,vQ.y),vA.z,uT,vA.y,vA.x)*uGain*(vS.w<0.?.16:1.);
  gl_FragColor=vec4(c,1.);
}`;

/* ---------- out of focus lights ---------- */
export const bokehVert = /* glsl */`
attribute vec4 aPos;attribute vec4 aTint;varying vec2 vQ;varying vec4 vT;uniform float uT,uWide;
void main(){
  vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
  vec3 up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
  vec3 p=aPos.xyz*vec3(uWide,1.,1.)+vec3(sin(uT*.11+aTint.w*40.)*.7,sin(uT*.17+aTint.w*70.)*.5,0.);
  vQ=position.xy*2.;
  vT=vec4(aTint.rgb,.45+.55*sin(uT*(.35+aTint.w*.5)+aTint.w*90.));
  gl_Position=projectionMatrix*viewMatrix*vec4(p+(right*position.x+up*position.y)*aPos.w,1.);
}`;
export const bokehFrag = /* glsl */`
precision highp float;varying vec2 vQ;varying vec4 vT;uniform float uGain;
void main(){float r=length(vQ);if(r>1.)discard;
  float a=smoothstep(1.,.72,r)*(.72+.28*smoothstep(.2,.8,r));
  gl_FragColor=vec4(vT.rgb*a*vT.a*uGain,1.);}`;

export const skyFrag = /* glsl */`
precision highp float;varying vec2 vUv;uniform float uGain;uniform vec3 uFlash;
void main(){
  vec3 a=vec3(.0035,.0070,.026),b=vec3(.011,.0085,.022),c=vec3(.022,.0075,.0030);
  vec3 k=mix(c,b,smoothstep(.10,.46,vUv.y));k=mix(k,a,smoothstep(.42,.95,vUv.y));
  k+=uFlash*.05*smoothstep(1.1,.2,length(vUv-vec2(.5,.75)));
  gl_FragColor=vec4(k*uGain,1.);}`;
export const FSV = FS;

/* ---------- the name, written with a sparkler ---------- */
export const inkVert = /* glsl */`
attribute vec2 aUV;varying vec2 vU;void main(){vU=aUV;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
export const inkFrag = /* glsl */`
precision highp float;varying vec2 vU;uniform float uHead,uT,uGain;
${NOISE}
void main(){
  if(vU.x>uHead)discard;
  float v=abs(vU.y),age=uHead-vU.x;
  float fl=.80+.32*vn(vec2(vU.x*150.,uT*3.))+.14*sin(uT*2.+vU.x*22.);
  float core=exp(-v*v*42.),halo=exp(-v*v*5.5);
  float hot=exp(-age*16.);
  vec3 c=mix(vec3(1.,.60,.22),vec3(1.,.93,.80),max(hot,.42))*core*(2.1+4.*hot)*fl;
  c+=vec3(1.,.34,.06)*halo*(.20+.5*hot)*fl;
  gl_FragColor=vec4(c*uGain,1.);}`;

export const sparkVert = /* glsl */`
attribute vec3 aCol;attribute float aSize;varying vec3 vC;uniform float uScale;
void main(){vC=aCol;vec4 m=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;
  gl_PointSize=aSize<=0.?0.:clamp(aSize*uScale/-m.z,1.2,64.);if(aSize<=0.)gl_Position=vec4(2.,2.,2.,1.);}`;
export const sparkFrag = /* glsl */`
precision highp float;varying vec3 vC;
void main(){float r=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,.0,r);gl_FragColor=vec4(vC*a*a,1.);}`;

export const starVert = /* glsl */`
uniform vec3 uPos;uniform float uSize;varying vec2 vQ;
void main(){vec4 m=viewMatrix*vec4(uPos,1.);m.xy+=position.xy*uSize;vQ=position.xy*2.;gl_Position=projectionMatrix*m;}`;
export const starFrag = /* glsl */`
precision highp float;varying vec2 vQ;uniform float uT,uGain;${NOISE}
void main(){float r=length(vQ),a=atan(vQ.y,vQ.x);float k=floor(uT*24.);
  float ray=0.;for(int i=0;i<9;i++){float b=h11(k*1.7+float(i)*3.1)*6.2832,l=.25+.75*h11(k+float(i)*7.3);
    float d=abs(sin((a-b)*.5));ray+=smoothstep(.030/(r*2.+.2),0.,d)*smoothstep(l,l*.2,r);}
  vec3 c=vec3(1.,.90,.72)*exp(-r*r*60.)*14.+vec3(1.,.72,.38)*ray*1.6*exp(-r*2.)+vec3(1.,.45,.12)*exp(-r*7.)*1.1;
  gl_FragColor=vec4(c*uGain,1.);}`;

/* ---------- confetti: the whole flight is worked out from the clock ---------- */
export const confVert = /* glsl */`
attribute vec3 aVel;attribute vec4 aRnd;attribute vec3 aCol;uniform float uAge,uWide;uniform vec3 uFrom;
varying vec3 vC;varying vec3 vP;varying vec3 vN;
mat3 rot(vec3 a,float t){a=normalize(a);float s=sin(t),c=cos(t),o=1.-c;
  return mat3(o*a.x*a.x+c,o*a.x*a.y-a.z*s,o*a.z*a.x+a.y*s,o*a.x*a.y+a.z*s,o*a.y*a.y+c,o*a.y*a.z-a.x*s,o*a.z*a.x-a.y*s,o*a.y*a.z+a.x*s,o*a.z*a.z+c);}
void main(){
  float t=max(uAge-aRnd.w*.5,0.);
  mat3 R=rot(aRnd.xyz-.5,t*(3.+7.*aRnd.x)+aRnd.y*6.);
  vec3 v=aVel*vec3(uWide,1.,1.);
  vec3 p=uFrom+v*(1.-exp(-1.7*t))/1.7-vec3(0.,1.15+.8*aRnd.z,0.)*t;
  p.x+=sin(t*2.2+aRnd.x*30.)*.28;p.z+=cos(t*1.7+aRnd.y*30.)*.28;
  vC=aCol;vN=R*vec3(0.,0.,1.);
  vec3 w=p+R*(position*vec3(.17,.26,1.)*(.7+.6*aRnd.y));vP=w;
  float on=step(.001,uAge)*step(aRnd.w*.5,uAge)*step(p.y,40.)*step(-9.,p.y);
  gl_Position=on>.5?projectionMatrix*viewMatrix*vec4(w,1.):vec4(2.,2.,2.,1.);
}`;
export const confFrag = /* glsl */`
precision highp float;varying vec3 vC,vP,vN;${CANDLE}
void main(){vec3 N=normalize(vN),V=normalize(cameraPosition-vP);if(dot(N,V)<0.)N=-N;
  vec3 c=candle(vP,N,V,vC,.6,.25,20.)*1.3+vC*.10+vC*pow(max(dot(N,V),0.),8.)*.25;gl_FragColor=vec4(c,1.);}`;

/* ---------- the table of years ---------- */
export const floorFrag = /* glsl */`
precision highp float;varying vec3 vP;uniform vec4 uY[YN];uniform float uGain;${NOISE}
void main(){
  vec3 c=vec3(0.);
  for(int i=0;i<YN;i++){float I=uY[i].w;if(I<.01)continue;vec2 d=vP.xz-uY[i].xz;float r2=dot(d,d);
    c+=vec3(1.,.42,.12)*I*.080/(.10+r2)*smoothstep(.10,.34,sqrt(r2));}
  float grain=.75+.5*vn(vP.xz*vec2(1.2,16.));
  c*=grain*.55;
  c+=vec3(.0022,.0035,.010);c*=smoothstep(26.,6.,length(vP.xz));
  gl_FragColor=vec4(c*uGain,1.);}`;
export const stickFrag = /* glsl */`
precision highp float;varying vec3 vP,vN,vC,vO;uniform float uGain;
void main(){vec3 N=normalize(vN),V=normalize(cameraPosition-vP);
  float lit=vC.x,h=vO.y;                      // h: 0 bottom, 1 top
  vec3 w=vec3(.95,.84,.70);
  vec3 c=w*vec3(1.,.50,.18)*lit*(1.7*exp(-(1.-h)*3.2)+.10);
  c+=w*vec3(.020,.026,.050)*(.4+.6*max(dot(N,V),0.));
  c+=w*vec3(1.,.5,.2)*vC.y*.16*(.3+.7*pow(1.-max(dot(N,V),0.),2.));
  gl_FragColor=vec4(c*uGain,1.);}`;

/* ---------- lens ---------- */
export const bright = { vertexShader: FS, fragmentShader: /* glsl */`
precision highp float;varying vec2 vUv;uniform sampler2D t;uniform vec2 px;
void main(){vec3 c=vec3(0.);for(int y=-1;y<=1;y+=2)for(int x=-1;x<=1;x+=2)c+=min(texture2D(t,vUv+vec2(x,y)*px*.5).rgb,vec3(9.));
  c*=.25;float b=max(c.r,max(c.g,c.b));c*=smoothstep(.45,1.9,b);gl_FragColor=vec4(c,1.);}` };
export const down = { vertexShader: FS, fragmentShader: /* glsl */`
precision highp float;varying vec2 vUv;uniform sampler2D t;uniform vec2 px;
void main(){vec3 c=texture2D(t,vUv).rgb*4.;c+=texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv+vec2(-px.x,px.y)).rgb;gl_FragColor=vec4(c/8.,1.);}` };
export const up = { vertexShader: FS, fragmentShader: /* glsl */`
precision highp float;varying vec2 vUv;uniform sampler2D t,b;uniform vec2 px;uniform float k;
void main(){vec3 c=vec3(0.);
  c+=texture2D(t,vUv+vec2(-2.*px.x,0.)).rgb+texture2D(t,vUv+vec2(2.*px.x,0.)).rgb+texture2D(t,vUv+vec2(0.,2.*px.y)).rgb+texture2D(t,vUv-vec2(0.,2.*px.y)).rgb;
  c+=2.*(texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv+vec2(-px.x,px.y)).rgb);
  gl_FragColor=vec4(c/12.*k+texture2D(b,vUv).rgb,1.);}` };
export const streak = { vertexShader: FS, fragmentShader: /* glsl */`
precision highp float;varying vec2 vUv;uniform sampler2D t;uniform float px;
void main(){vec3 c=vec3(0.);float w=0.;for(int i=-7;i<=7;i++){float f=float(i),k=exp(-abs(f)*.30);c+=texture2D(t,vUv+vec2(f*px,0.)).rgb*k;w+=k;}gl_FragColor=vec4(c/w,1.);}` };
export const final = { vertexShader: FS, fragmentShader: /* glsl */`
precision highp float;varying vec2 vUv;uniform sampler2D t,b,s;uniform float uT,uFade,uFlashW,uAspect,uGrain;
${NOISE}
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
  vec2 k=(vUv-.5);float r2=dot(k,k);
  vec2 ca=k*r2*.006;
  vec3 c=vec3(texture2D(t,vUv-ca).r,texture2D(t,vUv).g,texture2D(t,vUv+ca).b);
  c+=texture2D(b,vUv).rgb*.62+texture2D(s,vUv).rgb*vec3(1.,.62,.34)*.10;
  c+=vec3(1.,.82,.6)*uFlashW;
  vec2 v=k*vec2(mix(1.,uAspect,.35),1.);
  c*=1.-smoothstep(.16,.95,dot(v,v)*1.7)*.72;
  c=aces(c*.92)*uFade;
  c=pow(c,vec3(1./2.2));
  float g=h21(gl_FragCoord.xy+fract(uT*7.13)*311.)-.5;
  c+=g*uGrain*(1.-.55*c.g)*smoothstep(-.02,.10,uFade);
  gl_FragColor=vec4(c,1.);}` };
