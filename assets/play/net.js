// GOALASSO · the match you play, on two phones (docs/live-duel.md). Numbers only: no DOM, no renderer and no transport — whoever
// opens the match hands over something that sends and receives, and a test hands over a link that delays and loses.
//
// One phone runs the match (the host). It packs what the picture reads a few times a second; the other phone (the guest) keeps
// the last few packets and draws the moment that lies between two of them, a little in the past. Two things follow, and they
// are why the guest's picture is the host's:
//   · a man's place is interpolated, never guessed;
//   · an act is known before it is drawn. Every act carries its own time (a kick began at kid, which is the match's clock; a
//     tackle's countdown says when it started), so a pass whose whole wind-up — 80 ms — fell between two packets is still drawn
//     from its first frame: by the time the guest reaches that moment it has been told.
// The guest's copy of the match is turned half a turn with the teams exchanged (turn), so on his phone he is team 0 and plays
// to the right, and the views, the radar, the score and the names need no change at all.
export const NET_V=1,RATE=10;
const TAU=Math.PI*2,r2=v=>Math.round(v*100),r3=v=>Math.round(v*1000)/1000,KICK={pass:0,shot:1,lob:2,punt:3,throw:4,throwin:5},KICKN=Object.keys(KICK),RS=[null,'throw','fk','corner','gk','kickoff','pen'],
  PH=['kickoff','play','dead','goal','half','full'],FLAG=[null,'off','throw','corner','gk'],SIG=[null,'fk','pen','adv','ind'],TMAX={tk:.45,hit:.45,down:1.5};
const key=p=>p.team+':'+p.pid,code=(list,v)=>{const i=list.indexOf(v);return i<0?0:i};

/* ---------------------------------------------------------------- the host: what goes out */
export function createPacker(sim){const S=sim.S,K=new Map(),ev=[];let seq=0,n=0,rkey='',rAt=-9;
  return {
    /* after every step of the match: a wind-up is noted when it begins and when it ends (struck, or lost with the ball) */
    watch(){for(const p of S.players){const id=key(p),k=K.get(id);if(p.wind){if(!k||k.id!==p.kid)K.set(id,{id:p.kid,dur:p.wind.dur,kind:p.wind.kind,pw:p.wind.power,dir:p.wind.dir,rel:null,gone:null});else k.dir=p.wind.dir}
        else if(k&&k.rel==null&&k.gone==null){if(p.kickT>0&&p.kid===k.id)k.rel=S.t-(.34-p.kickT);else k.gone=S.t}}},
    event(e){ev.push([++seq,r3(S.t),e]);if(ev.length>40)ev.shift()},
    snap(){const b=S.ball,P=[],kk={},rk=S.players.map(p=>p.pid+(p.gk?'g':'')+p.team).join(',');if(rk!==rkey){rkey=rk;rAt=S.t}
      S.players.forEach((p,i)=>{const a=[r2(p.x),r2(p.y),r2(p.vx),r2(p.vy),Math.round(p.face*1000),(p.celeb>0?1:0)|(p.hold>0?2:0)|(p.stun>0?4:0)|(p.wall?8:0)|(p.tkOk?16:0)|(p.tkLunge?32:0)|(p.feet?64:0),code(RS,p.rs||null),r2(p.tk||0),r2(p.hit||0),r2(p.down||0),r2(p.dive||0),r2(p.diveY||0),r2(p.diveZ||0)];
        while(a.length>6&&!a[a.length-1])a.pop();P.push(a);const k=K.get(key(p));if(k&&S.t-k.id<1.3)kk[i]=[r3(k.id),r3(k.dur),code(KICKN,k.kind),r2(k.pw||0),Math.round(k.dir*1000),k.rel==null?-1:r3(k.rel),k.gone==null?-1:r3(k.gone)]});
      const pn=S.pen,D=S.dead,rf=S.ref,c1=S.ctrl>=0?S.players[S.ctrl]:null,c2=S.ctrl2>=0?S.players[S.ctrl2]:null,
        o={v:NET_V,n:++n,t:r3(S.t),ph:code(PH,S.phase),hf:S.half,ck:Math.floor(S.clock),sc:[S.score[0],S.score[1]],gt:r3(S.goalT||0),c:[S.ctrl,S.ctrl2],en:[c1?r2(c1.en):0,c2?r2(c2.en):0],
          b:[r2(b.x),r2(b.y),r2(b.z),r2(b.vx),r2(b.vy),r2(b.vz),b.owner?b.owner.idx:-1,b.lastTeam==null?-1:b.lastTeam],P,k:kk,st:[S.stat.shots[0],S.stat.shots[1],S.stat.sot[0],S.stat.sot[1]],
          rf:rf?[r2(rf.x),r2(rf.y),r2(rf.vx||0),r2(rf.vy||0),Math.round((rf.face||0)*1000),code(SIG,rf.sig||null),rf.sigTeam||0,rf.card&&rf.card.up!=null?r2(rf.card.up):-1,rf.card?(rf.card.kind==='red'?2:1):0]:null,
          ar:(S.ar||[]).map(a=>[r2(a.x),r2(a.y),r2(a.vx||0),Math.round((a.face||0)*1000),r2(a.flag||0),code(FLAG,a.flagKind||null),a.flagDir||1,a.flagT==null?-1:r2(a.flagT)])};
      if(pn)o.pn=[pn.team,pn.taker?pn.taker.idx:-1,pn.taken?1:0,r3(pn.kt||0),pn.aim?r2(pn.aim[0]):0,pn.aim?r2(pn.aim[1]):0,pn.go?1:0,r3(pn.t||0)];
      if(D)o.d=[D.type,D.team,D.taker?D.taker.idx:-1,D.done?1:0,r3(D.t||0),r2(D.x||0),r2(D.y||0)];
      if(S.fkAt!=null&&S.t-S.fkAt<1.2)o.fk=r3(S.fkAt);
      if(S.gone&&S.gone.length)o.g=S.gone.filter(g=>S.t-g.t<28).map(g=>[g.pid,g.team,r2(g.x),r2(g.y),r3(g.t),g.number||0,g.gk?1:0]);
      /* who is on the pitch: said whenever it has just changed, and every two seconds for a phone that missed it */
      o.rk=rk.length+':'+S.players.length+':'+Math.round(rAt*10);if(S.t-rAt<2.2||n%20===1)o.R=S.players.map(p=>[p.pid,p.team,p.gk?1:0,p.number||0]);
      while(ev.length&&S.t-ev[0][1]>2.4)ev.shift();if(ev.length)o.e=ev.slice();
      return o}}}

