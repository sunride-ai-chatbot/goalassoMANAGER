// The match you play, on two phones (assets/play/net.js; docs/live-duel.md), with nobody watching and no network: a host
// simulation, a link that delays, jitters and loses in both directions, and a guest that has only what crossed it. The same
// motion model is driven twice — from the match itself and from the guest's copy — and their feet are held to the same rules.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goalasso-net-'));fs.writeFileSync(path.join(dir,'package.json'),'{"type":"module"}');
  fs.copyFileSync('assets/demo3d/vendor/three.js',path.join(dir,'three.js'));
  for(const f of ['body','motion','sim','net'])fs.writeFileSync(path.join(dir,f+'.js'),fs.readFileSync('assets/play/'+f+'.js','utf8').replace("'../demo3d/vendor/three.js'","'./three.js'"));
  const load=f=>import(pathToFileURL(path.join(dir,f)).href);
  try{
  const T=await load('three.js'),{makeBody,BONE:B,DIM}=await load('body.js'),{createMotion,drive}=await load('motion.js'),{createSim,rng}=await load('sim.js'),{createPacker,turn,createGhost,createHandOut,createHandIn,RATE,NET_V}=await load('net.js');
  const SLOTS=['GK','DF','DF','DF','DF','MF','MF','MF','FW','FW','FW'],team=(first,name)=>({name,players:SLOTS.map((slot,i)=>({pid:first+i,slot,name:name+' '+(i+1),short:name+(i+1),number:i+1,fit:100,at:[0,1,2,3,4,5].map(k=>64+((i*7+k*5)%9)-4)}))});
  /* the stand-in thumb of tests/play-sim.test.js: it looks at a match in which it is team 0 and attacks to the right */
  const thumb=seed=>{const R=rng(seed*7919+13),g=()=>(R()+R()+R()+R()-2)*.87;let next=0,cur={mx:0,my:0,sprint:false},queue=[];
    return S=>{const out={mx:cur.mx,my:cur.my,sprint:cur.sprint};while(queue.length&&queue[0].t<=S.t){const a=queue.shift();if(a.set){cur=a.set;out.mx=cur.mx;out.my=cur.my;out.sprint=cur.sprint}if(a.pass)out.pass=true;if(a.shoot!=null)out.shoot=a.shoot;if(a.tackle)out.tackle=true;if(a.sw)out.sw=true}
      if(S.t>=next&&S.phase==='play'){next=S.t+.32+R()*.25;const c=S.players[S.ctrl],b=S.ball;if(!c)return out;const a={t:S.t+.22};
        if(b.owner===c){const ang=Math.atan2(-c.y*.3,52.5-c.x)+g()*.5,dist=Math.hypot(52.5-c.x,c.y);a.set={mx:Math.cos(ang),my:Math.sin(ang),sprint:R()<.25};let near=99;for(const q of S.players)if(q.team===1&&q.x-c.x>-1)near=Math.min(near,Math.hypot(q.x-c.x,q.y-c.y));
          if(dist<20){if(R()<.55)a.shoot=.4+R()*.5}else if(near<5){if(R()<.45)a.pass=true}else if(R()<.12)a.pass=true;if(R()<.08)a.set={mx:0,my:0,sprint:false}}
        else{const t=b.owner&&b.owner.team===1?b.owner:b,ang=Math.atan2(t.y-c.y,t.x-c.x)+g()*.4;a.set={mx:Math.cos(ang),my:Math.sin(ang),sprint:R()<.4};if(b.owner&&b.owner.team===1&&Math.hypot(b.owner.x-c.x,b.owner.y-c.y)<2.6&&R()<.5)a.tackle=true;if(R()<.06)a.sw=true;if(R()<.12||(b.owner&&b.owner.team===0))a.set={mx:0,my:0,sprint:false}}
        queue.push(a)}return out}};
  const V=()=>new T.Vector3(),w=V(),qq=new T.Quaternion(),toe=V(),heel=V(),BR=.135;
  const bodies=list=>list.map(p=>({p,body:makeBody({id:p.pid,keeper:p.gk,plain:true}),size:1.1}));
  /* one match: o = {seed, half, delay, jit, loss (the link, one way, seconds), red: send a man off in the middle} */
  const match=o=>{const teams=[team(100,'A'),team(200,'B')],sim=createSim({teams,human:0,human2:true,half:o.half||60,seed:o.seed,assist:.7,assist2:.7}),S=sim.S,dt=1/60,pk=createPacker(sim),hin=createHandIn(),hout=createHandOut(),
      ghost=createGhost([teams[1],teams[0]]),G=ghost.S,hostHand=thumb(o.seed+1),guestHand=thumb(o.seed+77),down=[],up=[],hist=[],seen=[];let rnd=o.seed*7919+5;const rand=()=>{rnd=(rnd*1103515245+12345)&0x7fffffff;return rnd/0x7fffffff},lag=()=>(o.delay+(rand()*2-1)*o.jit)*1000;
    const mk=p=>{const body=makeBody({id:p.pid,keeper:p.gk,plain:true}),size=1.1;return {p,body,size,m:createMotion(body,{scale:size,ballR:BR}),st:{},had:false,from:null,acc:[0,0],prev:[null,null],was:[false,false],rs:0}};
    const AT=new Map(),AG=new Map(),actor=(M,p)=>{const k=p.team+':'+p.pid;let a=M.get(k);if(!a){a=mk(p);M.set(k,a)}a.p=p;return a};
    const run=(M,St,ball,goalT,st8,R)=>{const own=ball.owner,ctx=st8.ctx;ctx.ball=ball;ctx.own=own;ctx.live=St.phase==='play';ctx.scorer=St.phase==='goal'?St.players.find(p=>p.celeb>0)||null:null;ctx.goalT=ctx.scorer?Math.max(1e-3,goalT):0;ctx.drawn=st8.drawn;ctx.cam=null;ctx.free=st8.free;ctx.S=St;st8.free=!own;
      for(const p of St.players){const a=actor(M,p),st=drive(p,a,ctx),k=a.size;a.m.update(st,st8.dt);a.body.group.scale.setScalar(k);a.body.group.updateMatrixWorld(true);
        if(st.kick&&st.kick.fire&&!a.kf)R.kicks++;a.kf=!!(st.kick&&st.kick.fire);if(st.tackle&&!a.tk0)R.tackles++;a.tk0=!!st.tackle;if(st.dive&&!a.dv0)R.dives++;a.dv0=!!st.dive;if(st.down&&!a.dn0)R.falls++;a.dn0=!!st.down;
        for(let i=0;i<2;i++){const ft=a.m.feet[i],fb=a.body.bones[i?B.footR:B.footL];fb.getWorldPosition(w);fb.getWorldQuaternion(qq);toe.set(0,-DIM.ankle,DIM.ballOfFoot).applyQuaternion(qq).multiplyScalar(k).add(w);heel.set(0,-DIM.ankle,-DIM.heel).applyQuaternion(qq).multiplyScalar(k).add(w);
          const planted=ft.down&&!ft.busy&&!st.dive&&a.rs===a.m.resets&&!ctx.scorer;if(planted&&a.was[i]&&a.prev[i])a.acc[i]+=Math.min(Math.hypot(toe.x-a.prev[i][0],toe.z-a.prev[i][1]),Math.hypot(heel.x-a.prev[i][2],heel.z-a.prev[i][3]));
          if(!planted&&a.was[i]){R.stances++;R.slide=Math.max(R.slide,a.acc[i]);if(a.acc[i]>.05)R.over5++;a.acc[i]=0}a.prev[i]=[toe.x,toe.z,heel.x,heel.z];a.was[i]=planted}
        a.rs=a.m.resets}
      const oa=own?M.get(own.team+':'+own.pid):null,d=st8.drawn;if(oa&&oa.m.ballOn){d.x=oa.m.ball.x;d.y=oa.m.ball.y;d.z=oa.m.ball.z}else{d.x=ball.x;d.y=ball.z+BR;d.z=ball.y}if(!own){st8.from.x=d.x;st8.from.y=d.y;st8.from.z=d.z;for(const a of M.values())a.from=st8.from}};
    const zero=()=>({kicks:0,tackles:0,dives:0,falls:0,stances:0,slide:0,over5:0}),RT=zero(),RG=zero(),sT={ctx:{},drawn:{x:0,y:BR,z:0},from:{x:0,y:0,z:0},free:false,dt},sG={ctx:{},drawn:{x:0,y:BR,z:0},from:{x:0,y:0,z:0},free:false,dt};
    const has2=()=>{const c=S.ctrl2>=0?S.players[S.ctrl2]:null,P=S.pen;return !!(c&&S.ball.owner===c)||!!(P&&!P.taken&&P.team===1&&!P.go)};
    let fullAt=null,sent=0,bytes=0,lost=0,inSent=0,e2=0,en=0,emax=0,be2=0,bn=0,goalT=0,lastT=null,redDone=false,frames=0,drawnFrames=0,ctrlBad=0,mirror=0;
    for(let f=0;f<60*((o.half||60)*2+40);f++){const now=f*1000/60;
      /* the host */
      for(let i=up.length-1;i>=0;i--)if(up[i].at<=now){hin.take(JSON.parse(up[i].m),now,has2);up.splice(i,1)}
      sim.step(dt,hostHand(S),hin.input);hin.spent();pk.watch();if(S.phase==='half')sim.secondHalf();
      if(o.red&&!redDone&&S.t>o.red&&S.phase==='play'){const by=S.players.find(p=>p.team===1&&p.slot==='DF'),on=S.players.find(p=>p.team===0&&p.slot==='FW');sim.foul(by.pid,on.pid,{card:'red'});redDone=true}
      for(const e of sim.drain())pk.event(e);goalT=S.phase==='goal'?S.goalT:0;
      hist.push({t:S.t,xy:new Map(S.players.map(p=>[p.team+':'+p.pid,[p.x,p.y]])),b:[S.ball.x,S.ball.y,S.ball.z],sc:[...S.score]});
      run(AT,S,S.ball,goalT,sT,RT);
      if(f%Math.round(60/RATE)===0){const m=JSON.stringify(pk.snap());sent++;bytes+=m.length;if(rand()<o.loss)lost++;else down.push({at:now+lag(),m})}
      /* the guest */
      for(let i=down.length-1;i>=0;i--)if(down[i].at<=now){ghost.push(turn(JSON.parse(down[i].m)),now);down.splice(i,1)}
      frames++;if(ghost.advance(now,dt,1)){drawnFrames++;const gt=ghost.time;sG.dt=lastT==null?0:Math.max(0,gt-lastT);lastT=gt;
        run(AG,G,G.ball,G.goalT,sG,RG);for(const e of ghost.events())seen.push(e);
        if(G.ctrl>=0&&(G.players[G.ctrl].team!==0||G.players[G.ctrl].gk))ctrlBad++;
        /* where the guest has its men against where the match had them at that instant, turned */
        const h=hist[Math.round(gt*60)-1];if(h&&Math.abs(h.t-gt)<.02){for(const p of G.players){const q=h.xy.get((1-p.team)+':'+p.pid);if(!q)continue;const e=Math.hypot(-p.x-q[0],-p.y-q[1]);if(e<3){e2+=e*e;en++;emax=Math.max(emax,e)}}const eb=Math.hypot(-G.ball.x-h.b[0],-G.ball.y-h.b[1],G.ball.z-h.b[2]);if(eb<5){be2+=eb*eb;bn++}if(G.score[0]===h.sc[1]&&G.score[1]===h.sc[0])mirror++}
        const inp=guestHand(G),msg=(()=>{if(inp.pass||inp.sw)hout.pass(100);if(inp.shoot!=null)hout.shoot(inp.shoot);else if(inp.tackle)hout.shoot(.5);return hout.packet({mx:inp.mx,my:inp.my,sprint:inp.sprint,busy:false,pen:G.pen&&!G.pen.taken?{y:.6,z:.3}:null},now)})();
        if(msg){inSent++;if(rand()>=o.loss)up.push({at:now+lag(),m:JSON.stringify(msg)})}}
      if(S.phase==='full'){if(fullAt==null)fullAt=f;if(seen.some(e=>e.type==='full')||f>fullAt+300)break}}   /* (the whistle reaches the guest a moment after it is blown) */
    return {S,G,RT,RG,seen,sent,lost,bytes:Math.round(bytes/sent),inSent,rms:Math.sqrt(e2/Math.max(1,en))*100,emax:emax*100,ball:Math.sqrt(be2/Math.max(1,bn))*100,stats:ghost.stats,drawn:drawnFrames/frames,ctrlBad,mirror:mirror/Math.max(1,drawnFrames),secs:S.t}};

  // ---- an ordinary link, as through a relay: 90 ms each way, give or take 30, one packet in fifty lost
  const a=match({seed:7,half:60,delay:.09,jit:.03,loss:.02});
  assert.equal(a.S.phase,'full');assert.ok(a.bytes<1500,'a packet is small: '+a.bytes+' characters');assert.ok(a.sent/a.secs<RATE+1&&a.inSent/a.secs<11,'ten packets a second each way at most: '+(a.sent/a.secs).toFixed(1)+' down, '+(a.inSent/a.secs).toFixed(1)+' up');
  assert.ok(a.drawn>.97,'the guest has a picture from the first second to the last');assert.ok(a.rms<5&&a.ball<35,'its men are where the match had them, turned: '+a.rms.toFixed(1)+' cm (the ball '+a.ball.toFixed(0)+' cm)');
  assert.ok(a.RG.kicks>=a.RT.kicks*.96&&a.RG.kicks<=a.RT.kicks+2,'every kick is drawn: '+a.RG.kicks+' of '+a.RT.kicks);assert.ok(a.RG.tackles>=a.RT.tackles*.93,'and the tackles: '+a.RG.tackles+' of '+a.RT.tackles);assert.ok(a.RG.falls>=a.RT.falls-1&&a.RG.dives>=a.RT.dives-1);
  assert.ok(a.RG.slide<.07&&a.RG.over5<=a.RG.stances*.001,'and no planted foot slides on the guest\'s phone: '+(a.RG.slide*100).toFixed(1)+' cm at worst ('+(a.RT.slide*100).toFixed(1)+' on the host\'s)');
  assert.equal(a.ctrlBad,0,'on his own phone the guest\'s man is one of team 0');assert.ok(a.mirror>.97,'and the score is his first');
  assert.deepEqual([a.G.score[0],a.G.score[1]],[a.S.score[1],a.S.score[0]],'the last score');
  if(process.env.NET_DEBUG){console.log(a.seen.filter(e=>e.type==='minute').map(e=>e.m).join(','));const c={};for(const e of a.seen)c[e.type]=(c[e.type]||0)+1;console.log(JSON.stringify(c),JSON.stringify(a.stats),a.secs)}
  { const goals=a.seen.filter(e=>e.type==='goal');assert.equal(goals.length,a.S.score[0]+a.S.score[1],'every goal is told once');assert.equal(goals.filter(e=>e.team===0).length,a.S.score[1],'and it is his when it is his');
    assert.equal(a.seen.filter(e=>e.type==='half').length,1);assert.equal(a.seen.filter(e=>e.type==='full').length,1);const mins=a.seen.filter(e=>e.type==='minute').map(e=>e.m);assert.ok(mins.length===90&&mins.every((m,i)=>!i||m>=mins[i-1]),'all ninety minutes, in order: '+mins.length) }
  // ---- a bad link: 180 ms each way, give or take 70, one packet in twelve lost
  const b=match({seed:9,half:50,delay:.18,jit:.07,loss:.08});
  assert.ok(b.drawn>.95&&b.rms<8,'on a bad link the picture still holds: '+b.rms.toFixed(1)+' cm');assert.ok(b.RG.kicks>=b.RT.kicks*.9,'most kicks are drawn: '+b.RG.kicks+' of '+b.RT.kicks);assert.ok(b.RG.slide<.09,'feet: '+(b.RG.slide*100).toFixed(1)+' cm');
  assert.equal(b.seen.filter(e=>e.type==='goal').length,b.S.score[0]+b.S.score[1],'and no goal is lost with a packet');assert.deepEqual([b.G.score[0],b.G.score[1]],[b.S.score[1],b.S.score[0]]);
  // ---- a man sent off: the guest's eleven becomes ten and he is seen to go
  const c=match({seed:11,half:40,delay:.09,jit:.03,loss:.02,red:25});
  assert.equal(c.S.players.length,21);assert.equal(c.G.players.length,21,'ten men on the guest\'s phone too');assert.equal(c.G.players.filter(p=>p.team===0).length,10,'and they are his own: the host sent off one of team 1');
  assert.ok(c.seen.some(e=>e.type==='card'&&e.kind==='red'&&e.team===0),'he is told whose card it was');assert.ok(c.rms<6&&c.RG.slide<.07,'and the picture holds through it: '+c.rms.toFixed(1)+' cm, '+(c.RG.slide*100).toFixed(1)+' cm');
  // ---- the hands: a press is a count, and the host makes of it what it would have been on its own phone
  { const out=createHandOut(),inn=createHandIn();let has=false;const h=()=>has;const p0=out.packet({mx:1,my:0},0);inn.take(p0,0,h);assert.equal(inn.input.mx,1);assert.equal(out.packet({mx:1,my:0},50),null,'nothing new, nothing sent');assert.ok(out.packet({mx:1,my:0},1100),'but a word a second, so that silence means gone');
    out.pass(80);inn.take(out.packet({mx:1,my:0},1300),1300,h);assert.ok(inn.input.sw&&!inn.input.pass,'without the ball the pass button changes man');inn.spent();
    has=true;out.pass(80);const lostOne=out.packet({mx:1,my:0},1500);out.shoot(.8);inn.take(out.packet({mx:0,my:1},1700),1700,h);assert.ok(inn.input.pass&&inn.input.shoot===.8&&lostOne,'a press whose packet was lost is made up by the next: '+JSON.stringify(inn.input));inn.spent();assert.ok(!inn.input.pass&&inn.input.shoot===null);
    out.pass(500);inn.take(out.packet({mx:0,my:1},1900),1900,h);assert.ok(inn.input.lob,'held, it is a high ball');inn.spent();has=false;out.shoot(.4);inn.take(out.packet({mx:0,my:1},2100),2100,h);assert.ok(inn.input.tackle&&inn.input.shoot===null,'and the shoot button without the ball is a tackle');
    inn.take({t:'i',q:1,mx:-1,my:0,np:0,ns:0},2200,h);assert.equal(inn.input.mx,0,'a packet that arrives after a newer one is left alone') }
  assert.equal(NET_V,1);
  console.log('play net: a guest draws the same match from ten small packets a second ('+a.bytes+' characters each; men '+a.rms.toFixed(1)+' cm from where the match had them, '+a.RG.kicks+' of '+a.RT.kicks+' kicks and '+a.RG.tackles+' of '+a.RT.tackles+' tackles drawn, no planted foot sliding more than '+(Math.max(a.RG.slide,c.RG.slide)*100).toFixed(1)+' cm), turned so that he is team 0, every goal told once and none lost on a bad link ('+b.rms.toFixed(1)+' cm), a man sent off, and the hands (a press is a count; the host reads it) passed; errors []');
  }finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exit(1)});
