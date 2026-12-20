// The stands of the match you play: the people in them, and what a ground has around a pitch.
//
// The world the highlights use (assets/demo3d/world.js) fills its terraces with cut-outs in one flat colour each and a ball
// for a head. From the far side of a pitch that is a crowd; behind a goal, where the penalty camera and a scorer's camera
// stand fifteen metres from the first row, it is a wall of playing cards. With men on the pitch who are men, it was the part
// of the picture that said "drawn". So in this view the people are drawn people: sixteen figures painted once into an atlas —
// a head with hair and a face's shadow, shoulders that catch the light, arms, a scarf, a cap, a hood — each a cut-out still,
// but shaded, and dressed per spectator from three colours the shader mixes (his coat, his skin, what is pale on him). On a
// goal the half of the ground that scored throws its arms up: every figure has an "up" twin and the vertex shader swaps them
// when the cheer reaches him. Cameras flash somewhere in the stands all match, which is the thing a television crowd does
// that a drawn one never did.
import * as T from '../demo3d/vendor/three.js';

const COLS=8,ROWS=2,CW=96,CH=128;
/* One figure: seen from the pitch, from the waist up. Channels: red = his coat (what the spectator's own colour multiplies),
   green = skin, blue = what is pale whatever he wears (a scarf's stripe, a cap, a phone). Dark is dark: hair, creases, the
   shadow under a chin. Light comes from above and in front, as a floodlight's does. */
