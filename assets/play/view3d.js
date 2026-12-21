// The match you play, in the stadium the highlights already use, seen from a camera low over the near touchline that follows
// the ball. It only draws what the simulation says — nothing here decides anything.
//
// The first version looked down from seventeen metres up and thirty-one back: a man was a ninth of the screen's height, the
// frame was grass from edge to edge, and on a phone there were no shadows at all, so the owner saw small dolls on a green
// sheet. The second brought the camera down, gave every man four shadows and a rim of light, dressed the grass and drew the
// picture at twice the resolution — and the men were still the highlights' figures, built of balls and tubes and moved by a
// run cycle that knew nothing of the ground. The owner asked for the body and the movement next, built in code. So the men are
// now their own: one skinned surface each (body.js), moved by a model of a man on his feet (motion.js) in which a planted
// foot stays planted, a kick is timed back from the instant the ball goes, a keeper's hands go to the ball, and the ball at a
// man's feet is touched ahead and caught up instead of gliding in front of him.
import * as T from '../demo3d/vendor/three.js';
import {buildWorld,animateNet} from '../demo3d/world.js';
import {makeBall} from '../demo3d/actors.js';
import {makeBody,makeFlag,makeCard,BONE,loadMan} from './body.js';
import {createMotion,drive,driveRef,driveGone} from './motion.js';
import {MASTS,createShadows,groundMaterial,createPost,noiseTexture} from './look.js';
import {buildCrowd,buildStands,buildNets,ballMaterial} from './arena.js';

const LAMP=1.5;                                 // how bright one bank of lamps is on a man (the ground has its own measure, in look.js)
/* the men's own surface is a file (body.js, loadMan); whoever makes this view waits for it, and gets the lofted body if it does not come */
export const ready=loadMan();
const PS=1.16;                                  // a man is drawn a sixth larger than life: he has to be read on a phone (he is 1.72 m by his legs, and stands two metres on the screen's pitch)
const BR=.135;                                  // and the ball a fifth larger (it used to be half as large again, which is a beach ball at a man's feet)
const ctx={ball:null,own:null,live:false,scorer:null,goalT:0,drawn:null,cam:null,free:false,fkT:-1,S:null};
const QKEY='goalasso.play.q',stored=()=>{try{return +localStorage.getItem(QKEY)||0}catch(e){return 0}};
export const CAM={fov:37,h:7,d:18.3,pan:.07,lead:5}; // metres up, metres back from the point it looks at, how far it looks ahead of the ball (exported so the lab page can move it)
const clamp=(v,a,b)=>v<a?a:v>b?b:v,wrap=a=>{while(a>Math.PI)a-=Math.PI*2;while(a<-Math.PI)a+=Math.PI*2;return a};
function canvasTex(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t}

/* ---- the ground. The world's pitch is a painted texture (bands and lines at eighteen pixels to the metre, which a camera
   this near turns into a blur); here it is given the ground of look.js instead: grass, mowing, lines and spots computed from
   the position on the pitch, lit by the four masts and shadowed by the men. */
function dressPitch(scene,world,cut,shared){
  const noise=noiseTexture(),old=world.pitch.material;world.pitch.material=groundMaterial(shared,noise,scene.fog);world.pitch.receiveShadow=false;if(old.map)old.map.dispose();old.dispose();
  /* outside the pitch the light falls away: the surround is dark, which is also what is under the camera when the ball is on the near touchline */
  world.apron.material.color.set(0x15241b);
  scene.traverse(o=>{if(o.isMesh&&o.geometry.type==='CircleGeometry'&&o.geometry.parameters.radius<.2)o.visible=false});   /* the three spots are in the shader */
  /* the boards are lit from inside and their light lies on the grass in front of them */
  const ad=world.ads;if(ad){ad.color.set(0x1a1f24);ad.emissive.set(0xffffff);ad.emissiveMap=world.adtex;ad.emissiveIntensity=1.25;ad.needsUpdate=true}
  const spill=canvasTex(4,64,(c,w,h)=>{const q=c.createLinearGradient(0,0,0,h);q.addColorStop(0,'rgba(120,255,200,.55)');q.addColorStop(.35,'rgba(120,255,200,.16)');q.addColorStop(1,'rgba(120,255,200,0)');c.fillStyle=q;c.fillRect(0,0,w,h)});
  const sm=new T.MeshBasicMaterial({map:spill,transparent:true,blending:T.AdditiveBlending,depthWrite:false,opacity:.05,fog:false});
  const lay=(w,d,x,z,ry)=>{const m=new T.Mesh(new T.PlaneGeometry(w,d),sm);m.rotation.set(-Math.PI/2,0,ry);m.position.set(x,.02,z);m.renderOrder=1;scene.add(m)};
  lay(112,7,0,-34,0);lay(72,7,-53,0,-Math.PI/2);lay(72,7,53,0,Math.PI/2);
  /* everything on the camera's side of the near boards is cut, the ground excepted (it used to be cut too, which left a black bar) */
  scene.traverse(o=>{if(o===world.pitch||o===world.apron)return;if(o.isSprite&&o.position.z>cut.constant){o.visible=false;return}for(const m of (Array.isArray(o.material)?o.material:o.material?[o.material]:[]))m.clippingPlanes=[cut]});
  return {noise}}

