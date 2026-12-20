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
  /* (the world's own corners are a block twelve metres wide set at forty-five degrees, with a wedge of bare steps either side of it: its people are left out here and the corners are built again, below) */
  const people=(world.crowd.parts&&world.crowd.parts.people||[]).filter(p=>Math.abs(Math.sin(2*p[3]))<.5).concat(opts.more||[]).filter(p=>p[2]<(opts.cutZ==null?1e9:opts.cutZ)),n=people.length;if(!n)return null;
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
    people.forEach(([x,y,z,rot,ult],i)=>{const r=hash(i*3+2),r2=hash(i*17+9),club=x<0?A:B,row=Math.min(1,Math.max(0,(y-2.2)/12.5)),light=(y>15?.50-.012*(y-15):1.05-.5*row)*(.8+.4*hash(i*5+3));   /* (the upper stand is under the roof: it has the pitch's glow and little else) */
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

/* ---- what is above the first stand -----------------------------------------------------------------------------------------
   The world's terraces end at sixteen rows under a thin slab, with a lamp on a pole at each corner: a ground of four thousand.
   Seen from the pitch — the scorer's camera, the penalty's — the sky began where a televised ground has a second stand and a
   roof with the lamps in it. So this view builds them: a second tier set back over the first (its people are handed to
   buildCrowd), a roof that leans out over it with a line of light along its edge and a bank of lamps where each mast's light
   comes from, and a sky that is not one colour: a dome that is darkest overhead and has the glow of a town along its rim. */
function merged(list,material){const P=[],N=[],I=[],m=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(),v=new T.Vector3(),one=new T.Vector3(1,1,1);
  for(const [w,h,d,x,y,z,ry=0,rx=0] of list){const g=new T.BoxGeometry(w,h,d),o=P.length/3;e.set(rx,ry,0,'YXZ');m.compose(v.set(x,y,z),q.setFromEuler(e),one);g.applyMatrix4(m);P.push(...g.attributes.position.array);N.push(...g.attributes.normal.array);for(const i of g.index.array)I.push(i+o);g.dispose()}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));g.setIndex(I);return new T.Mesh(g,material)}
