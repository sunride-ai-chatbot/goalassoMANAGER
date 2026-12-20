// The body of the match you play and the way it moves (assets/play/body.js, motion.js), as numbers. There is no recorded
// motion to compare with: what is held here is what a picture cannot be argued out of — a foot on the ground stays where it is,
// a kicking foot is at the ball when the ball goes, a keeper's hands are on the ball he holds, and nothing ever comes apart.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
(async()=>{
  /* the modules are ES modules that import three.js by a path of the built site: stand them side by side in a folder Node reads as modules */
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goalasso-motion-'));fs.writeFileSync(path.join(dir,'package.json'),'{"type":"module"}');
  fs.copyFileSync('assets/demo3d/vendor/three.js',path.join(dir,'three.js'));
  for(const f of ['body','motion','motion-lab','sim'])fs.writeFileSync(path.join(dir,f+'.js'),fs.readFileSync('assets/play/'+f+'.js','utf8').replace("'../demo3d/vendor/three.js'","'./three.js'"));
  const load=f=>import(pathToFileURL(path.join(dir,f)).href);
  try{
  const T=await load('three.js'),{makeBody,BONE:B,DIM,ZONE,makeFlag,makeCard}=await load('body.js'),{createMotion,GAIT,drive,driveRef,driveGone}=await load('motion.js'),{createSim}=await load('sim.js'),{setup,SCRIPTS}=await load('motion-lab.js');
  let MATCH='';const PI=Math.PI,wrap=a=>{a=(a+PI)%(2*PI);if(a<0)a+=2*PI;return a-PI},V=()=>new T.Vector3();
  const finite=b=>b.bones.every(n=>Number.isFinite(n.quaternion.x+n.quaternion.y+n.quaternion.z+n.quaternion.w+n.position.x+n.position.y+n.position.z))&&Number.isFinite(b.group.position.x+b.group.position.z+b.group.rotation.y);

  // ---- the body: one skinned surface, every vertex held by bones that add up to one, the same man every time
  { const a=makeBody({id:41,kit:'#c8102e',trim:'#ffffff'}),b=makeBody({id:41,kit:'#c8102e',trim:'#ffffff'}),k=makeBody({id:7,keeper:true}),g=a.mesh.geometry,n=g.attributes.position.count;
    assert.ok(n>1200&&n<2600,'a body is a couple of thousand vertices, not a statue: '+n);assert.equal(a.bones.length,21);assert.equal(g.attributes.skinIndex.count,n);
    const sw=g.attributes.skinWeight.array,si=g.attributes.skinIndex.array;for(let i=0;i<n;i++){const s=sw[i*4]+sw[i*4+1]+sw[i*4+2]+sw[i*4+3];assert.ok(Math.abs(s-1)<1e-5,'weights add up to one');for(let j=0;j<4;j++)assert.ok(si[i*4+j]>=0&&si[i*4+j]<21)}
    const pos=g.attributes.position;let lo=9,hi=-9,left=0,right=0;for(let i=0;i<n;i++){lo=Math.min(lo,pos.getY(i));hi=Math.max(hi,pos.getY(i));if(pos.getX(i)>.02)left++;else if(pos.getX(i)<-.02)right++}
    assert.ok(lo>-.01&&lo<.03,'he stands on the ground: '+lo);assert.ok(hi>1.70&&hi<1.80,'and is a man\'s height: '+hi);   /* (1.72 m and his hair: the legs the motion stands on are those of a man that tall) */assert.equal(left,right,'left and right are one shape');
    assert.deepEqual(Array.from(a.col),Array.from(b.col),'the same id is the same man');assert.equal(a.cut,b.cut);
    assert.ok(Array.from(k.zone).includes(ZONE.glove)&&!Array.from(a.zone).includes(ZONE.glove),'a keeper has gloves');
    const looks=new Set();for(let id=1;id<=60;id++){const m=makeBody({id});looks.add(m.cut+':'+m.skin.getHexString())}assert.ok(looks.size>=12,'sixty men are not one man: '+looks.size+' looks');
    const sk=makeBody({id:9,skin:'#e6bfa8'});assert.equal(sk.skin.getHexString(),'e6bfa8','a tone measured from his photograph is used as it is'); }

  // ---- the gait. A man is walked, run and turned by a script; his feet are watched
  const stride=(name,speed,secs,scale)=>{const body=makeBody({id:3}),m=createMotion(body,{scale:scale||1}),k=scale||1,p={x:0,z:0,vx:0,vz:0,face:0},dt=1/60,w=V(),q=new T.Quaternion(),toe=V(),heel=V(),hipW=V(),kneeW=V();
    const r={slide:0,cut:0,down:0,under:0,kneeMax:0,hipMin:9,hipMax:0,flight:0,frames:0,steps:0,prints:[]},prev=[null,null],was=[true,true];
    for(let t=0;t<secs;t+=dt){const c=SCRIPTS[name](t,{speed:speed==null?null:speed},0),dvx=Math.cos(c.dir)*c.v,dvz=Math.sin(c.dir)*c.v,ax=dvx-p.vx,az=dvz-p.vz,a=Math.hypot(ax,az),mx=11*dt;
      if(a>mx){p.vx+=ax/a*mx;p.vz+=az/a*mx}else{p.vx=dvx;p.vz=dvz}p.x+=p.vx*dt;p.z+=p.vz*dt;const sp=Math.hypot(p.vx,p.vz),want=c.face!=null?c.face:sp>.7?Math.atan2(p.vz,p.vx):p.face;p.face+=Math.max(-10*dt,Math.min(10*dt,wrap(want-p.face)));
      m.update(Object.assign({},c,{x:p.x,z:p.z,vx:p.vx,vz:p.vz,yaw:PI/2-p.face}),dt);body.group.scale.setScalar(k);body.group.updateMatrixWorld(true);assert.ok(finite(body),name+': every bone is somewhere');
      if(t<1)continue;r.frames++;if(!m.feet[0].down&&!m.feet[1].down)r.flight++;r.hipMin=Math.min(r.hipMin,m.hipY);r.hipMax=Math.max(r.hipMax,m.hipY);
      for(let i=0;i<2;i++){const f=m.feet[i],fb=body.bones[i?B.footR:B.footL];fb.getWorldPosition(w);fb.getWorldQuaternion(q);toe.set(0,-DIM.ankle,DIM.ballOfFoot).applyQuaternion(q).multiplyScalar(k).add(w);heel.set(0,-DIM.ankle,-DIM.heel).applyQuaternion(q).multiplyScalar(k).add(w);
        if(Math.min(toe.y,heel.y)<-.004*k)r.under++;
        if(f.down&&was[i]&&prev[i]){r.down++;if(f.cut)r.cut++;else r.slide=Math.max(r.slide,Math.min(Math.hypot(toe.x-prev[i][0],toe.z-prev[i][1]),Math.hypot(heel.x-prev[i][2],heel.z-prev[i][3])))}
        if(f.down&&!was[i]){r.steps++;r.prints.push([w.x,w.z])}prev[i]=[toe.x,toe.z,heel.x,heel.z];was[i]=f.down;
        body.bones[i?B.thighR:B.thighL].getWorldPosition(hipW);body.bones[i?B.shinR:B.shinL].getWorldPosition(kneeW);const u=kneeW.clone().sub(hipW).normalize(),v=w.clone().sub(kneeW).normalize();r.kneeMax=Math.max(r.kneeMax,Math.acos(Math.max(-1,Math.min(1,u.dot(v)))))}}
    r.flight/=r.frames;r.cut/=Math.max(1,r.down);r.rate=r.steps/(secs-1);r.speed=Math.hypot(p.vx,p.vz);return r};
  const gaits={};for(const [name,secs] of [['stand',3],['walk',6],['jog',6],['run',6],['sprint',6],['circle',7],['zig',7],['stopgo',8],['turn',7],['dribble',6]]){const r=gaits[name]=stride(name,null,secs);
    assert.ok(r.slide<.0015,name+': a foot that is down stays where it is (the most it moved in a frame: '+(r.slide*1000).toFixed(2)+' mm)');
    assert.ok(r.cut<.09,name+': a leg reaches the foot it stands on ('+(r.cut*100).toFixed(1)+'% of frames it could not)');assert.equal(r.under,0,name+': no foot under the grass');
    assert.ok(r.kneeMax<2.75,name+': a knee bends as a knee does ('+(r.kneeMax*57.3).toFixed(0)+'°)');assert.ok(r.hipMin>.74&&r.hipMax<.96,name+': the pelvis rides at a man\'s height: '+r.hipMin.toFixed(2)+'..'+r.hipMax.toFixed(2))}
  /* sideways and backwards a leg is asked for more than it has now and then, and lets go rather than stretch */
  for(const name of ['strafe','back','shuffle']){const r=stride(name,null,6);assert.ok(r.slide<.02&&r.under===0&&r.kneeMax<2.75,name+': '+JSON.stringify([r.slide,r.under,r.kneeMax]))}
  assert.equal(gaits.stand.steps,0,'a man who stands does not march');assert.ok(gaits.stand.hipMax-gaits.stand.hipMin<.01);
  assert.ok(gaits.walk.flight<.08,'walking, a foot is always down: '+gaits.walk.flight.toFixed(2));assert.ok(gaits.jog.flight>.2&&gaits.sprint.flight>gaits.jog.flight&&gaits.sprint.flight>.4,'running, both feet leave the ground, more the faster he goes: '+gaits.jog.flight.toFixed(2)+', '+gaits.sprint.flight.toFixed(2));
  for(const n of ['walk','jog','sprint'])assert.ok(Math.abs(gaits[n].rate-GAIT.cadence(gaits[n].speed))<.25,n+': '+gaits[n].rate.toFixed(2)+' steps a second, '+GAIT.cadence(gaits[n].speed).toFixed(2)+' meant');
  assert.ok(gaits.walk.rate<2.3&&gaits.sprint.rate>3.6,'a walk is two steps a second and a sprint four');
  assert.ok(gaits.sprint.kneeMax>gaits.walk.kneeMax+.5,'a sprinter\'s heel comes up to his seat, a walker\'s does not');
  { /* the footprints of a run are a stride apart, left and right of his line, and a man drawn larger than life strides longer, not quicker */
    const a=stride('jog',3.4,6),b=stride('jog',3.4,6,1.2),gap=r=>{const P=r.prints.slice(-8);let s=0;for(let i=1;i<P.length;i++)s+=Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]);return s/(P.length-1)};
    assert.ok(Math.abs(gap(a)-3.4/GAIT.cadence(3.4))<.08,'a step is his speed over his cadence: '+gap(a).toFixed(2)+' m');assert.ok(gap(b)>gap(a)*1.05&&b.rate<a.rate*.95,'a bigger man: '+gap(b).toFixed(2)+' m a step at '+b.rate.toFixed(2)+' a second, against '+gap(a).toFixed(2)+' at '+a.rate.toFixed(2));
    const z=a.prints.slice(-6).map(p=>p[1]);assert.ok(Math.max(...z)-Math.min(...z)>.05&&Math.max(...z)-Math.min(...z)<.3,'two lines of footprints, a hand apart') }
  { /* a restart puts a man somewhere else: no stride covers thirty metres in a frame, and nothing breaks */
    const body=makeBody({id:5}),m=createMotion(body);for(let i=0;i<60;i++)m.update({x:i*.05,z:0,vx:3,vz:0,yaw:PI/2},1/60);m.update({x:30,z:-20,vx:0,vz:0,yaw:0},1/60);body.group.updateMatrixWorld(true);
    assert.ok(finite(body));assert.ok(m.feet.every(f=>f.down&&Math.hypot(f.x-30,f.z+20)<.3),'he stands where he was put');
    const before=body.bones.map(b=>b.quaternion.toArray().join());m.update({x:30,z:-20,vx:0,vz:0,yaw:0},0);assert.ok(finite(body),'a frame of no time is a frame') }

  // ---- a kick: in the frame the ball goes, the foot is where the ball was waiting for it
  const kinds=['shot','pass','lob','punt'];let worst=0;
  for(const kind of kinds)for(const speed of [0,3.4,6.5])for(const wind of [.08,.13,.2])for(const turn of [0,1.2]){
    const body=makeBody({id:3+speed}),m=createMotion(body),dt=1/60,w=V(),c=V(),bw=V();let x=0,at=null,ballAt=null;
    for(let t=0;t<3;t+=dt){const v=Math.min(speed,t*11);x+=v*dt;const tk=t-1.5,s={x,z:0,vx:v,vz:0,yaw:PI/2,has:tk<wind,hold:kind==='punt'&&tk<wind};
      if(tk>=0&&tk<wind+.5)s.kick={id:9,t:tk,dur:wind,kind,power:.8,yaw:PI/2+turn,fire:tk>=wind};
      m.update(s,dt);body.group.updateMatrixWorld(true);assert.ok(finite(body),kind+': every bone is somewhere');
      if(tk>=0&&tk<wind&&m.ballOn)ballAt=m.ball.clone();
      if(tk>=wind&&at==null){body.bones[m.K.i?B.footR:B.footL].getWorldPosition(w);m.toWorld(c,m.K.c);m.toWorld(bw,m.K.cb);at=w.distanceTo(c);assert.ok(ballAt&&ballAt.distanceTo(bw)<.03+speed/50,kind+': the ball waits where the foot is aimed, give or take the frame he has run since ('+(ballAt?ballAt.distanceTo(bw).toFixed(3):'no ball')+')');
        assert.ok(w.distanceTo(bw)<.36,kind+': and the foot is at it ('+w.distanceTo(bw).toFixed(2)+' m from ankle to the middle of the ball)')}}
    worst=Math.max(worst,at);assert.ok(at<.09,kind+' at '+speed+' m/s, wound up for '+wind+' s, '+(turn?'across him':'ahead')+': the ankle is '+(at*100).toFixed(1)+' cm from where it was meant to be when the ball goes');
    assert.equal(m.K.id,null,'the kick is over');assert.ok(m.feet.every(f=>!f.busy&&!f.hold&&!f.tgt),'and both feet are his own again')}
  { /* called off (he was robbed with his leg back): the leg comes down and nothing is left hanging */
    const body=makeBody({id:8}),m=createMotion(body),dt=1/60;for(let t=0;t<2.5;t+=dt){const tk=t-1,s={x:t*3,z:0,vx:3,vz:0,yaw:PI/2,has:tk<.08};if(tk>=0&&tk<.08)s.kick={id:4,t:tk,dur:.16,kind:'shot',power:1,yaw:PI/2};m.update(s,dt);assert.ok(finite(body))}
    assert.equal(m.K.id,null);assert.ok(m.feet.every(f=>!f.busy&&!f.hold)) }
  { /* the foot that kicks is the one he is not about to stand on: over many strides, both */
    const feet=new Set();for(let n=0;n<12;n++){const body=makeBody({id:20}),m=createMotion(body),dt=1/60;let x=0;for(let t=0;t<2.2;t+=dt){x+=4*dt;const tk=t-(1.2+n*.05),s={x,z:0,vx:4,vz:0,yaw:PI/2,has:tk<.12};if(tk>=0&&tk<.5)s.kick={id:1,t:tk,dur:.12,kind:'pass',power:.5,yaw:PI/2,fire:tk>=.12};m.update(s,dt);if(tk>=0&&tk<dt)feet.add(m.K.i)}}
    assert.equal(feet.size,2,'in stride he passes with whichever foot is free') }

  // ---- everything else a man does: acted out by the lab's scripts, and nothing ever comes apart
  const act=(move,qs,o={})=>{const q=new URLSearchParams('move='+move+'&'+qs),n=o.n||1,bodies=[];for(let i=0;i<n;i++)bodies.push(makeBody({id:i+3,keeper:move==='keeper'||/punt|throw/.test(qs)}));
    const lab={bodies,ball:{visible:false,position:V()},centre:[0,0,0]},tick=setup(lab,move,q),dt=1/60,w=V(),r={hipMin:9,hipMax:0,hand:9,held:0,low:9};
    for(let t=0;t<(o.secs||7);t+=dt){tick(dt,t);for(const b of bodies){b.group.updateMatrixWorld(true);assert.ok(finite(b),move+' '+qs+': every bone is somewhere at '+t.toFixed(2));b.bones[B.hips].getWorldPosition(w);r.hipMin=Math.min(r.hipMin,w.y);r.hipMax=Math.max(r.hipMax,w.y);
        for(const i of [B.footL,B.footR]){b.bones[i].getWorldPosition(w);r.low=Math.min(r.low,w.y)}}
      const m=lab.motions[0];if(lab.keep&&lab.keep.hold>0&&m.ballOn){r.held++;let d=0;for(const i of [B.handL,B.handR]){bodies[0].bones[i].getWorldPosition(w);d=Math.max(d,w.distanceTo(m.ball))}if(lab.keep.hold<1)r.hand=Math.min(r.hand,d),r.handMax=Math.max(r.handMax||0,d)}
      o.each&&o.each(lab,t,r)}
    assert.ok(lab.motions.every(m=>m.feet.every(f=>!f.busy&&!f.hold)),move+' '+qs+': his feet are his own again');assert.ok(r.low>.04,move+' '+qs+': no ankle in the grass ('+r.low.toFixed(3)+')');return r};
  { const poke=act('tackle',''),lunge=act('tackle','lunge&bx=1.2'),run=act('tackle','speed=3');assert.ok(poke.hipMin>.84,'a poke is made standing: '+poke.hipMin.toFixed(2));assert.ok(lunge.hipMin<.72&&lunge.hipMin>.45,'a lunge takes him down to the ball: '+lunge.hipMin.toFixed(2));assert.ok(run.hipMin>.8);
    /* the foot gets to the ball */
    let best=9;act('tackle','lunge&bx=1.2',{each:(lab,t)=>{const w=V();for(const i of [B.footL,B.footR]){lab.bodies[0].bones[i].getWorldPosition(w);best=Math.min(best,Math.hypot(w.x-lab.ball.position.x,w.z-lab.ball.position.z))}}});assert.ok(best<.3,'the foot of a lunge reaches the ball: '+best.toFixed(2)+' m short') }
  act('hit','');act('dribble','');act('glad','');act('sorry','');act('celebrate','',{n:8});
  { const still=act('keeper','y=0&h=1.0'),low=act('keeper','y=2.2&h=.5'),high=act('keeper','y=-2.6&h=1.9'),caught=act('keeper','y=1.5&h=.9');
    assert.ok(low.hipMin<.45,'a low dive ends on the ground: '+low.hipMin.toFixed(2));assert.ok(high.hipMax>1.1,'a high one leaves it: '+high.hipMax.toFixed(2));assert.ok(still.hipMin>.6,'a ball straight at him is taken standing: '+still.hipMin.toFixed(2));
    assert.ok(caught.held>30,'a ball within his reach is held');assert.ok(caught.handMax<.34,'and while it is held both hands are on it (the further hand is '+caught.handMax.toFixed(2)+' m from its middle at most)');
    for(const r of [still,low,high,caught])assert.ok(r.hipMax<1.45&&r.hipMin>.2) }
  for(const k of ['punt','throw'])act('kick','kind='+k+'&speed=0&wind=.2');
  for(const a of [1.4,-1.4,2.6,-2.6])act('kick','kind=pass&speed=4&aim='+a);
  { /* ---- a whole match, with nobody watching. Every move above is acted out by a script, and a script only does what its
       writer thought of: all of them passed while a real match left a leg pointing across the pitch (a second kick struck while
       the first was still following through owned a foot that was never given back), held a foot where it stood while a man
       ran on from a tackle, went on with a first touch for ever when the ball was lost in the middle of it, reached with a first touch for a ball he had just
       taken off another man's feet toward wherever it had last been free, snapped a keeper's feet under him at the end of
       every save, and dragged one planted foot in eleven along the grass, because men in a match turn and step sideways and the gaits of the lab run
       straight. So twenty-two men are moved through real matches exactly as the view moves them (the same `drive`) — one
       between two computers, one with a hand at the controls that tackles and lunges at everything — and their feet are held
       to the same rules. */
    const SLOTS=['GK','DF','DF','DF','DF','MF','MF','MF','FW','FW','FW'],team=first=>({name:'t',players:SLOTS.map((slot,i)=>({pid:first+i,slot,name:'p'+i,number:i+1,fit:100,at:[0,1,2,3,4,5].map(k=>64+((i*7+k*5)%9)-4)}))});
    const w=V(),q=new T.Quaternion(),toe=V(),heel=V(),BR=.135;
    const match=o=>{const sim=createSim({teams:[team(100),team(200)],human:o.human==null?-1:o.human,half:o.half||75,seed:o.seed,assist:o.assist||0}),S=sim.S,dt=1/60,ctx={},drawn={x:0,y:BR,z:0},from={x:0,y:0,z:0};
      const A=S.players.map(p=>{const size=1.1*(.962+((Math.imul((p.pid|0)+17,2654435761)>>>0)%1000)/1000*.085)*(p.gk?1.03:1),body=makeBody({id:p.pid,keeper:p.gk});return {p,body,size,m:createMotion(body,{scale:size,ballR:BR}),st:{},had:false,from:null,own:[0,0],acc:[0,0],prev:[null,null],was:[false,false],rs:0}});
      const R={kicks:0,tackles:0,lunges:0,dives:0,touches:0,stances:0,slide:0,owned:0,ownedGK:0,miss:0,goals:0,falls:0,throws:0};let free=false,goalT=0,rnd=o.seed*7919+1;const rand=()=>{rnd=(rnd*1103515245+12345)&0x7fffffff;return rnd/0x7fffffff};
      for(let f=0;f<60*((o.half||75)*2+30);f++){let inp=null;
        if(o.human!=null){const c=S.players[S.ctrl]||S.players[1],b=S.ball,has=b.owner===c,ang=has?(rand()-.5)*1.2:Math.atan2(b.y-c.y,b.x-c.x)+(rand()-.5)*.6;inp={x:Math.cos(ang),y:Math.sin(ang),sprint:rand()<.5,pass:false,lob:false,sw:false,tackle:false,shoot:null};
          if(has){if(rand()<.02)inp.pass=true;else if(rand()<.008)inp.shoot=.4+rand()*.6;else if(rand()<.004)inp.lob=true}else{if(rand()<.03)inp.tackle=true;if(rand()<.01)inp.sw=true}}
        sim.step(dt,inp);if(S.phase==='half')sim.secondHalf();if(S.phase==='full')break;const b=S.ball,own=b.owner;goalT=S.phase==='goal'?goalT+dt:0;
        ctx.ball=b;ctx.own=own;ctx.live=S.phase==='play';ctx.scorer=S.phase==='goal'?S.players.find(p=>p.celeb>0):null;ctx.goalT=goalT;ctx.drawn=drawn;ctx.cam=S.phase==='goal'?{x:b.x*.8,z:b.y+9}:null;ctx.free=free;free=!own;ctx.S=S;
        for(const a of A){const p=a.p,st=drive(p,a,ctx),k=a.size;a.m.update(st,dt);a.body.group.scale.setScalar(k);a.body.group.updateMatrixWorld(true);assert.ok(finite(a.body),'a match: every bone of every man is somewhere');
          if(st.kick&&st.kick.fire&&!a.kf)R.kicks++;a.kf=!!(st.kick&&st.kick.fire);if(st.tackle&&!a.tk0){R.tackles++;if(st.tackle.lunge)R.lunges++}a.tk0=!!st.tackle;if(st.dive&&!a.dv0)R.dives++;a.dv0=!!st.dive;if(st.from)R.touches++;if(st.down&&!a.dn0)R.falls++;a.dn0=!!st.down;if(st.over&&!a.ov0)R.throws++;a.ov0=!!st.over;
          for(let i=0;i<2;i++){const ft=a.m.feet[i],fb=a.body.bones[i?B.footR:B.footL];
            /* a foot that something has taken from the stride, counted from the moment nothing asks for it any more */
            a.own[i]=(ft.busy||ft.hold)&&!st.kick&&!st.tackle&&!st.dive&&!a.m.FL.on?a.own[i]+dt:0;   // (nor while he is on the ground after a foul)
            if(p.gk)R.ownedGK=Math.max(R.ownedGK,a.own[i]);else R.owned=Math.max(R.owned,a.own[i]);R.miss=Math.max(R.miss,ft.miss);
            fb.getWorldPosition(w);fb.getWorldQuaternion(q);toe.set(0,-DIM.ankle,DIM.ballOfFoot).applyQuaternion(q).multiplyScalar(k).add(w);heel.set(0,-DIM.ankle,-DIM.heel).applyQuaternion(q).multiplyScalar(k).add(w);
            const planted=ft.down&&!ft.busy&&!st.dive&&a.rs===a.m.resets;                                  // (a restart puts a man somewhere else: that is not a slide)
            if(planted&&a.was[i]&&a.prev[i])a.acc[i]+=Math.min(Math.hypot(toe.x-a.prev[i][0],toe.z-a.prev[i][1]),Math.hypot(heel.x-a.prev[i][2],heel.z-a.prev[i][3]));
            if(!planted&&a.was[i]){R.stances++;R.slide=Math.max(R.slide,a.acc[i]);a.acc[i]=0}a.prev[i]=[toe.x,toe.z,heel.x,heel.z];a.was[i]=planted}
          a.rs=a.m.resets}
        const oa=own?A.find(a=>a.p===own):null;if(oa&&oa.m.ballOn){drawn.x=oa.m.ball.x;drawn.y=oa.m.ball.y;drawn.z=oa.m.ball.z}else{drawn.x=b.x;drawn.y=b.z+BR;drawn.z=b.y}
        if(!own){from.x=drawn.x;from.y=drawn.y;from.z=drawn.z;for(const a of A)a.from=from}}
      return R};
    /* PLAY_MOTION_SEEDS=1,2,3 prints the same numbers for other matches (how much room the limits below have) */
    if(process.env.PLAY_MOTION_SEEDS)for(const sd of process.env.PLAY_MOTION_SEEDS.split(',').map(Number))for(const o of [{seed:sd},{seed:sd,human:0,assist:.7}]){const r=match(o);console.log(JSON.stringify(o),JSON.stringify(Object.fromEntries(Object.entries(r).map(([k,v])=>[k,Math.round(v*1000)/1000]))))}
    const ai=match({seed:7}),hand=match({seed:3,human:0,assist:.7});
    assert.ok(ai.kicks>60&&ai.tackles>15&&ai.touches>60&&ai.stances>6000,'a match between two computers is a match: '+JSON.stringify(ai));assert.ok(hand.lunges>30&&hand.tackles>60,'and a hand that lunges, lunged: '+JSON.stringify(hand));assert.ok(ai.falls+hand.falls>=6,'men were brought down in them: '+ai.falls+' and '+hand.falls);
    for(const [name,r] of [['two computers',ai],['a hand at the controls',hand]]){
      assert.ok(r.slide<.07,name+': no planted foot slid more than seven centimetres in '+r.stances+' stances (the worst '+(r.slide*100).toFixed(1)+' cm)');
      assert.ok(r.owned<.7,name+': a foot is given back to the stride when the kick, the touch or the tackle that took it is over (the longest it was kept after: '+r.owned.toFixed(2)+' s)');
      assert.ok(r.ownedGK<1.6,name+': a keeper has his feet back when he is up again (the longest '+r.ownedGK.toFixed(2)+' s after his dive)');
      assert.ok(r.miss<1,name+': no leg pointed at a foot it could not reach by more than a stride ('+r.miss.toFixed(2)+' m)')}
    /* (over thirty-two other matches the worst of each was 3.9 cm, .15 s, .53 s and .55 m; before any of this was mended: 29 cm in one stance in eleven, 48 s, and 47 m) */
    MATCH=' — and through two real matches, '+(ai.stances+hand.stances)+' stances, '+(ai.kicks+hand.kicks)+' kicks, '+(ai.tackles+hand.tackles)+' tackles ('+hand.lunges+' of them lunges): no planted foot slid more than '+(Math.max(ai.slide,hand.slide)*100).toFixed(1)+' cm and none was left behind' }
  { /* a clock that stands still, runs backwards for a frame or is not a number leaves every man a number: the first frame of a page
       can hand over a step of minus a millisecond, and a body whose place is not a number is simply not drawn */
    const fin=b=>b.bones.every(n=>[...n.position.toArray(),...n.quaternion.toArray()].every(Number.isFinite))&&b.group.position.toArray().every(Number.isFinite);
    for(const keeper of [false,true])for(const st of [t=>({x:0,z:0,vx:0,vz:0,yaw:0}),t=>({x:5*t,z:0,vx:5,vz:0,yaw:Math.PI/2}),t=>({x:0,z:0,vx:0,vz:0,yaw:0,celebrate:t}),t=>({x:0,z:0,vx:0,vz:0,yaw:0,has:true,hold:keeper,from:{x:.3,y:1,z:.2}}),
        t=>({x:3*t,z:0,vx:3,vz:0,yaw:Math.PI/2,has:true,carry:true,kick:{id:1,t:Math.min(.15,Math.max(0,t-.1)),dur:.15,kind:'shot',power:.8,yaw:Math.PI/2,fire:t>.25}}),t=>({x:0,z:.5*t,vx:0,vz:.5,yaw:0,dive:{a:Math.min(1,t*3),dir:1,h:1},ball:{x:1,y:1,z:2}})]){
      const b=makeBody({id:9,keeper}),m=createMotion(b);let t=0;for(const dt of [-.0012,0,1/60,1/60,0,-.02,NaN,1/60,1e-9,.3,...Array(40).fill(1/60),-1,1/60,1/60]){if(dt>0)t+=dt;m.update(st(t),dt);assert.ok(fin(b)&&[m.ball.x,m.ball.y,m.ball.z].every(Number.isFinite),'a step of '+dt+' s leaves him whole')}} }
  { /* a scorer's arms go up, and a man of the side that conceded puts his hands on his hips */
    const up=(move,qs)=>{let top=0;act(move,qs,{secs:3,each:lab=>{const w=V();for(const i of [B.handL,B.handR]){lab.bodies[0].bones[i].getWorldPosition(w);top=Math.max(top,w.y)}}});return top};
    {const g=up('glad','');assert.ok(g>DIM.height+.04,'glad: hands above his head ('+g.toFixed(2)+')')}const b=makeBody({id:3}),m=createMotion(b),w=V();for(let i=0;i<120;i++)m.update({x:0,z:0,vx:0,vz:0,yaw:0,mood:-1},1/60);b.group.updateMatrixWorld(true);
    for(const i of [B.handL,B.handR]){b.bones[i].getWorldPosition(w);assert.ok(w.y>.85&&w.y<1.15&&Math.abs(w.x)>.12&&Math.abs(w.x)<.3,'sorry: a hand on a hip ('+w.x.toFixed(2)+', '+w.y.toFixed(2)+')')} }
  // ---- the laws, as a body does them: brought down and up again, a throw-in, a wall that jumps, a referee's arm and card, an assistant's flag
  { const stand=(o)=>Object.assign({x:0,z:0,vx:0,vz:0,yaw:0},o),hands=(b,w)=>[B.handL,B.handR].map(i=>{b.bones[i].getWorldPosition(w);return w.clone()}),fin=b=>{b.group.updateMatrixWorld(true);return finite(b)};
    { /* brought down as he runs: he is on the grass for most of it, and on his feet where he stopped when it is over */
      for(const side of [1,-1]){const b=makeBody({id:12}),m=createMotion(b),w=V(),dt=1/60;let x=0,v=5.5,low=9,head=9,lying=0;
        for(let t=0;t<4;t+=dt){const f=t-1,d=f>=0&&f<1.5?{t:f,T:1.5,side}:null;if(d)v=Math.max(0,v-11*dt);x+=v*dt;m.update(stand({x,vx:v,yaw:PI/2,down:d}),dt);assert.ok(fin(b),'a fall leaves him whole at '+t.toFixed(2));
          if(d&&f>.45&&f<.85){b.bones[B.hips].getWorldPosition(w);low=Math.min(low,w.y);b.bones[B.head].getWorldPosition(w);head=Math.min(head,w.y);if(w.y<.7)lying++}for(const i of [B.footL,B.footR]){b.bones[i].getWorldPosition(w);assert.ok(w.y>-.03,'no foot goes under the grass in a fall')}}
        assert.ok(low<.42&&head<.62&&lying>15,'he goes down: hips '+low.toFixed(2)+', head '+head.toFixed(2));assert.ok(!m.FL.on,'and it ends');b.bones[B.hips].getWorldPosition(w);assert.ok(w.y>.85,'up again: '+w.y.toFixed(2));
        for(const f of m.feet)assert.ok(f.down&&!f.busy&&!f.hold,'on both feet, which are the stride\'s again');b.bones[B.head].getWorldPosition(w);assert.ok(w.y>1.5) } }
    { /* a throw-in: the ball in both hands over his head, back behind it, and gone from in front of it in the frame it is let go */
      const b=makeBody({id:5}),m=createMotion(b),w=V(),dt=1/60;let back=9,gone=null;
      for(let t=0;t<2.4;t+=dt){const k=t-1,st=stand({has:k<.36,over:k<.36});if(k>=0&&k<.8)st.kick={id:3,t:Math.min(k,.36),dur:.36,kind:'throwin',power:.5,yaw:0,fire:k>=.36};m.update(st,dt);assert.ok(fin(b));
        if(k<.36&&t>.3){assert.ok(m.ballOn,'the ball is his to draw');const h=hands(b,w),far=Math.max(h[0].distanceTo(m.ball),h[1].distanceTo(m.ball));assert.ok(far<.26,'both hands are on it at '+t.toFixed(2)+': '+far.toFixed(2));assert.ok(m.ball.y>DIM.height,'over his head: '+m.ball.y.toFixed(2));if(k>=0)back=Math.min(back,m.ball.z);if(k>.36-dt*1.5)gone=m.ball.clone()}
        for(const f of m.feet)if(k>0&&k<.36)assert.ok(f.down,'both feet stay on the ground') }
      assert.ok(back<-.15,'it goes back behind his head first: '+back.toFixed(2));assert.ok(gone&&gone.z>.2&&gone.y>DIM.height,'and leaves his hands in front of it, high: '+(gone&&gone.z.toFixed(2)+', '+gone.y.toFixed(2)));assert.equal(m.K.id,null,'the arms are his own again') }
    { /* a wall: hands together in front, and off the grass as the kick is struck */
      const b=makeBody({id:8}),m=createMotion(b),w=V(),dt=1/60;let rest=0,peak=0,feet=0,h=null;
      for(let t=0;t<2.6;t+=dt){const j=t-1.2;m.update(stand({wall:{t:j>=0&&j<.9?j:-1}}),dt);assert.ok(fin(b));b.bones[B.hips].getWorldPosition(w);if(t>.8&&t<1.2){rest=w.y;h=hands(b,w)}if(j>0)peak=Math.max(peak,w.y);b.bones[B.footL].getWorldPosition(w);if(j>0)feet=Math.max(feet,w.y)}
      assert.ok(Math.abs(h[0].x-h[1].x)<.22&&h[0].y<1.05&&h[0].y>.75&&h[0].z>.08,'hands together in front of him: '+h.map(v=>[v.x.toFixed(2),v.y.toFixed(2),v.z.toFixed(2)]));
      assert.ok(peak-rest>.2&&feet>.22,'the wall jumps: hips '+(peak-rest).toFixed(2)+' m, feet '+feet.toFixed(2));b.bones[B.footL].getWorldPosition(w);assert.ok(w.y<.12,'and comes down') }
    { /* the referee and his assistants, as the match tells them: an arm for a free kick, both for advantage, a card held up; a flag up for offside */
      const SL=['GK','DF','DF','DF','DF','MF','MF','MF','FW','FW','FW'],tm=f=>({name:'t',players:SL.map((slot,i)=>({pid:f+i,slot,name:'p'+i,number:i+1,fit:100,at:[64,64,64,64,64,64]}))}),sim=createSim({teams:[tm(100),tm(200)],human:-1,half:120,seed:5}),S=sim.S;
      const ref={b:makeBody({id:9001,kit:'#17181c'}),st:{}},ar=[0,1].map(k=>({b:makeBody({id:9017+k,kit:'#17181c'}),st:{}}));ref.m=createMotion(ref.b);ref.cardM=makeCard();ref.b.bones[B.handR].add(ref.cardM);for(const a of ar){a.m=createMotion(a.b);a.flagM=makeFlag();a.b.bones[B.handR].add(a.flagM)}
      const c={drawn:{x:0,y:.1,z:0},S},w=V(),tick=n=>{for(let i=0;i<n;i++){sim.step(1/60);sim.drain();ref.m.update(driveRef(S.ref,ref,c,'ref'),1/60);ref.cardM.userData.show(ref.card);ar.forEach((a,k)=>a.m.update(driveRef(S.ar[k],a,c,'ar'),1/60));assert.ok(fin(ref.b)&&fin(ar[0].b)&&fin(ar[1].b),'the officials are whole')}},top=a=>Math.max(...hands(a.b,w).map(v=>v.y));
      tick(120);assert.ok(top(ref)<1.3,'his arms are down while nothing is given');assert.equal(ref.cardM.visible,false);const off=S.players.find(p=>p.pid===104),vic=S.players.find(p=>p.pid===204);vic.x=20;vic.y=4;off.x=19.5;off.y=4;S.ball.owner=vic;sim.foul(104,204,{card:'yel'});
      tick(20);assert.equal(S.ref.sig,'fk');assert.ok(ref.st.sig&&ref.st.sig.kind==='point','he points the way of the free kick');tick(25);const hs=hands(ref.b,w),sh=V();ref.b.bones[ref.st.sig.arm?B.armR:B.armL].getWorldPosition(sh);const hd=hs[ref.st.sig.arm];assert.ok(Math.abs(hd.y-sh.y)<.3&&Math.hypot(hd.x-sh.x,hd.z-sh.z)>.42,'an arm out level: '+(hd.y-sh.y).toFixed(2));
      let shown=0,high=0;for(let i=0;i<260;i++){tick(1);if(S.ref.card&&S.ref.card.up>.5){shown++;high=Math.max(high,top(ref));assert.ok(ref.cardM.visible,'the card is in his hand')}}assert.ok(shown>20&&high>DIM.height+.1,'held up over his head: '+high.toFixed(2)+' for '+shown+' frames');tick(120);assert.equal(ref.cardM.visible,false,'and put away');
      const sg={st:{}};driveRef(Object.assign({},S.ref,{card:null,sig:'adv'}),sg,c,'ref');assert.equal(sg.st.sig.kind,'adv');driveRef(Object.assign({},S.ref,{card:null,sig:'ind'}),sg,c,'ref');assert.equal(sg.st.sig.kind,'up');driveRef(Object.assign({},S.ref,{card:null,sig:null}),sg,c,'ref');assert.equal(sg.st.sig,null);
      const a0=S.ar[0];a0.flag=2.4;a0.flagKind='off';a0.flagT=0;let fl=0;for(let i=0;i<50;i++){tick(1);fl=Math.max(fl,hands(ar[0].b,w)[1].y)}assert.ok(fl>DIM.height+.1,'offside: the flag goes straight up: '+fl.toFixed(2));assert.ok(ar[0].flagM.parent===ar[0].b.bones[B.handR],'and it is in his hand');
      /* sent off: he walks to the touchline and is gone */
      const g={pid:7,team:0,x:5,y:-3,t:10},a={st:{},b:makeBody({id:7})};a.m=createMotion(a.b);let last=null;for(let t=10;t<34&&!a.goneDone;t+=1/60){const st=driveGone(g,a,t);a.m.update(st,1/60);assert.ok(fin(a.b));last=st}assert.ok(a.goneDone&&last.z<-37,'he leaves by the nearer touchline: '+last.z.toFixed(1)) } }
  console.log('play motion: one skinned body and the same man every time, a planted foot stays planted in every gait (walk, jog, sprint, turns, stops), cadence and flight as a runner has them, a bigger man strides longer, a kick meets the ball in the frame it goes (worst '+(worst*100).toFixed(1)+' cm) with either foot, a tackle and a lunge reach the ball, a keeper dives low and high and holds what he reaches, celebrations and reactions, a clock that stands still or runs back leaves every man whole, the laws as a body does them (brought down and up again, a throw-in from behind the head, a wall that jumps, a referee\'s arm and card, an assistant\'s flag, a man sent off walking away)'+MATCH+'; errors []');
  }finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exit(1)});
