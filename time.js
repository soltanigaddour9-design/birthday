// The new scenes of the film: him alone, the black hole, the corridor of years, and the look between the two of them.
import { NOISE, FLAME, CANDLE } from './shaders.js';
const FS = /* glsl */`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const HEAD = /* glsl */`precision highp float;varying vec2 vUv;vec3 lin(vec3 c){return pow(c,vec3(2.2));}`;

/* ---------- light bends round a black hole; the bending is worked out once and kept ---------- */
// For every pixel: where its ray first and next meets the glowing disk (x,z , x,z).
export const bend = { vertexShader: FS, fragmentShader: HEAD + /* glsl */`
void main(){
  vec2 b=(vUv*2.-1.)*17.;float inc=.155;
  float ci=cos(inc),si=sin(inc);
  vec3 o=vec3(0.,40.*si,-40.*ci),d=normalize(vec3(b.x/40.,b.y/40.*ci-si,b.y/40.*si+ci));
  vec3 x=o,v=d;float h2=dot(cross(x,v),cross(x,v));vec4 hit=vec4(90.);int n=0;bool fell=true;
  for(int i=0;i<420;i++){
    float r2=dot(x,x),r=sqrt(r2);if(r<1.02)break;if(r>46.&&dot(x,v)>0.){fell=false;break;}
    float s=clamp(r*.055,.018,1.4);
    vec3 a=-1.5*h2*x/(r2*r2*r);vec3 vm=v+a*s*.5;vec3 y=x+vm*s;float q2=dot(y,y);v=vm-1.5*h2*y/(q2*q2*sqrt(q2))*s*.5;
    if(x.y*y.y<0.){vec3 p=mix(x,y,x.y/(x.y-y.y));if(n==0)hit.xy=p.xz;else if(n==1)hit.zw=p.xz;n++;}
    x=y;
  }
  if(fell){if(n==0)hit.xy=vec2(0.);if(n<2)hit.zw=vec2(0.);}   // rays that fall in leave the disk edge clean
  gl_FragColor=hit;
}` };
export const hole = { vertexShader: FS, fragmentShader: HEAD + NOISE + /* glsl */`
uniform sampler2D tBend;uniform float uT,uAspect,uZoom,uGain,uTurn;
vec3 disk(vec2 q){
  float r=length(q);if(r<2.4||r>15.5)return vec3(0.);
  float a=atan(q.y,q.x)-uT*6.5*pow(r,-1.5);
  vec2 c=vec2(cos(a),sin(a));
  float n=vn3(vec3(r*5.2,c*2.1))*.62+vn3(vec3(r*13.,c*4.4))*.38;
  float fine=vn3(vec3(r*31.,c*3.))*.5+.6;
  float e=smoothstep(2.5,3.5,r)*pow(3.4/r,2.05)*smoothstep(15.,8.,r)*(.10+2.1*n*n)*fine;
  float dop=pow(max(1.+.52*q.x/r*pow(3./r,.35),.05),2.6);
  vec3 k=mix(vec3(1.,.82,.58),vec3(1.,.40,.10),smoothstep(2.8,6.5,r));k=mix(k,vec3(.75,.13,.03),smoothstep(6.,13.,r));
  return k*e*dop;
}
void main(){
  vec2 p=(vUv-.5)*vec2(uAspect,1.)*uZoom;float cs=cos(uTurn),sn=sin(uTurn);p=mat2(cs,-sn,sn,cs)*p;
  float r=length(p);vec3 c=vec3(0.);
  vec2 u=p/17.*.5+.5;
  if(max(abs(p.x),abs(p.y))<16.8){vec4 h=texture2D(tBend,u);c=disk(h.xy);c+=disk(h.zw)*.75;}
  // stars, pushed outward by the lens
  vec2 s=p*(1.-7.5/max(r*r,7.6));
  for(int i=0;i<2;i++){float k=1.6+float(i)*2.3;vec2 g=s*k,ig=floor(g);float h=h21(ig+float(i)*37.);if(h>.90){vec2 o=vec2(h21(ig+3.1),h21(ig+7.7))*.7+.15;float d=length(fract(g)-o);c+=mix(vec3(.6,.75,1.),vec3(1.,.8,.6),h21(ig+9.))*exp(-d*d*420./(1.+uZoom*.03))*(h-.90)*9.*step(2.75,r)*(.7+.3*sin(uT*3.+h*90.));}}
  c+=vec3(1.,.30,.06)*.030*exp(-r*.22)*smoothstep(2.6,3.2,r);
  gl_FragColor=vec4(c*uGain,1.);}` };

/* ---------- the corridor of years ---------- */
export const corridor = { vertexShader: FS, fragmentShader: HEAD + NOISE + /* glsl */`
uniform sampler2D tAtlas,tPhoto;uniform float uT,uAspect,uZ,uEnd,uRoll,uGain,uSpeed;
vec3 tile(float k,vec2 q){q=clamp(q,.012,.988);vec2 o=vec2(mod(k,4.),floor(k/4.));return lin(texture2D(tAtlas,vec2((o.x+q.x)/4.,1.-(o.y+1.-q.y)/4.)).rgb);}
void main(){
  vec2 p=(vUv-.5)*vec2(uAspect,1.)/min(uAspect,1.)*1.18;float cs=cos(uRoll),sn=sin(uRoll);p=mat2(cs,-sn,sn,cs)*p;
  float A=1.,B=uAspect<1.?1.5:.72;
  float tx=A/max(abs(p.x),1e-4),ty=B/max(abs(p.y),1e-4);bool side=tx<ty;float t=min(tx,ty),te=uEnd-uZ;
  vec3 c=vec3(0.);
  if(t>te){
    vec2 q=p*te;float w=min(A*.94,B*1.5*.94);vec2 u=vec2(q.x/w*.5+.5,q.y/(w/1.5)*.5+.5);
    vec2 e=max(abs(u-.5)-.5,0.);float in_=step(e.x+e.y,0.);
    vec3 ph=lin(texture2D(tPhoto,clamp(u,0.,1.)).rgb);
    c=ph*ph/(ph+.12)*vec3(.95,.62,.38)*in_*(.85+.25*smoothstep(.9,.1,length((u-vec2(.59,.36))*vec2(1.5,1.))));
    c+=vec3(1.,.50,.16)*exp(-(e.x*w*2.+e.y*w*1.33)*5.)*(1.-in_)*.22;
  }else{
    float z=uZ+t,s=side?p.y*t+B:p.x*t+A,lane=.5;
    float ln=floor(s/lane),v=fract(s/lane),L=.80,iz=floor(z/L),fz=fract(z/L);
    vec3 id=vec3(side?sign(p.x):3.+sign(p.y),ln,iz);float h=h31(id+11.),h2=h31(id*1.7+5.);
    float back=clamp(z/uEnd,0.,1.);
    float k=h<1.02-back*1.15?8.+floor(h2*6.):floor(h2*8.);if(k>13.5)k=14.;if(back>.6&&h2>.8)k=14.;
    float wd=.62;float u=fz/wd;vec2 q=side?vec2(p.x>0.?1.-u:u,v):vec2(v,p.y>0.?1.-u:u);
    float in_=step(u,1.)*step(.06,v)*step(v,.94);
    vec3 im=tile(k,vec2(side?q.x:q.x,q.y));
    // each picture leaves a trail of its own colours, like light held open in time
    vec3 tr=tile(k,side?vec2(p.x>0.?.04:.96,v):vec2(v,p.y>0.?.04:.96));
    float fd=1./(1.+t*.75);
    float th=pow(vn(vec2(s*64.,id.x*9.)),5.)*2.4+pow(vn(vec2(s*21.,id.x*5.+4.)),4.)*1.1;
    vec3 trail=(tr*.55+vec3(.30,.13,.04))*th*(.35+.65*fd);
    float live=.55+.75*h+.25*sin(uT*2.+h*40.);
    vec3 pic=im*vec3(1.35,1.0,.72)*live;
    float br=max(smoothstep(.045,.0,abs(u-.985)),smoothstep(.045,.0,abs(u-.015)))*step(u,1.02);br=max(br,max(smoothstep(.03,.0,abs(v-.06)),smoothstep(.03,.0,abs(v-.94)))*step(u,1.));
    c=mix(trail,pic+trail*.25,in_)+vec3(1.,.50,.16)*br*.55*fd;
    c*=exp(-t*.20)*1.15;c*=smoothstep(.18,.9,t);
  }
  float r=length(p);c+=vec3(1.,.50,.18)*(.10+.05*uSpeed)*exp(-r*r*22.)*smoothstep(1.,6.,te);
  gl_FragColor=vec4(c*uGain,1.);}` };

/* ---------- looking in from between the threads ---------- */
export const gate = { vertexShader: FS, fragmentShader: HEAD + NOISE + /* glsl */`
uniform float uT,uAspect,uOpen,uShow;
void main(){
  float x=(vUv.x-.5)*max(uAspect,.75);vec3 c=vec3(0.);float a=0.;
  for(int i=0;i<10;i++){
    float f=float(i),sd=mod(f,2.)*2.-1.,k=floor(f/2.),dp=1.+h11(f*3.7)*1.5;
    float X=sd*(uOpen*(.30+.16*k)*dp+k*.07)+sin(uT*.23+f)*.012*dp+uT*.006*dp*sd;
    float w=.030+.055*h11(f*7.1),sf=.010*dp;
    float m=smoothstep(w+sf,w-sf,abs(x-X));
    float ed=exp(-pow((abs(x-X)-w)/(.004*dp),2.));
    float run=.35+.65*pow(vn(vec2(vUv.y*2.3+uT*(.25+.3*h11(f))*sd,f*7.)),2.)*2.;
    vec3 col=mix(vec3(1.,.50,.16),vec3(.40,.55,1.),step(.72,h11(f*5.3)));
    c=c*(1.-m*.96)+col*ed*run*.55;a=max(a,m*.97);
    c+=col*exp(-pow((x-X-sd*(w+.02+.03*h11(f*2.2)))/.0016,2.))*run*.35;
  }
  gl_FragColor=vec4(c*uShow,a*uShow);}` };

/* ---------- him, now ---------- */
export const me = { vertexShader: FS, fragmentShader: HEAD + NOISE + FLAME + /* glsl */`
uniform sampler2D tMe,tAux,tPhoto,tCake;uniform vec3 uCam;uniform vec2 uPar,uCakeAt;
uniform float uAspect,uT,uGlow,uCold,uMirror,uLens,uCakeW,uPower,uWind,uThread;
vec2 st(vec2 px){return vec2(px.x/1659.,1.-(px.y-260.)/1500.);}
vec4 ax(vec2 px){return texture2D(tAux,st(px));}
void main(){
  vec2 px=uCam.xy+vec2(vUv.x-.5,.5-vUv.y)*vec2(uCam.z,uCam.z/uAspect);
  vec2 q=px;float d=.6;for(int i=0;i<3;i++){d=ax(clamp(q,vec2(4.,264.),vec2(1655.,1756.))).r;q=px-uPar*(d-.55);}
  vec2 qc=clamp(q,vec2(4.,264.),vec2(1655.,1756.));vec4 x=ax(qc);
  float in_=step(260.,q.y)*step(q.y,1758.)*smoothstep(-4.,170.,q.x)*smoothstep(1663.,1440.,q.x);
  float m=x.g*in_*smoothstep(1740.,1440.,q.y+abs(q.x-860.)*.18);
  vec3 b=lin(texture2D(tMe,st(qc)).rgb);float l=dot(b,vec3(.3,.6,.1));b=mix(b,vec3(l)*vec3(1.10,1.,.86),.30);b=b*b/(b+.055)*1.25+b*.05;
  float e=16.;vec3 n=normalize(vec3(-(ax(qc+vec2(e,0.)).r-ax(qc-vec2(e,0.)).r)*1.5,(ax(qc+vec2(0.,e)).r-ax(qc-vec2(0.,e)).r)*1.5,.30));
  vec3 P=vec3(q.x,-q.y,d*420.),L=vec3(870.,-1610.,980.)-P;float r=length(L)/900.;
  float sh=.30+.70*clamp(dot(n,normalize(L)),0.,1.);
  vec3 c=b*vec3(1.75,.98,.48)*uGlow*sh*1.35/(1.+.95*r*r);
  float up=smoothstep(1500.,420.,q.y);
  c+=b*vec3(.16,.24,.46)*uCold*(.35+.65*up);
  float rim=0.;for(int i=0;i<4;i++){float k=8.+float(i)*13.;rim+=max(x.g-ax(clamp(qc+vec2(k,-k*.7),vec2(4.,264.),vec2(1655.,1756.))).g,0.)+max(x.g-ax(clamp(qc+vec2(-k,-k*.7),vec2(4.,264.),vec2(1655.,1756.))).g,0.);}
  c+=(b*vec3(.9,1.3,2.2)+vec3(.0012,.002,.005))*rim*.11*uCold*up;
  c*=m;
  // behind him: threads of light far away
  vec2 s=(vUv-.5)*vec2(uAspect,1.);
  float th=0.;for(int i=0;i<3;i++){float k=5.+float(i)*4.;float X=s.x*k+float(i)*3.7+uT*.03*(float(i)-1.);float id=floor(X);float f=fract(X)-.5;th+=exp(-f*f*(260.-60.*float(i)))*(.2+.8*h11(id*1.7+float(i)*9.))*(.4+.6*vn(vec2(s.y*2.+uT*.2,id)));}
  c+=vec3(1.,.46,.15)*th*.055*uThread*(1.-m)*(1.-.5*abs(vUv.y-.5));
  // the old photo, reflected in the glass between them
  if(uMirror>.001){vec2 g=(vUv-vec2(.5,.56))*vec2(uAspect,1.)/vec2(1.15*max(uAspect,.62),.80)*1.05;vec2 u=vec2(.5-g.x*.62,.5+g.y*.72);vec2 ed=smoothstep(vec2(.0),vec2(.16),u)*smoothstep(vec2(1.),vec2(.84),u);
    c+=lin(texture2D(tPhoto,clamp(u,0.,1.)).rgb)*vec3(1.,.58,.28)*ed.x*ed.y*uMirror*(.22+.78*(1.-m));}
  // and small, in his glasses
  if(uLens>.001)for(int i=0;i<2;i++){vec2 ct=i==0?vec2(684.,977.):vec2(1047.,957.),rr=i==0?vec2(128.,118.):vec2(131.,118.);vec2 g=(q-ct)/rr;float rd=length(g);if(rd<1.){vec2 u=(g-vec2(.0,.30))/vec2(1.05,.70);u=vec2(.5-u.x*.62,.5-u.y*.62);vec2 ed=smoothstep(vec2(.0),vec2(.12),u)*smoothstep(vec2(1.),vec2(.88),u);c=mix(c,lin(texture2D(tPhoto,clamp(u,0.,1.)).rgb)*vec3(1.,.60,.30)*.75+c*.30,ed.x*ed.y*smoothstep(1.,.86,rd)*uLens);}}
  // one small cake
  if(uCakeW>1.){vec2 k=(px-uCakeAt)/uCakeW;vec2 u=vec2(k.x+.5,-k.y/.7907);
    vec4 z=texture2D(tCake,clamp(u,0.,1.));float on=step(0.,u.x)*step(u.x,1.)*step(0.,u.y)*step(u.y,1.);float fk=mix(.25,1.,clamp(uGlow,0.,1.5));
    float gr=exp(-pow(length((k-vec2(0.,-.02))*vec2(1.,3.2)),2.)*3.2)*step(-.02,-k.y+.30);
    c*=1.-z.a*on;c+=lin(z.rgb)*vec3(1.25,1.05,.90)*2.1*on*z.a*fk;
    vec2 fp=(px-(uCakeAt+vec2(.0025,-.7907+.045)*uCakeW))*vec2(1.,-1.);float fs=uCakeW*.135;
    c+=flame(fp/vec2(fs*.7,fs),2.2,uT,uWind,uPower);c+=vec3(1.,.42,.12)*uPower*.22*exp(-length(fp-vec2(0.,fs*.4))/(fs*1.15));}
  gl_FragColor=vec4(c,1.);}` };

/* one picture melting into another */
export const melt = { vertexShader: FS, fragmentShader: HEAD + `uniform sampler2D a,b;uniform float k;void main(){vec3 x=texture2D(a,vUv).rgb,y=texture2D(b,vUv).rgb;gl_FragColor=vec4(mix(x,y,k),1.);}` };

/* ---------- his portrait behind the birthday cake, lit by the number candles ---------- */
export const cardVert = /* glsl */`varying vec2 vU;varying vec3 vP;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
export const cardFrag = /* glsl */`precision highp float;varying vec2 vU;varying vec3 vP;uniform sampler2D tMe,tAux;uniform float uGain,uCold,uLow;${CANDLE}
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
void main(){
  vec4 x=texture2D(tAux,vU);vec2 q=vec2(vU.x*1659.,260.+(1.-vU.y)*1500.);
  float m=x.g*smoothstep(0.,190.,q.x)*smoothstep(1659.,1420.,q.x)*smoothstep(uLow+230.,uLow-90.,q.y+abs(q.x-860.)*.22);if(m<.004)discard;
  vec3 b=lin(texture2D(tMe,vU).rgb);float l=dot(b,vec3(.3,.6,.1));b=mix(b,vec3(l)*vec3(1.10,1.,.86),.30);b=b*b/(b+.055)*1.25+b*.05;
  vec2 e=vec2(.010,.0107);float dx=texture2D(tAux,vU+vec2(e.x,0.)).r-texture2D(tAux,vU-vec2(e.x,0.)).r,dy=texture2D(tAux,vU+vec2(0.,e.y)).r-texture2D(tAux,vU-vec2(0.,e.y)).r;
  vec3 N=normalize(vec3(-dx*1.5,-dy*1.5,.30));vec3 V=normalize(cameraPosition-vP);
  vec3 c=candle(vP+vec3(0.,0.,x.r*1.1-.6),N,V,b,.42,0.,10.)*uGain;
  c+=b*vec3(.16,.24,.46)*uCold*(.3+.7*smoothstep(1500.,500.,q.y));
  gl_FragColor=vec4(c*m,m);}`;