function figure(c,ox,oy,k,up){const X=x=>ox+x*CW,Y=y=>oy+y*CH,r=n=>{const v=Math.sin((k*7+n)*127.1+up*3.7)*43758.5453;return v-Math.floor(v)};
  const lean=(r(1)-.5)*.06,sh=.555+r(2)*.03,headY=sh-.132+r(3)*.012,headR=.100+r(4)*.012,cx=.5+lean,build=.92+r(5)*.2,hood=k===6,cap=k===3,scarf=k===1||k===5||k===7,phone=k===4&&!up,bald=k===2;
  const coat=(a,b)=>{const g=c.createLinearGradient(0,Y(sh),0,Y(1));g.addColorStop(0,`rgb(${a},0,0)`);g.addColorStop(1,`rgb(${b},0,0)`);return g};
  c.lineCap='round';c.lineJoin='round';
  /* the arms behind the body when they are down, in front and above when they are up */
  const arm=(sd,pts,w,lum)=>{c.strokeStyle=`rgb(${lum},0,0)`;c.lineWidth=w*CW;c.beginPath();c.moveTo(X(pts[0][0]),Y(pts[0][1]));for(const p of pts.slice(1))c.lineTo(X(p[0]),Y(p[1]));c.stroke();const e=pts[pts.length-1];c.fillStyle='rgb(0,205,0)';c.beginPath();c.arc(X(e[0]),Y(e[1]),w*CW*.52,0,7);c.fill()};
  const shx=sd=>cx+sd*.235*build;
  if(!up){for(const sd of [-1,1]){const a=k===0||k===2?[[shx(sd),sh+.07],[shx(sd)+sd*.035,sh+.34],[shx(sd)+sd*.02,sh+.62]]:k===5?[[shx(sd),sh+.07],[shx(sd)+sd*.05,sh+.3],[cx+sd*.06,sh+.36]]:[[shx(sd),sh+.07],[shx(sd)+sd*.03,sh+.33],[shx(sd)-sd*.03,sh+.6]];if(!(phone&&sd>0))arm(sd,a,.125,150)}}
  /* shoulders and chest */
  c.fillStyle=coat(235,120);c.beginPath();c.moveTo(X(cx-.27*build),Y(1.02));c.lineTo(X(cx-.285*build),Y(sh+.13));c.quadraticCurveTo(X(cx-.27*build),Y(sh+.01),X(cx-.12),Y(sh-.035));c.lineTo(X(cx+.12),Y(sh-.035));c.quadraticCurveTo(X(cx+.27*build),Y(sh+.01),X(cx+.285*build),Y(sh+.13));c.lineTo(X(cx+.27*build),Y(1.02));c.closePath();c.fill();
  /* the sides of a chest are in its own shade, and a coat has a front */
  const sg=c.createLinearGradient(X(cx-.29*build),0,X(cx+.29*build),0);sg.addColorStop(0,'rgba(0,0,0,.42)');sg.addColorStop(.22,'rgba(0,0,0,0)');sg.addColorStop(.78,'rgba(0,0,0,0)');sg.addColorStop(1,'rgba(0,0,0,.42)');c.globalCompositeOperation='source-atop';c.fillStyle=sg;c.fillRect(X(0),Y(sh-.05),CW,CH);
  c.strokeStyle='rgba(0,0,0,.28)';c.lineWidth=1.4;c.beginPath();c.moveTo(X(cx+.005),Y(sh+.06));c.lineTo(X(cx+.012),Y(1));c.stroke();c.globalCompositeOperation='source-over';
  /* neck, or what is round it */
  c.fillStyle='rgb(0,150,0)';c.fillRect(X(cx-.05),Y(headY+headR*.7),.1*CW,(sh-headY-headR*.5)*CH);
  if(scarf){c.strokeStyle='rgb(0,0,215)';c.lineWidth=.075*CW;c.beginPath();c.moveTo(X(cx-.13),Y(sh-.03));c.quadraticCurveTo(X(cx),Y(sh+.055),X(cx+.13),Y(sh-.03));c.stroke();c.strokeStyle='rgb(150,0,0)';c.lineWidth=.022*CW;c.beginPath();c.moveTo(X(cx-.12),Y(sh-.02));c.quadraticCurveTo(X(cx),Y(sh+.06),X(cx+.12),Y(sh-.02));c.stroke();if(!up){c.fillStyle='rgb(0,0,200)';c.fillRect(X(cx+.03),Y(sh+.02),.07*CW,.2*CH)}}
  /* the head: lit from above, with the shadow a brow and a nose throw, and hair */
  if(hood){c.fillStyle='rgb(200,0,0)';c.beginPath();c.ellipse(X(cx),Y(headY+.01),(headR+.035)*CW,(headR*1.22+.03)*CH*.75,0,0,7);c.fill()}
  const hg=c.createRadialGradient(X(cx-.02),Y(headY-.03),1,X(cx),Y(headY),headR*CW*1.25);hg.addColorStop(0,'rgb(0,250,0)');hg.addColorStop(.7,'rgb(0,200,0)');hg.addColorStop(1,'rgb(0,135,0)');c.fillStyle=hg;c.beginPath();c.ellipse(X(cx),Y(headY),headR*CW*(hood?.86:1),headR*1.22*CH*.75*(hood?.92:1),0,0,7);c.fill();
  c.fillStyle='rgba(0,60,0,.55)';c.fillRect(X(cx-headR*.62),Y(headY-.012),headR*1.24*CW,.02*CH);                                             /* the eyes' shade */
  c.fillStyle='rgba(0,90,0,.45)';c.fillRect(X(cx-headR*.3),Y(headY+.052),headR*.6*CW,.012*CH);                                               /* a mouth */
  if(!hood){const hl=bald?20:[18,28,44,70,26,120,30,16][k]+((r(6)*30)|0),ht=cap?0:bald?.04:.2+r(7)*.16;
    if(cap){c.fillStyle='rgb(0,0,'+(120+((r(8)*110)|0))+')';c.beginPath();c.ellipse(X(cx),Y(headY-headR*.55),headR*1.06*CW,headR*.72*CH*.75,0,Math.PI,0);c.fill();c.fillRect(X(cx-headR*1.05),Y(headY-headR*.56),headR*2.5*CW,.022*CH)}
    else{c.fillStyle=`rgb(${hl},${hl},${hl})`;c.beginPath();c.ellipse(X(cx),Y(headY-headR*.36),headR*1.05*CW,headR*(.86+ht)*CH*.75,0,Math.PI,0);c.fill();if(!bald){c.fillRect(X(cx-headR*1.04),Y(headY-headR*.4),headR*.26*CW,headR*.62*CH);c.fillRect(X(cx+headR*.78),Y(headY-headR*.4),headR*.26*CW,headR*.62*CH)}}}
  if(up){const kind=k%4;for(const sd of [-1,1]){const a=kind===0?[[shx(sd),sh+.06],[shx(sd)+sd*.13,sh-.16],[shx(sd)+sd*.1,sh-.4+r(9+sd)*.05]]:kind===1?[[shx(sd),sh+.06],[shx(sd)+sd*.16,sh-.08],[shx(sd)+sd*.04,sh-.36]]:kind===2?[[shx(sd),sh+.06],[shx(sd)+sd*.07,sh-.2],[cx+sd*.07,sh-.42]]:(sd>0?[[shx(sd),sh+.06],[shx(sd)+sd*.12,sh-.2],[shx(sd)+sd*.15,sh-.44]]:[[shx(sd),sh+.07],[shx(sd)+sd*.04,sh+.33],[shx(sd),sh+.58]]);arm(sd,a,.12,205)}
    if(scarf){c.strokeStyle='rgb(0,0,225)';c.lineWidth=.07*CW;c.beginPath();c.moveTo(X(cx-.38),Y(sh-.43));c.lineTo(X(cx+.38),Y(sh-.43));c.stroke();c.strokeStyle='rgb(170,0,0)';c.lineWidth=.02*CW;c.beginPath();c.moveTo(X(cx-.36),Y(sh-.43));c.lineTo(X(cx+.36),Y(sh-.43));c.stroke()}}
  if(phone){arm(1,[[shx(1),sh+.07],[shx(1)+.07,sh+.02],[cx+.13,headY+.05]],.115,200);c.fillStyle='rgb(0,0,235)';c.fillRect(X(cx+.085),Y(headY-.05),.075*CW,.11*CH)}}
