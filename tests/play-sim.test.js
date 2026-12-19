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
  { const sim=createSim({teams:[team(64,'A',100),team(64,'B',200)],human:-1,half:90,seed:21}),S=sim.S,b=S.ball;let kicks=0,bare=0,short=9,long=0,robbed=0,wasWind=new Map(),kinds={};
    for(let i=0;i<200000&&S.phase!=='full';i++){for(const p of S.players)wasWind.set(p,!!p.wind);sim.step(1/60);if(S.phase==='half')sim.secondHalf();
      for(const p of S.players){if(wasWind.get(p)&&!p.wind&&b.owner!==p&&p.hit>.43)robbed++;if(p.wind)kinds[p.wind.kind]=1;
        if(p.kickT>.315){if(wasWind.get(p)){kicks++;const d=S.t-p.kid;short=Math.min(short,d);long=Math.max(long,d)}else bare++}}}   // kickT is set in the frame the ball leaves his foot
    assert.ok(kicks>60,'a match is full of kicks: '+kicks);assert.equal(bare,0,'and no ball leaves a foot that was not drawn back first');assert.ok(short>=.07&&long<=.3,'for between '+short.toFixed(2)+' and '+long.toFixed(2)+' of a second');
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
  console.log('play sim: a whole match holds together, the same seed is the same match, ratings count at both ends, the stick, the pass, the shot, the tackle and the change of man, a team left alone plays on, every kick is wound up first and nobody is robbed by the computer with his leg back, a keeper sets himself for a shot, goals and whose they are, goal kick, corner, ball back in, the keeper, a changed eleven, help for the hands (a beginner\'s thumb gets out of its half, defends, shoots, meets a pass; none for a phone put down) passed; errors []');
})().catch(e=>{console.error(e);process.exit(1)});