/* ---------------------------------------------------------------- the guest: half a turn */
const half=a=>a+Math.PI;
export function turn(o){const sw=t=>t<0?t:1-t;o.sc=[o.sc[1],o.sc[0]];o.c=[o.c[1],o.c[0]];o.en=[o.en[1],o.en[0]];o.st=[o.st[1],o.st[0],o.st[3],o.st[2]];
  const b=o.b;b[0]=-b[0];b[1]=-b[1];b[3]=-b[3];b[4]=-b[4];b[7]=sw(b[7]);
  for(const a of o.P){a[0]=-a[0];a[1]=-a[1];a[2]=-a[2];a[3]=-a[3];a[4]=Math.round(half(a[4]/1000)*1000);if(a.length>10)a[10]=-a[10];if(a.length>11)a[11]=-a[11]}
  for(const i in o.k)o.k[i][4]=Math.round(half(o.k[i][4]/1000)*1000);
  if(o.R)for(const r of o.R)r[1]=1-r[1];
  if(o.pn){o.pn[0]=1-o.pn[0];o.pn[4]=-o.pn[4]}if(o.d){o.d[1]=sw(o.d[1]);o.d[5]=-o.d[5];o.d[6]=-o.d[6]}
  if(o.rf){const r=o.rf;r[0]=-r[0];r[1]=-r[1];r[2]=-r[2];r[3]=-r[3];r[4]=Math.round(half(r[4]/1000)*1000);r[6]=1-r[6]}
  for(const a of o.ar){a[0]=-a[0];a[1]=-a[1];a[2]=-a[2];a[3]=Math.round(half(a[3]/1000)*1000);a[6]=-a[6]}
  if(o.g)for(const g of o.g){g[1]=1-g[1];g[2]=-g[2];g[3]=-g[3]}
  if(o.e)o.e=o.e.map(([q,t,e])=>{const x={...e};for(const f of ['team','gkTeam'])if(x[f]===0||x[f]===1)x[f]=1-x[f];for(const f of ['y','fy','x','fx'])if(typeof x[f]==='number')x[f]=-x[f];if(Array.isArray(x.score))x.score=[x.score[1],x.score[0]];return [q,t,x]});
  o.turned=true;return o}

/* ---------------------------------------------------------------- the guest: its copy of the match */
/* teams: the two elevens as this phone knows them, its own first: [{players:[{pid,name,short,number}]}, …]. buf: how far behind
   the newest packet the picture is drawn, in seconds of the match (enough for one packet to be late). */
