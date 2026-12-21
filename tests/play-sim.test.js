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
    run(.03,{mx:-1,my:0,pass:true});assert.ok(c.wind&&c.wind.kind==='pass'&&c.wind.dur>=.06&&c.wind.dur<=.14,'the leg goes back before the ball goes');assert.equal(S.ball.owner,c,'and the ball is still his');const face0=c.face;
    run(.2,{mx:-1,my:0});assert.equal(c.wind,null);assert.equal(S.ball.owner,null);assert.equal(S.ball.kind,'pass');assert.equal(S.ball.passTo,mate);assert.equal(S.ctrl,mate.idx,'the pass takes the control with it');
    run(2.5,{mx:0,my:0,sprint:true});assert.ok(S.ball.owner&&S.ball.owner.team===0||S.stat.passes[0]>=1||S.ball.lastTeam>=0) }
  { // a shot: counted, sent at the goal, and worth more the nearer it is taken
    const from=x=>{let goals=0;for(let n=0;n<24;n++){const {sim,S,run}=mk(60+n);run(1.4);const c=S.players[S.ctrl];for(const p of S.players)if(p.team===1&&!p.gk){p.x=-30;p.y=20}c.x=x;c.y=1;c.vx=c.vy=0;c.face=0;S.prot=null;run(.02,{mx:1,my:.8});
        const before=S.stat.shots[0];run(.02,{mx:1,my:.8,shoot:.7});assert.ok(c.wind&&c.wind.kind==='shot','a shot is wound up');assert.equal(S.stat.shots[0],before,'and is not a shot until the foot arrives');run(.24,{mx:1,my:.8});assert.equal(S.stat.shots[0],before+1);assert.equal(S.ball.kind,'shot');assert.ok(S.ball.vx>10,'it goes at the goal');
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

  // ---- a kick takes a moment: the leg goes back before the ball goes, which is what lets a picture show a man striking it
  { let kicks=0,bare=0,short=9,long=0,robbed=0,kinds={},thr=0;
    for(const seed of [21,22,23]){const sim=createSim({teams:[team(64,'A',100),team(64,'B',200)],human:-1,half:90,seed}),S=sim.S,b=S.ball,wasWind=new Map();
      for(let i=0;i<200000&&S.phase!=='full';i++){for(const p of S.players)wasWind.set(p,p.wind?p.wind.kind:null);sim.step(1/60);if(S.phase==='half')sim.secondHalf();
        for(const p of S.players){if(wasWind.get(p)&&!p.wind&&b.owner!==p&&p.hit>.43)robbed++;if(p.wind)kinds[p.wind.kind]=1;
          if(p.kickT>.315){const k=wasWind.get(p);if(k){kicks++;const d=S.t-p.kid;if(k==='throwin'){thr=Math.max(thr,d)}else{short=Math.min(short,d);long=Math.max(long,d)}}else bare++}}}}   // kickT is set in the frame the ball leaves his foot (a throw-in takes the arms longer, and is not a kick)
    assert.ok(kicks>180,'a match is full of kicks: '+kicks);assert.equal(bare,0,'and no ball leaves a foot that was not drawn back first');assert.ok(short>=.07&&long<=.3&&thr<=.42,'for between '+short.toFixed(2)+' and '+long.toFixed(2)+' of a second');
    assert.equal(robbed,0,'and nobody is robbed by the computer with his leg back: until now the ball had gone in that instant');assert.ok(kinds.pass&&kinds.shot&&(kinds.punt||kinds.throw),'passes, shots and a keeper\'s kick: '+Object.keys(kinds)) }
  { /* a keeper sets himself while a shot is wound up (he would gain a metre on every shot otherwise), and the coach's own man can still win the ball from a man whose leg is back */
    let slower=0,n=0;for(let k=0;k<24;k++){const {sim,S,run}=mk(3000+k);run(1.4);const c=S.players[S.ctrl],gk=S.players.find(p=>p.team===1&&p.gk);for(const p of S.players)if(p.team===1&&!p.gk){p.x=-30;p.y=20}c.x=52.5-14;c.y=(k%5-2)*2.5;c.vx=c.vy=0;c.face=0;S.prot=null;run(.6,{mx:1,my:0});
      const v0=Math.hypot(gk.vx,gk.vy);run(.02,{mx:1,my:0,shoot:.6});if(!c.wind)continue;while(c.wind)sim.step(1/60,{});n++;if(v0>1.2&&Math.hypot(gk.vx,gk.vy)<v0*.8)slower++;else if(v0<=1.2)n--}
    assert.ok(n>=8&&slower>=n-1,'the keeper stops coming while the leg is back: '+slower+' of '+n);
    const during=his=>{let tried=0,won=0,n=0;for(let k=0;k<60;k++){const g=mk(700+k),q=g.S;g.run(1.4);const d=q.players.find(p=>p.team===0&&p.slot==='DF'),other=q.players.find(p=>p.team===0&&p.slot==='FW'),e=q.players.find(p=>p.team===1&&p.slot==='FW'),m8=q.players.find(p=>p.team===1&&p.slot==='MF');
        for(const p of q.players)if(p.team===0&&!p.gk){p.x=-40;p.y=-30}q.prot=null;q.ball.owner=e;q.ball.last=e;q.ball.lastTeam=1;e.x=0;e.y=10;e.face=Math.PI;e.vx=e.vy=0;e.think=0;m8.x=-12;m8.y=10;q.ctrl=(his?d:other).idx;q.ctrlLock=3;
        for(let i=0;i<4&&!e.wind;i++)g.sim.step(1/60,{mx:0,my:0});if(!e.wind)continue;n++;d.x=q.ball.x-.2;d.y=q.ball.y;d.vx=d.vy=0;d.tackleCd=0;d.stun=0;d.tk=0;g.sim.step(1/60,{mx:0,my:0});if(d.tk>0){tried++;if(e.hit>0)won++}}return {n,tried,won}};
    const mine=during(true),theirs=during(false);assert.ok(mine.n>=12&&mine.tried>=mine.n-2&&mine.won>=3,'the coach\'s man still goes for a ball whose owner is winding up, and wins some: '+JSON.stringify(mine));
    assert.equal(theirs.tried,0,'a man of the computer\'s does not: '+JSON.stringify(theirs)) }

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
  // ---- help for the hands (cfg.assist). The owner played a match on his phone and did not get over the half-way line: fingers
  // on glass are not the scripted hand this was first tuned with. The stand-in here is a beginner's thumb: it decides twice a
  // second, a quarter of a second late and some thirty degrees off, seldom sprints, shoots from too far and chases the ball.
  { const {rng}=await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync('assets/play/sim.js','utf8')).toString('base64'));
    const thumb=seed=>{const R=rng(seed*7919+13),g=()=>(R()+R()+R()+R()-2)*.87;let next=0,cur={mx:0,my:0,sprint:false},queue=[];
      return S=>{const out={mx:cur.mx,my:cur.my,sprint:cur.sprint};while(queue.length&&queue[0].t<=S.t){const a=queue.shift();if(a.set){cur=a.set;out.mx=cur.mx;out.my=cur.my;out.sprint=cur.sprint}if(a.pass)out.pass=true;if(a.shoot!=null)out.shoot=a.shoot;if(a.tackle)out.tackle=true;if(a.sw)out.sw=true}
        if(S.t>=next&&S.phase==='play'){next=S.t+.32+R()*.25;const c=S.players[S.ctrl],b=S.ball;if(!c)return out;const a={t:S.t+.22};
          if(b.owner===c){const ang=Math.atan2(-c.y*.3,52.5-c.x)+g()*.5,dist=Math.hypot(52.5-c.x,c.y);a.set={mx:Math.cos(ang),my:Math.sin(ang),sprint:R()<.25};let near=99;for(const q of S.players)if(q.team===1&&q.x-c.x>-1)near=Math.min(near,Math.hypot(q.x-c.x,q.y-c.y));
            if(dist<20){if(R()<.55)a.shoot=.4+R()*.5}else if(near<5){if(R()<.45)a.pass=true}else if(R()<.12)a.pass=true;if(R()<.08)a.set={mx:0,my:0,sprint:false}}
          else{const t=b.owner&&b.owner.team===1?b.owner:b,ang=Math.atan2(t.y-c.y,t.x-c.x)+g()*.4;a.set={mx:Math.cos(ang),my:Math.sin(ang),sprint:R()<.4};if(b.owner&&b.owner.team===1&&Math.hypot(b.owner.x-c.x,b.owner.y-c.y)<2.6&&R()<.5)a.tackle=true;if(R()<.06)a.sw=true;if(R()<.12||(b.owner&&b.owner.team===0))a.set={mx:0,my:0,sprint:false}}
          queue.push(a)}return out}};
    const season=(assist,n,hand)=>{const r={gf:0,ga:0,opp:0,T:0,third:0,sf:0,sa:0,sig:''};for(let k=0;k<n;k++){const sim=createSim({teams:[team(64,'A',100),team(64,'B',200)],human:0,half:90,seed:700+k,assist,kickoff:k%2}),S=sim.S,h=hand?hand(k+1):()=>({});let was=false,steps=0;
        while(S.phase!=='full'&&steps++<200000){sim.step(1/60,h(S));if(S.phase==='half')sim.secondHalf();if(S.phase!=='play'){sim.drain();continue}r.T++;const b=S.ball,o=b.owner?b.owner.team:-1;if(b.x>0)r.opp++;const in3=o===0&&b.x>17.5;if(in3&&!was)r.third++;was=in3||(was&&o!==1&&b.x>10);r.sig+=sim.drain().filter(e=>e.type!=='minute').map(e=>e.type[0]+(e.team||0)+e.m).join('')}
        r.gf+=S.score[0];r.ga+=S.score[1];r.sf+=S.stat.shots[0];r.sa+=S.stat.shots[1]}r.opp=r.opp/r.T;return r};
    const bare=season(0,16,thumb),help=season(.7,16,thumb);
    assert.ok(bare.opp<.3&&bare.sf<=4&&bare.ga>=bare.gf+30,'without help a beginner does not get out of his half: '+JSON.stringify(bare));   // what the owner reported
    assert.ok(help.opp>.5,'with help most of the match is in the other half: '+help.opp.toFixed(2));assert.ok(help.third>=bare.third*6&&help.third>=100,'he reaches the last third: '+help.third+' against '+bare.third);
    assert.ok(help.sf>=24&&help.gf>=5,'and shoots and scores: '+help.sf+' shots, '+help.gf+' goals');assert.ok(help.ga*3<bare.ga&&help.ga<=help.gf+8,'and his team defends: '+help.ga+' conceded against '+bare.ga);
    assert.ok(help.gf<=24&&help.ga>=2,'it is still a match: '+help.gf+':'+help.ga);
    assert.equal(season(.7,5,thumb).sig,season(.7,5,thumb).sig,'the same seed and the same hands are the same match, with help too');
    // nobody at the controls gets nothing: a phone put down is the computer's own team, whatever the number says
    assert.equal(season(.95,5,null).sig,season(0,5,null).sig,'help is for hands that are there');
    const watch=a=>{const sim=createSim({teams:[team(64,'A',100),team(64,'B',200)],human:-1,half:60,seed:77,assist:a}),S=sim.S;let n=0;while(S.phase!=='full'&&n++<100000){sim.step(1/60);if(S.phase==='half')sim.secondHalf()}return JSON.stringify([S.score,S.stat])};
    assert.equal(watch(.9),watch(0),'and a match nobody plays has none');
    const mh=(seed,assist,kickoff)=>{const sim=createSim({teams:[team(66,'A',100),team(64,'B',200)],human:0,half:120,seed,assist,kickoff:kickoff||0}),S=sim.S;const run=(sec,inp)=>{for(let i=0;i<Math.round(sec*60);i++){sim.step(1/60,inp||{});if(inp){inp.pass=inp.lob=inp.sw=inp.tackle=false;inp.shoot=null}}};return {sim,S,run}};
    // defending: the other side kicks off, and the thumb points at whoever has the ball, refreshed twice a second. A man sent
    // straight at where the runner was is always a step behind him; with help he takes a defender's line and keeps it
    const defend=assist=>{let shots=0,regain=0;for(let n=0;n<60;n++){const {sim,S}=mh(900+n,assist,1);let cur={mx:0,my:0},next=0,done=false,t0=null;for(let i=0;i<3600&&!done;i++){const c=S.players[S.ctrl];if(S.phase==='play'&&c&&S.t>=next){next=S.t+.45;const t=S.ball.owner&&S.ball.owner.team===1?S.ball.owner:S.ball,d=Math.hypot(t.x-c.x,t.y-c.y)||1;cur={mx:(t.x-c.x)/d,my:(t.y-c.y)/d,sprint:true}}
          sim.step(1/60,Object.assign({},cur));if(S.phase!=='play'){if(t0!=null)done=true;continue}if(t0==null)t0=S.t;if(S.stat.shots[1]){shots++;done=true}else if(S.ball.owner&&S.ball.owner.team===0&&S.t-t0>.5){regain++;done=true}}}return {shots,regain}};
    const d0=defend(0),d1=defend(.7);assert.ok(d0.shots>=20,'chasing the ball lets them through: '+JSON.stringify(d0));assert.ok(d1.shots<=6&&d1.regain>=50,'with help the ball is won back: '+JSON.stringify(d1));
    // a tap on the button from ten metres, after a run at goal: it used to be a back-pass into the keeper's arms
    const tap=assist=>{let g=0;for(let n=0;n<60;n++){const {sim,S,run}=mh(3000+n,assist);run(1.4);const c=S.players[S.ctrl];for(const p of S.players)if(p.team===1&&!p.gk){p.x=-30;p.y=20}c.x=52.5-12;c.y=(n%5-2)*2.5;c.vx=c.vy=0;c.face=0;S.prot=null;run(.5,{mx:1,my:0});run(.02,{mx:1,my:0,shoot:.25});for(let i=0;i<150&&S.phase==='play';i++)sim.step(1/60,{});if(S.score[0])g++}return g};
    const t0=tap(0),t1=tap(.7);assert.ok(t0<=10,'a tap without help: '+t0+' of 60');assert.ok(t1>=26&&t1<=50,'a tap with help is a shot at the open side: '+t1+' of 60');
    // a pass on its way to his man is met, whatever the stick still says from the man before
    const meetIt=assist=>{let got=0,n0=0;for(let n=0;n<30;n++){const {sim,S,run}=mh(40+n,assist);run(1.4);for(const p of S.players)if(p.team===1&&!p.gk){p.x=45;p.y=-30}S.prot=null;run(.3,{mx:-1,my:0});if(!sim.hint({mx:-1,my:0}))continue;run(.03,{mx:-1,my:0,pass:true});run(.2,{mx:-1,my:0});const to=S.ball.passTo;if(!to)continue;n0++;
        run(1.5,{mx:Math.sign(to.x-S.ball.x)||1,my:0});if(S.ball.owner===to)got++}return [got,n0]};
    const m0=meetIt(0),m1=meetIt(.7);assert.ok(m1[1]>=20&&m1[0]>=m1[1]-2,'the pass is met: '+m1);assert.ok(m0[0]<=m0[1]/3,'without help the stick takes him away from it: '+m0);
    // a change of man: the thumb has not moved, so the new man goes on with what he was doing; a new direction is an order
    { const set=()=>{const g=mh(21,.7),o=g.S.players.find(p=>p.team===1&&p.slot==='MF');g.run(1.4);g.S.ball.owner=o;g.S.ball.last=o;g.S.ball.lastTeam=1;g.S.prot=null;o.x=10;o.y=5;g.run(.4,{mx:0,my:-1});const was=g.S.ctrl;g.run(.02,{mx:0,my:-1,sw:true});assert.notEqual(g.S.ctrl,was);return g};
      const a=set();a.run(.2,{mx:0,my:-1});assert.equal(a.S.players[a.S.ctrl].manual,false,'for a moment the new man is still the team\'s');a.run(.5,{mx:0,my:-1});assert.equal(a.S.players[a.S.ctrl].manual,true,'then the stick is his');
      const b=set();b.run(.05,{mx:0,my:1});assert.equal(b.S.players[b.S.ctrl].manual,true,'a thumb that moves is obeyed at once') }
    // his man keeps the ball in a challenge more often, and is no faster than the men who chase him
    const keep=assist=>{let kept=0;for(let n=0;n<80;n++){const {S,run}=mh(1900+n,assist);run(1.4);const c=S.players[S.ctrl],d=S.players.find(p=>p.team===1&&p.slot==='DF');for(const p of S.players)if(p.team===1&&!p.gk&&p!==d){p.x=45;p.y=-30}S.prot=null;c.x=0;c.y=10;c.vx=c.vy=0;c.face=0;c.shield=0;d.x=6;d.y=10;d.vx=d.vy=0;run(2.2,{mx:1,my:0});if(S.ball.owner===c)kept++}return kept};
    const k0=keep(0),k1=keep(.7);assert.ok(k1>=k0+8&&k1<80,'a challenge: kept '+k1+' of 80 with help, '+k0+' without');
    { const {S,run}=mh(11,.95);run(1.4);const c=S.players[S.ctrl];for(const p of S.players)if(p.team===1&&!p.gk){p.x=45;p.y=-30}S.prot=null;run(1.5,{mx:1,my:0,sprint:true});assert.ok(Math.hypot(c.vx,c.vy)<c.vmax*.97,'with the ball he is slower than a free runner at any help: '+(Math.hypot(c.vx,c.vy)/c.vmax).toFixed(2)) } }

  // ---------------- the laws of the game ----------------
  // Fouls and cards, free kicks and the wall, the penalty, offside, the throw-in by hand, the ball played back to a keeper,
  // and a referee with two assistants. foul(by,on,{lunge,behind,late,card}) is the referee seeing one, sim.award a restart.
  const laws=(o={})=>{const sim=createSim(Object.assign({teams:[team(64,'A',100),team(64,'B',200)],human:-1,half:120,seed:5},o)),S=sim.S,ev=[];
    const run=(sec,inp)=>{for(let i=0;i<Math.round(sec*60);i++){sim.step(1/60,inp||{});if(inp){inp.pass=inp.lob=inp.sw=inp.tackle=false;inp.shoot=null}ev.push(...sim.drain())}},P=pid=>S.players.find(p=>p.pid===pid);
    const until=(f,max=12)=>{let n=0;while(!f()&&n++<max*60){sim.step(1/60,{});ev.push(...sim.drain())}return f()};run(2);ev.length=0;
    return {sim,S,ev,run,P,until,foul:(...a)=>{sim.foul(...a);ev.push(...sim.drain())},award:(...a)=>{sim.award(...a);ev.push(...sim.drain())}}};
  const far=(S,x,y,team)=>Math.min(...S.players.filter(p=>p.team===team).map(p=>Math.hypot(p.x-x,p.y-y)));
  { // a whole match under the laws: what is whistled is counted, every card is somebody's, nobody plays on after a red
    let fouls=0,cards=0,adv=0,pens=0,fks=0,reds=0,longest=0,lateF=0;const sides=[0,0];
    for(let n=0;n<24;n++){const sim=createSim({teams:[team(64,'A',100),team(64,'B',200)],human:-1,half:180,seed:300+n}),S=sim.S,ev=[];let st=0,stop=0;
      while(S.phase!=='full'&&st++<400000){sim.step(1/60);if(S.phase==='half')sim.secondHalf();ev.push(...sim.drain());if(S.phase==='dead'||(S.pen&&!S.pen.taken)){stop++;longest=Math.max(longest,stop)}else stop=0;
        for(const r of [S.ref,S.ar[0],S.ar[1]])assert.ok(Number.isFinite(r.x+r.y),'the referee and his assistants are somewhere');assert.ok(Math.abs(S.ref.x)<=PITCH.HX&&Math.abs(S.ref.y)<=PITCH.HY,'he stays on the pitch');
        assert.ok(Math.abs(S.ar[0].y)>PITCH.HY&&Math.abs(S.ar[1].y)>PITCH.HY&&S.ar[0].x>=-.01&&S.ar[1].x<=.01,'they stay on their touchlines, each in his half')}
      const F=ev.filter(e=>e.type==='foul'),C=ev.filter(e=>e.type==='card'),yel={};assert.equal(F.length,S.stat.fouls[0]+S.stat.fouls[1]);fouls+=F.length;lateF+=F.filter(e=>e.late).length;sides[0]+=S.stat.fouls[0];sides[1]+=S.stat.fouls[1];
      for(const e of F){assert.notEqual(e.team,e.onTeam,'a foul is on a man of the other side');assert.ok(Math.abs(e.x)<=PITCH.HX&&Math.abs(e.y)<=PITCH.HY)}
      for(const e of C){cards++;if(e.kind==='yel'){yel[e.pid]=(yel[e.pid]||0)+1;assert.ok(yel[e.pid]<=2,'nobody sees three yellows');assert.equal(!!e.second,yel[e.pid]===2)}else reds++}
      const off=ev.filter(e=>e.type==='off');assert.equal(off.length,C.filter(e=>e.kind==='red').length,'whoever is shown red leaves');for(const e of off)assert.ok(!S.players.some(p=>p.pid===e.pid),'and is not on the pitch at the end');
      assert.equal(S.players.length,22-off.length);S.players.forEach((p,i)=>assert.equal(p.idx,i));for(const t of [0,1]){assert.equal(S.players.filter(p=>p.team===t&&p.gk).length,1,'a side always has one keeper');assert.equal(S.stat.red[t],off.filter(e=>e.team===t).length);assert.equal(S.stat.yel[t],C.filter(e=>e.kind==='yel'&&e.team===t).length)}
      const dead=ev.filter(e=>e.type==='dead');adv+=ev.filter(e=>e.type==='adv').length;pens+=dead.filter(e=>e.kind==='pen').length;fks+=dead.filter(e=>e.kind==='fk').length;
      assert.equal(dead.filter(e=>e.kind==='pen').length,ev.filter(e=>e.type==='penalty').length);assert.equal(S.stat.pens[0]+S.stat.pens[1],ev.filter(e=>e.type==='penalty').length)}
    assert.ok(fouls>=96&&fouls<=260,'a match has its fouls, and is not all fouls: '+fouls+' in 24');assert.ok(cards>=10&&cards<=60,'some of them are booked: '+cards);assert.ok(reds<=5,'a red card is rare: '+reds);
    assert.ok(adv>=2&&lateF>=6,'advantage is played ('+adv+') and some challenges come late ('+lateF+')');assert.ok(fks+pens+adv>=fouls-2&&fks>=fouls*.7,'every foul is a free kick, a penalty or play going on: '+[fouls,fks,pens,adv]);
    assert.ok(Math.abs(sides[0]-sides[1])<fouls*.3,'both ends are refereed alike: '+sides);assert.ok(longest<60*8.5,'no stoppage is long: '+(longest/60).toFixed(1)+' s');
    const off=createSim({teams:[team(64,'A',100),team(64,'B',200)],human:-1,half:90,seed:300,fouls:false}),So=off.S;let n=0,k=0;while(So.phase!=='full'&&n++<200000){off.step(1/60);if(So.phase==='half')off.secondHalf();k+=off.drain().filter(e=>e.type==='foul'||e.type==='card').length}assert.equal(k,0,'and with the laws off nothing is whistled') }
  { // a foul in a side's own third: the whistle, a free kick where it happened, the other side ten yards off, the fouled man gets up
    const {sim,S,ev,run,P,until,foul,award}=laws();const c=P(204),d=P(108),b=S.ball;c.x=30;c.y=6;d.x=29.4;d.y=6;b.owner=c;b.last=c;b.lastTeam=1;foul(108,204,{card:null});
    assert.equal(S.phase,'dead');assert.equal(S.dead.type,'fk');assert.equal(S.dead.team,1);assert.ok(Math.abs(S.dead.x-30)<.6&&Math.abs(S.dead.y-6)<.6);assert.ok(c.down>1,'he is on the ground');const f=ev.find(e=>e.type==='foul');assert.ok(f&&f.pid===108&&f.on===204&&f.team===0&&f.onTeam===1);assert.equal(S.stat.fouls[0],1);
    assert.ok(until(()=>S.phase==='play',6),'it is taken');const tk=b.owner;assert.ok(tk&&tk.team===1&&tk.rs==='fk'&&tk.fk&&!tk.fk.ind);assert.ok(Math.hypot(b.x-30,b.y-6)<1.2,'from where it happened');assert.ok(far(S,b.x,b.y,0)>=9.1,'nobody of the other side within 9.15 m: '+far(S,b.x,b.y,0).toFixed(2));
    for(const p of S.players)assert.ok(Math.abs(p.x)<=PITCH.HX+1&&Math.abs(p.y)<=PITCH.HY+1,'and nobody was pushed off the pitch to make room');run(3);assert.equal(c.down,0);assert.ok(ev.some(e=>e.type==='dead'&&e.kind==='fk'&&e.team===1&&!e.ind)) }
  { // a yellow, a second yellow, and ten men; the ball he was to take goes to another; a keeper sent off gives his gloves away
    const {sim,S,ev,run,P,until,foul,award}=laws();const c=P(204),d=P(103),b=S.ball,set=()=>{c.x=30;c.y=6;c.down=0;c.stun=0;d.x=29.4;d.y=6;b.owner=c;b.last=c;b.lastTeam=1;S.phase='play';S.dead=null};
    set();foul(103,204,{card:'yel'});assert.equal(d.yel,1);let cd=ev.filter(e=>e.type==='card');assert.deepEqual(cd.map(e=>[e.kind,e.pid,!!e.second]),[['yel',103,false]]);assert.equal(S.ref.card.pid,103,'the referee goes to him with it');run(4);assert.equal(S.players.length,22);
    set();ev.length=0;foul(103,204,{card:'yel'});cd=ev.filter(e=>e.type==='card');assert.deepEqual(cd.map(e=>[e.kind,!!e.second]),[['yel',true],['red',true]],'a second yellow is a red');assert.equal(S.players.length,22,'he is still there while it is shown');assert.ok(until(()=>S.ref.card&&S.ref.card.up>0,3),'the referee goes to him and holds it up');assert.equal(S.players.length,22);assert.equal(S.phase,'dead','and the ball stays dead meanwhile');run(4);
    assert.equal(S.players.length,21);assert.ok(!P(103));assert.ok(ev.some(e=>e.type==='off'&&e.pid===103&&e.team===0));assert.equal(S.gone.length,1);assert.equal(S.gone[0].pid,103);S.players.forEach((p,i)=>assert.equal(p.idx,i));assert.deepEqual(S.stat.red,[1,0]);assert.deepEqual(S.stat.yel,[2,0]);
    set();const gk=S.players.find(p=>p.team===0&&p.gk);d.x=-40;ev.length=0;gk.x=29.4;gk.y=6;foul(gk.pid,204,{card:'red'});run(5.5);const g2=S.players.filter(p=>p.team===0&&p.gk);assert.equal(g2.length,1,'somebody takes the gloves');assert.notEqual(g2[0].pid,gk.pid);assert.ok(ev.some(e=>e.type==='keeper'&&e.pid===g2[0].pid));
    for(let k=0;k<6;k++){const v=S.players.find(p=>p.team===0&&!p.gk);set();v.x=29.4;v.y=6;foul(v.pid,204,{card:'red'});run(5.5)}assert.equal(S.players.filter(p=>p.team===0).length,7,'a side is never left with fewer than seven');
    let n=0;while(S.phase!=='full'&&n++<200000){sim.step(1/60);if(S.phase==='half')sim.secondHalf();for(const p of S.players)assert.ok(Number.isFinite(p.x+p.y))}assert.equal(S.phase,'full','and seven play the match out') }
  { // the wall: its men between the ball and the near post, 9.15 m away, the keeper on his line and to the other side
    const {sim,S,ev,run,P,until,foul,award}=laws({seed:8});award('fk',0,52.5-20,3);assert.ok(until(()=>S.wall&&S.dead&&S.dead.set,5));const W=S.wall;assert.equal(W.team,1);assert.equal(W.men.length,4,'four men from twenty metres');assert.equal(W.near,1);
    for(const [x,y] of W.slots){const d=Math.hypot(x-32.5,y-3);assert.ok(d>8.9&&d<9.5,'a slot is 9.15 m from the ball: '+d.toFixed(2));assert.ok(x>32.5)}
    until(()=>S.phase==='play',5);for(let i=0;i<W.men.length;i++)assert.ok(Math.hypot(W.men[i].x-W.slots[i][0],W.men[i].y-W.slots[i][1])<1.2&&W.men[i].wall,'the men are in it');const gk=S.players.find(p=>p.team===1&&p.gk);assert.ok(gk.x>50.5,'the keeper is on his line: '+gk.x.toFixed(1));assert.ok(gk.y<.3,'on the side the wall does not cover');
    assert.ok(S.ball.owner.fk.shoot,'and the side\'s best striker stands over it');assert.equal(S.ball.owner.pid,[...S.players].filter(p=>p.team===0&&!p.gk).sort((a,z)=>z.sho-a.sho)[0].pid);
    // what comes of free kicks from there: some are blocked, some saved, a few go in
    const r={shot:0,goal:0,save:0,block:0};for(let k=0;k<120;k++){const g=laws({seed:4000+k});g.award('fk',k%2,(k%2?-1:1)*(52.5-20),k%3-1);let kicked=false,out=null,hit=false;
      for(let i=0;i<60*12&&!out;i++){g.sim.step(1/60);const b=g.S.ball;if(!kicked&&g.S.shot&&g.S.shot.fk)kicked=true;if(kicked&&b.last&&b.last.wall)hit=true;for(const e of g.sim.drain()){if(e.type==='goal'&&e.fk)out='goal';else if(e.type==='shot'&&e.fk)out=e.sub}if(!out&&kicked&&(b.owner||b.kind!=='shot'))out=hit?'block':'other';if(!kicked&&g.S.phase==='play'&&b.kind==='pass')out='pass'}
      if(kicked){r.shot++;if(out==='goal')r.goal++;if(out==='save')r.save++;if(out==='block')r.block++}}
    assert.ok(r.shot>=80,'from twenty metres it is usually a shot: '+r.shot);assert.ok(r.goal>=3&&r.goal<=r.shot*.22,'a few go in: '+JSON.stringify(r));assert.ok(r.block>=r.shot*.08&&r.save>=r.shot*.2,'the wall and the keeper have their share: '+JSON.stringify(r)) }
  { // a penalty: a foul in the box, the ball on the spot, everybody but the two of them outside the box and the arc
    const {sim,S,ev,run,P,until,foul,award}=laws({seed:9});const c=P(108),d=P(203),b=S.ball;c.x=45;c.y=3;d.x=45.6;d.y=3;b.owner=c;b.last=c;b.lastTeam=0;foul(203,108,{card:null});
    assert.equal(S.dead.type,'pen');assert.equal(S.dead.team,0);assert.ok(ev.some(e=>e.type==='penalty'&&e.team===0&&e.by===203&&e.on===108));assert.equal(S.stat.pens[0],1);assert.ok(until(()=>S.pen,7));const Pn=S.pen,tk=Pn.taker,gk=Pn.gk;
    assert.ok(Math.abs(b.x-41.5)<.01&&Math.abs(b.y)<.01,'the ball is on the spot, eleven metres out');assert.equal(b.owner,null);assert.equal(tk.team,0);assert.ok(gk.team===1&&gk.gk&&Math.abs(gk.x-52.2)<.6&&Math.abs(gk.y)<.6,'the keeper is on his line');
    assert.ok(Math.hypot(tk.x-41.5,tk.y)>2.6,'the taker stands off the ball for his run');for(const p of S.players)if(p!==tk&&p!==gk){assert.ok(p.x<36.2||Math.abs(p.y)>20,'outside the box: '+p.x.toFixed(1)+','+p.y.toFixed(1));assert.ok(Math.hypot(p.x-41.5,p.y)>=9.1,'and the arc')}
    const x0=tk.x;assert.ok(until(()=>Pn.taken,5),'it is taken');assert.ok(Math.hypot(tk.x-41.5,tk.y)<1.1&&tk.x>x0+1.5,'after a run-up');assert.ok(gk.diveSet,'and the keeper has gone');run(.1);assert.ok(b.vx>15,'at goal');
    // what comes of penalties: about three in four
    const r={goal:0,save:0,off:0,post:0};for(let k=0;k<400;k++){const g=laws({seed:6000+k}),tm=k%2;g.award('pen',tm,(tm?-1:1)*41.5,0);let out=null;for(let i=0;i<60*14&&!out;i++){g.sim.step(1/60);for(const e of g.sim.drain()){if(e.type==='goal'&&e.pen)out='goal';else if(e.type==='shot'&&e.pen)out=e.sub}}assert.ok(out,'a penalty comes to something');r[out]++}
    assert.ok(r.goal>=400*.68&&r.goal<=400*.86,'scored: '+JSON.stringify(r));assert.ok(r.save>=400*.09&&r.save<=400*.27,'saved: '+JSON.stringify(r));assert.ok(r.off+r.post>=4,'and now and then missed: '+JSON.stringify(r)) }
  { // a penalty in the coach's hands: the stick is where in the goal, the button is how hard; and his keeper goes where he says
    const mine=(y,z,pw)=>{const g=createSim({teams:[team(64,'A',100),team(64,'B',200)],human:0,half:120,seed:21,assist:.7}),S=g.S;for(let i=0;i<120;i++)g.step(1/60,{mx:1,my:0});g.award('pen',0,41.5,0);let n=0;while(!S.pen&&n++<600)g.step(1/60,{mx:.2,my:0});
      for(let i=0;i<40;i++)g.step(1/60,{pen:{y,z},mx:.3,my:0});assert.ok(!S.pen.go,'it waits for him');g.step(1/60,{pen:{y,z},shoot:pw});assert.ok(S.pen.go&&S.pen.go.hand);n=0;while(!S.pen.taken&&n++<300)g.step(1/60,{});const b=S.ball;let yc=null;for(let i=0;i<90&&yc==null;i++){g.step(1/60,{});if(b.x>51||b.owner||b.vx<5)yc=b.y}return {yc,S}};
    const L=mine(-.8,.2,.6),Rr=mine(.8,.2,.6);assert.ok(L.yc<-.8&&Rr.yc>.8,'left is left and right is right: '+L.yc.toFixed(2)+', '+Rr.yc.toFixed(2));
    const idle=createSim({teams:[team(64,'A',100),team(64,'B',200)],human:0,half:120,seed:21,assist:.7}),Si=idle.S;for(let i=0;i<120;i++)idle.step(1/60,{mx:1,my:0});idle.award('pen',0,41.5,0);let n=0;while(!(Si.pen&&Si.pen.taken)&&n++<60*14)idle.step(1/60,{});assert.ok(Si.pen&&Si.pen.taken,'a penalty nobody takes is taken for him');
    let went=0;for(const sd of [-1,1])for(let k=0;k<6;k++){const g=createSim({teams:[team(64,'A',100),team(64,'B',200)],human:0,half:120,seed:40+k,assist:.7}),S=g.S;for(let i=0;i<120;i++)g.step(1/60,{mx:1,my:0});g.award('pen',1,-41.5,0);let n=0;while(!(S.pen&&S.pen.taken)&&n++<60*14)g.step(1/60,{mx:0,my:sd});assert.ok(S.pen.taken);if(Math.sign(S.pen.gk.diveY)===sd&&S.pen.guess===sd)went++}
    assert.equal(went,12,'his keeper dives to the side the stick is held to') }
  { // a penalty that is played somewhere else (penAsk: the career opens its own penalty game): the match says so once, stands
    // still for as long as it takes, and the answer is the match's own goal, save or goal kick
    const ask=(tm,opt)=>{const g=createSim(Object.assign({teams:[team(64,'A',100),team(64,'B',200)],human:0,half:120,seed:31,assist:.7,penAsk:true},opt||{})),S=g.S,ev=[];for(let i=0;i<120;i++)g.step(1/60,{mx:1,my:0});g.drain();g.award('pen',tm,(tm?-1:1)*41.5,0);
      let n=0;while(!S.pen&&n++<900){g.step(1/60,{});ev.push(...g.drain())}assert.ok(S.pen,'the penalty is ready');return {g,S,ev,more:(sec,inp)=>{for(let i=0;i<sec*60;i++){g.step(1/60,inp||{});ev.push(...g.drain())}}}};
    for(const tm of [0,1]){const {g,S,ev,more}=ask(tm),q=ev.filter(e=>e.type==='penask');assert.equal(q.length,1,'the match asks once');assert.equal(q[0].team,tm);assert.equal(q[0].pid,S.pen.taker.pid);assert.equal(q[0].gk,S.pen.gk.pid);assert.ok(S.pen.ask);
      more(15,{shoot:.8,pen:{y:1,z:.5},mx:1,my:1});assert.ok(S.pen&&S.pen.ask&&!S.pen.go&&!S.pen.taken,'nothing is struck while it waits, whatever the hand does and however long');assert.ok(Math.hypot(S.ball.x-S.pen.x,S.ball.y-S.pen.y)<.01&&S.ball.z===0,'the ball is on its spot');
      assert.equal(ev.filter(e=>e.type==='shot'||e.type==='goal').length,0);assert.equal(ev.filter(e=>e.type==='penask').length,1);
      const sc=[...S.score],sh=S.stat.shots[tm],so=S.stat.sot[tm],tk=S.pen.taker.pid;ev.length=0;assert.equal(g.penAnswer('goal'),true);ev.push(...g.drain());assert.deepEqual(S.score,tm?[sc[0],sc[1]+1]:[sc[0]+1,sc[1]]);assert.equal(S.phase,'goal');assert.equal(S.pen,null);
      const ge=ev.find(e=>e.type==='goal');assert.ok(ge&&ge.pen&&ge.team===tm&&ge.pid===tk&&ge.asst==null&&ge.og==null,'a goal from the spot, the taker\'s');assert.deepEqual(ge.score,S.score);assert.equal(S.stat.shots[tm],sh+1);assert.equal(S.stat.sot[tm],so+1);
      assert.ok(Math.abs(S.ball.x)>52.5&&Math.abs(S.ball.y)<3.66&&Math.sign(S.ball.x)===(tm?-1:1),'the ball is in the right net');
      more(4);assert.ok(ev.some(e=>e.type==='dead'&&e.kind==='kickoff'&&e.team===1-tm),'and the other side kicks off');assert.equal(g.penAnswer('goal'),false,'an answer nobody asked for is nothing');assert.equal(ev.filter(e=>e.type==='goal').length,1)}
    { const {g,S,ev}=ask(0),gk=S.pen.gk,tk=S.pen.taker.pid,sv=S.stat.saves[1];ev.length=0;assert.equal(g.penAnswer('miss','save'),true);ev.push(...g.drain());const se=ev.find(e=>e.type==='shot');
      assert.ok(se&&se.pen&&se.sub==='save'&&se.team===0&&se.pid===tk&&se.gk===gk.pid&&se.gkTeam===1,'a save is the keeper\'s');assert.equal(S.ball.owner,gk,'and the ball is in his hands');assert.ok(gk.hold>0);assert.equal(S.stat.saves[1],sv+1);assert.equal(S.phase,'play');assert.equal(S.pen,null);assert.deepEqual(S.score,[0,0]);
      let n=0;while(S.ball.owner===gk&&n++<900)g.step(1/60,{});assert.ok(S.ball.owner!==gk,'he plays it on') }
    for(const how of ['off','post']){const {g,S,ev}=ask(1),tk=S.pen.taker.pid;ev.length=0;assert.equal(g.penAnswer('miss',how),true);ev.push(...g.drain());const se=ev.find(e=>e.type==='shot');assert.ok(se&&se.pen&&se.sub===how&&se.team===1&&se.pid===tk);
      assert.ok(ev.some(e=>e.type==='dead'&&e.kind==='gk'&&e.team===0),'a goal kick to the side that was let off');assert.equal(S.phase,'dead');assert.deepEqual(S.score,[0,0]);let n=0;while(S.phase==='dead'&&n++<900)g.step(1/60,{});assert.equal(S.phase,'play','and play goes on')}
    // …or nobody could take it there: it is the pitch's own penalty after all, from its beginning, and his to take
    { const {g,S,ev,more}=ask(0);more(20,{});assert.ok(S.pen.ask&&!S.pen.go,'it waited');ev.length=0;assert.equal(g.penHere(),true);assert.equal(S.pen.ask,false);assert.equal(S.pen.t,0,'he has his whole time');assert.equal(g.penHere(),false,'once');assert.equal(g.penAnswer('goal'),false,'and there is nothing left to answer');
      more(1,{pen:{y:.6,z:.4}});assert.ok(S.pen&&!S.pen.go&&!S.pen.taken,'it waits for his hand, as a penalty of the pitch does');more(.2,{pen:{y:.6,z:.4},shoot:.7});assert.ok(S.pen&&S.pen.go&&S.pen.go.hand,'and is struck when he strikes it');
      more(6,{});assert.ok(ev.some(e=>(e.type==='goal'||e.type==='shot')&&e.pen),'a penalty of the match like any other');assert.equal(ev.filter(e=>e.type==='penask').length,0,'which asks nobody a second time') }
    { const {g,S,ev,more}=ask(1);assert.equal(g.penHere(),true);more(9,{my:1});assert.ok(ev.some(e=>(e.type==='goal'||e.type==='shot')&&e.pen&&e.team===1),'against him too: the other side takes it and his keeper dives where the stick says') }
    { const {ev,more}=ask(0,{human:-1});assert.equal(ev.filter(e=>e.type==='penask').length,0,'a match with no hand in it asks nobody');more(8);assert.ok(ev.some(e=>(e.type==='goal'||e.type==='shot')&&e.pen),'and takes its own penalty') }
    { const {ev,more}=ask(0,{penAsk:false});assert.equal(ev.filter(e=>e.type==='penask').length,0);more(8);assert.ok(ev.some(e=>(e.type==='goal'||e.type==='shot')&&e.pen),'without the option a penalty is the pitch\'s own, as it was') } }
  { // advantage: a late challenge with the pass on its way. It arrives: play goes on and the card waits for the next stoppage
    const {sim,S,ev,run,P,until,foul,award}=laws({seed:12});const a=P(106),m=P(109),d=P(206),b=S.ball,o1=P(202);for(const p of S.players)if(p.team===1&&p!==d){p.x=-30;p.y=-25}a.x=5;a.y=0;m.x=18;m.y=2;d.x=5.5;d.y=.2;
    b.owner=null;b.x=7;b.y=.2;b.z=0;b.vx=14;b.vy=2.2;b.vz=0;b.kind='pass';b.kicker=a;b.last=a;b.lastTeam=0;b.passTo=m;b.t0=S.t;S.prot=null;foul(206,106,{late:true,card:'yel'});
    assert.equal(S.phase,'play','no whistle yet');assert.ok(S.adv&&S.adv.late);assert.equal(S.ref.sig,'adv');assert.ok(a.down>0);assert.equal(d.yel,0,'the card waits');assert.ok(until(()=>!S.adv,4));assert.ok(ev.some(e=>e.type==='adv'&&e.team===0),'the pass arrived: play on');assert.equal(S.phase,'play');assert.equal(S.owed.length,1);
    award('throw',0,10,33.7);assert.equal(d.yel,1,'shown when the ball is next dead');assert.ok(ev.some(e=>e.type==='card'&&e.pid===206&&e.kind==='yel'));assert.equal(S.owed.length,0);
    // and when the other side gets the ball instead, it is brought back
    const g=laws({seed:12}),a2=g.P(106),d2=g.P(206),o2=g.P(203),b2=g.S.ball;for(const p of g.S.players)if(p.team===0&&p!==a2){p.x=-30;p.y=-25}a2.x=5;a2.y=0;d2.x=5.5;d2.y=.2;o2.x=12;o2.y=1.2;b2.owner=null;b2.x=7;b2.y=.2;b2.z=0;b2.vx=12;b2.vy=2;b2.vz=0;b2.kind='pass';b2.kicker=a2;b2.last=a2;b2.lastTeam=0;b2.passTo=null;b2.t0=g.S.t;g.S.prot=null;
    g.foul(206,106,{late:true,card:null});assert.ok(g.until(()=>g.S.phase==='dead',4));assert.equal(g.S.dead.type,'fk');assert.equal(g.S.dead.team,0);assert.ok(Math.hypot(g.S.dead.x-5,g.S.dead.y)<1,'the free kick is where the foul was, not where the ball went');assert.ok(!g.ev.some(e=>e.type==='adv')) }
  { // offside: judged when the ball is played, given when the man beyond the line plays it
    const setup=(mx,opt={})=>{const g=laws({seed:14,human:0,assist:0}),S=g.S,a=g.P(106),m=g.P(109),b=S.ball;for(const p of S.players){if(p.team===1&&!p.gk){p.x=30+(p.pid%3);p.y=-20+(p.pid%5)*9}if(p.team===0&&p!==a&&p!==m&&!p.gk){p.x=-25;p.y=-28+(p.pid%4)*3}}
        a.x=opt.ax==null?12:opt.ax;a.y=0;a.face=0;a.vx=a.vy=0;m.x=mx;m.y=6;m.vx=m.vy=0;b.owner=a;b.last=a;b.lastTeam=0;b.kind=null;S.prot=null;S.ctrl=a.idx;S.ctrlLock=5;a.rs=opt.rs||null;return Object.assign(g,{a,m,b})};
    const dir=g=>{const dx=g.m.x-g.a.x,dy=g.m.y-g.a.y,n=Math.hypot(dx,dy);return {mx:dx/n,my:dy/n}};
    const off=setup(38);assert.deepEqual(off.sim.offsideNow(0).set.map(p=>p.pid),[109],'he is beyond the second-last man');off.run(.03,Object.assign({pass:true},dir(off)));off.until(()=>!off.b.owner&&off.b.kind==='pass',1);assert.ok(off.b.off&&off.b.off.set.includes(off.m),'the flag is ready when the ball is played');
    assert.ok(off.until(()=>off.S.phase==='dead',5));const e=off.ev.find(x=>x.type==='offside');assert.ok(e&&e.team===0&&e.pid===109,'and goes up when he plays it');assert.equal(off.S.dead.type,'fk');assert.equal(off.S.dead.team,1);assert.ok(off.S.dead.ind,'an indirect free kick');assert.ok(Math.abs(off.S.dead.x-off.m.x)<3);assert.equal(off.S.stat.offs[0],1);
    assert.ok(off.S.ar[0].flag>0&&off.S.ar[0].flagKind==='off','the assistant on that half has his flag up');off.until(()=>off.S.phase==='play',6);assert.ok(off.S.ball.owner.team===1&&off.S.ball.owner.fk.ind);
    const on=setup(28.5);assert.equal(on.sim.offsideNow(0).set.length,0);on.run(.03,Object.assign({pass:true},dir(on)));on.until(()=>on.b.owner===on.m||on.S.phase==='dead',4);assert.ok(!on.ev.some(x=>x.type==='offside'),'level with the last line is onside');assert.equal(on.b.owner,on.m);
    const own=setup(-4,{ax:-20});for(const p of own.S.players)if(p.team===1&&!p.gk)p.x=-30;own.run(.03,Object.assign({pass:true},dir(own)));own.until(()=>own.b.owner===own.m||own.S.phase==='dead',4);assert.ok(!own.ev.some(x=>x.type==='offside'),'nobody is offside in his own half');
    const thr=setup(38,{rs:'gk'});thr.run(.03,Object.assign({pass:true},dir(thr)));thr.until(()=>!thr.b.owner,1);assert.equal(thr.b.off,null,'nor from a goal kick');
    const none=setup(38);none.S.ball.owner=null;const law=createSim({teams:[team(64,'A',100),team(64,'B',200)],human:0,half:120,seed:14,offside:false});assert.ok(law,'and the law can be left out (cfg.offside)') }
  { // the throw-in is thrown: the ball in his hands over his head, his feet on the line, and no further than arms send it
    const {sim,S,ev,run,P,until,foul,award}=laws({seed:16});award('throw',1,8,33.75);assert.ok(until(()=>S.phase==='play',5));const b=S.ball,tk=b.owner;assert.ok(tk&&tk.team===1&&tk.rs==='throw');assert.ok(Math.abs(tk.y-34.1)<.15,'on the line');run(.05);assert.ok(b.z>1.9,'the ball is over his head: '+b.z.toFixed(2));assert.equal(S.phase,'play','and is not out again in his hands');
    assert.ok(until(()=>tk.wind&&tk.wind.kind==='throwin',4),'he draws his arms back');const x0=b.x,y0=b.y;assert.ok(until(()=>!b.owner,1));assert.ok(b.thrown&&b.z>1.6,'thrown from above his head');assert.equal(b.off,null);let far0=0;for(let i=0;i<240&&!b.owner&&S.phase==='play';i++){sim.step(1/60);far0=Math.max(far0,Math.hypot(b.x-x0,b.y-y0))}assert.ok(far0<27,'a throw, not a kick: '+far0.toFixed(1)+' m');
    const h=createSim({teams:[team(64,'A',100),team(64,'B',200)],human:0,half:120,seed:16,assist:.7}),Sh=h.S;for(let i=0;i<120;i++)h.step(1/60,{mx:1,my:0});h.award('throw',0,8,-33.75);let n=0;while(Sh.phase!=='play'&&n++<400)h.step(1/60,{mx:0,my:1});const t2=Sh.ball.owner;assert.equal(t2.rs,'throw');for(let i=0;i<30;i++)h.step(1/60,{mx:0,my:1});assert.ok(Math.abs(t2.y+34.1)<.15&&Sh.ball.owner===t2,'the stick does not walk him away with it');
    h.step(1/60,{mx:0,my:1,pass:true});assert.ok(t2.wind&&t2.wind.kind==='throwin','pass is throw');n=0;while(Sh.ball.owner===t2&&n++<60)h.step(1/60,{mx:0,my:1});assert.ok(Sh.ball.thrown) }
  { // played back to his keeper with the foot: the keeper may not pick it up
    const {sim,S,ev,run,P,until,foul,award}=laws({seed:18});const gk=S.players.find(p=>p.team===0&&p.gk),d=P(102),b=S.ball;for(const p of S.players)if(p.team===1){p.x=20;p.y=20}d.x=-36;d.y=4;gk.x=-49.5;gk.y=0;b.owner=null;b.x=-37;b.y=3.8;b.z=0;b.vx=-11;b.vy=-3.4;b.vz=0;b.kind='pass';b.kicker=d;b.last=d;b.lastTeam=0;b.passTo=gk;b.t0=S.t;S.prot=null;
    assert.ok(until(()=>b.owner===gk,3));assert.ok(gk.feet,'it is at his feet');assert.equal(gk.hold,0);run(.05);assert.ok(b.z<.2,'not in his hands');assert.ok(until(()=>gk.wind,2));assert.ok(['pass','lob'].includes(gk.wind.kind),'and he kicks it: '+gk.wind.kind);
    const g2=laws({seed:18}),k2=g2.S.players.find(p=>p.team===0&&p.gk),s2=g2.P(208),b2=g2.S.ball;for(const p of g2.S.players)if(!p.gk){p.x=10;p.y=25}k2.x=-50;k2.y=0;b2.owner=null;b2.x=-38;b2.y=.5;b2.z=.3;b2.vx=-16;b2.vy=0;b2.vz=2;b2.kind='shot';b2.kicker=s2;b2.last=s2;b2.lastTeam=1;g2.S.shot={team:1,p:s2,t:g2.S.t,x:-34,y:0};g2.S.prot=null;
    assert.ok(g2.until(()=>b2.owner===k2,3));assert.ok(!k2.feet&&k2.hold>0,'a shot he holds') }
  // ---- two hands (docs/live-duel.md): a second person, on another phone, has team 1. What he says arrives as his own phone
  // shows the pitch — he attacks to his right — and the match turns it half a turn. The stand-in is the same beginner's
  // thumb, looking at the match as that phone would show it.
  { const {rng}=await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync('assets/play/sim.js','utf8')).toString('base64'));
    const thumb=seed=>{const R=rng(seed*7919+13),g=()=>(R()+R()+R()+R()-2)*.87;let next=0,cur={mx:0,my:0,sprint:false},queue=[];
      return S=>{const out={mx:cur.mx,my:cur.my,sprint:cur.sprint};while(queue.length&&queue[0].t<=S.t){const a=queue.shift();if(a.set){cur=a.set;out.mx=cur.mx;out.my=cur.my;out.sprint=cur.sprint}if(a.pass)out.pass=true;if(a.shoot!=null)out.shoot=a.shoot;if(a.tackle)out.tackle=true;if(a.sw)out.sw=true}
        if(S.t>=next&&S.phase==='play'){next=S.t+.32+R()*.25;const c=S.players[S.ctrl],b=S.ball;if(!c)return out;const a={t:S.t+.22};
          if(b.owner===c){const ang=Math.atan2(-c.y*.3,52.5-c.x)+g()*.5,dist=Math.hypot(52.5-c.x,c.y);a.set={mx:Math.cos(ang),my:Math.sin(ang),sprint:R()<.25};let near=99;for(const q of S.players)if(q.team===1&&q.x-c.x>-1)near=Math.min(near,Math.hypot(q.x-c.x,q.y-c.y));
            if(dist<20){if(R()<.55)a.shoot=.4+R()*.5}else if(near<5){if(R()<.45)a.pass=true}else if(R()<.12)a.pass=true;if(R()<.08)a.set={mx:0,my:0,sprint:false}}
          else{const t=b.owner&&b.owner.team===1?b.owner:b,ang=Math.atan2(t.y-c.y,t.x-c.x)+g()*.4;a.set={mx:Math.cos(ang),my:Math.sin(ang),sprint:R()<.4};if(b.owner&&b.owner.team===1&&Math.hypot(b.owner.x-c.x,b.owner.y-c.y)<2.6&&R()<.5)a.tackle=true;if(R()<.06)a.sw=true;if(R()<.12||(b.owner&&b.owner.team===0))a.set={mx:0,my:0,sprint:false}}
          queue.push(a)}return out}};
    const turned=S=>{const ps=S.players.map(p=>({team:1-p.team,x:-p.x,y:-p.y,gk:p.gk})),o=S.ball.owner;return {t:S.t,phase:S.phase,ctrl:S.ctrl2,players:ps,ball:{x:-S.ball.x,y:-S.ball.y,owner:o?ps[o.idx]:null}}};
    const none=()=>()=>({});
    const season=(o,n)=>{const r={g:[0,0],sh:[0,0],tk:[0,0],opp1:0,T:0,sig:''};for(let k=0;k<n;k++){const sim=createSim({teams:[team(64,'A',100),team(64,'B',200)],human:o.h1?0:-1,human2:!!o.h2,half:90,seed:700+k,assist:o.a1||0,assist2:o.a2||0,kickoff:k%2}),S=sim.S,h1=o.h1?o.h1(k+1):null,h2=o.h2?o.h2(k+51):null;let steps=0;
        while(S.phase!=='full'&&steps++<200000){sim.step(1/60,h1?h1(S):undefined,h2?h2(turned(S)):undefined);if(S.phase==='half')sim.secondHalf();
          if(o.h1)assert.ok(S.ctrl<0||(S.players[S.ctrl].team===0&&!S.players[S.ctrl].gk),'the first hand has a man of its own side');if(o.h2)assert.ok(S.ctrl2<0||(S.players[S.ctrl2].team===1&&!S.players[S.ctrl2].gk),'and the second a man of its own');else assert.equal(S.ctrl2,-1);
          if(S.phase!=='play'){sim.drain();continue}r.T++;if(S.ball.x<0)r.opp1++;r.sig+=sim.drain().filter(e=>e.type!=='minute').map(e=>e.type[0]+(e.team||0)+e.m).join('')}
        for(const t of [0,1]){r.g[t]+=S.score[t];r.sh[t]+=S.stat.shots[t];r.tk[t]+=S.stat.tackles[t]}}r.opp1=r.opp1/r.T;return r};
    // the second hand alone is the first hand's equal: with the same help the same thumb gets out of its half, shoots and scores
    const second=season({h2:thumb,a2:.7},16);
    assert.ok(second.opp1>.5,'with help the second hand plays most of the match in the other half: '+second.opp1.toFixed(2));assert.ok(second.sh[1]>=24&&second.g[1]>=5,'and shoots and scores: '+second.sh[1]+' shots, '+second.g[1]+' goals');
    assert.ok(second.g[0]<=second.g[1]+8&&second.g[0]>=2,'and it is a match: '+second.g[1]+':'+second.g[0]);assert.ok(second.tk[1]>40,'and tackles: '+second.tk[1]);
    // two thumbs against each other meet in the middle
    const both=season({h1:thumb,h2:thumb,a1:.7,a2:.7},16);
    assert.ok(both.opp1>.4&&both.opp1<.6,'two hands with the same help share the pitch: '+both.opp1.toFixed(2));assert.ok(Math.abs(both.g[0]-both.g[1])<=10&&both.sh[0]>=10&&both.sh[1]>=10,'and the goals: '+both.g.join(':')+', shots '+both.sh.join(':'));
    assert.equal(season({h1:thumb,h2:thumb,a1:.7,a2:.7},3).sig,season({h1:thumb,h2:thumb,a1:.7,a2:.7},3).sig,'the same seed and the same two hands are the same match');
    // help is for hands that are there: two phones put down are the same match whatever the numbers say
    assert.equal(season({h1:none,h2:none,a1:.95,a2:.95},4).sig,season({h1:none,h2:none},4).sig,'two phones put down get nothing');
    // the half turn: his stick to the right is toward the goal he attacks, which in the match is -x
    const two=(seed,more)=>{const sim=createSim({teams:[team(64,'A',100),team(64,'B',200)],human:-1,human2:true,half:120,seed,assist2:.7,kickoff:1,...more}),S=sim.S;const run=(sec,i2)=>{for(let i=0;i<Math.round(sec*60);i++){sim.step(1/60,undefined,i2||{});if(i2){i2.pass=i2.lob=i2.sw=i2.tackle=false;i2.shoot=null}}};return {sim,S,run}};
    { const {S,run}=two(11);run(1.4);const c=S.players[S.ctrl2];assert.ok(c&&c.team===1&&S.ball.owner===c,'the kick-off is the second hand\'s');
      const free=two(12,{kickoff:0,assist2:0});free.run(2.5);free.run(.3,{mx:1,my:0});let m=free.S.players[free.S.ctrl2];assert.ok(m&&m.team===1&&m.manual&&m.mvx<-1&&Math.abs(m.mvy)<1e-6,'his stick to the right takes his man toward -x: '+(m&&m.mvx));
      free.run(.3,{mx:0,my:1});m=free.S.players[free.S.ctrl2];assert.ok(m.manual&&m.mvy<-1&&Math.abs(m.mvx)<1e-6,'and his stick down the screen is -y in the match') }
    // his penalty: the stick points at a place in the goal as his phone shows it, and the match turns that too
    { const {sim,S,run}=two(21);run(2,{mx:1,my:0});sim.award('pen',1,-41.5,0);let n=0;while(!S.pen&&n++<600)run(1/60,{});assert.ok(S.pen&&S.pen.team===1,'a penalty for the second hand\'s side');
      run(.6,{pen:{y:.8,z:.2}});assert.ok(!S.pen.go,'he has not struck it yet');run(.05,{pen:{y:.8,z:.2},shoot:.6});assert.ok(S.pen.go&&S.pen.go.hand&&S.pen.go.ay<-1.5,'he chose, and his right is the match\'s -y: '+(S.pen.go&&S.pen.go.ay));
      n=0;while(!S.pen.taken&&n++<600)run(1/60,{});assert.ok(S.pen.taken,'and it is struck');
      const left=two(22);left.run(2);left.sim.award('pen',1,-41.5,0);n=0;while(!(left.S.pen&&left.S.pen.taken)&&n++<60*14)left.run(1/60,{});assert.ok(left.S.pen&&left.S.pen.taken&&!left.S.pen.go.hand,'a penalty he does not take is taken for him') }
    // against him: the stick held to a side is where his keeper goes
    { const {sim,S,run}=two(23);run(2);sim.award('pen',0,41.5,0);let n=0;while(!(S.pen&&S.pen.taken)&&n++<60*14)run(1/60,{mx:0,my:1});assert.ok(S.pen&&S.pen.taken);assert.equal(S.pen.guess,-1,'his keeper went where the stick said, turned') }
    // one hand beside the other changes nothing for it: the first hand's S.ctrl, S.idle and S.help are its own
    { const sim=createSim({teams:[team(64,'A',100),team(64,'B',200)],human:0,human2:true,half:60,seed:5,assist:.7,assist2:.7}),S=sim.S;for(let i=0;i<200;i++)sim.step(1/60,{mx:1,my:0},{});assert.ok(S.idle===0&&S.idle2>1.5,'each hand has its own quiet: '+S.idle+' and '+S.idle2.toFixed(1));assert.ok(S.ctrl>=0&&S.ctrl2>=0&&S.ctrl!==S.ctrl2) } }
  console.log('play sim: a whole match holds together, the same seed is the same match, ratings count at both ends, the stick, the pass, the shot, the tackle and the change of man, a team left alone plays on, every kick is wound up first and nobody is robbed by the computer with his leg back, a keeper sets himself for a shot, goals and whose they are, goal kick, corner, ball back in, the keeper, a changed eleven, help for the hands (a beginner\'s thumb gets out of its half, defends, shoots, meets a pass; none for a phone put down), the laws (fouls, cards and ten men, the free kick and its wall, the penalty, advantage, offside, the throw-in by hand, the ball played back to a keeper, a referee and two assistants), two hands (the second is the equal of the first, the half turn of its stick, its penalty and its keeper), a penalty played somewhere else (asked once, nothing struck while it waits, the answer is the match\'s own goal, save or goal kick) passed; errors []');
})().catch(e=>{console.error(e);process.exit(1)});
