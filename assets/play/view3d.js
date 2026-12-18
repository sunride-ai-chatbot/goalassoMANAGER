// The match you play, in the stadium the highlights already use: the same world, the same players, a camera on the
// touchline that follows the ball. It only draws what the simulation says — nothing here decides anything.
import * as T from '../demo3d/vendor/three.js';
import {buildWorld,animateNet} from '../demo3d/world.js';
import {makeRosterPlayer,posePlayer,makeBall} from '../demo3d/actors.js';

export function createView3D(stage,teams,opts={}){
  const renderer=new T.WebGLRenderer({antialias:false,powerPreference:'high-performance',failIfMajorPerformanceCaveat:!!opts.strict});
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.95;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const cv=renderer.domElement;cv.className='pl-canvas';stage.append(cv);
  /* The stand on the camera's side begins eight metres from the touchline, which leaves no room for a camera that sees that
     touchline and is far enough to see a move. So this view draws the ground without it: everything past the near boards is cut. */
  renderer.clippingPlanes=[new T.Plane(new T.Vector3(0,0,-1),36.6)];
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(26,2,.5,360),target=new T.Vector3(0,0,0),world=buildWorld(scene,renderer),ball=makeBall(scene);
  try{world.crowd.dress(teams[0].kit,teams[1].kit)}catch(e){}
  /* the man the coach has: a ring on the grass under him, the one thing on the pitch in the game's own green */
  const ring=new T.Mesh(new T.RingGeometry(.62,.84,28),new T.MeshBasicMaterial({color:0x00ff9d,transparent:true,opacity:.95,depthWrite:false}));ring.rotation.x=-Math.PI/2;ring.position.y=.04;ring.visible=false;scene.add(ring);
  /* and where his pass would go: a fainter ring under the team-mate the stick points at */
  const hint=new T.Mesh(new T.RingGeometry(.5,.62,24),new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.55,depthWrite:false}));hint.rotation.x=-Math.PI/2;hint.position.y=.04;hint.visible=false;scene.add(hint);
  const actors=new Map();let W=0,H=0,disposed=false,first=true,lastS=null,time=0,last=0,frames=0,winMs=0,slow=0,level=opts.low?1:0,netT=-1,netI=0,netZ=0,spin=0;
  const RATIOS=[1.5,1.15,.85],v=new T.Vector3();
  function quality(){renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,RATIOS[level]));renderer.shadowMap.enabled=level===0;resize();if(lastS&&W){try{renderer.render(scene,camera)}catch(e){}}}
  function resize(){if(disposed)return;W=stage.clientWidth||800;H=stage.clientHeight||400;renderer.setSize(W,H,false);cv.style.width=W+'px';cv.style.height=H+'px';camera.aspect=W/H;camera.updateProjectionMatrix()}
  function actorOf(p){const key=p.team+':'+p.pid;let a=actors.get(key);if(!a){const t=teams[p.team];a=makeRosterPlayer(scene,{pid:p.pid,team:p.team,side:p.team,slot:p.gk?'GK':p.slot,name:p.name,short:p.short,number:p.number,kit:p.gk?(t.gkKit||'#f2c230'):t.kit,trim:p.gk?'#1b2430':(t.trim||'#ffffff')},p.i+p.team*3);actors.set(key,a)}return a}
  function draw(S,now){if(disposed)return;if(!W)quality();const dt=last?Math.min(.1,(now-last)/1000):0;last=now;time+=dt;const b=S.ball,keep=new Set();
    lastS=S;for(const p of S.players){const a=actorOf(p);keep.add(p.team+':'+p.pid);
      const st={x:p.x,z:p.y,angle:Math.atan2(Math.cos(p.face),Math.sin(p.face)),speed:p.spd,kick:p.kickT>0?Math.sin((1-p.kickT/.34)*Math.PI):p.lunge>0?.6:0,keeper:p.gk&&(p.spd<2.2||!!p.dive),dive:Math.abs(p.dive)||0,celebrate:p.celeb||0};
      posePlayer(a,st,time);if(p.gk&&p.dive){const s=Math.sign(p.dive)*(Math.cos(p.face)>=0?-1:1);if(s<0){const bn=a.bones,n=a.names;bn[n.hips].rotation.z*=-1;const l=bn[n.Larm].rotation.z;bn[n.Larm].rotation.z=-bn[n.Rarm].rotation.z;bn[n.Rarm].rotation.z=-l}}}
    for(const [key,a] of actors)if(!keep.has(key)){scene.remove(a.group,a.shadow);actors.delete(key)}
    spin+=Math.hypot(b.vx,b.vy)*dt*4;ball.ball.position.set(b.x,b.z+.145,b.y);ball.ball.rotation.set(spin,0,-spin*.7);ball.shadow.position.set(b.x,.028,b.y);ball.shadow.material.opacity=.38/(1+b.z);
    const c=S.ctrl>=0?S.players[S.ctrl]:null;ring.visible=!!c;if(c){ring.position.x=c.x;ring.position.z=c.y;const k=1+Math.sin(time*6)*.06;ring.scale.set(k,k,1)}
    const h=opts.hint&&opts.hint();hint.visible=!!h;if(h){hint.position.x=h.x;hint.position.z=h.y}
    if(netT>=0){netT+=dt;if(netT>3)netT=-1}for(let i=0;i<2;i++)animateNet(world.goals[i],i===netI?netT:-1,netZ);
    if(world.crowd){world.crowd.time=time;world.crowd.decay(dt)}
    /* the camera: high over the near touchline, a little behind the play so the goal the coach attacks stays in the picture */
    const tx=T.MathUtils.clamp(b.x+(opts.lead||0),-46,46),tz=b.y*.85+2.5,k=first?1:Math.min(1,dt*3.2);first=false;target.x+=(tx-target.x)*k;target.z+=(tz-target.z)*k;
    camera.position.set(target.x,17,target.z+31);camera.lookAt(target.x,0,target.z);
    renderer.render(scene,camera);
    frames++;winMs+=dt*1000;if(winMs>=2000){const fps=frames*1000/winMs;frames=0;winMs=0;api.fps=Math.round(fps);if(fps<24){if(++slow>=2){slow=0;if(level<RATIOS.length-1){level++;quality()}else if(fps<15&&opts.onSlow)opts.onSlow()}}else slow=0}}
  const api={kind:'3d',fps:null,draw,resize:()=>{quality()},
    goal(team,y){netI=team===0?1:0;netT=0;netZ=y||0;if(world.crowd)world.crowd.cheer=1},
    /* where a label for him goes on the screen: over his head, or (low) on the grass just under his feet */
    screen(p,low){v.set(p.x,low?0:2.15,p.y).project(camera);return v.z>1?null:[(v.x*.5+.5)*W,(-v.y*.5+.5)*H+(low?9:0)]},
    dispose(){if(disposed)return;disposed=true;const gs=new Set(),ms=new Set(),ts=new Set();scene.traverse(o=>{if(o.geometry)gs.add(o.geometry);if(o.skeleton)o.skeleton.dispose();for(const m of (Array.isArray(o.material)?o.material:o.material?[o.material]:[])){ms.add(m);for(const x of Object.values(m))if(x&&x.isTexture)ts.add(x)}});
      ts.forEach(t=>t.dispose());gs.forEach(g=>g.dispose());ms.forEach(m=>m.dispose());renderer.dispose();cv.remove();actors.clear()}};
  cv.addEventListener('webglcontextlost',e=>{e.preventDefault();if(!disposed&&opts.onSlow)opts.onSlow()});
  return api}