export function createGhost(teams,opts={}){const rate=opts.rate||RATE,BUF=opts.buf==null?1.7/rate+.05:opts.buf,buf=[],men=new Map(),due=[];
  const names=new Map();teams.forEach((t,ti)=>{for(const p of (t.players||[]))names.set(ti+':'+p.pid,p)});
  const S={t:0,phase:'kickoff',half:1,clock:0,score:[0,0],stat:{shots:[0,0],sot:[0,0]},ctrl:-1,ctrl2:-1,idle:0,players:[],ball:{x:0,y:0,z:0,vx:0,vy:0,vz:0,owner:null,lastTeam:-1},pen:null,dead:null,ref:null,ar:[],gone:[],goalT:0,fkAt:null,net:true};
  let roster=null,rk='',tr=null,newest=null,newestAt=0,lastSeq=0,got=0,under=0,stale=0;
  const man=(pid,team,gk,number)=>{const id=team+':'+pid;let m=men.get(id);if(!m){const src=names.get(id)||{};m={pid,team,gk:!!gk,number:number||src.number||0,name:src.name||'',short:src.short||src.name||'',idx:-1,x:0,y:0,vx:0,vy:0,face:0,spd:0,wind:null,kid:0,kickT:0,tk:0,tkOk:false,tkLunge:false,hit:0,down:0,dive:0,diveY:0,diveZ:0,celeb:0,hold:0,stun:0,rs:null,wall:false,feet:false,en:1,K:null,st:{tk:[],hit:[],down:[]},seen:false};men.set(id,m)}m.gk=!!gk;if(number)m.number=number;return m};
  const lerpA=(a,b,u)=>{const d=((b-a+Math.PI)%TAU+TAU)%TAU-Math.PI;return a+d*u};
  /* a packet arrives (already turned): its acts are learned at once, whatever moment is being drawn */
  function push(o,now){if(!o||o.v!==NET_V)return false;got++;if(o.R){roster=o.R.map(r=>man(r[0],r[1],r[2],r[3]));rk=o.rk}else if(o.rk!==rk||!roster)return false;   /* (who is on the pitch has changed and this phone has not been told yet: the next packets say) */
    if(roster.length!==o.P.length)return false;o.M=roster;
    o.P.forEach((a,i)=>{const m=roster[i],k=o.k&&o.k[i];if(k){const id=k[0];if(!m.K||id>m.K.id||(id===m.K.id&&(k[5]>=0||k[6]>=0)))m.K={id,dur:k[1],kind:KICKN[k[2]]||'pass',pw:k[3]/100,dir:k[4]/1000,rel:k[5]<0?null:k[5],gone:k[6]<0?null:k[6]};else if(id===m.K.id)m.K.dir=k[4]/1000}
      for(const [f,j] of [['tk',7],['hit',8],['down',9]]){const v=(a[j]||0)/100;if(v>0){const s=o.t-(TMAX[f]-v),L=m.st[f];if(!L.length||s-L[L.length-1].s>.08){L.push({s,ok:!!(a[5]&16),lunge:!!(a[5]&32)});if(L.length>3)L.shift()}else{const l=L[L.length-1];l.ok=!!(a[5]&16);l.lunge=!!(a[5]&32)}}}});
    if(o.e)for(const x of o.e)if(x[0]>lastSeq){lastSeq=x[0];due.push(x)}
    let j=buf.length;while(j>0&&buf[j-1].t>o.t)j--;if(j>0&&buf[j-1].t===o.t)return true;buf.splice(j,0,o);if(!newest||o.t>newest.t){newest=o;newestAt=now}
    while(buf.length>40)buf.shift();return true}
  /* the moment to draw. It runs with this phone's own clock and is drawn toward "the newest packet, less the buffer"; it
     never runs backwards, and it does not run past what it has been told by more than a few frames. */
  function advance(now,dt,pace=1){if(!newest)return false;const target=newest.t-BUF+Math.max(0,now-newestAt)/1000*pace;
    if(tr==null||Math.abs(target-tr)>.7)tr=target;else tr+=Math.max(0,dt*pace+(target-tr)*Math.min(1,dt*1.6));
    if(tr>newest.t+.1){tr=newest.t+.1;under++}stale=Math.max(0,now-newestAt);return apply(tr)}
  function apply(T){let a=null,b=null;for(let i=buf.length-1;i>=0;i--)if(buf[i].t<=T){a=buf[i];b=buf[i+1]||null;break}if(!a){a=buf[0];if(!a)return false;b=null;T=a.t}
    const u=b?(T-a.t)/(b.t-a.t):0,late=b&&u>=.5?b:a,R=late.M;
    if(S.players!==R){S.players=R;R.forEach((m,i)=>{m.idx=i})}
    for(const m of a.M){const i=a.M.indexOf(m),A=a.P[i],j=b?b.M.indexOf(m):-1,B=j>=0?b.P[j]:null;
      if(B){const jump=Math.hypot(B[0]-A[0],B[1]-A[1])/100>Math.max(1.2,(b.t-a.t)*13),s=jump?(u<.5?A:B):null;
        if(s){m.x=s[0]/100;m.y=s[1]/100;m.vx=s[2]/100;m.vy=s[3]/100;m.face=s[4]/1000}else{m.x=(A[0]+(B[0]-A[0])*u)/100;m.y=(A[1]+(B[1]-A[1])*u)/100;m.vx=(A[2]+(B[2]-A[2])*u)/100;m.vy=(A[3]+(B[3]-A[3])*u)/100;m.face=lerpA(A[4]/1000,B[4]/1000,u)}}
      else{const e=Math.min(.1,Math.max(0,T-a.t));m.x=A[0]/100+A[2]/100*e;m.y=A[1]/100+A[3]/100*e;m.vx=A[2]/100;m.vy=A[3]/100;m.face=A[4]/1000}
      m.spd=Math.hypot(m.vx,m.vy);m.seen=true;
      for(const f of ['tk','hit','down']){let v=0,rec=null;for(const r of m.st[f])if(T>=r.s&&T-r.s<TMAX[f]){v=TMAX[f]-(T-r.s);rec=r}m[f]=v;if(f==='tk'&&rec){m.tkOk=rec.ok;m.tkLunge=rec.lunge}}
      const K=m.K;m.wind=null;m.kickT=0;if(K&&T>=K.id){m.kid=K.id;const w=(t,dur)=>({t,dur,kind:K.kind,power:K.pw,dir:K.dir});
        if(K.rel!=null){if(T<K.rel)m.wind=w(T-K.id,K.rel-K.id);else m.kickT=Math.max(0,.34-(T-K.rel))}else if(K.gone!=null){if(T<K.gone)m.wind=w(Math.min(T-K.id,K.dur),K.dur)}else if(T-K.id<K.dur+.25)m.wind=w(Math.min(T-K.id,K.dur),K.dur)}
      const s=B&&u>=.5?B:A,fl=s[5]||0;m.celeb=fl&1;m.hold=fl&2?1:0;m.stun=fl&4?1:0;m.wall=!!(fl&8);m.feet=!!(fl&64);m.rs=RS[s[6]||0];
      const dA=(A[10]||0)/100,dB=B?(B[10]||0)/100:dA;m.dive=dA+(dB-dA)*u;const dv=B&&B[10]?B:A;m.diveY=(dv[11]||0)/100;m.diveZ=(dv[12]||0)/100}
    const bb=S.ball,x=a.b,y=b?b.b:x;bb.x=(x[0]+(y[0]-x[0])*u)/100;bb.y=(x[1]+(y[1]-x[1])*u)/100;bb.z=Math.max(0,(x[2]+(y[2]-x[2])*u)/100);bb.vx=(x[3]+(y[3]-x[3])*u)/100;bb.vy=(x[4]+(y[4]-x[4])*u)/100;bb.vz=(x[5]+(y[5]-x[5])*u)/100;
    bb.owner=late.b[6]>=0?late.M[late.b[6]]||null:null;bb.lastTeam=late.b[7];
    S.t=T;S.phase=PH[late.ph]||'play';S.half=late.hf;S.clock=late.ck;S.score[0]=late.sc[0];S.score[1]=late.sc[1];S.goalT=S.phase==='goal'?Math.max(0,a.gt+(a.ph===3?T-a.t:0)):0;S.ctrl=late.c[0]>=0&&late.M[late.c[0]]?late.c[0]:-1;S.ctrl2=late.c[1];
    S.stat.shots[0]=late.st[0];S.stat.shots[1]=late.st[1];S.stat.sot[0]=late.st[2];S.stat.sot[1]=late.st[3];if(S.ctrl>=0)R[S.ctrl].en=late.en[0]/100;
    const pn=late.pn;S.pen=pn?{team:pn[0],taker:pn[1]>=0?late.M[pn[1]]:null,taken:!!pn[2],kt:pn[3],aim:[pn[4]/100,pn[5]/100],go:pn[6]?{}:null,t:pn[7]}:null;
    const d=late.d;S.dead=d?{type:d[0],team:d[1],taker:d[2]>=0?late.M[d[2]]:null,done:!!d[3],t:d[4]+(T-late.t),x:d[5]/100,y:d[6]/100}:null;S.fkAt=late.fk==null?null:late.fk;
    const r=a.rf,q=b&&b.rf?b.rf:r;if(r){const o=S.ref||(S.ref={});o.x=(r[0]+(q[0]-r[0])*u)/100;o.y=(r[1]+(q[1]-r[1])*u)/100;o.vx=r[2]/100;o.vy=r[3]/100;o.face=lerpA(r[4]/1000,q[4]/1000,u);o.spd=Math.hypot(o.vx,o.vy);const l=late.rf||r;o.sig=SIG[l[5]];o.sigTeam=l[6];o.card=l[8]?{up:l[7]<0?null:l[7]/100+(T-late.t),kind:l[8]===2?'red':'yellow'}:null}
    S.ar=a.ar.map((x,i)=>{const y=b&&b.ar[i]?b.ar[i]:x,l=(late.ar&&late.ar[i])||x,o=S.ar[i]||{};o.x=(x[0]+(y[0]-x[0])*u)/100;o.y=(x[1]+(y[1]-x[1])*u)/100;o.vx=x[2]/100;o.face=x[3]/1000;o.flag=l[4]/100;o.flagKind=FLAG[l[5]];o.flagDir=l[6];o.flagT=l[7]<0?null:l[7]/100+(T-late.t);return o});
    S.gone=(late.g||[]).map(g=>({pid:g[0],team:g[1],x:g[2]/100,y:g[3]/100,t:g[4],number:g[5],gk:!!g[6]}));
    return true}
  return {S,push,advance,apply,
    /* what has happened by the moment being drawn (a goal is not announced before the ball is seen to go in) */
    events(){const out=[];while(due.length&&tr!=null&&due[0][1]<=tr+.02)out.push(due.shift()[2]);return out},
    get time(){return tr},get stale(){return stale},get stats(){return {got,under,buffered:buf.length}}}}

