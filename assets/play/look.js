// What the light does in the match you play.
//
// The owner asked for the picture of a televised night match, and what separates that from "a 3D scene" is mostly not the
// models. It is three things, and they are here:
//
//  1. Four shadows. A floodlit ground has four banks of lamps, so every man has four shadows — long, faint, and dark only
//     where they meet under his feet. One sun shadow says "afternoon"; four blobs say "drawn". These are the real outlines of
//     the moving bodies: every caster is drawn again flattened onto the grass along the line from each mast, into a small
//     buffer with one colour channel per mast (max-blended, so a mast's shadows never darken each other), the buffer is
//     blurred, and the ground reads it. No shadow maps, no depth passes: the pitch is flat, which is the whole trick.
//  2. A ground that is lit, not painted. The grass, its mowing, the lines and the spots are computed in one shader from the
//     position on the pitch: the bands are light or dark by which way the mower bent the blades *relative to the camera*, as
//     on a real pitch (turn the camera and they swap), the lines are distances to the markings and so are sharp at any
//     distance, and all of it is lit by the same four masts that cast the shadows.
//  3. A camera's response. The scene is drawn into a float buffer, the lamps and the lit boards bleed (bloom), and the result
//     goes through a film curve, a little grade, a vignette and grain. Without it a bright thing is merely white.
import * as T from '../demo3d/vendor/three.js';

export const MASTS=[[-64,46,-47],[64,46,-47],[-64,46,47],[64,46,47]];     // where the light comes from: x, height, z

const tri=()=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));g.setAttribute('uv',new T.Float32BufferAttribute([0,0,2,0,0,2],2));return g};
const VS='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const pass=(fs,uniforms)=>new T.ShaderMaterial({uniforms,vertexShader:VS,fragmentShader:fs,depthTest:false,depthWrite:false,toneMapped:false,fog:false});

/* a tiling texture of three kinds of noise: fine (blades), medium (patches) and broad (the pitch is never one green) */
export function noiseTexture(){const N=256,c=document.createElement('canvas');c.width=c.height=N;const x=c.getContext('2d'),d=x.createImageData(N,N);let s=20261;const r=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296};
  const lattice=n=>{const a=new Float32Array(n*n);for(let i=0;i<a.length;i++)a[i]=r();return (u,v)=>{const fx=u*n,fy=v*n,x0=Math.floor(fx)%n,y0=Math.floor(fy)%n,x1=(x0+1)%n,y1=(y0+1)%n,tx=fx-Math.floor(fx),ty=fy-Math.floor(fy),sx=tx*tx*(3-2*tx),sy=ty*ty*(3-2*ty);return (a[y0*n+x0]*(1-sx)+a[y0*n+x1]*sx)*(1-sy)+(a[y1*n+x0]*(1-sx)+a[y1*n+x1]*sx)*sy}};
  const m1=lattice(32),m2=lattice(64),b1=lattice(6),b2=lattice(13);
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const k=(j*N+i)*4,u=i/N,v=j/N;d.data[k]=r()*255;d.data[k+1]=(b1(u,v)*.65+b2(u,v)*.35)*255;d.data[k+2]=(m1(u,v)*.6+m2(u,v)*.4)*255;d.data[k+3]=255}
  x.putImageData(d,0,0);const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;return t}