/* ---- what every man has under him at night: four soft shadows, one from each mast */
function starShadows(scene,count){
  const tex=canvasTex(128,128,(c,w,h)=>{c.clearRect(0,0,w,h);const lobe=(ang,len)=>{c.save();c.translate(w/2,h/2);c.rotate(ang);c.translate(len*.5*32,0);c.scale(len*.62,.17);const q=c.createRadialGradient(0,0,0,0,0,32);q.addColorStop(0,'rgba(0,0,0,.62)');q.addColorStop(.55,'rgba(0,0,0,.3)');q.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=q;c.beginPath();c.arc(0,0,32,0,Math.PI*2);c.fill();c.restore()};
    const a=Math.atan2(40,59);for(const d of [a,-a,Math.PI-a,Math.PI+a])lobe(d,1.45);
    const q=c.createRadialGradient(w/2,h/2,0,w/2,h/2,17);q.addColorStop(0,'rgba(0,0,0,.6)');q.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=q;c.beginPath();c.arc(w/2,h/2,17,0,Math.PI*2);c.fill()});
  /* with the four real shadows drawn (look.js) only what is directly under him is left to this: the light of the sky that his body keeps off the grass */
  const under=canvasTex(128,128,(c,w,h)=>{c.clearRect(0,0,w,h);const q=c.createRadialGradient(w/2,h/2,0,w/2,h/2,15);q.addColorStop(0,'rgba(0,0,0,.72)');q.addColorStop(.5,'rgba(0,0,0,.34)');q.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=q;c.beginPath();c.arc(w/2,h/2,15,0,Math.PI*2);c.fill()});
  const geo=new T.PlaneGeometry(4,4);geo.rotateX(-Math.PI/2);
  const m=new T.InstancedMesh(geo,new T.MeshBasicMaterial({map:tex,color:0x04100a,transparent:true,opacity:.62,depthWrite:false,fog:false}),count);m.frustumCulled=false;m.renderOrder=2;m.count=0;m.userData={tex,under};scene.add(m);return m}

/* a cold edge of light on a man's shoulders and head, the way a floodlit figure stands off the grass behind him */
const RIM=sh=>{sh.fragmentShader=sh.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n {float rimF=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),2.6);totalEmissiveRadiance+=vec3(.46,.60,.82)*rimF*.5;}')};