/* ---------------------------------------------------------------- the guest's hands, and the host's reading of them */
/* The guest does not know, in the instant he presses, whether his man has the ball: his picture is a little late. So he says
   which button and for how long, and the host — who knows — makes of it what the same press would have been on its own phone:
   a pass or a change of man, a shot or a tackle. A press is a count, not a moment, so one that is lost is made up by the next. */
export function createHandOut(){let q=0,np=0,ns=0,hold=0,pw=0,last='',lastAt=-1e9;
  return {pass(ms){np++;hold=Math.round(ms)},shoot(power){ns++;pw=Math.round(power*100)},
    /* a packet when something changed (ten a second at most) and once a second otherwise, so that silence means gone */
    packet(input,now){const mx=Math.round((input.mx||0)*7)/7,my=Math.round((input.my||0)*7)/7,m={t:'i',q:0,mx:+mx.toFixed(3),my:+my.toFixed(3),sp:input.sprint?1:0,bz:input.busy?1:0,np,hold,ns,pw};if(input.pen)m.pen=[r2(input.pen.y),r2(input.pen.z)];
      const sig=JSON.stringify(m);if((sig===last&&now-lastAt<1000)||now-lastAt<100)return null;last=sig;lastAt=now;m.q=++q;return m}}}
export function createHandIn(){const inp={mx:0,my:0,sprint:false,pass:false,lob:false,shoot:null,tackle:false,sw:false,busy:false,pen:null};let q=0,np=-1,ns=-1,at=-1e9;
  return {input:inp,get last(){return at},
    /* has: does his man have the ball (or is the penalty his) at this instant */
    take(m,now,has){if(!m||m.t!=='i'||m.q<=q)return;q=m.q;at=now;inp.mx=+m.mx||0;inp.my=+m.my||0;inp.sprint=!!m.sp;inp.busy=!!m.bz;inp.pen=m.pen?{y:m.pen[0]/100,z:m.pen[1]/100}:null;
      if(np<0){np=m.np;ns=m.ns;return}
      if(m.np>np){np=m.np;if(has()){if(m.hold>300)inp.lob=true;else inp.pass=true}else inp.sw=true}
      if(m.ns>ns){ns=m.ns;if(has())inp.shoot=Math.min(1,Math.max(.25,(m.pw||0)/100));else inp.tackle=true}},
    /* after a step of the match has read them, the presses are spent */
    spent(){inp.pass=inp.lob=inp.sw=inp.tackle=false;inp.shoot=null},
    quiet(){inp.mx=inp.my=0;inp.sprint=inp.busy=false;inp.pen=null}}}