/* ---- four shadows ------------------------------------------------------------------------------------------------- */
export function createShadows(renderer){
  const scene=new T.Scene(),u={uL:{value:new T.Vector3()},uMask:{value:new T.Vector4()}};
  const material=new T.ShaderMaterial({uniforms:u,side:T.DoubleSide,depthTest:false,depthWrite:false,fog:false,toneMapped:false,blending:T.CustomBlending,blendEquation:T.MaxEquation,blendSrc:T.OneFactor,blendDst:T.OneFactor,
    vertexShader:`#include <common>
#include <skinning_pars_vertex>
uniform vec3 uL;varying float vH;
void main(){
 #include <skinbase_vertex>
 #include <begin_vertex>
 #include <skinning_vertex>
 vec4 w=modelMatrix*vec4(transformed,1.);vH=w.y;
 float t=uL.y/max(2.,uL.y-w.y);vec3 g=uL+(w.xyz-uL)*t;
 gl_Position=projectionMatrix*viewMatrix*vec4(g.x,0.,g.z,1.);}`,
    /* what is higher off the ground throws a paler shadow: its edge is wide by the time it lands */
    fragmentShader:'uniform vec4 uMask;varying float vH;void main(){gl_FragColor=uMask*(1.-clamp(vH*.045,0.,.6));}'});
  const blur=pass('uniform sampler2D t;uniform vec2 d;varying vec2 vUv;void main(){gl_FragColor=texture2D(t,vUv)*.2270+(texture2D(t,vUv+d*1.3846)+texture2D(t,vUv-d*1.3846))*.3162+(texture2D(t,vUv+d*3.2308)+texture2D(t,vUv-d*3.2308))*.0703;}',{t:{value:null},d:{value:new T.Vector2()}});
  const qs=new T.Scene(),qc=new T.OrthographicCamera(-1,1,1,-1,0,1),quad=new T.Mesh(tri(),blur);quad.frustumCulled=false;qs.add(quad);
  const mk=()=>{const t=new T.WebGLRenderTarget(4,4,{depthBuffer:false});t.texture.minFilter=t.texture.magFilter=T.LinearFilter;t.texture.generateMipmaps=false;return t};
  const a=mk(),b=mk(),old=new T.Color();let W=4,H=4;
  /* what the ground materials share: the buffer, the size of the picture it is read against, and the masts */
  const uniforms={uShadow:{value:a.texture},uInvRes:{value:new T.Vector2(1,1)},uShadowOn:{value:0},uFilm:{value:1},uMast:{value:MASTS.map(m=>new T.Vector3(m[0],m[1],m[2]))}};
  return {scene,material,uniforms,target:a,
    setSize(w,h){W=Math.max(4,w>>1);H=Math.max(4,h>>1);a.setSize(W,H);b.setSize(W,H);uniforms.uInvRes.value.set(1/w,1/h)},
    render(camera){const rt=renderer.getRenderTarget(),ac=renderer.autoClear,al=renderer.getClearAlpha();renderer.getClearColor(old);
      renderer.autoClear=false;renderer.setRenderTarget(a);renderer.setClearColor(0x000000,0);renderer.clear(true,false,false);
      for(let k=0;k<4;k++){u.uL.value.set(MASTS[k][0],MASTS[k][1],MASTS[k][2]);u.uMask.value.set(k===0?1:0,k===1?1:0,k===2?1:0,k===3?1:0);renderer.render(scene,camera)}
      blur.uniforms.t.value=a.texture;blur.uniforms.d.value.set(.62/W,0);renderer.setRenderTarget(b);renderer.render(qs,qc);
      blur.uniforms.t.value=b.texture;blur.uniforms.d.value.set(0,.62/H);renderer.setRenderTarget(a);renderer.render(qs,qc);
      renderer.setRenderTarget(rt);renderer.autoClear=ac;renderer.setClearColor(old,al)},
    dispose(){a.dispose();b.dispose();material.dispose();blur.dispose();quad.geometry.dispose()}}}

