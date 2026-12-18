// The match you play, as numbers: assets/play/sim.js with nobody watching. Everything in it runs on a seeded generator, so
// every match here is the same match on every run.
const fs=require('node:fs');const assert=require('node:assert/strict');
(async()=>{const {createSim,PITCH}=await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync('assets/play/sim.js','utf8')).toString('base64'));
  const SLOTS=['GK','DF','DF','DF','DF','MF','MF','MF','FW','FW','FW'];
  const team=(base,name,first)=>({name,players:SLOTS.map((slot,i)=>({pid:first+i,slot,name:name+' '+(i+1),number:i+1,fit:100,at:[0,1,2,3,4,5].map(k=>base+((i*7+k*5)%9)-4+(slot==='FW'&&k===1?6:0)+(slot==='DF'&&k===4?6:0)+(slot==='DF'&&k===1?-12:0))}))});
  const play=(o={})=>{const sim=createSim({teams:[team(o.a||64,'A',100),team(o.b||64,'B',200)],human:o.human==null?-1:o.human,half:o.half||60,seed:o.seed||1}),S=sim.S,ev=[];let steps=0,lim=0;
    while(S.phase!=='full'&&steps++<200000){sim.step(1/60,o.input?o.input(S,sim):undefined);if(S.phase==='half')sim.secondHalf();
      for(const p of S.players){assert.ok(Number.isFinite(p.x+p.y+p.vx+p.vy+p.face),'a player is somewhere');lim=Math.max(lim,Math.abs(p.x)-PITCH.HX,Math.abs(p.y)-PITCH.HY)}
      assert.ok(Number.isFinite(S.ball.x+S.ball.y+S.ball.z),'the ball is somewhere');assert.ok(Math.abs(S.ball.x)<PITCH.HX+4&&Math.abs(S.ball.y)<PITCH.HY+4&&S.ball.z>=0&&S.ball.z<40,'and near the pitch');
      ev.push(...sim.drain())}
    return {sim,S,ev,lim}};

  // ---- a match holds together: it ends, the score is its goals, every restart happens, nobody leaves the ground
  const kinds={},tot=[0,0];let shots=0,passes=0;
  for(let n=0;n<12;n++){const {S,ev,lim}=play({seed:40+n});assert.equal(S.phase,'full');assert.equal(S.half,2);assert.equal(S.clock,5400);assert.ok(lim<3.01,'players stay by the pitch');
    const goals=ev.filter(e=>e.type==='goal');assert.deepEqual([goals.filter(e=>e.team===0).length,goals.filter(e=>e.team===1).length],S.score,'the score is the goals');
    assert.equal(ev.filter(e=>e.type==='half').length,1);assert.equal(ev.filter(e=>e.type==='full').length,1);assert.equal(ev.filter(e=>e.type==='minute').length,90,'ninety minutes are told, one by one');
    for(const e of ev){assert.ok(e.m>=1&&e.m<=90);if(e.type==='dead')kinds[e.kind]=(kinds[e.kind]||0)+1;if(e.type==='goal'&&e.pid!=null)assert.ok(S.players.some(p=>p.pid===e.pid&&p.team===e.team),'a goal is a player\'s of the side that scored');
      if(e.type==='goal'&&e.asst!=null){assert.notEqual(e.asst,e.pid);assert.ok(S.players.some(p=>p.pid===e.asst&&p.team===e.team))}if(e.type==='shot')assert.ok(['save','off','post'].includes(e.sub)&&Number.isFinite(e.fx+e.fy))}
    for(const t of [0,1]){assert.ok(S.stat.sot[t]<=S.stat.shots[t],'on target is never more than shots');assert.ok(S.stat.sot[t]>=S.score[t]-ev.filter(e=>e.type==='goal'&&e.team===t&&e.pid==null).length)}
    tot[0]+=S.score[0];tot[1]+=S.score[1];shots+=S.stat.shots[0]+S.stat.shots[1];passes+=S.stat.passes[0]+S.stat.passes[1]}
  for(const k of ['kickoff','gk','corner'])assert.ok(kinds[k]>0,'restart: '+k);   // two computers hardly ever put the ball over the touchline: that restart has its own check below
  assert.ok(tot[0]+tot[1]>=4&&tot[0]+tot[1]<=60,'goals are scored and it is not basketball: '+tot);assert.ok(shots>=24&&passes>=200,'shots '+shots+', passes '+passes);

  // ---- the same seed is the same match
  const one=play({seed:7}),two=play({seed:7}),three=play({seed:8});const sig=r=>JSON.stringify(r.ev.filter(e=>e.type!=='minute').map(e=>[e.type,e.sub,e.team,e.pid,e.m]));
  assert.equal(sig(one),sig(two));assert.deepEqual(one.S.score,two.S.score);assert.notEqual(sig(one),sig(three));

  // ---- ratings count: the better side wins more, whichever end it defends
  let up=0,down=0;for(let n=0;n<16;n++){const r=play({a:76,b:56,seed:300+n});up+=r.S.score[0];down+=r.S.score[1]}assert.ok(up>down+6,'76 against 56: '+up+':'+down);
  up=0;down=0;for(let n=0;n<16;n++){const r=play({a:56,b:76,seed:300+n});up+=r.S.score[1];down+=r.S.score[0]}assert.ok(up>down+6,'and from the other end: '+up+':'+down);

  // ---- a hand on the controls
  const mk=seed=>{const sim=createSim({teams:[team(66,'A',100),team(64,'B',200)],human:0,half:120,seed}),S=sim.S;const run=(sec,inp)=>{for(let i=0;i<Math.round(sec*60);i++){sim.step(1/60,inp||{});if(inp){inp.pass=inp.lob=inp.sw=inp.tackle=false;inp.shoot=null}}};return {sim,S,run}};
  { const {sim,S,run}=mk(11);run(1.4);assert.equal(S.phase,'play');const c=S.players[S.ctrl];assert.ok(c&&c.team===0&&S.ball.owner===c,'the kick-off is his');assert.equal(S.idle<1.3,true);
    for(const p of S.players)if(p.team===1&&!p.gk){p.x=45;p.y=-30}S.prot=null;const x0=c.x;run(.8,{mx:1,my:0,sprint:true});assert.ok(c.x>x0+3,'the stick moves his man: '+(c.x-x0).toFixed(1));assert.ok(S.ball.owner===c&&Math.abs(S.ball.x-c.x)<.8,'and the ball goes with him');
    const y0=c.y;run(1.2,{mx:0,my:1});assert.ok(c.y>y0+2,'down the screen is toward the near touchline');
    const mate=sim.hint({mx:-1,my:0});assert.ok(mate&&mate.team===0&&mate!==c&&mate.x<c.x,'the stick points at a team-mate behind him');
    run(.05,{mx:-1,my:0,pass:true});assert.equal(S.ball.owner,null);assert.equal(S.ball.kind,'pass');assert.equal(S.ball.passTo,mate);assert.equal(S.ctrl,mate.idx,'the pass takes the control with it');
    run(2.5,{mx:0,my:0,sprint:true});assert.ok(S.ball.owner&&S.ball.owner.team===0||S.stat.passes[0]>=1||S.ball.lastTeam>=0) }
  { // a shot: counted, sent at the goal, and worth more the nearer it is taken
    const from=x=>{let goals=0;for(let n=0;n<24;n++){const {sim,S,run}=mk(60+n);run(1.4);const c=S.players[S.ctrl];for(const p of S.players)if(p.team===1&&!p.gk){p.x=-30;p.y=20}c.x=x;c.y=1;c.vx=c.vy=0;c.face=0;S.prot=null;run(.02,{mx:1,my:.8});
        const before=S.stat.shots[0];run(.02,{mx:1,my:.8,shoot:.7});assert.equal(S.stat.shots[0],before+1);assert.equal(S.ball.kind,'shot');assert.ok(S.ball.vx>10,'it goes at the goal');
        for(let i=0;i<110&&S.phase==='play';i++)sim.step(1/60,{});if(S.score[0]===1)goals++}return goals};
    const near=from(44),far=from(28);assert.ok(near>=14,near+' of 24 from eight metres into the corner');assert.ok(far<=near-6&&far<=14,far+' of 24 from twenty-four metres, '+near+' from eight'); }
  { // without the ball: the same two buttons change his man and make a tackle
    const {sim,S,run}=mk(21);run(1.4);const c=S.players[S.ctrl],o=S.players.find(p=>p.team===1&&p.slot==='MF');S.ball.owner=o;S.ball.last=o;S.ball.lastTeam=1;S.prot=null;o.x=10;o.y=5;run(.4,{mx:.01,my:0});
    const a=S.ctrl;assert.ok(S.players[a].team===0&&!S.players[a].gk);run(.02,{mx:0,my:0,sw:true});assert.notEqual(S.ctrl,a,'another of his men');assert.ok(S.players[S.ctrl].team===0&&!S.players[S.ctrl].gk);
    let won=0;for(let n=0;n<30;n++){const g=mk(900+n),q=g.S;g.run(1.4);const d=q.players.find(p=>p.team===0&&p.slot==='DF'),e=q.players.find(p=>p.team===1&&p.slot==='FW');q.prot=null;q.ball.owner=e;q.ball.last=e;q.ball.lastTeam=1;e.x=0;e.y=10;e.face=Math.PI;e.vx=e.vy=0;d.x=-1.4;d.y=10;d.vx=d.vy=0;q.ctrl=d.idx;q.ctrlLock=3;
      g.sim.step(1/60,{mx:0,my:0,tackle:true});if(q.ball.owner!==e)won++}
    assert.ok(won>=14&&won<=29,'a tackle from the front wins the ball more often than not: '+won+' of 30'); }
  { // nobody at the controls: after a moment his team plays on by itself, and a touch takes his man back
    const {sim,S,run}=mk(33);run(1.4);const c=S.players[S.ctrl];run(1,{});assert.equal(S.ball.owner,c,'a second of nothing and he still waits');run(4,{});assert.ok(S.ball.owner!==c||Math.hypot(c.vx,c.vy)>0||S.ball.kind,'then the ball is played');
    const r=play({human:0,seed:77,input:()=>({})});assert.equal(r.S.phase,'full');assert.ok(r.S.stat.passes[0]>8,'a team left alone still passes: '+r.S.stat.passes[0]); }

  // ---- a goal and whose it is
  { const {sim,S,run}=mk(5);run(1.4);const f=S.players.find(p=>p.team===0&&p.slot==='FW'),m=S.players.find(p=>p.team===0&&p.slot==='MF'),b=S.ball;for(const p of S.players)if(p!==f&&p!==m){p.x=-40;p.y=p.team?25:-25}
    S.prot=null;b.owner=null;b.assist={p:m,t:S.t};b.kicker=f;b.last=f;b.lastTeam=0;b.kind='shot';S.shot={team:0,p:f,t:S.t,x:40,y:0};b.x=51;b.y=1;b.z=.4;b.vx=20;b.vy=0;b.vz=0;f.x=40;f.y=0;m.x=30;m.y=5;
    run(.3);const g=sim.drain().find(e=>e.type==='goal');assert.ok(g,'over the line between the posts');assert.equal(g.team,0);assert.equal(g.pid,f.pid);assert.equal(g.asst,m.pid,'the man who gave him the ball');assert.deepEqual(S.score,[1,0]);assert.equal(S.phase,'goal');
    run(3);assert.equal(S.phase,'dead');assert.equal(S.dead.type,'kickoff');assert.equal(S.dead.team,1,'the side that conceded kicks off');run(1);assert.equal(S.phase,'play');assert.equal(S.ball.lastTeam,1);
    for(const p of S.players)if(!p.gk)assert.ok(p.team===0?p.x<=.6:p.x>=-.6,'everybody began in his own half'); }
  { const {sim,S,run}=mk(6);run(1.4);const b=S.ball;for(const p of S.players)if(!p.gk){p.x=-20;p.y=30}S.prot=null;b.owner=null;b.kind=null;b.x=51;b.y=5.5;b.z=0;b.vx=18;b.vy=0;b.last=S.players.find(p=>p.team===0&&p.slot==='FW');b.lastTeam=0;run(.3);
    assert.deepEqual(S.score,[0,0],'wide of the post is no goal');assert.equal(S.phase,'dead');assert.equal(S.dead.type,'gk');assert.equal(S.dead.team,1);
    const k=mk(6);k.run(1.4);const c=k.S.ball;for(const p of k.S.players)if(!p.gk){p.x=-20;p.y=30}k.S.prot=null;c.owner=null;c.kind=null;c.x=51;c.y=5.5;c.z=0;c.vx=18;c.vy=0;c.last=k.S.players.find(p=>p.team===1&&p.slot==='DF');c.lastTeam=1;k.run(.3);assert.equal(k.S.dead.type,'corner','off a defender it is a corner');assert.equal(k.S.dead.team,0);assert.equal(k.S.stat.corners[0],1);
    const t=mk(6);t.run(1.4);const d=t.S.ball;for(const p of t.S.players)if(!p.gk){p.x=-20;p.y=-30}t.S.prot=null;d.owner=null;d.kind=null;d.x=10;d.y=33.5;d.z=0;d.vx=0;d.vy=12;d.last=t.S.players.find(p=>p.team===0&&p.slot==='MF');d.lastTeam=0;t.run(.3);assert.equal(t.S.dead.type,'throw');assert.equal(t.S.dead.team,1,'the ball back in goes to the other side'); }
  { // the keeper: a shot at him from eighteen metres is his
    let saved=0;for(let n=0;n<12;n++){const {sim,S,run}=mk(200+n);run(1.4);const f=S.players.find(p=>p.team===0&&p.slot==='FW'),b=S.ball,gk=S.players.find(p=>p.team===1&&p.gk);for(const p of S.players)if(p!==f&&!p.gk){p.x=-30;p.y=28}
      S.prot=null;b.owner=null;b.kicker=f;b.last=f;b.lastTeam=0;b.kind='shot';S.shot={team:0,p:f,t:S.t,x:34,y:0};b.x=34.5;b.y=0;b.z=0;b.vx=24;b.vy=.8;b.vz=3;gk.x=50;gk.y=0;f.x=34;f.y=0;f.noOwn=.5;run(1.2);
      const e=sim.drain();if(e.some(x=>x.type==='shot'&&x.sub==='save'&&x.gk===gk.pid))saved++;assert.deepEqual(S.score,[0,0])}
    assert.ok(saved>=11,'saved '+saved+' of 12'); }
  // ---- the eleven can change at the break
  { const {sim,S,run}=mk(9);const list=team(66,'A',100).players;list[10]={pid:777,slot:'FW',name:'מחליף',number:19,fit:100,at:[80,80,70,75,40,60]};sim.setTeam(0,list);assert.equal(S.players.length,22);assert.ok(S.players.some(p=>p.pid===777&&p.team===0));assert.ok(!S.players.some(p=>p.pid===110));run(3);assert.equal(S.phase,'play'); }
  console.log('play sim: a whole match holds together, the same seed is the same match, ratings count at both ends, the stick, the pass, the shot, the tackle and the change of man, a team left alone plays on, goals and whose they are, goal kick, corner, ball back in, the keeper, a changed eleven passed; errors []');
})().catch(e=>{console.error(e);process.exit(1)});
