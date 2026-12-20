// Can the picture of a match be drawn on a second phone from snapshots alone? (docs/live-duel.md)
// A host simulation runs at 60 a second; RATE times a second it packs what the picture reads; the packet crosses a link with
// DELAY ms (+- JIT, LOSS lost); the guest draws BUF ms behind what it has, between two packets. The same motion model is
// driven twice, from the match itself and from the guest's reconstruction, and their feet are measured the same way.
//   node scripts/play-net-ghost.js                      12 a second, 90 +- 30 ms, 2% lost
//   RATE=10 DELAY=150 JIT=60 LOSS=.05 node scripts/play-net-ghost.js
// Prints: bytes a snapshot, how far the guest's men are from where the match had them at that instant, and for both sets
// of bodies the acts that were seen (kicks, tackles, dives, falls) and the worst slide of a planted foot (metres).
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{const root=path.join(__dirname,'..'),E=process.env,RATE=+E.RATE||12,DELAY=(E.DELAY==null?90:+E.DELAY)/1000,JIT=(E.JIT==null?30:+E.JIT)/1000,LOSS=E.LOSS==null?.02:+E.LOSS,BUF=(E.BUF==null?Math.round(2000/RATE+(E.JIT==null?30:+E.JIT)):+E.BUF)/1000,SEED=+E.SEED||7,HALF=+E.HALF||75;
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ghost-'));fs.writeFileSync(path.join(dir,'package.json'),'{"type":"module"}');fs.copyFileSync(root+'/assets/demo3d/vendor/three.js',path.join(dir,'three.js'));
  for(const f of ['body','motion','sim'])fs.writeFileSync(path.join(dir,f+'.js'),fs.readFileSync(root+'/assets/play/'+f+'.js','utf8').replace("'../demo3d/vendor/three.js'","'./three.js'"));
  const load=f=>import(pathToFileURL(path.join(dir,f)).href),T=await load('three.js'),{makeBody,BONE:B,DIM}=await load('body.js'),{createMotion,drive}=await load('motion.js'),{createSim}=await load('sim.js');
  const SLOTS=['GK','DF','DF','DF','DF','MF','MF','MF','FW','FW','FW'],team=first=>({name:'t',players:SLOTS.map((slot,i)=>({pid:first+i,slot,name:'p'+i,number:i+1,fit:100,at:[0,1,2,3,4,5].map(k=>64+((i*7+k*5)%9)-4)}))});
  const sim=createSim({teams:[team(100),team(200)],human:-1,half:HALF,seed:SEED}),S=sim.S,dt=1/60,BR=.135,q=(v,s)=>Math.round(v/s)*s,TAU=Math.PI*2;
  let rnd=SEED*7919+5;const rand=()=>{rnd=(rnd*1103515245+12345)&0x7fffffff;return rnd/0x7fffffff};
  /* ---- the host's side of the wire ---- */
  const lastK=S.players.map(()=>null);
  const watch=()=>{for(const p of S.players){if(p.wind){const k=lastK[p.idx];if(!k||k.id!==p.kid)lastK[p.idx]={id:p.kid,dur:p.wind.dur,kind:p.wind.kind,pw:p.wind.power,dir:p.wind.dir,rel:null,gone:null};}else{const k=lastK[p.idx];if(k&&k.rel==null&&k.gone==null){if(p.kickT>0&&p.kid===k.id)k.rel=S.t-(.34-p.kickT);else k.gone=S.t}}}};
  const pack=()=>{const b=S.ball;let bytes=22+15;const P=S.players.map(p=>{let n=8;const k=lastK[p.idx],live=k&&(S.t-k.id<1.2)?{...k}:null;if(live)n+=6;const o={x:q(p.x,.01),y:q(p.y,.01),vx:q(p.vx,.08),vy:q(p.vy,.08),f:q(p.face,TAU/256),sp:q(p.spd,.08),k:live,tk:p.tk>0?[q(p.tk,.01),p.tkOk,p.tkLunge]:null,hit:q(p.hit||0,.01),down:q(p.down||0,.01),dive:p.dive?[q(p.dive,.01),p.diveY,p.diveZ]:null,celeb:p.celeb>0?1:0,hold:p.hold>0?1:0,stun:p.stun>0?1:0,rs:p.rs||null,wall:!!p.wall};
        if(o.tk)n+=1;if(o.hit>0)n+=1;if(o.down>0)n+=1;if(o.dive)n+=3;bytes+=n;return o});
    return {t:S.t,ph:S.phase,b:{x:q(b.x,.01),y:q(b.y,.01),z:q(b.z,.01),o:b.owner?b.owner.idx:-1},P,bytes}};
  /* ---- the guest's side ---- */
  const buf=[],G=S.players.map(p=>({idx:p.idx,pid:p.pid,team:p.team,gk:p.gk,x:p.x,y:p.y,vx:0,vy:0,face:p.face,spd:0,wind:null,kid:0,kickT:0,tk:0,tkOk:false,tkLunge:false,hit:0,down:0,dive:0,diveY:0,diveZ:0,celeb:0,hold:0,stun:0,rs:null,wall:false,K:null,st:{tk:[],hit:[],down:[]}})),gb={x:0,y:0,z:0,owner:null};
  const TMAX={tk:.45,hit:.45,down:1.5};let under=0,frames=0;
  const lerpA=(a,b,u)=>{let d=((b-a+Math.PI)%TAU+TAU)%TAU-Math.PI;return a+d*u};
  const learn=s=>{for(let i=0;i<G.length;i++){const g=G[i],o=s.P[i];if(o.k&&(!g.K||o.k.id>g.K.id||(o.k.id===g.K.id&&(o.k.rel!=null||o.k.gone!=null))))g.K=o.k;
      for(const key of ['tk','hit','down']){const v=key==='tk'?(o.tk?o.tk[0]:0):o[key];if(v>0){const st=s.t-(TMAX[key]-v),L=g.st[key];if(!L.length||st-L[L.length-1].s>.08){L.push({s:st,ok:o.tk&&o.tk[1],lunge:o.tk&&o.tk[2]});if(L.length>3)L.shift()}}}}};
  const ghost=tr=>{frames++;let a=null,b=null;for(let i=buf.length-1;i>=0;i--){if(buf[i].t<=tr){a=buf[i];b=buf[i+1]||null;break}}if(!a){a=buf[0];if(!a)return false}
    let u=0;if(b)u=(tr-a.t)/(b.t-a.t);else{under++}
    for(let i=0;i<G.length;i++){const g=G[i],A=a.P[i],Bn=b?b.P[i]:null;
      if(Bn){const jump=Math.hypot(Bn.x-A.x,Bn.y-A.y)>Math.max(1.2,(b.t-a.t)*13);if(jump){const s=u<.5?A:Bn;g.x=s.x;g.y=s.y;g.vx=s.vx;g.vy=s.vy;g.face=s.f;g.spd=s.sp}else{g.x=A.x+(Bn.x-A.x)*u;g.y=A.y+(Bn.y-A.y)*u;g.vx=A.vx+(Bn.vx-A.vx)*u;g.vy=A.vy+(Bn.vy-A.vy)*u;g.face=lerpA(A.f,Bn.f,u);g.spd=A.sp+(Bn.sp-A.sp)*u}}
      else{const e=Math.min(.12,tr-a.t);g.x=A.x+A.vx*e;g.y=A.y+A.vy*e;g.vx=A.vx;g.vy=A.vy;g.face=A.f;g.spd=A.sp}
      for(const key of ['tk','hit','down']){let v=0,rec=null;for(const r of g.st[key]){if(tr>=r.s&&tr-r.s<TMAX[key]){v=TMAX[key]-(tr-r.s);rec=r}}g[key]=v;if(key==='tk'&&rec){g.tkOk=rec.ok;g.tkLunge=rec.lunge}}
      const K=g.K;g.wind=null;g.kickT=0;if(K&&tr>=K.id){g.kid=K.id;if(K.rel!=null){if(tr<K.rel)g.wind={t:tr-K.id,dur:K.rel-K.id,kind:K.kind,power:K.pw,dir:K.dir};else g.kickT=Math.max(0,.34-(tr-K.rel))}else if(K.gone!=null){if(tr<K.gone)g.wind={t:Math.min(tr-K.id,K.dur),dur:K.dur,kind:K.kind,power:K.pw,dir:K.dir}}else g.wind={t:Math.min(tr-K.id,K.dur),dur:K.dur,kind:K.kind,power:K.pw,dir:K.dir}}
      const s=Bn&&u>=.5?Bn:A;g.celeb=s.celeb;g.hold=s.hold;g.stun=s.stun;g.rs=s.rs;g.wall=s.wall;const dA=A.dive?A.dive[0]:0,dB=Bn&&Bn.dive?Bn.dive[0]:dA;g.dive=dA+(dB-dA)*u;const dv=(Bn&&Bn.dive)||A.dive;g.diveY=dv?dv[1]:0;g.diveZ=dv?dv[2]:0}
    const bo=b&&u>=.5?b.b:a.b;if(b){gb.x=a.b.x+(b.b.x-a.b.x)*u;gb.y=a.b.y+(b.b.y-a.b.y)*u;gb.z=a.b.z+(b.b.z-a.b.z)*u}else{gb.x=a.b.x;gb.y=a.b.y;gb.z=a.b.z}gb.owner=bo.o>=0?G[bo.o]:null;gb.ph=(b&&u>=.5?b:a).ph;
    while(buf.length>3&&buf[1].t<tr-.5)buf.shift();return true};
  /* ---- two sets of bodies, measured alike ---- */
  const V=()=>new T.Vector3(),w=V(),qq=new T.Quaternion(),toe=V(),heel=V();
  const mk=list=>list.map(p=>{const size=1.1*(.962+((Math.imul((p.pid|0)+17,2654435761)>>>0)%1000)/1000*.085)*(p.gk?1.03:1),body=makeBody({id:p.pid,keeper:p.gk,plain:true});return {p,body,size,m:createMotion(body,{scale:size,ballR:BR}),st:{},had:false,from:null,acc:[0,0],prev:[null,null],was:[false,false],rs:0}});
  const run=(A,ball,own,live,scorer,goalT,st8,R)=>{const ctx=st8.ctx;ctx.ball=ball;ctx.own=own;ctx.live=live;ctx.scorer=scorer;ctx.goalT=goalT;ctx.drawn=st8.drawn;ctx.cam=null;ctx.free=st8.free;st8.free=!own;
    for(const a of A){const p=a.p,st=drive(p,a,ctx),k=a.size;a.m.update(st,dt);a.body.group.scale.setScalar(k);a.body.group.updateMatrixWorld(true);
      if(st.kick&&st.kick.fire&&!a.kf)R.kicks++;a.kf=!!(st.kick&&st.kick.fire);if(st.kick&&!a.kw)R.winds++;a.kw=!!st.kick;if(st.tackle&&!a.tk0)R.tackles++;a.tk0=!!st.tackle;if(st.dive&&!a.dv0)R.dives++;a.dv0=!!st.dive;if(st.from)R.touches++;if(st.down&&!a.dn0)R.falls++;a.dn0=!!st.down;
      for(let i=0;i<2;i++){const ft=a.m.feet[i],fb=a.body.bones[i?B.footR:B.footL];fb.getWorldPosition(w);fb.getWorldQuaternion(qq);toe.set(0,-DIM.ankle,DIM.ballOfFoot).applyQuaternion(qq).multiplyScalar(k).add(w);heel.set(0,-DIM.ankle,-DIM.heel).applyQuaternion(qq).multiplyScalar(k).add(w);
        const planted=ft.down&&!ft.busy&&!st.dive&&a.rs===a.m.resets;if(planted&&a.was[i]&&a.prev[i])a.acc[i]+=Math.min(Math.hypot(toe.x-a.prev[i][0],toe.z-a.prev[i][1]),Math.hypot(heel.x-a.prev[i][2],heel.z-a.prev[i][3]));
        if(!planted&&a.was[i]){R.stances++;R.slide=Math.max(R.slide,a.acc[i]);if(a.acc[i]>.05)R.over5++;if(a.acc[i]>.02)R.over2++;a.acc[i]=0}a.prev[i]=[toe.x,toe.z,heel.x,heel.z];a.was[i]=planted}
      a.rs=a.m.resets}
    const oa=own?A.find(a=>a.p===own):null,d=st8.drawn;if(oa&&oa.m.ballOn){d.x=oa.m.ball.x;d.y=oa.m.ball.y;d.z=oa.m.ball.z}else{d.x=ball.x;d.y=ball.z+BR;d.z=ball.y}if(!own){st8.from.x=d.x;st8.from.y=d.y;st8.from.z=d.z;for(const a of A)a.from=st8.from}};
  const zero=()=>({kicks:0,winds:0,tackles:0,dives:0,touches:0,falls:0,stances:0,slide:0,over5:0,over2:0}),RT=zero(),RG=zero(),AT=mk(S.players),AG=mk(G),sT={ctx:{},drawn:{x:0,y:BR,z:0},from:{x:0,y:0,z:0},free:false},sG={ctx:{},drawn:{x:0,y:BR,z:0},from:{x:0,y:0,z:0},free:false};
  const link=[],hist=[];let nextSnap=0,sent=0,lost=0,bytes=0,goalT=0,gGoalT=0,e2=0,emax=0,en=0,be2=0,bn=0,started=false;const D=DELAY+JIT+BUF;
  for(let f=0;f<60*(HALF*2+30);f++){sim.step(dt,null);if(S.phase==='half')sim.secondHalf();if(S.phase==='full')break;watch();const b=S.ball;goalT=S.phase==='goal'?goalT+dt:0;
    hist.push({t:S.t,xy:S.players.map(p=>[p.x,p.y]),b:[b.x,b.y,b.z]});
    run(AT,b,b.owner,S.phase==='play',S.phase==='goal'?S.players.find(p=>p.celeb>0):null,goalT,sT,RT);
    if(S.t>=nextSnap){nextSnap+=1/RATE;const s=pack();sent++;bytes+=s.bytes;if(rand()<LOSS)lost++;else link.push({at:S.t+DELAY+(rand()*2-1)*JIT,s})}
    for(let i=link.length-1;i>=0;i--)if(link[i].at<=S.t){const s=link[i].s;link.splice(i,1);learn(s);let j=buf.length;while(j>0&&buf[j-1].t>s.t)j--;buf.splice(j,0,s)}
    const tr=S.t-D;if(tr>.5&&buf.length&&ghost(tr)){gGoalT=gb.ph==='goal'?gGoalT+dt:0;const own=gb.owner;
      run(AG,gb,own,gb.ph==='play',gb.ph==='goal'?G.find(p=>p.celeb>0):null,gGoalT,sG,RG);
      /* how far the guest's men are from where the match had them at that instant */
      const h=hist[Math.round(tr*60)-1];if(h&&Math.abs(h.t-tr)<.02){for(let i=0;i<G.length;i++){const e=Math.hypot(G[i].x-h.xy[i][0],G[i].y-h.xy[i][1]);if(e<3){e2+=e*e;en++;emax=Math.max(emax,e)}}const eb=Math.hypot(gb.x-h.b[0],gb.y-h.b[1],gb.z-h.b[2]);if(eb<5){be2+=eb*eb;bn++}}}}
  const r3=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,Math.round(v*1000)/1000]));
  console.log(JSON.stringify({rate:RATE,delay_ms:DELAY*1000,jitter_ms:JIT*1000,loss:LOSS,buffer_ms:Math.round(BUF*1000),behind_ms:Math.round(D*1000),snapshots:sent,lost,bytes_each:Math.round(bytes/sent),bytes_per_s:Math.round(bytes/sent*RATE),underruns:under,frames,men_rms_cm:+(Math.sqrt(e2/en)*100).toFixed(1),men_max_cm:+(emax*100).toFixed(0),ball_rms_cm:+(Math.sqrt(be2/bn)*100).toFixed(1)}));
  console.log('match',JSON.stringify(r3(RT)));console.log('guest',JSON.stringify(r3(RG)));
  fs.rmSync(dir,{recursive:true,force:true})})().catch(e=>{console.error(e);process.exit(1)});