/* ---- the ground ----------------------------------------------------------------------------------------------------- */
const GROUND_FS=`
uniform sampler2D uNoise,uShadow;uniform vec2 uInvRes,uFog;uniform float uShadowOn,uSun,uFilm;uniform vec3 uMast[4];uniform vec3 uFogC;varying vec3 vW;
float sdBox(vec2 p,vec2 b){vec2 d=abs(p)-b;return length(max(d,0.))+min(max(d.x,d.y),0.);}
/* How far a point of the pitch is from the middle of the nearest marking — signed, each marking by its own convention. The
   sign is for the pixel's sake: the width of a pixel in this distance is read from its derivative, and the derivative of an
   unsigned distance is nothing exactly where it matters, on the line, which broke every far line into dashes. */
float pick(float a,float b){return abs(b)<abs(a)?b:a;}
float lineS(vec2 p){vec2 a=abs(p);float d=sdBox(p,vec2(52.5,34.));
  d=pick(d,a.y>34.?length(vec2(p.x,a.y-34.)):p.x);d=pick(d,length(p)-9.15);
  d=pick(d,sdBox(vec2(a.x-44.25,p.y),vec2(8.25,20.16)));d=pick(d,sdBox(vec2(a.x-49.75,p.y),vec2(2.75,9.16)));
  if(a.x<36.)d=pick(d,length(vec2(a.x-41.5,p.y))-9.15);
  if(a.x<52.5&&a.y<34.)d=pick(d,length(a-vec2(52.5,34.))-1.);
  return d;}
float band(float x,float w,float soft){float t=abs(fract(x/(w*2.))-.5)*4.-1.;return clamp(t*w/(2.*soft),-1.,1.);}
/* what one bank of lamps gives a point of the ground: light, and the sheen toward it */
vec2 mast(vec3 m,vec3 V){vec3 L=m-vW;float d2=dot(L,L);vec3 Ld=L*inversesqrt(d2);float w=.55+.45*(8100./(d2+8100.));return vec2(w*Ld.y,w*pow(max(normalize(Ld+V).y,0.),26.));}
void main(){
  vec2 p=vW.xz;vec3 toCam=cameraPosition-vW;float dist=length(toCam);vec3 V=toCam/dist;vec2 vd=normalize(toCam.xz+1e-4);
  vec3 n1=texture2D(uNoise,p*.83).rgb,n2=texture2D(uNoise,p*.097+.37).rgb,n3=texture2D(uNoise,p*.0131+.71).rgb;
  float px=max(fwidth(p.x),fwidth(p.y));
  /* the mower went across the pitch and then along it; a band is light when its blades lean away from whoever looks */
  float sa=band(p.x,5.25,.10+px*1.5),sb=band(p.y,5.667,.10+px*1.5);
  float mow=1.+sa*(.035+.150*vd.y)+sb*(.012+.085*vd.x);
  vec3 alb=mix(vec3(.066,.170,.041),vec3(.098,.212,.050),n3.g);
  alb*=(.84+.32*n2.b)*(.80+.40*n1.r)*mow;
  alb=mix(alb,alb*vec3(1.18,1.04,.78),smoothstep(.62,.9,n3.b)*.35);                              /* a drier patch here and there */
  float wear=max(1.-smoothstep(1.5,8.5,length((p-vec2(49.,0.))*vec2(1.,.55))),1.-smoothstep(1.5,8.5,length((p+vec2(49.,0.))*vec2(1.,.55))));
  alb=mix(alb,alb*vec3(1.22,1.02,.72),wear*.34*(.6+.8*n2.g));
  float ds=lineS(p),d=abs(ds),la=max(fwidth(ds),.0015),lw=.06,line=(1.-smoothstep(lw-la,lw+la,d))*min(1.,lw*1.6/la);
  float sd=min(length(p),length(vec2(abs(p.x)-41.5,p.y))),sw=max(fwidth(sd),.0015);line=max(line,(1.-smoothstep(.11-sw,.11+sw,sd))*min(1.,.25/sw));
  alb=mix(alb,vec3(.66,.69,.63)*(.84+.3*n1.g),line*(.80+.16*n2.r));
  vec4 s=uShadowOn>.5?texture2D(uShadow,gl_FragCoord.xy*uInvRes):vec4(0.);
  vec2 e=mast(uMast[0],V)+mast(uMast[1],V)+mast(uMast[2],V)+mast(uMast[3],V);
  /* A shadow of one mast takes a quarter of the light, by the arithmetic; drawn like that it cannot be seen on a mown pitch
     at this size. So each takes more than its share, and where the four meet under a man's feet it is nearly dark. */
  float occ=(1.-.50*s.r)*(1.-.50*s.g)*(1.-.50*s.b)*(1.-.50*s.a),E=e.x*occ,sp=e.y*occ;
  vec3 col=alb*(E*.62*uSun*vec3(1.,.985,.955)+vec3(.085,.115,.150));
  col+=sp*uSun*vec3(.020,.030,.018)*(1.-line);                                                    /* the sheen of wet blades toward a mast */
  float gr=pow(1.-clamp(V.y,0.,1.),5.);col=mix(col,col*1.22+vec3(.004,.010,.006),gr*.6);          /* seen at a low angle grass is paler */
  col=mix(col,uFogC,smoothstep(uFog.x,uFog.y,dist));
  /* drawn straight to the screen (a phone that cannot afford the float buffer) the ground answers for its own curve: the
     renderer's would wash the grass grey */
  if(uFilm>.5){col=clamp((col*(2.51*col+.03))/(col*(2.43*col+.59)+.14),0.,1.);float l=dot(col,vec3(.2126,.7152,.0722));col=mix(vec3(l),col,1.04);col=mix(col,col*col*(3.-2.*col),.22);}
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
}`;
export function groundMaterial(shared,noise,fog){
  return new T.ShaderMaterial({toneMapped:false,uniforms:{...shared,uNoise:{value:noise},uSun:{value:1},uFogC:{value:new T.Color(fog?fog.color:0x0a111c)},uFog:{value:new T.Vector2(fog?fog.near:95,fog?fog.far:240)}},
    vertexShader:'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',fragmentShader:GROUND_FS})}