export const TIER2={rows:12,y0:16.3,dy:.80,d0:61.4,dd:1.16,step:.52};
export function buildStands(scene,opts={}){const cut=opts.cut?[opts.cut]:null,std=(color,more)=>new T.MeshStandardMaterial({color,roughness:.92,clippingPlanes:cut,...more});
  const conc=std(0x26313b),dark=std(0x0d131b),roofM=std(0x0b1016,{emissive:0x0c1a14,emissiveIntensity:.5}),steel=std(0x4a535c,{metalness:.4,roughness:.6}),R=TIER2,rows=[],walls=[],roof=[],trus=[],people=[];
  const topY=R.y0+R.rows*R.dy,backD=R.d0+R.rows*R.dd;                       /* the top of the second stand and how far back it goes */
  for(let r=0;r<R.rows;r++){const d=R.d0+r*R.dd,y=R.y0+r*R.dy;rows.push([128,.85,R.dd+.1,0,y,-d]);for(const s of [-1,1])rows.push([R.dd+.1,.85,86,s*(d+18),y,0])}
  /* The corners of the first stand. A row of the far stand ends at x 63 and a row of an end stand at z -41, further apart the
     higher the row: each row is carried round from the one to the other, so the ground is a bowl and not four stands with
     a staircase between them. (Only the two far corners: the near ones are on the camera's side of the cut.) */
  { let sd=77;const rnd=()=>{sd=(sd*16807)%2147483647;return sd/2147483647};
    for(const s of [-1,1])for(let r=3;r<18;r++){const ax=63,az=-(42+r*1.23),bx=60+r*1.23,bz=-41,dx=bx-ax,dz=bz-az,L=Math.hypot(dx,dz),ux=dx/L,uz=dz/L,nx=-uz,nz=ux,sg=nx*-(ax+bx)/2+nz*-(az+bz)/2>0?1:-1;
      if(r<16)rows.push([L+.6,.75,1.3,s*(ax+bx)/2,1.4+r*.69,(az+bz)/2,Math.atan2(-dz,s*dx)]);
      const n=Math.floor(L/.52);for(let i=0;i<n;i++){if(rnd()<.04)continue;const t=(i+.5)/n;people.push([s*(ax+dx*t)+(rnd()-.5)*.14,2.23+r*.69,az+dz*t+(rnd()-.5)*.14,Math.atan2(s*sg*nx,sg*nz),0])}} }
  /* its front wall over the last rows of the first stand, the wall behind it, and what closes the corners */
  walls.push([130,2.6,.5,0,R.y0-1.2,-(R.d0-.9)],[132,topY-12,1,0,(topY+12)/2+1,-(backD+.6)]);
  for(const s of [-1,1]){walls.push([.5,2.6,88,s*(R.d0+18-.9),R.y0-1.2,0],[1,topY-12,90,s*(backD+18.6),(topY+12)/2+1,0]);walls.push([30,topY+2,3,s*(72+10),(topY+2)/2,-(54+12),s*Math.PI/4])}
  /* (each far corner is closed by a wall, and the wall carries the ground's big screen) */
  /* the roof leans out from the back wall to over the front of the second stand */
  const lead=R.d0-9,rise=4.2,span=backD+1-lead,tilt=Math.atan2(rise,span),rl=Math.hypot(rise,span),ry=topY+2.2+rise/2;
  roof.push([134,.45,rl,0,ry,-(lead+span/2),0,-tilt]);for(const s of [-1,1])roof.push([rl,.45,92,s*(lead+18+span/2),ry,0,0,0]);
  for(let x=-60;x<=60;x+=15){trus.push([.35,.9,rl,x,ry-.6,-(lead+span/2),0,-tilt]);trus.push([.4,topY+2.2-12,.4,x,(topY+2.2+12)/2,-(backD+.2)])}
  const meshes=[merged(rows,conc),merged(walls,dark),merged(roof,roofM),merged(trus,steel)];
  /* (the two end roofs are level slabs turned to the pitch: tilt them about their own long axis) */
  { const g=meshes[2].geometry,p=g.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i);if(Math.abs(x)>lead+17){const s=Math.sign(x),t=(Math.abs(x)-(lead+18))/span;p.setY(i,p.getY(i)+(t-.5)*rise*-1)}}p.needsUpdate=true;g.computeVertexNormals() }
  for(const m of meshes)scene.add(m);
  /* the line of light along the roof's edge, and the lamps: brighter than white, so the camera's response makes them glare */
  const glow=new T.MeshBasicMaterial({color:new T.Color(5.5,5.8,6.4),clippingPlanes:cut,fog:false}),edge=[[130,.3,.5,0,ry+rise/2-.5,-(lead+.4)]];for(const s of [-1,1])edge.push([.5,.3,88,s*(lead+18+.4),ry+rise/2-.5,0]);
  const lamps=[];for(const [mx,,mz] of (opts.masts||[])){if(mz>0&&cut)continue;const sx=Math.sign(mx);for(let i=0;i<7;i++)for(let j=0;j<3;j++)lamps.push([1.1,.75,.3,sx*(lead+14)-sx*i*1.5,ry+rise/2+1.2+j*1.05,-(lead+6)+i*1.5*0-.0,sx*Math.PI/4])}
  const strip=merged(edge,glow),lampM=merged(lamps,new T.MeshBasicMaterial({color:new T.Color(9,9.4,10),clippingPlanes:cut,fog:false}));scene.add(strip,lampM);
  /* a halo round each bank, which is what a lamp looks like to a lens */
  const hc=document.createElement('canvas');hc.width=hc.height=128;{const c=hc.getContext('2d'),g=c.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'rgba(255,250,235,1)');g.addColorStop(.18,'rgba(255,246,225,.5)');g.addColorStop(.5,'rgba(255,240,210,.12)');g.addColorStop(1,'rgba(255,236,200,0)');c.fillStyle=g;c.fillRect(0,0,128,128)}
  const ht=new T.CanvasTexture(hc),hm=new T.SpriteMaterial({map:ht,blending:T.AdditiveBlending,depthWrite:false,transparent:true,fog:false,opacity:.85}),halos=[];
  for(const [mx,,mz] of (opts.masts||[])){if(mz>0&&cut)continue;const sx=Math.sign(mx),sp=new T.Sprite(hm);sp.position.set(sx*(lead+14)-sx*4.5,ry+rise/2+2.2,-(lead+6));sp.scale.set(34,22,1);sp.renderOrder=2;scene.add(sp);halos.push(sp)}
  /* the people of the second stand: the same places a row apart as below, for buildCrowd */
  let seed=9173;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  for(let r=0;r<R.rows;r++){const d=R.d0+r*R.dd,y=R.y0+r*R.dy+.83;
    for(let c=0;c<240;c++){if(c%60<3||rnd()<.06)continue;people.push([(c-120)*R.step+(rnd()-.5)*.14,y,-d+(rnd()-.5)*.14,0,0])}
    for(const s of [-1,1])for(let c=0;c<160;c++){if(c%53<3||rnd()<.06)continue;people.push([s*(d+18)+(rnd()-.5)*.14,y,(c-80)*R.step+(rnd()-.5)*.14,s>0?-Math.PI/2:Math.PI/2,0])}}
  /* the sky */
  const sky=new T.Mesh(new T.SphereGeometry(330,32,16),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,toneMapped:false,uniforms:{uFilm:opts.film||{value:0}},
    vertexShader:'varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform float uFilm;varying vec3 vD;float h(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
void main(){vec3 d=normalize(vD);float e=clamp(d.y,0.,1.);vec3 c=mix(vec3(.030,.040,.075),vec3(.006,.010,.022),pow(e,.45));
  c+=vec3(.060,.045,.050)*pow(1.-e,7.);                                              /* the glow of a town along the rim */
  vec3 q=d*230.,g=floor(q);float s=h(g);c+=vec3(.9,.95,1.)*step(.9975,s)*smoothstep(.16,.5,e)*(.25+.75*h(g+3.))*.6*smoothstep(.22,.04,length(fract(q)-.5));   /* a few stars, where the lamps leave any */
  if(uFilm>.5)c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
}`}));sky.renderOrder=-10;sky.frustumCulled=false;scene.add(sky);scene.background=null;
  /* the screens: the two sides' colours and the score, as every ground shows them; drawn again when the score changes */
  const sc=document.createElement('canvas');sc.width=512;sc.height=256;const st=new T.CanvasTexture(sc);st.colorSpace=T.SRGBColorSpace;st.anisotropy=4;
  const screenM=new T.MeshBasicMaterial({map:st,clippingPlanes:cut,fog:false,color:new T.Color(1.7,1.7,1.7)}),screens=[];
  for(const s of [-1,1]){const m=new T.Mesh(new T.PlaneGeometry(17,8.5),screenM);m.position.set(s*(72+10)-s*1.75,R.y0+4.6,-(54+12)+1.75);m.rotation.y=-s*Math.PI/4;scene.add(m);screens.push(m)}
  let shown='';
  function score(a,b,ka,kb,clock){const key=a+':'+b+':'+clock;if(key===shown)return;shown=key;const c=sc.getContext('2d');c.fillStyle='#05080d';c.fillRect(0,0,512,256);
    c.fillStyle=ka||'#2b6fe0';c.fillRect(28,52,150,150);c.fillStyle=kb||'#d8263a';c.fillRect(334,52,150,150);c.strokeStyle='rgba(255,255,255,.5)';c.lineWidth=4;c.strokeRect(28,52,150,150);c.strokeRect(334,52,150,150);
    c.fillStyle='#fff';c.font='900 120px Arial, sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(String(a),103,132);c.fillText(String(b),409,132);c.fillStyle='#9fe7c6';c.font='700 54px Arial, sans-serif';c.fillText(clock||'',256,128);
    st.needsUpdate=true}
  score(0,0,opts.a,opts.b,"0'");
  return {people,meshes,sky,score,dispose(){for(const m of meshes.concat([strip,lampM,sky])){m.geometry.dispose();m.material.dispose()}ht.dispose();hm.dispose();st.dispose();screenM.dispose();for(const m of screens)m.geometry.dispose()}}}

/* ---- the ball ---------------------------------------------------------------------------------------------------------------
   The world's ball is a sphere with rows of five-sided dots printed round it like a globe's map, squeezed at the poles. A
   football is thirty-two panels: twelve black with five sides, twenty white with six, and that pattern is what the eye reads
   as "a football" at the eight pixels a ball is in play. It is computed, not drawn: a point of the ball belongs to the panel
   whose flat face would be nearest above it, and where two panels are as near as each other there is a seam. */
export function ballMaterial(){const f=(1+Math.sqrt(5))/2,V=[],F=[];
  for(const a of [-1,1])for(const b of [-f,f]){V.push(new T.Vector3(0,a,b).normalize(),new T.Vector3(a,b,0).normalize(),new T.Vector3(b,0,a).normalize())}
  for(let i=0;i<12;i++)for(let j=i+1;j<12;j++)for(let k=j+1;k<12;k++){const d=V[i].distanceTo(V[j]),e=V[j].distanceTo(V[k]),g=V[i].distanceTo(V[k]);if(Math.abs(d-1.0515)<.01&&Math.abs(e-1.0515)<.01&&Math.abs(g-1.0515)<.01)F.push(new T.Vector3().add(V[i]).add(V[j]).add(V[k]).normalize())}
  const m=new T.MeshStandardMaterial({roughness:.42,metalness:0,envMapIntensity:1.1}),u={uBV:{value:V},uBF:{value:F}};
  m.onBeforeCompile=sh=>{Object.assign(sh.uniforms,u);sh.vertexShader='varying vec3 vBall;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vBall=normalize(position);');
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform vec3 uBV[12];uniform vec3 uBF[20];varying vec3 vBall;').replace('#include <color_fragment>',`#include <color_fragment>
 {vec3 n=normalize(vBall);float best=-1.,next=-1.,pent=0.;
  for(int i=0;i<12;i++){float d=dot(n,uBV[i])/.9393;if(d>best){next=best;best=d;pent=1.;}else if(d>next)next=d;}
  for(int i=0;i<20;i++){float d=dot(n,uBF[i])/.9149;if(d>best){next=best;best=d;pent=0.;}else if(d>next)next=d;}
  float w=max(fwidth(best-next),.002),seam=1.-smoothstep(.006,.006+w*1.5,best-next);
  diffuseColor.rgb=mix(mix(vec3(.93,.93,.90),vec3(.035,.04,.05),pent),vec3(.16,.17,.18),seam*.85);}`)};
  m.customProgramCacheKey=()=>'play-ball-1';return m}

/* ---- the nets ---------------------------------------------------------------------------------------------------------------
   The world's net is line segments: every thread one pixel wide whatever its distance, so from the gantry it is a grey fog
   in front of the keeper and from the penalty spot a wire cage. A net is cord a few millimetres thick knotted every twelve
   centimetres: here it is a surface with that mesh as its texture, which thins out with distance as a net does, hangs from
   the bar to the stanchions, and takes the ball: where a shot lands it bulges and shivers. */
export function buildNets(scene,world,opts={}){const cut=opts.cut?[opts.cut]:null,cv=document.createElement('canvas');cv.width=cv.height=64;const c=cv.getContext('2d');c.clearRect(0,0,64,64);c.strokeStyle='rgba(255,255,255,1)';c.lineWidth=5;c.strokeRect(0,0,64,64);
  const tex=new T.CanvasTexture(cv);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=8;tex.colorSpace=T.SRGBColorSpace;
  const mat=new T.MeshBasicMaterial({map:tex,color:0xcfd6d2,transparent:true,opacity:.62,side:T.DoubleSide,depthWrite:false,clippingPlanes:cut,fog:true}),W=3.66,H=2.44,D=2.1,HB=1.9,CELL=.12,nets=[];
  for(const g of world.goals){if(g.net)g.net.visible=false;const P=[],U=[],I=[],e=Math.sign(g.group.position.x)||1;
    /* a sheet between four corners, a (bottom or front) to b along u, c to d: cut into squares so that it can move */
    const sheet=(a,b,c2,d,nu,nv)=>{const o=P.length/3;for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){const s=i/nu,t=j/nv,x=(a[0]*(1-s)+b[0]*s)*(1-t)+(c2[0]*(1-s)+d[0]*s)*t,y=(a[1]*(1-s)+b[1]*s)*(1-t)+(c2[1]*(1-s)+d[1]*s)*t,z=(a[2]*(1-s)+b[2]*s)*(1-t)+(c2[2]*(1-s)+d[2]*s)*t;P.push(x,y,z);
        const lu=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]),lv=Math.hypot(c2[0]-a[0],c2[1]-a[1],c2[2]-a[2]);U.push(s*lu/CELL,t*lv/CELL)}
      for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const k=o+j*(nu+1)+i;I.push(k,k+1,k+nu+1,k+1,k+nu+2,k+nu+1)}};
    sheet([D,0,-W],[D,0,W],[D,HB,-W],[D,HB,W],24,8);                                   /* the back */
    sheet([D,HB,-W],[D,HB,W],[0,H,-W],[0,H,W],24,7);                                   /* the roof, from the stanchions up to the bar */
    for(const z of [-W,W]){sheet([0,0,z],[D,0,z],[0,H,z],[D,HB,z],7,8)}               /* the two sides */
    const geo=new T.BufferGeometry(),pos=new T.Float32BufferAttribute(P,3);geo.setAttribute('position',pos);geo.setAttribute('uv',new T.Float32BufferAttribute(U,2));geo.setIndex(I);
    const mesh=new T.Mesh(geo,mat);mesh.position.x=g.group.position.x;mesh.scale.x=e;mesh.renderOrder=4;mesh.frustumCulled=false;scene.add(mesh);nets.push({mesh,pos,base:Float32Array.from(P),t:-1,z:0,y:1})}
  return {nets,hit(i,z,y){const n=nets[i];if(n){n.t=0;n.z=z||0;n.y=y==null?1:y}},
    update(dt){for(const n of nets){if(n.t<0)continue;n.t+=dt;const a=n.pos.array,b=n.base,T2=n.t,done=T2>3.2;
        for(let k=0;k<a.length;k+=3){const x=b[k],y=b[k+1],z=b[k+2],back=x/D,r=Math.hypot(z-n.z,(y-n.y)*1.3),amp=done?0:Math.exp(-r*.75)*Math.exp(-T2*1.7)*(.55+.45*Math.cos(T2*15.-r*2.4))*.62*back;
          a[k]=x+amp;a[k+1]=y-amp*.18*(y/H)}
        n.pos.needsUpdate=true;if(done)n.t=-1}},
    dispose(){for(const n of nets)n.mesh.geometry.dispose();mat.dispose();tex.dispose()}}}