export function createView3D(stage,teams,opts={}){
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance',failIfMajorPerformanceCaveat:!!opts.strict});
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2;renderer.localClippingEnabled=true;
  const cv=renderer.domElement;cv.className='pl-canvas';stage.append(cv);
  /* the corners of the picture fall off into the night, and the top a little, where the score sits */
  const vig=document.createElement('div');vig.className='pl-vig';vig.style.cssText='position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse 88% 84% at 50% 48%,rgba(2,6,14,0) 58%,rgba(2,6,14,.4) 100%),linear-gradient(to bottom,rgba(6,12,28,.34),rgba(6,12,28,0) 18%)';stage.append(vig);
  /* The stand on the camera's side begins eight metres from the touchline, which leaves no room for a camera that sees that
     touchline and is far enough to see a move. So this view draws the stadium without it: everything past the near boards is cut. */
  const cut=new T.Plane(new T.Vector3(0,0,-1),36.6);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(CAM.fov,2,.5,360),target=new T.Vector3(0,0,0),world=buildWorld(scene,renderer,{open:true}),ball=makeBall(scene);
  try{world.crowd.dress(teams[0].kit,teams[1].kit)}catch(e){}
  /* this view's light is measured (a float buffer and a film curve, look.js): what was drawn bright to survive the old curve is too bright in it */
  { const cp=world.crowd.parts;if(cp){cp.bodies.material.color.setScalar(.72);cp.smoke.material.color.setScalar(.34);for(const f of cp.flares)f.material.opacity=.5} }
  /* The light: four banks of lamps, one over each corner, and nothing else that casts. (The world was lit by one high lamp
     that threw one shadow, which is an afternoon; the highlights and the penalty view still are.) */
  scene.traverse(o=>{if(o.isDirectionalLight)o.visible=false});
  for(const m of MASTS){const l=new T.PointLight(0xf3f6ff,LAMP,0,0);l.position.set(m[0],m[1],m[2]);scene.add(l)}
  const shadows=createShadows(renderer),post=opts.noFx?null:createPost(renderer),dressed=dressPitch(scene,world,cut,shadows.uniforms),stars=starShadows(scene,28),dummy=new T.Object3D();
  /* the people in the stands are this view's own (arena.js): drawn figures in place of the world's flat cut-outs */
  const stands=(()=>{try{return buildStands(scene,{cut,masts:MASTS,film:shadows.uniforms.uFilm,a:teams[0].kit,b:teams[1].kit})}catch(e){return null}})();
  const crowd=(()=>{try{const c=buildCrowd(scene,world,{cutZ:cut.constant,more:stands?stands.people:[],a:teams[0].kit,b:teams[1].kit,film:shadows.uniforms.uFilm});if(c){const cp=world.crowd.parts;cp.bodies.visible=cp.heads.visible=false}return c}catch(e){return null}})();
  const nets=(()=>{try{return buildNets(scene,world,{cut})}catch(e){return null}})();
  try{const old=ball.ball.material;ball.ball.material=ballMaterial();ball.ball.geometry.dispose();ball.ball.geometry=new T.SphereGeometry(.145,28,18);if(old.map)old.map.dispose();old.dispose()}catch(e){}
  /* what throws a shadow besides the men: the ball and the frames of the two goals */
  const ballSh=new T.Mesh(new T.SphereGeometry(BR,12,8),shadows.material);shadows.scene.add(ballSh);
  { const pg=new T.CylinderGeometry(.065,.065,2.44,6),cg=new T.CylinderGeometry(.065,.065,7.32,6);for(const e of [-1,1]){for(const z of [-3.66,3.66]){const m=new T.Mesh(pg,shadows.material);m.position.set(e*52.5,1.22,z);shadows.scene.add(m)}const c=new T.Mesh(cg,shadows.material);c.rotation.x=Math.PI/2;c.position.set(e*52.5,2.44,0);shadows.scene.add(c)} }
  const caster=body=>{const px=new T.SkinnedMesh(body.shadowGeometry||body.mesh.geometry,shadows.material);px.bind(body.mesh.skeleton,body.mesh.bindMatrix);px.frustumCulled=false;px.matrixAutoUpdate=false;px.matrixWorldAutoUpdate=false;shadows.scene.add(px);return px};
  ball.ball.scale.setScalar(BR/.145);ball.shadow.scale.setScalar(BR/.145);ball.shadow.material.opacity=.3;
  const glowTex=canvasTex(64,64,(c,w,h)=>{const q=c.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);q.addColorStop(0,'rgba(255,255,255,.9)');q.addColorStop(.3,'rgba(255,255,255,.28)');q.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=q;c.fillRect(0,0,w,h)});
  const glow=new T.Sprite(new T.SpriteMaterial({map:glowTex,blending:T.AdditiveBlending,depthWrite:false,transparent:true,opacity:.3,fog:false}));glow.scale.set(.95,.95,1);glow.renderOrder=5;scene.add(glow);
  /* a hard ball leaves a streak, which is how the eye follows a shot at this distance */
  const TRAIL=7,trail=[],hist=[];for(let i=0;i<TRAIL;i++){const s=new T.Sprite(new T.SpriteMaterial({map:glowTex,blending:T.AdditiveBlending,depthWrite:false,transparent:true,opacity:0,fog:false}));s.scale.set(.5,.5,1);s.renderOrder=5;scene.add(s);trail.push(s)}
  /* the man the coach has: a ring on the grass under him, the one thing on the pitch in the game's own green */
  const ring=new T.Mesh(new T.RingGeometry(.66,.9,32),new T.MeshBasicMaterial({color:0x00ff9d,transparent:true,opacity:.95,depthWrite:false}));ring.rotation.x=-Math.PI/2;ring.position.y=.045;ring.renderOrder=3;ring.visible=false;scene.add(ring);
  /* and where his pass would go: a fainter ring under the team-mate the stick points at */
  const hint=new T.Mesh(new T.RingGeometry(.54,.68,24),new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.55,depthWrite:false}));hint.rotation.x=-Math.PI/2;hint.position.y=.045;hint.renderOrder=3;hint.visible=false;scene.add(hint);
  const actors=new Map(),drawn=new T.Vector3(0,BR,0),boff=new T.Vector3(),rollAxis=new T.Vector3(1,0,0),rollQ=new T.Quaternion(),a0={from:null};let ballSrc=null,simT=null,ballSpeed=0,ballOwned=false,W=0,H=0,disposed=false,first=true,lastS=null,time=0,last=0,frames=0,winMs=0,slow=0,warm=0,fast=0,triedUp=false,noUp=false,level=clamp(opts.level!=null&&opts.fixed?opts.level|0:stored(),0,3),netT=-1,netI=0,netZ=0,spin=0,lead=0,goalT=0,back=0,penOn=false;const camP=new T.Vector3(0,-1,0),camL=new T.Vector3(),bufSize=new T.Vector2();let fx=false;
  /* how sharp the picture is. It begins at twice the screen's own points with shadows, which is what makes it look drawn and not
     enlarged, and steps down by itself within a couple of seconds when the phone cannot keep twenty-six frames a second (it
     used to begin at 1.15 without shadows on every phone, whatever the phone could do). */
  const LEVELS=[[2,true,true],[1.5,true,true],[1.15,false,true],[.85,false,false]],v=new T.Vector3();   /* how many points to a screen point, whether the light is the full one (four real shadows, bloom, the film curve), and whether the men are the human surface or the lofted one */
  let plain=!LEVELS[level][2];
  function present(){if(fx){scene.updateMatrixWorld();for(const a of actors.values())if(a.px)a.px.matrixWorld.copy(a.body.mesh.matrixWorld);ballSh.position.copy(drawn);shadows.render(camera);post.render(scene,camera,time)}else renderer.render(scene,camera)}
  /* parked: another picture covers this one for a while (a penalty taken in the penalty game). The drawing buffer and
     everything sized by it (the float buffer with its four samples, the bloom chain, the shadows) shrink to almost nothing,
     and come back at the size they had. Nothing is drawn meanwhile. */
  let parked=false;
  function quality(){renderer.setPixelRatio(parked?.2:Math.min(window.devicePixelRatio||1,LEVELS[level][0]));fx=!!post&&LEVELS[level][1];resize();
    if(fx){renderer.getDrawingBufferSize(bufSize);post.setSize(bufSize.x,bufSize.y);shadows.setSize(bufSize.x,bufSize.y)}
    shadows.uniforms.uShadowOn.value=fx?1:0;shadows.uniforms.uFilm.value=fx?0:1;stars.material.map=fx?stars.userData.under:stars.userData.tex;stars.material.opacity=fx?.6:.78;glow.visible=!fx;ball.shadow.material.opacity=fx?.2:.3;vig.style.display=fx?'none':'';if(lastS&&W){try{present()}catch(e){}}}
  function resize(){if(disposed)return;W=stage.clientWidth||800;H=stage.clientHeight||400;renderer.setSize(W,H,false);cv.style.width=W+'px';cv.style.height=H+'px';camera.aspect=W/H;camera.updateProjectionMatrix()}
  /* a man: his body (body.js) and the motion that moves it (motion.js). What he looks like is dealt from his id, so he is the
     same man in every match; his skin is the tone measured from his photograph where the game has one (teams[..].looks) */
  function actorOf(p){const key=p.team+':'+p.pid;let a=actors.get(key);if(a&&a.gk!==!!p.gk){scene.remove(a.group);shadows.scene.remove(a.px);try{a.body.dispose()}catch(e){}actors.delete(key);a=null}   /* (a man who has taken the gloves of a keeper who was sent off is dressed as one) */
    if(!a){const t=teams[p.team],look=(t.looks&&t.looks[p.pid])||{};
      /* no two men are one height, and a keeper is a tall one */
      const h=((Math.imul((p.pid|0)+17,2654435761)>>>0)%1000)/1000,size=PS*(.962+h*.085)*(p.gk?1.03:1);
      const body=makeBody({plain,id:p.pid,keeper:p.gk,kit:p.gk?(t.gkKit||'#f2c230'):t.kit,trim:p.gk?'#1b2430':(t.trim||'#ffffff'),shorts:p.gk?'#1b2430':t.shorts,socks:p.gk?(t.gkKit||'#f2c230'):t.socks,number:p.number,skin:look.skin,hair:look.hair,cut:look.cut});
      body.group.scale.setScalar(size);if(!body.hi){body.mesh.material.onBeforeCompile=RIM;body.mesh.material.customProgramCacheKey=()=>'play-rim-2'}scene.add(body.group);
      a={body,group:body.group,px:caster(body),size,gk:!!p.gk,m:createMotion(body,{scale:size,ballR:BR}),st:{look:{x:0,y:0,z:0}},kick:null,ks:{},had:false,from:null};actors.set(key,a)}return a}
  /* the referee and his assistants: bodies like the players', in a kit neither side wears, with a card and two flags */
  const rgb=h=>{const c=new T.Color(h);return [c.r,c.g,c.b]},REFKIT=(()=>{const used=[];for(const t of teams)for(const k of [t.kit,t.gkKit||'#f2c230'])if(k)used.push(rgb(k));let best=null,bd=-1;   /* black, as referees wear, unless somebody on the pitch is in something near it */
    for(const k of ['#17181c','#f2d22e','#35b6e8','#e0392f']){const c=rgb(k),d=Math.min(...used.map(u=>Math.hypot(u[0]-c[0],u[1]-c[1],u[2]-c[2])));if(d>.3)return k;if(d>bd){bd=d;best=k}}return best})();
  function official(key,kind){let a=actors.get(key);if(!a){const dark=REFKIT==='#17181c',body=makeBody({plain,id:kind==='ref'?9001:key==='ar0'?9017:9033,kit:REFKIT,trim:dark?'#f2d22e':'#17181c',shorts:'#17181c',socks:'#17181c'});
      body.group.scale.setScalar(PS);if(!body.hi){body.mesh.material.onBeforeCompile=RIM;body.mesh.material.customProgramCacheKey=()=>'play-rim-2'}scene.add(body.group);
      a={body,group:body.group,px:caster(body),size:PS,m:createMotion(body,{scale:PS,ballR:BR}),st:{},official:true};if(kind==='ref'){a.cardM=makeCard();body.bones[BONE.handR].add(a.cardM)}else{a.flagM=makeFlag();body.bones[BONE.handR].add(a.flagM)}actors.set(key,a)}return a}
  /* the men and the ball, moved by the match's own clock (so a held match holds them and a slowed one slows them) */
  function pose(S){const b=S.ball,keep=new Set(),dt=simT==null||S.t<simT?0:Math.min(.1,S.t-simT);let n=0;if(simT!=null&&dt<=0&&S===lastS)return;simT=S.t;
    lastS=S;const own=b.owner,live=S.phase==='play',scorer=S.phase==='goal'?S.players.find(p=>p.celeb>0):null;
    ctx.ball=b;ctx.own=own;ctx.live=live;ctx.scorer=scorer;ctx.goalT=scorer?Math.max(1e-3,S.goalT||0):0;   /* (the match's own clock: a held match holds the celebration too) */
    ctx.drawn=drawn;ctx.cam=camP;ctx.free=!ballOwned;ctx.S=S;ctx.fkT=S.fkAt!=null&&S.t-S.fkAt<1?S.t-S.fkAt:-1;
    for(const p of S.players){const a=actorOf(p),st=drive(p,a,ctx);keep.add(p.team+':'+p.pid);
      a.m.update(st,dt);
      if(n<24){dummy.position.set(st.x,.03,st.z);dummy.updateMatrix();stars.setMatrixAt(n++,dummy.matrix)}}
    if(S.ref){const a=official('ref','ref');a.m.update(driveRef(S.ref,a,ctx,'ref'),dt);a.cardM.userData.show(a.card);keep.add('ref');if(n<28){dummy.position.set(S.ref.x,.03,S.ref.y);dummy.updateMatrix();stars.setMatrixAt(n++,dummy.matrix)}
      for(let k=0;k<2;k++){const r=S.ar[k],q=official('ar'+k,'ar');q.m.update(driveRef(r,q,ctx,'ar'),dt);keep.add('ar'+k);if(n<28){dummy.position.set(r.x,.03,r.y);dummy.updateMatrix();stars.setMatrixAt(n++,dummy.matrix)}}}
    /* a man who was sent off walks to the touchline before he is gone from the picture */
    if(S.gone)for(const g of S.gone){const key=g.team+':'+g.pid,a=actors.get(key);if(!a||a.goneDone||S.t-g.t>26)continue;a.m.update(driveGone(g,a,S.t),dt);if(!a.goneDone)keep.add(key)}
    stars.count=n;stars.instanceMatrix.needsUpdate=true;
    for(const [key,a] of actors)if(!keep.has(key)){scene.remove(a.group);shadows.scene.remove(a.px);try{a.body.dispose()}catch(e){}actors.delete(key)}
    /* The ball. While a man has it the picture's ball is his (the motion keeps it in step with his feet: touched ahead and caught
       up, drawn to the foot that strikes it, held in a keeper's hands); free, it is the simulation's. Where the two differ at the
       moment it changes hands, the difference is let go over a few hundredths of a second instead of jumping. */
    const bs=Math.hypot(b.vx,b.vy,b.vz||0),oa=own?actors.get(own.team+':'+own.pid):null,mine=oa&&oa.m.ballOn,src=mine?own.team+':'+own.pid:'free';
    let bx=b.x,by=b.z+BR,bz=b.y;if(mine){bx=oa.m.ball.x;by=oa.m.ball.y;bz=oa.m.ball.z}
    if(src!==ballSrc){if(ballSrc&&!(ballSrc==='free'&&mine)&&S.phase!=='dead')boff.set(drawn.x-bx,drawn.y-by,drawn.z-bz);else boff.set(0,0,0);if(boff.lengthSq()>2.25)boff.set(0,0,0);ballSrc=src}
    boff.multiplyScalar(Math.exp(-dt*(mine?14:26)));bx+=boff.x;by=Math.max(BR*.98,by+boff.y);bz+=boff.z;
    if(!own){const f=a0.from||(a0.from={x:0,y:0,z:0});f.x=bx;f.y=by;f.z=bz;for(const a of actors.values())a.from=f}
    { const mvx=bx-drawn.x,mvz=bz-drawn.z,mv=Math.hypot(mvx,mvz);if(mv>1e-5&&mv<2&&by<BR*1.6){rollAxis.set(mvz/mv,0,-mvx/mv);rollQ.setFromAxisAngle(rollAxis,mv/BR);ball.ball.quaternion.premultiply(rollQ)}else if(mv>1e-5&&mv<2){rollQ.setFromAxisAngle(rollAxis,mv/BR*.35);ball.ball.quaternion.premultiply(rollQ)} }
    drawn.set(bx,by,bz);ball.ball.position.copy(drawn);ball.shadow.position.set(bx,.028,bz);ball.shadow.material.opacity=(fx?.3:.42)/(1+(by-BR)*(fx?3:1));ball.shadow.scale.setScalar((1.15+(by-BR)*.12)*BR/.145);
    ballSpeed=bs;ballOwned=!!own}
  /* the ground from high over the near touchline, drifting from one end toward the other and back (the stand on the camera's own side is not drawn, so it never turns round) */
  let cutT=0,fadeNow=1;
  const wide=t=>{const a=Math.sin(t*.07)*24;return [a,15.5,34.5,a*.35,7.5,-34]};let wideOn=false;
  function idle(now){if(disposed)return;if(!W)quality();const dt=last?Math.max(0,Math.min(.1,(now-last)/1000)):0;last=now;time+=dt;if(world.crowd){world.crowd.time=time;world.crowd.decay(dt)}if(world.adtex)world.adtex.offset.x=(time*.011)%1;
    const w=wide(time);camP.set(w[0],w[1],w[2]);camL.set(w[3],w[4],w[5]);camera.position.copy(camP);camera.lookAt(camL);ball.ball.visible=ball.shadow.visible=false;ballSh.visible=false;stars.count=0;try{present()}catch(e){}}
  function draw(S,now){if(disposed)return;if(!W)quality();ball.ball.visible=ball.shadow.visible=true;ballSh.visible=true;const dt=last?Math.max(0,Math.min(.1,(now-last)/1000)):0;last=now;time+=dt;const b=S.ball;pose(S);const bs=ballSpeed,bx=drawn.x,by=drawn.y,bz=drawn.z;
    glow.position.copy(drawn);hist.unshift([bx,by,bz]);if(hist.length>TRAIL*2)hist.length=TRAIL*2;const hot=b.owner?0:clamp((bs-11)/13,0,1);
    for(let i=0;i<TRAIL;i++){const h=hist[(i+1)*2-1],s=trail[i];if(!h||hot<=0){s.material.opacity=0;continue}s.position.set(h[0],h[1],h[2]);s.material.opacity=hot*.34*(1-i/TRAIL);const k=.5*(1-i/TRAIL*.5);s.scale.set(k,k,1)}
    const c=S.ctrl>=0&&!(S.pen&&!S.pen.taken)?S.players[S.ctrl]:null;ring.visible=!!c;if(c){ring.position.x=c.x;ring.position.z=c.y;const k=1+Math.sin(time*6)*.06;ring.scale.set(k,k,1)}
    const h=opts.hint&&opts.hint();hint.visible=!!h;if(h){hint.position.x=h.x;hint.position.z=h.y}
    if(nets)nets.update(dt);else{if(netT>=0){netT+=dt;if(netT>3)netT=-1}for(let i=0;i<2;i++)animateNet(world.goals[i],i===netI?netT:-1,netZ)}
    if(world.crowd){world.crowd.time=time;world.crowd.decay(dt)}
    if(world.adtex)world.adtex.offset.x=(time*.011)%1;
    if(stands&&S.score)stands.score(S.score[0],S.score[1],teams[0].kit,teams[1].kit,Math.min(90,Math.floor((S.clock||0)/60))+"'");
    /* The camera: low over the near touchline. It looks a little ahead of the ball, toward the goal the side that has it is
       attacking, and it turns a few degrees as the ball goes toward either end, as a camera on a gantry would. */
    const own=b.owner?b.owner.team:b.lastTeam,wantLead=(own===0?1:own===1?-1:0)*CAM.lead;lead+=(wantLead-lead)*Math.min(1,dt*.9);
    const tx=clamp(b.x+(opts.lead||0)+lead,-47,47),tz=clamp(b.y,-34,34)*.9-1.2,k=first?1:Math.min(1,dt*3.4);first=false;target.x+=(tx-target.x)*k;target.z+=(tz-target.z)*k;target.y+=((Math.min(6,b.z)*.3)-target.y)*Math.min(1,dt*4);
    let px=target.x*(1-CAM.pan),py=CAM.h,pz=target.z+CAM.d,lx=target.x,ly=.9+target.y,lz=target.z,ck=1;
    /* A goal is the one moment nobody has to steer, so the camera leaves the gantry: it comes down to the scorer's height on
       the pitch side of him and looks past him at the end he scored at, with that stand going up behind him. Turned a little
       toward the far side, because the stand on the camera's own side is not drawn. */
    const sc=S.phase==='goal'?S.players.find(p=>p.celeb>0):null,D=S.dead,pn=S.pen&&(!S.pen.taken||S.t-S.pen.kt<1.4)?S.pen:null,pd=!pn&&D&&D.type==='pen'&&D.done&&D.t>1?D:null;
    /* (where he is drawn, which is not where the match has him: he runs toward this camera and it goes back before him) */
    if(sc){goalT=Math.max(1e-3,S.goalT||0);const A=actors.get(sc.team+':'+sc.pid),ok=A&&A.cel,sx=ok?A.cel.x:sc.x,sy=ok?A.cel.y:sc.y,e=sc.x>=0?1:-1,sw=Math.sin(goalT*.7)*1.2;px=sx-e*(6.2-goalT*.35);py=1.7;pz=Math.min(32,sy+3.6+sw);lx=sx+e*2.2;ly=1.45;lz=sy-1.9;ck=Math.min(1,dt*4.5)}
    /* A penalty is seen from behind the ball: the goal is what has to be seen, and it is what the stick points at. The camera
       stands a little to the side the taker does not, so that he is beside the picture and not in front of it. */
    else if(pn||pd){const team=pn?pn.team:pd.team,e=team===0?1:-1,tk=pn?pn.taker:pd.taker,sd=tk&&tk.y>0?-1:1;px=e*41.5-e*8.4;py=2.45;pz=sd*1.7;lx=e*52.5;ly=1.2;lz=sd*.2;ck=Math.min(1,dt*3);penOn=true}
    /* at the break and at the end the camera goes up and back: the ground, the people and the lights are the picture behind the panel */
    else if(S.phase==='half'||S.phase==='full'){const w=wide(time);px=w[0];py=w[1];pz=w[2];lx=w[3];ly=w[4];lz=w[5];ck=Math.min(1,dt*.9);wideOn=true}
    else{if(goalT>0){goalT=0;back=0;cutT=.3}else if(penOn||wideOn){penOn=false;wideOn=false;back=.9}ck=back>0?Math.min(1,dt*5):1;back=Math.max(0,back-dt)}
    /* The way back from a goal is a cut, as a broadcast makes it: the kick-off puts twenty-two men on their marks in one frame
       and the camera is forty metres from where it has to be, and both used to be watched. The picture dips to nothing over
       the last fifth of a second of the celebration and comes back on the gantry's view of the centre circle. */
    { const f=sc?1-clamp(((S.goalT||0)-2.4)/.18,0,1):cutT>0?1-cutT/.3:1;cutT=Math.max(0,cutT-dt);if(f!==fadeNow){fadeNow=f;renderer.domElement.style.opacity=f<1?f.toFixed(3):''} }
    api.pen=penOn&&!sc;
    if(camP.y<0){camP.set(px,py,pz);camL.set(lx,ly,lz)}else{camP.x+=(px-camP.x)*ck;camP.y+=(py-camP.y)*ck;camP.z+=(pz-camP.z)*ck;camL.x+=(lx-camL.x)*ck;camL.y+=(ly-camL.y)*ck;camL.z+=(lz-camL.z)*ck}
    camera.position.copy(camP);camera.lookAt(camL);
    present();
    /* the first seconds compile shaders and say nothing about the phone */
    warm+=dt;if(warm<3||opts.fixed)return;   /* opts.fixed: the lab page holds one level, to look at it in a browser that draws slowly */
    frames++;winMs+=dt*1000;if(winMs>=1000){const fps=frames*1000/winMs;frames=0;winMs=0;api.fps=Math.round(fps);
      if(fps<26){fast=0;if(fps<12||++slow>=2){const by=fps<12?2:1;slow=0;if(level<LEVELS.length-1){if(triedUp)noUp=true;setLevel(Math.min(LEVELS.length-1,level+by))}else if(fps<15&&opts.onSlow)opts.onSlow()}}
      else{slow=0;if(fps>=55&&level>0&&!noUp){if(++fast>=12){fast=0;triedUp=true;setLevel(level-1)}}else fast=0}}}
  /* the level a phone settled on is where its next match begins; twelve seconds with frames to spare and it tries the one above, once */
  function setLevel(l){level=l;api.level=l;if(plain!==!LEVELS[l][2]){plain=!LEVELS[l][2];for(const [key,a] of actors){scene.remove(a.group);shadows.scene.remove(a.px);try{a.body.dispose()}catch(e){}actors.delete(key)}simT=null}   /* (the men are made again, as the other kind) */
    try{localStorage.setItem(QKEY,String(l))}catch(e){}warm=1.5;quality()}
  const api={kind:'3d',fps:null,level,pen:false,draw,idle,pose,actors,resize:()=>{quality()},park(v){v=!!v;if(parked===v||disposed)return;parked=v;if(!v)api.calm(1.5);quality()},get parked(){return parked},
    /* for the next s seconds the frame rate says nothing about the phone (another picture is being built beside this one) */
    calm(s){warm=Math.min(warm,3-(s||3));frames=0;winMs=0;slow=0},look:{renderer,scene,camera,shadows,post,world},
    /* where a point of the pitch (x along, y across, z up) is on the screen */
    point(x,y,z){v.set(x,z||0,y).project(camera);return v.z>1?null:[(v.x*.5+.5)*W,(-v.y*.5+.5)*H]},
    goal(team,y){netI=team===0?1:0;netT=0;netZ=y||0;if(nets)nets.hit(netI,y||0,lastS&&lastS.ball?Math.min(2.2,Math.max(.2,lastS.ball.z||.6)):1);if(world.crowd)world.crowd.cheer=1;if(crowd)crowd.cheer(team===0?-1:1)},   /* (the half of the ground that scored is the one that leaps: a side's people stand behind its own goal) */
    /* where a label for him goes on the screen: over his head, or (low) on the grass just under his feet */
    screen(p,low){v.set(p.x,low?0:2.15*PS,p.y).project(camera);return v.z>1?null:[(v.x*.5+.5)*W,(-v.y*.5+.5)*H+(low?11:0)]},
    dispose(){if(disposed)return;disposed=true;const gs=new Set(),ms=new Set(),ts=new Set();scene.traverse(o=>{if(o.geometry)gs.add(o.geometry);if(o.skeleton)o.skeleton.dispose();for(const m of (Array.isArray(o.material)?o.material:o.material?[o.material]:[])){ms.add(m);for(const x of Object.values(m))if(x&&x.isTexture)ts.add(x)}});
      ts.add(dressed.noise);ts.forEach(t=>t.dispose());gs.forEach(g=>g.dispose());ms.forEach(m=>m.dispose());shadows.dispose();if(post)post.dispose();renderer.dispose();cv.remove();vig.remove();actors.clear()}};
  cv.addEventListener('webglcontextlost',e=>{e.preventDefault();if(!disposed&&opts.onSlow)opts.onSlow()});
  return api}