/* ---- the camera's response -------------------------------------------------------------------------------------------- */
export function createPost(renderer){
  const ex=renderer.extensions;if(!renderer.capabilities.isWebGL2||!(ex.has('EXT_color_buffer_float')||ex.has('EXT_color_buffer_half_float')))return null;
  const qs=new T.Scene(),qc=new T.OrthographicCamera(-1,1,1,-1,0,1),quad=new T.Mesh(tri(),null);quad.frustumCulled=false;qs.add(quad);
  const N=5,down=[],up=[];let main=null,W=0,H=0;
  const hdr=(w,h,o)=>{const t=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,depthBuffer:false,...o});t.texture.minFilter=t.texture.magFilter=T.LinearFilter;t.texture.generateMipmaps=false;return t};
  /* what is bright enough to bleed, at half size */
  const bright=pass('uniform sampler2D t;uniform vec2 px;uniform float thr;varying vec2 vUv;void main(){vec3 c=(texture2D(t,vUv+px*vec2(-.5,-.5)).rgb+texture2D(t,vUv+px*vec2(.5,-.5)).rgb+texture2D(t,vUv+px*vec2(-.5,.5)).rgb+texture2D(t,vUv+px*vec2(.5,.5)).rgb)*.25;c=min(c,vec3(24.));float l=max(c.r,max(c.g,c.b)),k=max(l-thr,0.)/max(l,1e-4);gl_FragColor=vec4(c*k,1.);}',{t:{value:null},px:{value:new T.Vector2()},thr:{value:1.05}});
  const dn=pass('uniform sampler2D t;uniform vec2 px;varying vec2 vUv;void main(){vec3 c=texture2D(t,vUv).rgb*4.+texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv+vec2(-px.x,px.y)).rgb;gl_FragColor=vec4(c*.125,1.);}',{t:{value:null},px:{value:new T.Vector2()}});
  const upm=pass('uniform sampler2D t,a;uniform vec2 px;varying vec2 vUv;void main(){vec3 c=texture2D(t,vUv+vec2(px.x*2.,0.)).rgb+texture2D(t,vUv-vec2(px.x*2.,0.)).rgb+texture2D(t,vUv+vec2(0.,px.y*2.)).rgb+texture2D(t,vUv-vec2(0.,px.y*2.)).rgb+(texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv+vec2(-px.x,px.y)).rgb)*2.;gl_FragColor=vec4(c/12.+texture2D(a,vUv).rgb,1.);}',{t:{value:null},a:{value:null},px:{value:new T.Vector2()}});
  const out=pass(`uniform sampler2D tScene,tBloom;uniform float uExposure,uBloom,uTime;varying vec2 vUv;
vec3 film(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec3 c=texture2D(tScene,vUv).rgb+texture2D(tBloom,vUv).rgb*uBloom;
  c=film(c*uExposure);
  float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.04);                       /* a little more colour than the curve leaves */
  c=mix(c,c*c*(3.-2.*c),.22);                                                         /* and a little more contrast */
  c+=vec3(-.004,.000,.010)*(1.-l);                                                    /* the night is blue in its shadows */
  vec2 q=vUv-.5;c*=mix(.66,1.,smoothstep(.92,.30,length(q*vec2(1.,.86))));            /* the corners fall away */
  c*=1.-.16*smoothstep(.80,1.,vUv.y);                                                 /* and the top a little, where the score sits */
  float n=fract(sin(dot(gl_FragCoord.xy+fract(uTime)*61.7,vec2(12.9898,78.233)))*43758.5453);c+=(n-.5)*.014;
  gl_FragColor=vec4(max(c,0.),1.);
  #include <colorspace_fragment>
}`,{tScene:{value:null},tBloom:{value:null},uExposure:{value:1},uBloom:{value:.55},uTime:{value:0}});
  const draw=(m,target)=>{quad.material=m;renderer.setRenderTarget(target);renderer.render(qs,qc)};
  return {uniforms:out.uniforms,get target(){return main},
    setSize(w,h){if(w===W&&h===H)return;W=w;H=h;if(main)main.dispose();main=hdr(w,h,{samples:4,depthBuffer:true});for(const t of down.concat(up))t.dispose();down.length=up.length=0;
      for(let i=0,x=w,y=h;i<N;i++){x=Math.max(2,x>>1);y=Math.max(2,y>>1);down.push(hdr(x,y));if(i<N-1)up.push(hdr(x,y))}},
    render(scene,camera,time){if(!main)return;const ac=renderer.autoClear;renderer.autoClear=true;renderer.setRenderTarget(main);renderer.render(scene,camera);
      bright.uniforms.t.value=main.texture;bright.uniforms.px.value.set(1/W,1/H);draw(bright,down[0]);
      for(let i=1;i<N;i++){dn.uniforms.t.value=down[i-1].texture;dn.uniforms.px.value.set(1/down[i-1].width,1/down[i-1].height);draw(dn,down[i])}
      for(let i=N-2;i>=0;i--){const src=i===N-2?down[N-1]:up[i+1];upm.uniforms.t.value=src.texture;upm.uniforms.a.value=down[i].texture;upm.uniforms.px.value.set(.5/src.width,.5/src.height);draw(upm,up[i])}
      out.uniforms.tScene.value=main.texture;out.uniforms.tBloom.value=up[0].texture;out.uniforms.uTime.value=time||0;draw(out,null);renderer.autoClear=ac},
    dispose(){if(main)main.dispose();for(const t of down.concat(up))t.dispose();for(const m of [bright,dn,upm,out])m.dispose();quad.geometry.dispose()}}}