export function crowdAtlas(){const cv=document.createElement('canvas');cv.width=COLS*CW;cv.height=ROWS*CH;const c=cv.getContext('2d');c.clearRect(0,0,cv.width,cv.height);
  for(let up=0;up<2;up++)for(let k=0;k<COLS;k++){c.save();c.beginPath();c.rect(k*CW+2,up*CH+2,CW-4,CH-4);c.clip();figure(c,k*CW,up*CH,k,up);c.restore()}return cv}

/* ---- the people ------------------------------------------------------------------------------------------------------- */
const COATS=[0x15171c,0x1c2330,0x232a36,0x2f3237,0x3b3f45,0x4a4034,0x3a2a22,0x283626,0x45262a,0x1f2f45,0x55585c,0x6b6558,0x8a8880,0xb9b4a8],SKINS=[0xe8bd9c,0xd9a680,0xc48e66,0x9c6b48,0x6f4a32,0x4c3323];
const hash=n=>{let h=(Math.imul((n|0)+0x9e3779b9,2654435761)>>>0);h^=h>>>15;h=Math.imul(h,2246822519)>>>0;h^=h>>>13;return (h>>>0)/4294967296};
export function buildCrowd(scene,world,opts={}){
  const people=(world.crowd.parts&&world.crowd.parts.people||[]).filter(p=>p[2]<(opts.cutZ==null?1e9:opts.cutZ)),n=people.length;if(!n)return null;
  const tex=new T.CanvasTexture(crowdAtlas());tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;
  const geo=new T.PlaneGeometry(.86,1.15),tint=new Float32Array(n*3),skin=new Float32Array(n*3),info=new Float32Array(n*4),d=new T.Object3D(),c=new T.Color();
  const u={uMap:{value:tex},uTime:world.crowd.uniforms.uTime,uCheer:world.crowd.uniforms.uCheer,uSide:{value:0},uLight:{value:1},uFilm:opts.film||{value:0},uFogC:{value:new T.Color(scene.fog?scene.fog.color:0x0a111c)},uFog:{value:new T.Vector2(scene.fog?scene.fog.near:95,scene.fog?scene.fog.far:240)}};
  const mat=new T.ShaderMaterial({uniforms:u,side:T.DoubleSide,toneMapped:false,alphaToCoverage:true,
    vertexShader:`attribute vec3 aTint,aSkin;attribute vec4 aInfo;uniform float uTime,uCheer,uSide;varying vec2 vUv;varying vec3 vTint,vSkin;varying float vDist;
void main(){float ph=aInfo.y,ultra=aInfo.z,mine=uSide==0.?1.:step(0.,aInfo.w*uSide),cheer=uCheer*mine;
  /* who has his arms up: more of them as the cheer reaches them, and the gate half of the time anyway */
  float up=clamp(step(fract(ph*.159),cheer*1.25)+ultra*step(.5,fract(ph*.159+uTime*.09)),0.,1.);
  vec3 p=position;p.y+=sin(uTime*1.7+ph)*.018+max(0.,sin(uTime*4.6+ph))*ultra*.15+max(0.,sin(uTime*7.5+ph*3.))*cheer*.28+up*.2*(1.-ultra*.6);
  vUv=vec2((uv.x+aInfo.x)/${COLS}.,(uv.y+1.-up)/2.);vTint=aTint;vSkin=aSkin;
  vec4 mv=modelViewMatrix*instanceMatrix*vec4(p,1.);vDist=-mv.z;gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`uniform sampler2D uMap;uniform vec3 uFogC;uniform vec2 uFog;uniform float uLight,uFilm;varying vec2 vUv;varying vec3 vTint,vSkin;varying float vDist;
void main(){vec4 t=texture2D(uMap,vUv);if(t.a<.42)discard;
  vec3 col=(vTint*t.r+vSkin*t.g+vec3(.74,.72,.66)*t.b)*uLight;
  col=mix(col,uFogC,smoothstep(uFog.x,uFog.y,vDist));
  if(uFilm>.5)col=clamp((col*(2.51*col+.03))/(col*(2.43*col+.59)+.14),0.,1.);
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
}`});
  const mesh=new T.InstancedMesh(geo,mat,n);mesh.frustumCulled=false;
  people.forEach(([x,y,z,rot,ult],i)=>{const r=hash(i*7+1),r2=hash(i*13+5),r3=hash(i*29+11);d.position.set(x,y+.57+(ult?.3:0),z);d.rotation.set(0,rot,0);const sc=.93+r*.14;d.scale.set(sc*(r2<.5?1:-1),sc,1);d.updateMatrix();mesh.setMatrixAt(i,d.matrix);   /* (half of them mirrored: sixteen figures are thirty-two) */
    info[i*4]=ult?[1,5,7,0,6,1][Math.floor(r3*6)]:Math.floor(r3*COLS);info[i*4+1]=r*62.83;info[i*4+2]=ult?1:0;info[i*4+3]=x<0?-1:1});
  geo.setAttribute('aTint',new T.InstancedBufferAttribute(tint,3));geo.setAttribute('aSkin',new T.InstancedBufferAttribute(skin,3));geo.setAttribute('aInfo',new T.InstancedBufferAttribute(info,4));
  /* A stand at night is mostly coats and shadow with the club's colour running through it, more of it the nearer the gate;
     the front rows stand in the pitch's light and the back rows in the roof's shade. */
  const lift=k=>{const L=k.r*.3+k.g*.59+k.b*.11;if(L<.05){const t=(.05-L)*6;k.setRGB(k.r+(.2-k.r)*t,k.g+(.22-k.g)*t,k.b+(.27-k.b)*t)}return k};
  function dress(a,b){const A=a?lift(new T.Color(a)):null,B=b?lift(new T.Color(b)):null;
    people.forEach(([x,y,z,rot,ult],i)=>{const r=hash(i*3+2),r2=hash(i*17+9),club=x<0?A:B,row=Math.min(1,Math.max(0,(y-2.2)/12.5)),light=(1.05-.5*row)*(.8+.4*hash(i*5+3));
      if(club&&r<(ult?.84:.36))c.copy(club).multiplyScalar(.5+.5*r2);else c.setHex(COATS[Math.floor(r2*COATS.length)]).multiplyScalar(.85+.5*r);
      c.multiplyScalar(light);tint[i*3]=c.r;tint[i*3+1]=c.g;tint[i*3+2]=c.b;
      c.setHex(SKINS[Math.floor(hash(i*11+7)*SKINS.length)]).multiplyScalar(light*.82);skin[i*3]=c.r;skin[i*3+1]=c.g;skin[i*3+2]=c.b});
    geo.attributes.aTint.needsUpdate=true;geo.attributes.aSkin.needsUpdate=true}
  dress(opts.a,opts.b);scene.add(mesh);
  /* ---- cameras: a few hundred places in the stands where a flash may go off, each for a twelfth of a second now and then */
  const NF=Math.min(700,n),fgeo=new T.PlaneGeometry(1,1),seed=new Float32Array(NF),fm=new T.ShaderMaterial({uniforms:{uTime:u.uTime,uCheer:u.uCheer},transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,
    vertexShader:`attribute float aSeed;uniform float uTime,uCheer;varying vec2 vUv;varying float vOn;
void main(){float slot=floor(uTime*12.+aSeed*97.),h=fract(sin(slot*12.9898+aSeed*78.233)*43758.5453);vOn=step(.9965-uCheer*.02,h);vUv=uv-.5;
  vec4 c=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);c.xy+=position.xy*(.5+1.4*fract(h*91.7))*vOn;gl_Position=projectionMatrix*c;}`,
    fragmentShader:`varying vec2 vUv;varying float vOn;void main(){float r=length(vUv)*2.,a=vOn*pow(max(0.,1.-r),2.2);gl_FragColor=vec4(vec3(7.,7.4,8.)*a,a);}`}),fl=new T.InstancedMesh(fgeo,fm,NF);fl.frustumCulled=false;fl.renderOrder=6;
  for(let k=0;k<NF;k++){const p=people[Math.floor(hash(k*31+4)*n)];d.position.set(p[0],p[1]+.95,p[2]);d.rotation.set(0,0,0);d.scale.set(1,1,1);d.updateMatrix();fl.setMatrixAt(k,d.matrix);seed[k]=hash(k*53+8)}
  fgeo.setAttribute('aSeed',new T.InstancedBufferAttribute(seed,1));scene.add(fl);
  return {mesh,flashes:fl,dress,count:n,cheer(side){u.uSide.value=side||0},dispose(){geo.dispose();mat.dispose();tex.dispose();fgeo.dispose();fm.dispose()}}}
