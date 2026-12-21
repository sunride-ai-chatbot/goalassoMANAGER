// GOALASSO · the match you play: a football match in real time, eleven against eleven, as numbers only.
// No DOM, no renderer and nothing of the career: a view draws what is here and a controller feeds it, so the same match
// runs in a phone, in a test and with nobody watching. Metres and seconds. x runs along the pitch (team 0 attacks +x in
// both halves, so whoever plays always plays to the right), y across it, z is height.
//
// What is in: a ball with weight (rolls, flies, bounces, hits the woodwork), 22 players who accelerate, tire and tackle,
// goalkeepers who narrow the angle and dive, two teams that keep a shape, press, cover, pass and shoot by themselves,
// kick-offs, goal kicks, corners and the ball back in from the touchline. A kick takes a moment: the leg is drawn back before
// the ball goes (wind), which is what lets a picture show a man striking it. What is not, yet: offside, fouls and cards,
// throw-ins by hand (the ball is played in with the foot), headers as a choice. The career is told what happened through
// events (drain) and decides what it means.
export const PITCH={HX:52.5,HY:34,GY:3.66,GZ:2.44,BOXX:16.5,BOXY:20.16};
const {HX,HY,GY,GZ,BOXX,BOXY}=PITCH,GRAV=9.81,TAU=Math.PI*2;
const clamp=(v,a,b)=>v<a?a:v>b?b:v,hyp=Math.hypot;
export function rng(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296}}
const LINE_Y={1:[0],2:[-10,10],3:[-19,0,19],4:[-25,-9,9,25],5:[-28,-15,0,15,28],6:[-29,-18,-6,6,18,29]};
const BASE_X={GK:-49.5,DF:-33,MF:-13,FW:8};

/* cfg = {teams:[{name,players:[{pid,slot,name,short,number,at:[6],fit}],k}], human:0|-1 (the first hand: team 0), human2:true (a second hand: team 1), assist, assist2, half:seconds of real play in one half, seed}
   at = the game's own six attributes: an outfield player's pace, shooting, passing, dribbling, defending, strength; a goalkeeper's
   reflexes, handling, positioning, kicking, speed, strength. k scales a team's legs and touch (1 = as rated).
   penAsk:true — a penalty in a match with a hand in it is played somewhere else: the event `penask` {team,pid,gk}, then penAnswer(out,how)
   (or penHere(): it is taken on the pitch after all). */
export function createSim(cfg){
  const R=rng(cfg.seed==null?(Math.random()*1e9)|0:cfg.seed),gauss=()=>(R()+R()+R()+R()-2)*.87;
  const S={t:0,clock:0,half:1,phase:'dead',score:[0,0],ctrl:-1,players:[],dead:null,prot:null,shot:null,goalT:0,
    ball:{x:0,y:0,z:0,vx:0,vy:0,vz:0,owner:null,last:null,lastTeam:-1,kicker:null,kind:null,passTo:null,assist:null,px:0,py:0,pz:0},
    idle:0,help:null,sw:null,stat:{shots:[0,0],sot:[0,0],passes:[0,0],corners:[0,0],poss:[0,0],saves:[0,0],tackles:[0,0],fouls:[0,0],yel:[0,0],red:[0,0],offs:[0,0],pens:[0,0],fks:[0,0]},path:[],ev:[],ctrlLock:0,ctrlT:0,kickoffTeam:0,
    adv:null,wall:null,pen:null,leave:[],gone:[],owed:[]};
  const b=S.ball,human=cfg.human===0?0:-1,rate=2700/(cfg.half||180);
  /* the laws that can be switched off (a test of one thing should not be decided by another): fouls with their cards, free kicks
     and penalties, and offside */
  const RULES={fouls:cfg.fouls!==false,offside:cfg.offside!==false};
  /* help for whoever plays (cfg.assist, 0 = none). Fingers on glass are slower and blunter than a computer: measured with a
     stand-in for a thumb that decides twice a second, a quarter of a second late and thirty degrees off, a person without
     help spent a fifth of the match in the other half and lost 0:7. Two kinds of help, and only the second follows the number:
     — control, the same at any number above zero: without the ball a stick held roughly at the ball takes a defender's line
       and keeps it until the thumb says something else; a man he has just been given goes on with what he was doing until
       the stick moves; his own team defends as a team whatever he does with his man; a pass on its way is met; a pass finds
       a free man down an open lane; a tap is a real shot at the side of the goal the keeper has left; a jog is nearly a run.
     — advantage, in proportion: his man keeps the ball better in a tackle, has a first touch nobody can take, the nearest
       opponent thinks before he dives in, the keeper does not come out to his feet.
     All of it is for the man he has, and only while somebody is really at the controls. */
  const A=human===0?clamp(+cfg.assist||0,0,2):0;
  /* The hands. A match has none, one (the coach's: team 0) or two (a second person, on another phone: docs/live-duel.md),
     and each has what belongs to it: the man it has, how long it has been quiet, the help it is given. A team without a
     hand has a record too, with no man and no help, so that asking is never a special case. S.ctrl, S.idle, S.sw and
     S.help are the first hand's, as they always were; the second's man and quiet are S.ctrl2 and S.idle2. H is the hand
     whose turn it is in the two places that act for one (pickCtrl, humanAct). */
  const HD=[{team:0,on:human===0,A,ctrl:S.ctrl==null?-1:S.ctrl,ctrlLock:S.ctrlLock||0,ctrlT:S.ctrlT||0,idle:S.idle||0,sw:S.sw||null,help:S.help||null},
    {team:1,on:!!cfg.human2,A:cfg.human2?clamp(+(cfg.assist2==null?cfg.assist:cfg.assist2)||0,0,2):0,ctrl:-1,ctrlLock:0,ctrlT:0,idle:0,sw:null,help:null}],NONE={},IN=[NONE,NONE];
  for(const k of ['ctrl','ctrlLock','ctrlT','idle','sw','help'])Object.defineProperty(S,k,{get:()=>HD[0][k],set:v=>{HD[0][k]=v},enumerable:true,configurable:true});
  Object.defineProperty(S,'ctrl2',{get:()=>HD[1].ctrl,enumerable:true,configurable:true});Object.defineProperty(S,'idle2',{get:()=>HD[1].idle,enumerable:true,configurable:true});
  let H=HD[0];
  const dirOf=t=>t?-1:1,goalX=t=>dirOf(t)*HX /* the goal team t attacks */,ownX=t=>-dirOf(t)*HX;
  function mkPlayer(src,team,i){const gk=src.slot==='GK',a=src.at||[60,60,60,60,60,60],k=(cfg.teams[team].k||1),fit=clamp((src.fit==null?100:src.fit)/100,.35,1);
    return {pid:src.pid,team,i,slot:gk?'GK':src.slot,gk,name:src.name||'',short:src.short||src.name||'',number:src.number||i+1,
      pace:gk?a[4]:a[0],sho:gk?40:a[1],pas:gk?a[3]:a[2],dri:gk?45:a[3],def:gk?50:a[4],phy:a[5],ref:gk?a[0]:50,han:gk?a[1]:50,pos:gk?a[2]:50,
      vmax:(6.3+((gk?a[4]:a[0])-50)*.042)*k*(.94+.06*fit),acc:11,k,x:0,y:0,vx:0,vy:0,face:team?Math.PI:0,spd:0,tx:0,ty:0,run:false,manual:false,mvx:0,mvy:0,
      en:.5+.5*fit,enMax:.5+.5*fit,think:R()*.3,shield:0,hes:0,hesCd:0,press:false,pr:null,stun:0,noOwn:0,tackleCd:0,kickT:0,dive:0,diveSet:false,react:0,diveY:0,diveZ:0,hold:0,celeb:0,rs:null,lunge:0,bx:0,by:0,
      wind:null,kid:0,kkind:null,kpow:0,tk:0,tkOk:false,tkLunge:false,hit:0,got:0,yel:0,down:0,wall:false,feet:false,fk:null}}
  function setTeam(team,list){const old=S.players.filter(p=>p.team===team),rest=S.players.filter(p=>p.team!==team);
    const ps=list.map((src,i)=>{const p=mkPlayer(src,team,i),same=old.find(o=>o.pid===src.pid),o=same||old[i];if(o&&old.length){p.x=o.x;p.y=o.y;p.face=o.face}p.yel=same?same.yel:(src.yel|0);return p});   /* (a yellow card stays on the man who has it) */
    const by={};for(const p of ps)(by[p.slot]=by[p.slot]||[]).push(p);
    for(const slot of Object.keys(by)){const g=by[slot],ys=LINE_Y[g.length]||g.map((_,j)=>-28+56*j/Math.max(1,g.length-1));g.forEach((p,j)=>{p.bx=BASE_X[slot]==null?-13:BASE_X[slot];p.by=slot==='GK'?0:ys[j]})}
    S.players=team===0?[...ps,...rest]:[...rest,...ps];S.players.forEach((p,i)=>p.idx=i);if(b.owner&&b.owner.team===team)b.owner=ps.find(p=>p.pid===b.owner.pid)||null;HD[0].ctrl=HD[1].ctrl=-1}
  setTeam(0,cfg.teams[0].players);setTeam(1,cfg.teams[1].players);
  const mates=p=>S.players.filter(q=>q.team===p.team&&q!==p),opps=p=>S.players.filter(q=>q.team!==p.team);
  const inBox=(x,y,team)=>Math.abs(y)<BOXY&&(ownX(team)<0?x<-HX+BOXX:x>HX-BOXX)&&Math.abs(x)<=HX+.5;
  const nearOpp=p=>{let m=99;for(const o of S.players)if(o.team!==p.team){const d=hyp(o.x-p.x,o.y-p.y);if(d<m)m=d}return m};
  const emit=(type,o)=>S.ev.push(Object.assign({type,m:Math.min(90,Math.floor(S.clock/60)+1),t:S.t},o||{}));
  const count=team=>{let n=0;for(const p of S.players)if(p.team===team)n++;return n};

  /* ---------- where a player stands when nothing calls him elsewhere: his line, moved with the ball ---------- */
  function anchor(p){const d=dirOf(p.team),bx=b.x*d,by=b.y*d,o=b.owner,mine=o&&o.team===p.team,theirs=o&&o.team!==p.team;
    let x=p.bx+clamp(bx,-42,42)*(p.slot==='DF'?.52:p.slot==='MF'?.6:.62)+(mine?(p.slot==='DF'?6:p.slot==='MF'?9:11):theirs?(p.slot==='FW'?-3:-5):2);
    const y=p.by*(mine?1.1:.8)+by*(mine?.18:.34);
    x=p.slot==='DF'?clamp(x,-45,18):p.slot==='MF'?clamp(x,-38,36):clamp(x,-22,45);
    return [x*d,clamp(y,-31,31)*d]}

  /* ---------- the ball ---------- */
  function ballStep(o,dt){
    if(o.z>.02||Math.abs(o.vz)>.5){o.vz-=GRAV*(1+(o.dip||0))*dt;   /* dip: a ball struck to come down sooner than its speed would let it */const k=Math.exp(-.1*dt);o.vx*=k;o.vy*=k;o.z+=o.vz*dt;
      if(o.z<=0){o.z=0;if(Math.abs(o.vz)>1.6){o.vz=-o.vz*.52;o.vx*=.8;o.vy*=.8}else o.vz=0}}
    else{o.z=0;o.vz=0;const sp=hyp(o.vx,o.vy);if(sp>0){const ns=Math.max(0,sp*Math.exp(-.42*dt)-1.3*dt);o.vx*=ns/sp;o.vy*=ns/sp}}
    o.x+=o.vx*dt;o.y+=o.vy*dt}
  function predict(){S.path.length=0;const o={x:b.x,y:b.y,z:b.z,vx:b.vx,vy:b.vy,vz:b.vz,dip:b.dip};for(let k=0;k<=36;k++){S.path.push([o.x,o.y,o.z]);for(let j=0;j<2;j++)ballStep(o,.05)}}
  /* when can he be at the ball: the first tenth of a second in which the ball is low enough and within his legs */
  function meet(p){for(let k=0;k<S.path.length;k++){const q=S.path[k];if(q[2]>1.2)continue;if(hyp(q[0]-p.x,q[1]-p.y)-.8<=p.vmax*.9*k*.1)return k}return 99}
  function kick(p,vx,vy,vz,kind,to){const rs=p.rs;b.owner=null;b.x=p.x+Math.cos(p.face)*.55;b.y=p.y+Math.sin(p.face)*.55;b.z=b.z>.5?.6:0;b.vx=vx;b.vy=vy;b.vz=vz;b.kicker=p;b.last=p;b.lastTeam=p.team;b.kind=kind;b.passTo=to||null;b.t0=S.t;b.thrown=false;b.dip=0;
    p.kickT=.34;p.noOwn=.34;p.rs=null;p.fk=null;p.feet=false;p.hold=0;if(S.prot)S.prot=null;p.face=Math.atan2(vy,vx);if(S.wall)S.wall.until=Math.min(S.wall.until,S.t+1.2);
    b.off=RULES.offside&&rs!=='gk'&&rs!=='corner'&&(kind==='pass'||kind==='shot')?offsideAt(p):null}
  /* ---------- offside ----------
     Judged in the instant the ball is played: who of the passer's side is in the other half, nearer the goal line than the ball
     and than the second-last opponent (level is onside, and a hand's breadth of doubt goes to the attacker). Nothing is given
     until one of those men plays the ball; it stays hanging over them through a deflection or a save, and is gone when the
     other side has the ball under control or a new ball is played. Never from a goal kick, a corner or a throw-in. */
  function offLine(team){const d=dirOf(team);let o1=-99,o2=-99;for(const q of S.players)if(q.team!==team){const v=q.x*d;if(v>o1){o2=o1;o1=v}else if(v>o2)o2=v}return Math.max(o2,0)}
  const isOff=(m,ballX)=>{const d=dirOf(m.team);return m.x*d>Math.max(offLine(m.team),ballX*d)+.3};
  function offsideAt(p){const d=dirOf(p.team),L=Math.max(offLine(p.team),b.x*d),set=[];for(const m of S.players)if(m.team===p.team&&m!==p&&m.x*d>L+.3)set.push(m);return set.length?{team:p.team,set,line:L*d,t:S.t}:null}
  function offside(p){const o=b.off;S.stat.offs[p.team]++;emit('offside',{team:p.team,pid:p.pid,x:p.x,y:p.y,line:o.line});flag(p.team===0?0:1,'off',2.6);refSig('ind',1.6,1-p.team);
    setDead('fk',1-p.team,clamp(p.x,-HX+1,HX-1),clamp(p.y,-HY+1,HY-1),{ind:true,offside:{pid:p.pid,line:o.line}})}
  /* a throw-in is thrown: from above the head, no further than arms can send it */
  function throwBall(p,vx,vy,vz,to){b.owner=null;b.x=p.x+Math.cos(p.face)*.25;b.y=p.y+Math.sin(p.face)*.25;b.z=2.05;b.vx=vx;b.vy=vy;b.vz=vz;b.kicker=p;b.last=p;b.lastTeam=p.team;b.kind='pass';b.passTo=to||null;b.t0=S.t;b.off=null;b.thrown=true;b.dip=0;
    p.kickT=.34;p.noOwn=.5;p.rs=null;p.hold=0;if(S.prot)S.prot=null;p.face=Math.atan2(vy,vx)}
  function doThrow(p,m,far){const d0=hyp(m.x-p.x,m.y-p.y),v=clamp(6.5+d0*.42,7,far?14.5:12.5),T0=d0/v,dx=m.x+m.vx*T0*.6-p.x,dy=m.y+m.vy*T0*.6-p.y,dd=Math.min(hyp(dx,dy)||1,far?24:19),ang=Math.atan2(dy,dx)+gauss()*.04,T=dd/v;
    throwBall(p,Math.cos(ang)*v,Math.sin(ang)*v,(-1.6+4.9*T*T)/T,m)}
  /* A kick is not the instant it is decided: the leg is drawn back first. wind() starts it — what kind, how hard, where it is
     aimed now (a function, because the man it is meant for moves) and what to do when the foot arrives — and step() lets it
     go a moment later, from wherever he has got to. What the foot then does is decided THEN, with the pitch as it is then: a
     pass chosen a fifth of a second ago is a pass into a lane that has since closed (measured: sixty passes in a hundred
     arrived instead of sixty-nine), so the choice made when the leg goes back is only what the picture shows, and the man
     the ball goes to is chosen again unless the first one is still free. He turns to face it meanwhile, and nobody takes the
     ball off him in those few hundredths: until now the ball left in the frame he chose to kick it, so that changes nothing
     but the moment. A wind-up dies with possession (a whistle, a goal).
     The time it takes is taken back elsewhere, so that the match is the match it was: a man who receives the ball has made
     up his mind while it was on its way (he used to think for a seventh of a second with it at his feet, and now draws his
     leg back in that time), and a man on the ball looks up a little sooner. Over 120 six-minute matches between two
     computers: 173 passes tried a match and 123 made before and after, 1.8 goals before and 1.9 after. */
  function wind(p,kind,power,aim,fire,base){const dir=aim(),turn=Math.abs(((dir-p.face+Math.PI)%TAU+TAU)%TAU-Math.PI);
    p.wind={t:0,dur:(base==null?(kind==='shot'?.12+.05*power:kind==='lob'?.12:kind==='punt'?.2:.08):base)+Math.min(.03,turn/20),kind,power,dir,aim,fire};p.kid=S.t;p.kkind=kind;p.kpow=power}
  function doPass(p,m,loft,ease){const d0=hyp(m.x-p.x,m.y-p.y),T=d0/(loft?17:15);let tx=clamp(m.x+m.vx*T*.8,-HX+1,HX-1),ty=clamp(m.y+m.vy*T*.8,-HY+1,HY-1);
    const dx=tx-p.x,dy=ty-p.y,d=hyp(dx,dy)||1,ang=Math.atan2(dy,dx)+gauss()*(.018+(100-p.pas)*.0011+(nearOpp(p)<2?.03:0))*(ease||1);
    if(loft){const vh=clamp(d/(.9+d*.028),12,24),T2=d/vh;kick(p,Math.cos(ang)*vh,Math.sin(ang)*vh,GRAV*T2/2,'pass',m)}
    else{const v0=clamp(7.5+d*.52,9,25);kick(p,Math.cos(ang)*v0,Math.sin(ang)*v0,0,'pass',m)}}
  function doShot(p,aimY,power,ease){const gx=goalX(p.team),dx=gx-p.x,d=hyp(dx,aimY-p.y),sig=(.026+(100-p.sho)*.0011+power*.032+(nearOpp(p)<1.8?.03:0)+Math.max(0,d-10)*.0035+(p.spd>5.4?.018:0))*(ease||1);
    const ang=Math.atan2(aimY-p.y,dx)+gauss()*sig,v=17+power*12+(p.sho-60)*.04,T=d/v,zt=Math.max(.1,.2+R()*R()*1.7+gauss()*sig*d*.45);
    kick(p,Math.cos(ang)*v,Math.sin(ang)*v,(zt+4.9*T*T)/T,'shot',null);S.stat.shots[p.team]++;S.shot={team:p.team,p,t:S.t,x:p.x,y:p.y}}
  function own(p){if(b.kicker&&b.kicker.team===p.team&&b.kicker!==p&&b.kind==='pass'){S.stat.passes[p.team]++;b.assist={p:b.kicker,t:S.t}}else if(!b.kicker||b.kicker.team!==p.team)b.assist=null;
    if(b.kind==='shot'&&S.shot&&p.team===S.shot.team)S.shot=null;
    if(b.off&&b.off.team!==p.team)b.off=null;b.owner=p;b.last=p;b.lastTeam=p.team;b.kind=null;b.passTo=null;b.vx=b.vy=b.vz=0;b.z=0;p.diveSet=false;p.got=S.t;p.feet=false;
    /* he has made up his mind while the ball was on its way, so his leg goes back at once (he used to stand a seventh of a second over it). With help, a man the coach's own man is closing down still takes that touch first, as every man used to: it is where a thumb wins the ball */
    {const ho=HD[1-p.team],c=ho.A&&ho.ctrl>=0&&ho.idle<=1.2?S.players[ho.ctrl]:null;p.think=Math.min(p.think,c&&c.press&&hyp(c.x-p.x,c.y-p.y)<4?.14*Math.min(1,ho.A/.7):0)}{const hm=HD[p.team];if(hm.A&&hm.idle<=1.2&&!p.gk)p.shield=.45*hm.A}}
  function touch(p,dist){const sp=hyp(b.vx,b.vy,b.vz),theirs=b.last&&b.last.team!==p.team;
    if(b.off&&b.off.team===p.team&&b.off.set.indexOf(p)>=0){offside(p);return}
    if(p.gk&&inBox(p.x,p.y,p.team)){
      if(b.kind==='shot'&&theirs){S.stat.sot[b.last.team]++;S.stat.saves[p.team]++;emit('shot',{sub:'save',team:b.last.team,pid:b.last.pid,gk:p.pid,gkTeam:p.team,fx:S.shot?S.shot.x:b.x,fy:S.shot?S.shot.y:b.y,pen:!!(S.shot&&S.shot.pen),fk:!!(S.shot&&S.shot.fk)});S.shot=null;
        if((sp>21||dist>1)&&R()<.75+(60-p.han)*.004){const s=b.y>=p.y?1:-1,back=R()<.4;b.vx=(back?1:-1)*Math.sign(b.vx||-dirOf(p.team))*(2+R()*3);b.vy=s*(5+R()*4);b.vz=2+R()*2.5;b.last=p;b.lastTeam=p.team;b.kicker=p;b.kind=null;b.passTo=null;p.noOwn=.55;return}}
      /* a ball his own side played back to him with the foot, or threw in to him, is his to kick and not to pick up */
      if(b.kind==='pass'&&b.kicker&&b.kicker.team===p.team&&b.kicker!==p){own(p);p.feet=true;p.hold=0;p.think=.18+R()*.15;return}
      own(p);p.hold=1+R()*.7;return}
    if(b.kind==='shot'&&theirs&&sp>12){b.vx=-b.vx*(.2+R()*.25)+gauss()*2;b.vy=b.vy*.3+gauss()*3;b.vz=1+R()*3;b.last=p;b.lastTeam=p.team;b.kind=null;p.noOwn=.45;p.stun=.2;return}
    if(sp>16&&R()>.5+p.dri/220){b.vx=b.vx*.22+gauss()*1.5;b.vy=b.vy*.22+gauss()*1.5;b.vz=R()*2;b.last=p;b.lastTeam=p.team;if(b.kicker&&b.kicker.team!==p.team){b.kicker=p;b.assist=null}b.kind=null;b.passTo=null;p.noOwn=.4;return}
    own(p)}

  /* ---------- restarts ---------- */
  function lineUp(team){for(const p of S.players){const d=dirOf(p.team);let x=p.gk?-49.5:Math.min(p.bx+(p.slot==='FW'?-10:0),-1.5),y=p.by;
      if(p.team!==team&&!p.gk&&Math.hypot(x,y)<10.5)x=-10.5;p.x=x*d;p.y=y*d;p.vx=p.vy=0;p.face=p.team?Math.PI:0;p.stun=0;p.down=0;p.dive=0;p.celeb=0;p.hold=0;p.rs=null;p.fk=null;p.feet=false;p.manual=false;p.diveSet=false}
    const f=S.players.filter(p=>p.team===team&&p.slot==='FW'),t=f[Math.floor(f.length/2)]||S.players.find(p=>p.team===team&&!p.gk);t.x=-.5*dirOf(team);t.y=0;const m=f.find(p=>p!==t);if(m){m.x=-1*dirOf(team);m.y=4*dirOf(team)}return t}
  /* How long a restart takes: [not before, at the latest], seconds from the whistle. The man who takes it walks to the ball — he
     used to be put there in one frame, and so were the opponents who stood too near — and whoever is still too far when the
     later time comes is put there, so that no restart waits for a man at the other end of the pitch. */
  const WAIT={kickoff:[1.3,1.3],throw:[.9,2.6],corner:[1.2,3.2],gk:[1.1,2.6],fk:[1.3,3.4],pen:[2.8,4.4]},KEEP={kickoff:9.15,throw:3,corner:9.15,gk:6.5,fk:9.15,pen:9.15};
  function setDead(type,team,x,y,more){if(S.adv&&type!=='kickoff'&&!(more&&more.foul)){const F=S.adv;S.adv=null;whistle(F);return}if(type==='kickoff')x=y=0;for(const p of S.players){p.wind=null;p.wall=false;p.spot=null}S.wall=null;S.adv=null;S.pen=null;S.phase='dead';
    const D=S.dead=Object.assign({type,team,x,y,t:0,done:false,set:false,setT:0,taker:null,min:WAIT[type][0],max:WAIT[type][1]},more||{});if(D.foul&&D.foul.card){D.min+=1.4;D.max+=1.4}
    if(S.owed.length){for(const c of S.owed)book(c.p,c.kind);S.owed.length=0;if(type!=='kickoff'){D.min+=1.4;D.max+=1.4}}   /* play went on after a foul: its card is shown now that the ball is dead */
    b.owner=null;b.kind=null;b.passTo=null;b.off=null;b.vx=b.vy=b.vz=0;S.shot=null;S.prot=null;emit('dead',{kind:type,team,x,y,ind:!!D.ind});
    if(type==='kickoff'){dismiss();b.x=b.y=b.z=b.vx=b.vy=b.vz=0;D.taker=lineUp(team);D.done=D.set=true}}
  /* a wall: how many men depends on how near and how central the kick is; the first of them stands on the line from the ball to
     the near post, 9.15 m away, the others beside him toward the middle, and the keeper takes the other side of his goal */
  function buildWall(D){const t=1-D.team,gx=ownX(t),dist=hyp(gx-D.x,D.y);if(D.ind||dist>31||dist<12.5)return;const wide=Math.abs(D.y)>dist*.75+3,n=wide?(dist<22?2:1):dist<19?5:dist<23?4:dist<27?3:2;
    const near=D.y>=0?1:-1,ux=gx-D.x,uy=near*GY-D.y,L=hyp(ux,uy),px=D.x+ux/L*9.15,py=D.y+uy/L*9.15,nx=-uy/L,ny=ux/L,sg=-near*ny>0?1:-1;
    const men=S.players.filter(p=>p.team===t&&!p.gk&&!(p.down>.3)&&S.leave.indexOf(p)<0).sort((a,z)=>hyp(a.x-px,a.y-py)-hyp(z.x-px,z.y-py)).slice(0,n);
    S.wall={team:t,men,near,until:0,slots:men.map((p,i)=>[px+nx*sg*(i*.58-.2),py+ny*sg*(i*.58-.2)])};for(const p of men)p.wall=true}
  /* a penalty: the ball on the spot, the keeper on his line, everybody else outside the box, outside the arc and behind the ball */
  function penPlaces(D){const d=dirOf(D.team),gx=goalX(D.team),ex=gx-d*(BOXX+1);let k=0;const all=S.players.filter(p=>p!==D.taker).sort((a,z)=>a.y-z.y),n=all.length-2;
    for(const p of all){if(p.gk){p.spot=p.team===D.team?[ownX(p.team)+dirOf(p.team)*6,0]:[ownX(p.team)+dirOf(p.team)*.3,0];continue}
      const y=clamp((k-(n-1)/2)*2.5,-HY+2,HY-2);let x=ex-d*(k%2?3.4:.9);if(hyp(x-D.x,y)<9.7)x=D.x-d*Math.sqrt(9.7*9.7-y*y);p.spot=[x,y];k++}}
  /* sent off: he is gone from the match at the next stoppage (the picture shows him walking away). A keeper's gloves go to
     whoever the side can best spare */
  function sendOff(p){const i=S.players.indexOf(p);if(i<0)return;S.gone.push({pid:p.pid,team:p.team,x:p.x,y:p.y,t:S.t,number:p.number,gk:p.gk});
    const ctrl=HD.map(h=>h.ctrl>=0?S.players[h.ctrl]:null);S.players.splice(i,1);S.players.forEach((q,k)=>q.idx=k);HD.forEach((h,k)=>{h.ctrl=ctrl[k]&&ctrl[k]!==p?ctrl[k].idx:-1});
    if(b.owner===p)b.owner=null;if(b.last===p)b.last=null;if(b.kicker===p)b.kicker=null;if(b.passTo===p)b.passTo=null;if(b.assist&&b.assist.p===p)b.assist=null;if(S.shot&&S.shot.p===p)S.shot=null;for(const h of HD)if(h.help===p)h.help=null;
    if(p.gk){const c=S.players.filter(q=>q.team===p.team&&!q.gk).sort((a,z)=>(a.sho+a.pas+a.dri)-(z.sho+z.pas+z.dri))[0];if(c){c.gk=true;c.slot='GK';c.ref=38;c.han=38;c.pos=42;c.bx=BASE_X.GK;c.by=0;emit('keeper',{team:c.team,pid:c.pid})}}
    emit('off',{team:p.team,pid:p.pid})}
  function dismiss(){if(!S.leave.length)return;for(const p of S.leave)sendOff(p);S.leave.length=0}
  function deadStep(dt){const D=S.dead;D.t+=dt;
    /* whoever was sent off goes once his card has been shown; the restart then waits for the ten to take their places again (a keeper who went has left his goal to a man who was outside the box) */
    if(D.t>=1.5&&!S.ref.card&&S.leave.length){const gkWent=S.leave.some(p=>p.gk);dismiss();if(D.done&&D.type!=='kickoff'){if(S.players.indexOf(D.taker)<0){D.done=D.set=false;D.t=.5;return}if(D.type==='pen')penPlaces(D);const w=gkWent?3.4:1.2;D.min=Math.max(D.min,D.t+w);D.max=Math.max(D.max,D.t+w+1.2)}}
    if(!D.done&&D.t>=.55){D.done=true;b.x=D.x;b.y=D.y;b.z=0;b.vx=b.vy=b.vz=0;const gx=goalX(D.team),d=dirOf(D.team),dg=hyp(gx-D.x,D.y);
      let c=S.players.filter(p=>p.team===D.team&&!(p.down>.3)&&(D.type==='gk'?p.gk:!p.gk));if(!c.length)c=S.players.filter(p=>p.team===D.team);
      let tk=c[0];if(D.type==='pen'||(D.type==='fk'&&!D.ind&&dg<30&&Math.abs(D.y)<dg*.8+5)){for(const p of c)if(p.sho>tk.sho)tk=p;D.shoot=true}   // a kick at goal is the side's best striker's
      else for(const p of c)if(hyp(p.x-D.x,p.y-D.y)<hyp(tk.x-D.x,tk.y-D.y))tk=p;
      D.taker=tk;const ix=-Math.sign(D.x)||0,iy=-Math.sign(D.y)||0,n=hyp(ix,iy)||1;let inx=0,iny=iy;
      if(D.type==='gk'||D.type==='pen'){inx=d;iny=0}else if(D.type==='corner'){inx=ix/n;iny=iy/n}else if(D.type==='fk'){const ux=dg<40?gx-D.x:d,uy=dg<40?-D.y:0,l=hyp(ux,uy)||1;inx=ux/l;iny=uy/l}
      D.sx=D.x-inx*.5;D.sy=D.y-iny*.5;D.face=Math.atan2(iny,inx);if(D.type==='fk')buildWall(D);
      if(D.type==='throw'){D.sx=D.x;D.sy=Math.sign(D.y)*(HY+.1)}   /* his feet on the line */
      if(D.type==='pen'){const sd=tk.pid%2?1:-1;D.sx=D.x-d*3.1;D.sy=D.y+sd*.95;D.face=Math.atan2(-sd*.95,d*3.1);penPlaces(D)}}
    if(D.done&&!D.set){const tk=D.taker,dd=hyp(tk.x-D.sx,tk.y-D.sy);
      if(dd<.6||D.t>=D.max){tk.x=D.sx;tk.y=D.sy;tk.vx=tk.vy=0;tk.spd=0;tk.face=D.face;tk.stun=0;tk.down=0;D.set=true;D.setT=D.t}
      else{tk.manual=false;tk.tx=D.sx;tk.ty=D.sy;tk.run=dd>5;movePlayer(tk,dt)}}
    const walled=!S.wall||D.t>=D.max+1.2||S.wall.men.every((q,i)=>hyp(q.x-S.wall.slots[i][0],q.y-S.wall.slots[i][1])<.8);   /* the whistle waits for the wall, though not for ever */
    if(D.set&&walled&&D.t>=D.min&&D.t-D.setT>=(D.type==='kickoff'?0:.3)&&!(S.ref.card&&D.type!=='kickoff'&&D.t<D.max+2.5)){dismiss();if(S.players.indexOf(D.taker)<0){D.done=D.set=false;D.t=.5;return}   /* (the card is shown before the ball is in play again, and whoever was sent off has gone) */
      const tk=D.taker;S.phase='play';b.owner=tk;b.last=tk;b.lastTeam=tk.team;b.kicker=null;b.assist=null;tk.rs=D.type;tk.fk=D.type==='fk'?{ind:!!D.ind,shoot:!!D.shoot}:null;tk.think=.45+R()*.4;tk.got=S.t;if(tk.gk){tk.hold=.7;tk.feet=true}
      S.prot={team:D.team,until:S.t+(D.type==='fk'?4.5:D.type==='pen'?60:2.4),r:KEEP[D.type],x:D.x,y:D.y};if(S.wall)S.wall.until=S.t+5.5;
      if(D.type!=='kickoff')for(const p of S.players)if(p.team!==D.team&&!p.wall&&!p.spot){const c=clearOf(p.x,p.y,D.x,D.y,S.prot.r);if(c){p.x=c[0];p.y=c[1]}}   /* (whoever did not get out in time; seldom, since they had the whole stoppage to walk) */
      if(D.type==='pen'){S.pen={team:D.team,taker:tk,gk:S.players.find(q=>q.team!==D.team&&q.gk)||null,x:D.x,y:D.y,t:0,at:.9+R()*.7,idle:0,taken:false,go:null,aim:[0,.2],side:0};b.owner=null;b.x=D.x;b.y=D.y;tk.rs=null;if(cfg.penAsk&&(HD[0].on||HD[1].on)){S.pen.ask=true;emit('penask',{team:D.team,pid:tk.pid,gk:S.pen.gk?S.pen.gk.pid:null})}}S.dead=null}}
  /* until the ball is in play again the other side keeps its distance: its men walk out of the circle (they used to be put on its edge) */
  /* the nearest place to (x,y) that is r from (cx,cy) and on the pitch: straight out where that is grass, otherwise round the
     circle until it is (a corner's circle is three quarters off the pitch) */
  function clearOf(x,y,cx,cy,r){let dx=x-cx,dy=y-cy,d=hyp(dx,dy);if(d>=r)return null;if(d<.01){dx=-cx;dy=-cy;d=hyp(dx,dy)||1}
    const a0=Math.atan2(dy,dx);for(let k=0;k<=18;k++)for(const sg of k?[1,-1]:[1]){const a=a0+sg*k*.1745,xx=cx+Math.cos(a)*r,yy=cy+Math.sin(a)*r;if(Math.abs(xx)<=HX-.3&&Math.abs(yy)<=HY-.3)return [xx,yy]}
    return [clamp(cx+dx/d*r,-HX,HX),clamp(cy+dy/d*r,-HY,HY)]}
  function keepOff(D){if(!D.done||D.type==='kickoff')return;const r=KEEP[D.type]+.3;for(const p of S.players){if(p.team===D.team||p.wall||p.spot)continue;
      const c=clearOf(p.tx,p.ty,D.x,D.y,r);if(c){p.tx=c[0];p.ty=c[1]}if(hyp(p.x-D.x,p.y-D.y)<r-.3)p.run=true}}
  function outOfPlay(){const sx=Math.sign(b.x),sy=Math.sign(b.y)||1,lt=b.lastTeam;
    if(Math.abs(b.y)>HY+.15&&Math.abs(b.x)<=HX+.2){flag(b.x>0?0:1,'throw',1.7,lt===0?-1:1);setDead('throw',lt===0?1:0,clamp(b.x,-HX+1.5,HX-1.5),sy*(HY-.25));return true}
    if(Math.abs(b.x)>HX+.15){const defend=sx>0?1:0 /* whose goal line */;if(b.kind==='shot'&&S.shot)emit('shot',{sub:'off',team:S.shot.team,pid:S.shot.p.pid,fx:S.shot.x,fy:S.shot.y,pen:!!S.shot.pen,fk:!!S.shot.fk});
      flag(sx>0?0:1,lt===defend?'corner':'gk',1.5,sx);if(lt===defend){S.stat.corners[1-defend]++;emit('corner',{team:1-defend});setDead('corner',1-defend,sx*(HX-.35),sy*(HY-.35))}else setDead('gk',defend,sx*(HX-5.5),0);return true}
    return false}
  function goalLine(){ /* did the ball cross a goal line in this step, and where */
    const ax=Math.abs(b.px),bx=Math.abs(b.x);if(!(ax<=HX&&bx>HX)||Math.sign(b.x)!==Math.sign(b.px||b.x))return false;const f=(HX-ax)/(bx-ax),yc=b.py+(b.y-b.py)*f,zc=b.pz+(b.z-b.pz)*f,side=Math.sign(b.x);
    if(Math.abs(yc)<GY-.06&&zc<GZ-.06){const team=side>0?0:1;S.score[team]++;S.stat.sot[team]++;let sc=b.owner&&b.owner.team===team?b.owner:b.kicker&&b.kicker.team===team?b.kicker:null,og=null;
      if(b.last&&b.last.team!==team){if(S.shot&&S.shot.team===team&&S.t-S.shot.t<3)sc=S.shot.p;else{og=b.last;sc=null;S.stat.sot[team]--}}
      if(sc&&!S.shot&&b.owner===sc)S.stat.shots[team]++;
      const as=sc&&b.assist&&b.assist.p.team===team&&b.assist.p!==sc&&S.t-b.assist.t<12?b.assist.p:null;
      emit('goal',{team,pid:sc?sc.pid:null,asst:as?as.pid:null,og:og?og.pid:null,pen:!!(S.shot&&S.shot.pen&&sc===S.shot.p),fk:!!(S.shot&&S.shot.fk&&sc===S.shot.p),score:[...S.score],y:yc,fx:S.shot&&S.shot.team===team?S.shot.x:(sc?sc.x:b.px),fy:S.shot&&S.shot.team===team?S.shot.y:(sc?sc.y:b.py)});if(sc)sc.celeb=1;
      S.phase='goal';S.goalT=0;S.kickoffTeam=1-team;b.owner=null;b.kind=null;S.shot=null;b.vx*=.25;b.vy*=.25;b.vz=0;return true}
    if(Math.abs(yc)<GY+.16&&zc<GZ+.16){if(b.kind==='shot'&&S.shot)emit('shot',{sub:'post',team:S.shot.team,pid:S.shot.p.pid,fx:S.shot.x,fy:S.shot.y,pen:!!S.shot.pen,fk:!!S.shot.fk});b.x=side*(HX-.12);b.vx=-b.vx*.45;b.vy+=gauss()*2;b.kind=null;b.passTo=null;S.shot=null;return true}
    return false}

  /* ---------- a team thinks ---------- */
  function lane(p,m){let best=99;const dx=m.x-p.x,dy=m.y-p.y,L2=dx*dx+dy*dy,L=Math.sqrt(L2);for(const o of S.players){if(o.team===p.team)continue;const t=clamp(((o.x-p.x)*dx+(o.y-p.y)*dy)/L2,0,1);if(t<.08)continue;const c=hyp(o.x-(p.x+dx*t),o.y-(p.y+dy*t))-t*L*.07;if(c<best)best=c}return best}
  function bestPass(p,urgent,noKeeper,maxL){const d=dirOf(p.team),gx=goalX(p.team),dSelf=hyp(gx-p.x,p.y),thr=p.rs==='throw'||p.rs==='corner'||p.rs==='gk',seeOff=RULES.offside&&!thr?.72+p.pas*.003:0,seeNear=.3+p.pas*.003,L0=seeOff?Math.max(offLine(p.team),p.x*d):0;let best=null;
    for(const m of S.players){if(m.team!==p.team||m===p||(m.gk&&(noKeeper||!urgent)))continue;const L=hyp(m.x-p.x,m.y-p.y);if(L<5||L>(maxL||42))continue;
      if(seeOff&&m.x*d>L0+.3&&R()<(m.x*d>L0+1.6?seeOff:seeNear))continue;   /* a man beyond the line is not a man to pass to, as far as the passer can see it: a yard he cannot */const ln=lane(p,m),need=1.4+(100-p.pas)*.012;
      const loft=ln<need&&L>18;if(ln<need&&!loft)continue;let open=99;for(const o of S.players)if(o.team!==p.team){const q=hyp(o.x-m.x,o.y-m.y);if(q<open)open=q}
      const sc=(m.x-p.x)*d*.55+Math.min(open,10)*.9+(dSelf-hyp(gx-m.x,m.y))*.45-L*.12-(loft?5:0)+(m.slot==='FW'?2:0)+(urgent?5:0)+R()*2.5;if(!best||sc>best.sc)best={m,sc,loft}}
    return best}
  const toMate=(p,m)=>()=>Math.atan2(m.y-p.y,m.x-p.x),passTo=(p,m,loft,ease,base,again)=>wind(p,loft?'lob':'pass',loft?.7:.5,toMate(p,m),()=>{const o=again&&again(m);if(o)doPass(p,o.m,o.loft,ease);else doPass(p,m,loft,ease)},base);
  /* is the man he drew his leg back for still on? if not, who is */
  const still=(p,urgent,noKeeper)=>m=>{const L=hyp(m.x-p.x,m.y-p.y);if(L>=5&&L<=42&&lane(p,m)>=1.4+(100-p.pas)*.012&&!(RULES.offside&&p.rs==null&&isOff(m,p.x)&&R()<(m.x*dirOf(p.team)>Math.max(offLine(p.team),p.x*dirOf(p.team))+1.6?.8:.35)))return null;return bestPass(p,urgent,noKeeper)};
  function carrier(p,dt){const d=dirOf(p.team),gx=goalX(p.team),dist=hyp(gx-p.x,p.y),press=nearOpp(p);if(p.wind)return;p.think-=dt;
    if(p.gk){p.tx=p.x;p.ty=p.y;p.run=false;if(p.hold>0){p.hold-=dt;return}const ft=p.feet /* at his feet (a goal kick, a ball played back to him): kicked off the grass, not out of his hands */,o=bestPass(p,true,true);
      if(o){const lf=o.loft||hyp(o.m.x-p.x,o.m.y-p.y)>26;wind(p,lf?(ft?'lob':'punt'):(ft?'pass':'throw'),.6,toMate(p,o.m),()=>{const n=bestPass(p,true,true)||o;doPass(p,n.m,n.loft||hyp(n.m.x-p.x,n.m.y-p.y)>26)},lf?(ft?.14:.2):(ft?.1:.16))}
      else{const a=(R()-.5)*.8;wind(p,ft?'lob':'punt',1,()=>Math.atan2(Math.sin(a)*21,Math.cos(a)*21*d),()=>kick(p,Math.cos(a)*21*d,Math.sin(a)*21,10,'pass',null),ft?.16:.2)}return}
    if(p.think>0)return;p.think=.17+R()*.2+(85-p.pas)*.002;
    if(p.rs){const type=p.rs;
      if(type==='throw'){const o=bestPass(p,true,true,19);if(o){const m0=o.m;wind(p,'throwin',.5,toMate(p,m0),()=>{const n=bestPass(p,true,true,19);doThrow(p,n?n.m:m0)},.36)}
        else{const sy=-Math.sign(p.y||1);wind(p,'throwin',.8,()=>Math.atan2(sy*.45,d),()=>throwBall(p,d*9.5,sy*4.3,4.5,null),.36)}return}
      if(type==='fk'&&p.fk){if(p.fk.shoot&&!p.fk.ind&&R()<(dist<21?.85:dist<25?.6:.3)*clamp(p.sho/72,.6,1.15)){fkShoot(p,null,null);return}
        if(p.x*d>18){let m=null,bd=99;for(const q of S.players)if(q.team===p.team&&q!==p&&!q.gk){const s2=hyp(q.x-(gx-10*d),q.y);if(s2<bd){bd=s2;m=q}}if(m&&hyp(m.x-p.x,m.y-p.y)>8){passTo(p,m,true,1,.2);return}}}
      if(type==='corner'){let m=null,bd=99;for(const q of S.players)if(q.team===p.team&&q!==p&&!q.gk){const s=hyp(q.x-(gx-11*d),q.y);if(s<bd){bd=s;m=q}}if(m){passTo(p,m,true,1,.18);return}}
      const o=bestPass(p,true,true);if(o){passTo(p,o.m,o.loft,1,.16,still(p,true,true));return}p.rs=null}
    if(dist<26){let blocked=false;const ang=Math.atan2(-p.y,gx-p.x);for(const o of S.players)if(o.team!==p.team&&!o.gk){const ox=o.x-p.x,oy=o.y-p.y,al=ox*Math.cos(ang)+oy*Math.sin(ang);if(al>.5&&al<9&&Math.abs(-ox*Math.sin(ang)+oy*Math.cos(ang))<.9){blocked=true;break}}
      const wide=Math.abs(p.y)>dist*.85+4;let ps=dist<11?.95:dist<16?.55:dist<21?.2:.04;if(blocked)ps*=.25;if(wide)ps*=.15;if(press<1.6)ps=Math.min(1,ps*1.5);
      if(R()<ps){const gk=S.players.find(q=>q.team!==p.team&&q.gk),s=gk&&gk.y>0?-1:1,ay=s*(1.6+R()*1.5),pw=clamp(.45+dist*.02+R()*.2,.4,1);wind(p,'shot',pw,()=>Math.atan2(ay-p.y,gx-p.x),()=>doShot(p,ay,pw));return}}
    const urgent=press<2.6,o=bestPass(p,urgent,false);let ahead=99;for(const q of S.players)if(q.team!==p.team){const ox=(q.x-p.x)*d,oy=q.y-p.y;if(ox>0&&ox<9&&Math.abs(oy)<ox*.8+1.5)ahead=Math.min(ahead,hyp(ox,oy))}
    const drib=(ahead>7?9:ahead>4?4:0)+(dist<30?3:0)+p.dri*.04-(urgent?4:0);
    if(o&&o.sc>drib+2){passTo(p,o.m,o.loft,1,null,still(p,urgent,false));return}
    let tx=gx-p.x,ty=-p.y*(dist<30?1:.25);const n=hyp(tx,ty)||1;tx/=n;ty/=n;let near=null,nd=7;for(const q of S.players)if(q.team!==p.team&&!q.gk){const q2=hyp(q.x-p.x,q.y-p.y);if(q2<nd&&(q.x-p.x)*d>-1){nd=q2;near=q}}
    if(near){const s=((near.x-p.x)*-ty+(near.y-p.y)*tx)>0?-1:1,k=.9*(1-nd/7),qx=-ty,qy=tx;tx+=qx*s*k;ty+=qy*s*k}
    p.tx=clamp(p.x+tx*7,-HX+1,HX-1);p.ty=clamp(p.y+ty*7,-HY+1.5,HY-1.5);p.run=ahead>5&&p.en>.25}
  /* A free kick at goal. Over the wall to the post it guards, struck so that it comes down again (dip: what a taker does with
     the laces across the ball; the rest of what spin does is for the next stage), or round it to the keeper's side, low and
     hard. A keeper behind a wall sees a ball that comes over it late. aimY and pw are a hand's: where the stick pointed and
     how long the button was held — with the right length of press at .6: longer flattens it into the wall or lifts it over
     the bar, shorter floats it to the keeper. */
  function fkShoot(p,aimY,pw){const gx=goalX(p.team),W=S.wall,near=W?W.near:(p.y>=0?1:-1),ay=aimY!=null?aimY:(R()<.62?near:-near)*(GY-.45-R()*.75);
    wind(p,'shot',pw==null?.6:pw,()=>Math.atan2(ay-p.y,gx-p.x),()=>{const dx=gx-p.x,dy=ay-p.y,dist=hyp(dx,dy);let over=false;
      if(W)for(const s2 of W.slots){const t=clamp(((s2[0]-p.x)*dx+(s2[1]-p.y)*dy)/(dist*dist),0,1);if(hyp(s2[0]-(p.x+dx*t),s2[1]-(p.y+dy*t))<.5){over=true;break}}
      let v,vz,dip=0;
      if(over){   /* about nine tenths of a second in the air from anywhere, with as much dip as that needs to clear the wall and still come down under the bar — as far as his foot can give it: what is missing shows as a ball that sails over */
        const v0=clamp(dist/(.88+gauss()*.05),19.5,29.5),zt=1.25+R()*.85;v=pw==null?v0:v0+(pw-.6)*(HD[p.team].A?7:12);const T=dist/v,t1=8.7/v,H=2.45;   /* (the wall jumps to 2.15 m and a man is half a metre thick: over him means that high that early) */
        dip=clamp((H*T/t1-zt)/(T*(T-t1))/(GRAV/2)-1,0,.8+(p.sho-60)*.012);const g2=GRAV*(1+dip)/2;vz=(zt+g2*T*T)/T;const z1=vz*t1-g2*t1*t1;if(z1<H)vz+=(H-z1)/t1}
      else{const ideal=24+(p.sho-60)*.05,zt=.3+R()*1.2;v=pw==null?ideal+R()*3-1:ideal+(pw-.6)*(HD[p.team].A?7:12);const T=dist/v;vz=(zt+GRAV/2*T*T)/T}
      /* (gauss() has a spread of a half: the numbers beside it are twice the spread they give) */
      const sg=.05+(100-p.sho)*.0013,ang=Math.atan2(dy,dx)+gauss()*sg;vz+=gauss()*(over?1+(100-p.sho)*.02:.4+(100-p.sho)*.014);
      kick(p,Math.cos(ang)*v,Math.sin(ang)*v,vz,'shot',null);b.dip=dip;S.stat.shots[p.team]++;S.shot={team:p.team,p,t:S.t,x:p.x,y:p.y,fk:true};S.fkAt=S.t;
      if(over){const gk=S.players.find(q=>q.team!==p.team&&q.gk);if(gk)gk.blind=R()*.06-.05}},.22)}   /* (he is set and waiting for it, and sees it late over the wall) */
  /* a shot is coming: where it will pass him, after how long he moves, how fast he goes. The numbers are the whole of a save —
     from sixteen metres a ball into the corner beats him, the same ball a metre and a half inside it does not */
  function dive(p,dt){const d=dirOf(p.team);
    if(b.kind==='shot'&&b.last&&b.last.team!==p.team&&!b.owner&&b.vx*-d>3){const tt=(p.x-b.x)/b.vx;
      if(tt>0&&tt<1.7){if(!p.diveSet){const yh=b.y+b.vy*tt,zh=b.z+b.vz*tt-4.9*(1+(b.dip||0))*tt*tt;if(Math.abs(yh)<GY+1.2&&zh<3){p.diveSet=true;p.react=.32-(p.ref-50)*.002+(p.blind||0);p.blind=0;p.diveY=yh+gauss()*(100-p.pos)*.006;p.diveZ=Math.max(0,zh)}}
        if(p.diveSet){p.react-=dt;if(p.react<=0){const dy=p.diveY-p.y,vd=3.9+(p.ref-50)*.03;p.manual=true;p.mvx=0;p.mvy=Math.abs(dy)<.15?0:Math.sign(dy)*vd;if(Math.abs(dy)>.9||p.dive)p.dive=(Math.sign(p.dive)||Math.sign(dy))*Math.min(1,Math.abs(p.dive)+dt*5)}return true}}}
    else if(p.diveSet){p.diveSet=false;p.manual=false}
    if(!p.diveSet&&p.dive)p.dive=Math.abs(p.dive)<.05?0:p.dive*(1-Math.min(1,dt*3));return false}
  function keeper(p){if(p.diveSet)return;const gx=ownX(p.team);p.manual=false;if(p.spot){p.tx=p.spot[0];p.ty=p.spot[1];p.run=false;return}
    const dx=b.x-gx,dy=b.y,dist=hyp(dx,dy)||1,o=b.owner;
    /* a man is shaping to shoot: a keeper sets himself and stops coming. He used to face a ball that left in the instant it was
       chosen; while the leg is back he would otherwise gain a metre on every shot, and a one-on-one from ten metres went in 42
       times in 120 instead of 74. Setting himself like this it is 74 again. */
    if(o&&o.team!==p.team&&o.wind&&o.wind.kind==='shot'){p.tx=p.x;p.ty=p.y;p.run=false;p.vx*=.7;p.vy*=.7;return}let out=clamp(2.2+dist*.06,2.2,7);
    if(o&&o.team!==p.team&&dist<16){let cov=99;for(const q of S.players)if(q.team===p.team&&!q.gk)cov=Math.min(cov,hyp(q.x-o.x,q.y-o.y));if(cov>3.2)out=HD[o.team].help===o?clamp(2.2+(dist-4.7)*(1-.5*Math.min(1,HD[o.team].A)),2.2,9):clamp(dist-2.5,2.2,9)}
    if(S.wall&&S.wall.team===p.team&&b.kind!=='shot')out=1.1;   /* behind a wall he stays on his line (a ball over it comes down behind a keeper who stands out) and takes the side the wall does not cover */
    p.tx=gx+dx/dist*out;p.ty=clamp(dy/dist*out,-GY+.2,GY-.2);p.run=false;if(S.wall&&S.wall.team===p.team&&b.kind!=='shot')p.ty=clamp(p.ty-S.wall.near*.35,-GY+.3,GY-.3);
    if(!o&&b.kind!=='shot'&&S.path.length&&S.phase==='play'){const k=meet(p);if(k<99){const q=S.path[k];if(inBox(q[0],q[1],p.team)){let ok=true;for(const e of S.players)if(e.team!==p.team&&meet(e)<=k+2){ok=false;break}if(ok){p.tx=q[0];p.ty=q[1];p.run=true}}}}}
  function think(dt){const o=b.owner;if(!o)predict();else S.path.length=0;
    for(const team of [0,1]){const hd=HD[team],hm=hd.A&&hd.ctrl>=0&&S.players[hd.ctrl].manual&&!S.players[hd.ctrl].press&&b.owner!==S.players[hd.ctrl]?S.players[hd.ctrl]:null,ps=S.players.filter(p=>p.team===team&&!p.gk&&p!==hm);let chaser=null,cover=null,second=null;
      const offs=b.off&&b.off.team===team?b.off.set:null,dT=dirOf(team),holdLine=RULES.offside&&((o&&o.team===team)||(!o&&b.lastTeam===team&&!b.thrown)),line=holdLine?Math.max(offLine(team),b.x*dT):0;
      if(!o){let bk=99;for(const p of ps){if(offs&&offs.indexOf(p)>=0)continue;   /* a man who was offside when it was played leaves it to another */const k=meet(p);if(k<bk){bk=k;chaser=p}}if(b.passTo&&b.passTo.team===team&&!b.passTo.gk)chaser=b.passTo}
      else if(o.team!==team&&!(o.gk&&o.hold>0)){const s=ps.map(p=>[hyp(p.x-o.x,p.y-o.y),p]).sort((x,y)=>x[0]-y[0]);chaser=s[0]&&s[0][1];const gx=ownX(team);for(const [,p] of s.slice(1))if(Math.abs(p.x-gx)<Math.abs(o.x-gx)+4){cover=p;break}
        if(Math.abs(o.x-gx)<(HD[o.team].help===o?30:44))for(const [d,p] of s.slice(1))if(p!==cover&&d<11&&p.slot!=='FW'){second=p;break}}
      for(const p of S.players){if(p.team!==team)continue;if(p.gk){if(b.owner!==p)keeper(p);continue}if(b.owner===p||p===hm)continue;if(hd.A&&p.idx===hd.ctrl&&p.manual&&p.press)continue;
        if(p.spot){p.tx=p.spot[0];p.ty=p.spot[1];p.run=hyp(p.tx-p.x,p.ty-p.y)>6;continue}
        if(p.wall&&S.wall){const s2=S.wall.slots[S.wall.men.indexOf(p)];if(s2){p.tx=s2[0];p.ty=s2[1];p.run=hyp(p.tx-p.x,p.ty-p.y)>2.5;continue}}
        if(p===chaser||p===second){if(!o){const k=Math.min(meet(p),S.path.length-1),q=S.path[Math.max(0,k)]||[b.x,b.y];p.tx=q[0];p.ty=q[1]}else{const gx=ownX(team),ux=gx-o.x,uy=-o.y,n=hyp(ux,uy)||1,dd=hyp(p.x-o.x,p.y-o.y),ld=clamp(dd/7.5,.15,1.3);if(dd<2.6){p.tx=b.x+o.vx*.15;p.ty=b.y+o.vy*.15}else{p.tx=o.x+o.vx*ld+ux/n*.5;p.ty=o.y+o.vy*ld+uy/n*.5}}p.run=p.en>.2;continue}
        if(p===cover){const gx=ownX(team),ux=gx-o.x,uy=-o.y,n=hyp(ux,uy)||1;p.tx=o.x+ux/n*7;p.ty=o.y+uy/n*7;p.run=hyp(p.tx-p.x,p.ty-p.y)>8&&p.en>.3;continue}
        let [ax,ay]=anchor(p);
        if(o&&o.team!==team){let mk=null,md=9;for(const q of S.players)if(q.team!==team&&!q.gk&&q!==o){const s=hyp(q.x-ax,q.y-ay);if(s<md){md=s;mk=q}}if(mk){const gx=ownX(team),ux=gx-mk.x,uy=-mk.y,n=hyp(ux,uy)||1;ax=(ax+mk.x+ux/n*1.6)/2;ay=(ay+mk.y+uy/n*1.6)/2}}
        else if(o&&o.team===team){const s=hyp(o.x-ax,o.y-ay);if(s<7){const ux=ax-o.x,uy=ay-o.y,n=hyp(ux,uy)||1;ax=o.x+ux/n*8;ay=o.y+uy/n*8}}
        p.tx=clamp(ax,-HX+.5,HX-.5);p.ty=clamp(ay,-HY+.5,HY-.5);
        if(holdLine&&p.tx*dT>line-.7)p.tx=(line-.7)*dT;   /* his side has the ball: he waits on the right side of the last line */
        p.run=hyp(p.tx-p.x,p.ty-p.y)>14&&p.en>.45}}}

  /* ---------- whoever plays: which of his men he has, and what his hands ask for ---------- */
  function pickCtrl(input,dt){const was=H.ctrl;pickCtrl0(input,dt);if(H.A&&H.ctrl!==was&&H.ctrl>=0){const m=hyp(input.mx||0,input.my||0);H.sw={t:S.t,x:m>.16?input.mx/m:0,y:m>.16?input.my/m:0}}}
  function pickCtrl0(input,dt){if(!H.on){H.ctrl=-1;return}const T=H.team;H.ctrlLock-=dt;H.ctrlT-=dt;const cur=S.players[H.ctrl],o=b.owner;
    if(o&&o.team===T&&!o.gk){H.ctrl=o.idx;return}if(b.passTo&&b.passTo.team===T&&!b.passTo.gk&&!o){H.ctrl=b.passTo.idx;return}
    const cand=S.players.filter(p=>p.team===T&&!p.gk),score=p=>o?hyp(p.x-o.x,p.y-o.y)/7:(S.path.length?meet(p)*.1+hyp(p.x-b.x,p.y-b.y)*.01:hyp(p.x-b.x,p.y-b.y)/7);
    const ranked=cand.map(p=>[score(p),p]).sort((x,y)=>x[0]-y[0]);
    if(input&&input.sw){const nx=ranked.find(([,p])=>p!==cur);if(nx){H.ctrl=nx[1].idx;H.ctrlLock=1.4}return}
    if(!cur||cur.team!==T||cur.gk){H.ctrl=ranked[0][1].idx;return}
    if(H.ctrlLock>0||H.ctrlT>0)return;H.ctrlT=.3;if(ranked[0][1]!==cur&&ranked[0][0]<score(cur)-.55)H.ctrl=ranked[0][1].idx}
  /* ---------- the laws: a tackle that takes the man, what it costs, and when the referee lets play go on ----------
     A tackle is a throw of the dice between winning the ball and missing it; a third face is now on the dice. How likely the man
     is taken instead of the ball: little for a foot put in from the front, more for a lunge, a great deal from behind, a
     little more against a quick man. What it costs is the referee's judgement of the same things — a booking for a reckless
     one or for stopping an attack that was going somewhere, a sending-off for the last man who brings down a runner with
     the goal in front of him (a booking and a penalty when that is in the box: he was trying for the ball) and, seldom, for a
     lunge from behind. Numbers aimed at a match that feels refereed and not interrupted: four to six fouls in six minutes of
     play, a card in most matches, a red in one of a dozen. */
  function lastMan(dfn,car){const d=dirOf(car.team),gx=goalX(car.team);if(hyp(gx-car.x,car.y)>36||car.vx*d<.5)return false;
    for(const q of S.players)if(q.team===dfn.team&&q!==dfn&&!q.gk&&(q.x-car.x)*d>-1.5&&Math.abs(q.y-car.y)<14)return false;return true}
  function book(p,kind){if(S.players.indexOf(p)<0||S.leave.indexOf(p)>=0)return;const left=count(p.team)-S.leave.filter(q=>q.team===p.team).length;   /* (a side is not left with fewer than seven: that match would be abandoned, and this one is played out) */
    if(kind==='yel'){p.yel++;S.stat.yel[p.team]++;emit('card',{team:p.team,pid:p.pid,kind:'yel',second:p.yel>=2});if(p.yel<2||left<=7)return}else if(left<=7)return;
    S.stat.red[p.team]++;emit('card',{team:p.team,pid:p.pid,kind:'red',second:kind==='yel'});S.leave.push(p);S.ref.card={pid:p.pid,kind:'red',t:0}}
  function whistle(F){S.adv=null;S.stat.fks[F.team]++;refSig(F.pen?'pen':'fk',1.6,F.team);if(F.card){S.ref.card={pid:F.by.pid,kind:F.card,t:0};book(F.by,F.card)}
    if(F.pen){S.stat.pens[F.team]++;emit('penalty',{team:F.team,by:F.by.pid,on:F.on.pid});setDead('pen',F.team,goalX(F.team)-11*dirOf(F.team),0,{foul:F})}else setDead('fk',F.team,F.x,F.y,{foul:F})}
  function foul(dfn,car,lunge,behind,late,force){const t=car.team,d=dirOf(t),x=clamp(car.x,-HX+.5,HX-.5),y=clamp(car.y,-HY+.5,HY-.5),pen=inBox(x,y,dfn.team),last=!late&&lastMan(dfn,car);
    S.stat.fouls[dfn.team]++;car.down=1.5;car.stun=1.5;car.hit=0;car.wind=null;car.noOwn=1.5;car.rs=null;dfn.stun=.7;let cover=0;
    for(const q of S.players)if(q.team===dfn.team&&!q.gk&&q!==dfn&&(q.x-car.x)*d>0&&hyp(q.x-car.x,q.y-car.y)<14)cover++;
    const going=car.x*d>8&&car.vx*d>1.5&&cover<2;let card=null;
    const hsf=HD[dfn.team],soft=hsf.on&&dfn.idx===hsf.ctrl&&hsf.idle<=1.2?1-.35*Math.min(1,hsf.A):1;   // (a helped hand is booked a little less)
    if(last)card=pen?'yel':'red';else if(behind&&lunge&&R()<.018*soft)card='red';else if(R()<((late?(lunge?.3:.14):behind&&lunge?.34:lunge?.1:behind?.08:.015)+(going&&!late?.2:0))*soft)card='yel';
    if(card==='red'&&count(dfn.team)<=7)card='yel';if(card==='yel'&&dfn.yel&&!last&&R()<(soft<1?.65:.45))card=null;if(force&&'card' in force)card=force.card;   // (and a referee thinks twice before a second one)
    const F={by:dfn,on:car,team:t,x,y,pen,card,late:!!late,t:0,t0:S.t};emit('foul',{team:dfn.team,pid:dfn.pid,on:car.pid,onTeam:t,x,y,pen,lunge:!!lunge,behind:!!behind,late:!!late,last,going,card});
    /* a late one: the ball has gone and is left to go where it was going. Otherwise it runs on loose from his feet */
    if(!late){b.owner=null;b.vx=car.vx*.8+gauss()*1.2;b.vy=car.vy*.8+gauss()*1.2;b.vz=0;b.z=0;b.last=car;b.lastTeam=t;b.kicker=null;b.kind=null;b.passTo=null;b.off=null}
    /* play on? Not for a sending-off, and (unless the ball was already on its way) not for a penalty or in a side's own third,
       where there is nothing to gain */
    if(card==='red'||(!late&&(pen||x*d<-14))){whistle(F);return}S.adv=F;refSig('adv',1.2,t)}
  /* advantage: for a moment the fouled side may keep the ball. If one of its men has it under control, or it gets a shot away,
     play goes on and the card waits for the next stoppage; if the other side has it, or nobody does for long enough, the
     whistle goes after all. A goal stands. */
  function advOn(F){S.adv=null;emit('adv',{team:F.team});if(F.card)S.owed.push({p:F.by,kind:F.card})}
  function advStep(dt){const F=S.adv;F.t+=dt;if(S.phase==='goal'){S.adv=null;if(F.card)S.owed.push({p:F.by,kind:F.card});return}
    if(S.phase!=='play'){whistle(F);return}const o=b.owner,fly=!o&&b.lastTeam===F.team&&(b.kind==='pass'||b.kind==='shot');
    if(o&&o.team===F.team&&o!==F.on){if(S.t-o.got>.3&&(F.late||nearOpp(o)>1.5)){advOn(F);return}if(S.t-o.got<=.3||F.t<=1.4)return;whistle(F);return}
    if(fly&&b.kind==='shot'&&b.t0>F.t0){advOn(F);return}
    if(o||F.t>(fly?2.6:1.4))whistle(F)}
  /* a challenge that arrives after the ball has gone: the man who played it is caught. Called once for a kick, in the moment
     after it */
  function lateHit(){const kk=b.kicker;if(!kk||b.lateT===b.t0||kk.gk||S.t-b.t0>.2||S.t-b.t0<.03||S.adv||(b.kind!=='pass'&&b.kind!=='shot')||b.thrown)return;
    for(const q of S.players){if(q.team===kk.team||q.gk||q.tackleCd>0||q.stun>0||q.wall)continue;const dx=kk.x-q.x,dy=kk.y-q.y,dd=hyp(dx,dy);if(dd>.8)continue;b.lateT=b.t0;
      const closing=((q.vx-kk.vx)*dx+(q.vy-kk.vy)*dy)/(dd||1);let pf=closing>2.2?.012+clamp((closing-2.2)*.006,0,.02):0;if(inBox(kk.x,kk.y,q.team))pf*=.3;{const hq=HD[q.team];if(hq.on&&q.idx===hq.ctrl&&hq.idle<=1.2)pf*=.5}
      if(R()<pf){q.tackleCd=.9;q.tk=.45;q.tkLunge=false;q.tkOk=false;S.stat.tackles[q.team]++;foul(q,kk,false,(Math.cos(kk.face)*(q.x-kk.x)+Math.sin(kk.face)*(q.y-kk.y))<-.2,true)}return}}
  function tackle(dfn,car,lunge){const hc=HD[car.team],hf=HD[dfn.team],h=hc.A&&car===hc.help?hc.A:0;dfn.tackleCd=.7+.4*h;dfn.tk=.45;dfn.tkLunge=!!lunge;dfn.tkOk=false;const behind=(Math.cos(car.face)*(dfn.x-car.x)+Math.sin(car.face)*(dfn.y-car.y))<-.2;
    S.stat.tackles[dfn.team]++;
    if(RULES.fouls&&!S.adv){let pf=(lunge?.07:.028)+(behind?(lunge?.24:.085):0)+clamp((car.spd-4.5)*.012,0,.05)+clamp((car.dri-dfn.def)*.0012,-.02,.04);const mine=hf.on&&dfn.idx===hf.ctrl&&hf.idle<=1.2;
      if(dfn.yel)pf*=.6;   // a man on a yellow card keeps his feet
      if(inBox(car.x,car.y,dfn.team))pf*=mine?.6:.3;   // in his own box a defender stands off (a thumb forgets to)
      if(mine)pf*=1-.3*Math.min(1,hf.A);   // a thumb is clumsier than it means to be: the referee sees a little less of it
      if(R()<pf){foul(dfn,car,lunge,behind);return false}}
    let ps=.5+(dfn.def-car.dri)/100+(lunge?.08:0)-(behind?.25:0)+(car.spd<1?.2:!behind&&car.spd>car.vmax*.8?.12:0);if(hf.on&&dfn.idx===hf.ctrl)ps+=.05+(hf.idle<=1.2?.12*hf.A:0);ps-=.16*h;
    if(R()<clamp(ps,.15,.92)){car.stun=.4;car.noOwn=.5;car.hit=.45;car.wind=null;dfn.tkOk=true;if(R()<.55-.15*h){b.owner=dfn;b.last=dfn;b.lastTeam=dfn.team;b.kicker=null;b.assist=null;b.kind=null;dfn.think=.25}else{b.owner=null;const a=R()*TAU;b.vx=Math.cos(a)*(3+R()*3);b.vy=Math.sin(a)*(3+R()*3);b.vz=0;b.z=0;b.last=dfn;b.lastTeam=dfn.team;b.kicker=null;b.assist=null;b.kind=null}return true}
    dfn.stun=(lunge?.7:.45)+.35*h-(hf.A&&lunge?.3:0);return false}
  function aimMate(p,ax,ay,lob,maxL){const A=HD[p.team].A;let best=null,bs=-9;const seeOff=A&&RULES.offside&&p.rs!=='throw'&&p.rs!=='corner'&&p.rs!=='gk';for(const m of S.players){if(m.team!==p.team||m===p)continue;const dx=m.x-p.x,dy=m.y-p.y,L=hyp(dx,dy);if(L<3||L>(maxL||48))continue;const c=(dx*ax+dy*ay)/L;if(c<(A?.3:.55)||(m.gk&&c<.9))continue;let s=c*c*c/(1+Math.abs(L-(lob?30:16))/28);
      if(A){let open=99;for(const o of S.players)if(o.team!==p.team){const q=hyp(o.x-m.x,o.y-m.y);if(q<open)open=q}s*=(lob||lane(p,m)>=1.3?1:.4)*(.6+Math.min(open,8)/20)*(seeOff&&isOff(m,p.x)?.12:1)}   // with help: a man who is free, down a lane that is open, and onside
      if(s>bs){bs=s;best=m}}return best}
  function humanAct(p,input){const A=H.A,GXA=goalX(p.team),mag=hyp(input.mx||0,input.my||0),has=b.owner===p;
    if(mag>.16){const sp=p.vmax*(has?.78+p.dri*.001+.06*A:1)*(input.sprint&&p.en>.1?1:A?.88:.74)*Math.min(1,mag);let ux=input.mx/mag,uy=input.my/mag,pr=false;const ux0=ux,uy0=uy;
      /* without the ball, a stick held roughly at the ball is a wish to go and get it: with help his man takes the line a defender
         would (ahead of the runner, or to where a loose ball will be) instead of the place the ball was when the thumb moved */
      if(A&&!has&&(!b.owner||b.owner.team!==p.team)){let tx,ty;const o=b.owner;if(o){const gx=ownX(p.team),wx=gx-o.x,wy=-o.y,n=hyp(wx,wy)||1,dd=hyp(p.x-o.x,p.y-o.y),ld=clamp(dd/7.5,.15,1.3);if(dd<2.6){tx=b.x+o.vx*.15;ty=b.y+o.vy*.15}else{tx=o.x+o.vx*ld+wx/n*.5;ty=o.y+o.vy*ld+wy/n*.5}}
        else{const q=S.path[Math.max(0,Math.min(meet(p),S.path.length-1))]||[b.x,b.y];tx=q[0];ty=q[1]}
        const dx=tx-p.x,dy=ty-p.y,d=hyp(dx,dy),keep=p.press&&p.pr&&ux*p.pr[0]+uy*p.pr[1]>.64;   // once he is after the ball he stays after it until the thumb says something else: a runner who turns is not a new order
        const ex=(o?o.x:b.x)-p.x,ey=(o?o.y:b.y)-p.y,ed=hyp(ex,ey)||1;
        if(d>.3&&(keep||(dx*ux+dy*uy)/d>.4||(ex*ux+ey*uy)/ed>.4)){pr=true;if(!keep)p.pr=[ux,uy];ux=dx/d;uy=dy/d}}
      /* his man has just changed and the thumb has not moved since: the stick is still talking to the last one. For a moment the
         new man goes on doing what he was doing, until the stick says something new */
      p.press=pr;const w=H.sw;if(A&&!has&&w&&S.t-w.t<.45&&(w.x||w.y)&&ux0*w.x+uy0*w.y>.82)p.manual=false;
      else{p.manual=true;p.mvx=ux*sp;p.mvy=uy*sp;p.run=!!input.sprint&&p.en>.1}}
    else if(has){p.manual=true;p.mvx=p.mvy=0;p.run=false;p.press=false}else{p.manual=false;p.press=false}
    if(has&&p.rs){p.manual=true;p.mvx=p.mvy=0;p.run=false;p.press=false}   /* a restart is taken from where the ball lies: the stick only says where to */
    const ax=mag>.16?input.mx/mag:Math.cos(p.face),ay=mag>.16?input.my/mag:Math.sin(p.face);
    if(has&&p.stun<=0&&!p.wind){const indirect=p.rs==='fk'&&p.fk&&p.fk.ind&&input.shoot!=null;
      if(p.rs==='throw'){if(input.pass||input.lob||input.shoot!=null){const far=!!input.lob||input.shoot!=null,pick=()=>{let m=aimMate(p,ax,ay,false,far?24:18);if(!m){const o=bestPass(p,true,true,19);m=o&&o.m}return m},first=pick();
          wind(p,'throwin',far?.8:.5,first?toMate(p,first):()=>Math.atan2(ay,ax),()=>{const m=pick();if(m)doThrow(p,m,far);else throwBall(p,ax*10,ay*10,3.5,null)},.36)}}
      else if(input.pass||input.lob||indirect){const ez=A?.7:1,lob=!!input.lob||indirect,stick=mag>.16,pick=()=>{let best=aimMate(p,ax,ay,lob);if(A&&(!best||!stick)){const o=bestPass(p,true,false);if(o&&(!best||!stick))best=o.m}return best};   // no stick, or nobody that way: the pass his own eyes would pick
        const first=pick();wind(p,lob?'lob':'pass',.6,first?toMate(p,first):()=>Math.atan2(ay,ax),()=>{const best=pick();if(best){const L=hyp(best.x-p.x,best.y-p.y);doPass(p,best,lob||L>32||(lane(p,best)<1.1&&L>16),ez)}else kick(p,ax*(lob?19:17),ay*(lob?19:17),lob?9:2,'pass',null)})}
      else if(input.shoot!=null&&p.rs==='fk'){const st=mag>.16?input.my/mag:0,W=S.wall,near=W?W.near:(p.y>=0?1:-1);   /* a free kick at goal: the stick picks the post, the press is the weight of it */
        fkShoot(p,(Math.abs(st)>.3?Math.sign(st):near)*(GY-.6),clamp(input.shoot,.2,1))}
      else if(input.shoot!=null){const gk=S.players.find(q=>q.team!==p.team&&q.gk),st=mag>.16?input.my/mag:0,across=Math.abs(input.my||0)>.3&&mag>.16,pw=clamp(Math.max(input.shoot,A?.6:0),.25,1);
        /* where it is aimed is settled when the foot arrives, not when the leg goes back: the keeper has moved by then. With help the
           foot knows what the eye does: the side of the goal the keeper has left open. The stick still chooses a side when it is pushed clearly across */
        const pick=()=>{const dg=hyp(GXA-p.x,p.y),am=A?clamp(1.3+dg*.04,1.5,2.4):2.4,gap=sd=>{const tx=GXA-p.x,ty=sd*am-p.y,t=clamp(((gk.x-p.x)*tx+(gk.y-p.y)*ty)/(tx*tx+ty*ty),0,1);return hyp(gk.x-(p.x+tx*t),gk.y-(p.y+ty*t))},
            side=!gk?1:A?(gap(1)>=gap(-1)?1:-1):(gk.y>0?-1:1);return A?(Math.abs(st)>.75?Math.sign(st):side)*am:across?clamp(st*3.9,-3.2,3.2):side*2.4};
        wind(p,'shot',pw,()=>Math.atan2(pick()-p.y,GXA-p.x),()=>doShot(p,pick(),pw,1-.15*Math.min(1,A)))}}
    else if(!has&&(input.shoot!=null||input.tackle)&&p.tackleCd<=0&&p.stun<=0){const o=b.owner;p.lunge=.35;p.tackleCd=.85;
      if(o&&o.team!==p.team&&!(o.gk&&inBox(o.x,o.y,o.team))){const bxx=o.x+Math.cos(o.face)*.55,byy=o.y+Math.sin(o.face)*.55;if(hyp(bxx-p.x,byy-p.y)<1.9+.5*Math.min(1.2,A))tackle(p,o,true);else{p.stun=.3-.15*Math.min(1,A);p.tk=.45;p.tkOk=false;p.tkLunge=true}}
      else{p.tk=.45;p.tkOk=false;p.tkLunge=true;const kk=b.kicker;   /* the ball has just gone: a lunge that still finds the man is a foul more often than not */
        if(RULES.fouls&&!o&&!S.adv&&kk&&kk.team!==p.team&&!kk.gk&&S.t-b.t0<.3&&hyp(kk.x-p.x,kk.y-p.y)<1.5&&R()<.42-.2*Math.min(1,A)){S.stat.tackles[p.team]++;foul(p,kk,true,(Math.cos(kk.face)*(p.x-kk.x)+Math.sin(kk.face)*(p.y-kk.y))<-.2,true)}}}}

  /* ---------- one step ---------- */
  function movePlayer(p,dt){let dvx=0,dvy=0;const has=b.owner===p;
    if(p.stun>0||p.celeb>0||p.down>0){}else if(p.manual){dvx=p.mvx;dvy=p.mvy}
    else{const dx=p.tx-p.x,dy=p.ty-p.y,dist=hyp(dx,dy);if(dist>.2){const sp=Math.min(p.vmax*(has?.78+p.dri*.001:1)*(p.run&&p.en>.1?1:.74),dist*3.4);dvx=dx/dist*sp;dvy=dy/dist*sp}}
    if(p.hes>0){dvx*=.45;dvy*=.45}
    const ax=dvx-p.vx,ay=dvy-p.vy,a=hyp(ax,ay),mx=(p.dive||p.idx===HD[p.team].ctrl?16:p.acc)*dt;if(a>mx){p.vx+=ax/a*mx;p.vy+=ay/a*mx}else{p.vx=dvx;p.vy=dvy}
    p.x=clamp(p.x+p.vx*dt,-HX-2.5,HX+2.5);p.y=clamp(p.y+p.vy*dt,-HY-1.8,HY+1.8);p.spd=hyp(p.vx,p.vy);
    const w=p.wind,want=w?w.dir:p.spd>.7&&!p.dive?Math.atan2(p.vy,p.vx):(has||p.gk&&p.hold>0?p.face:Math.atan2(b.y-p.y,b.x-p.x)),tr=(w?16:10)*dt;let df=((want-p.face+Math.PI)%TAU+TAU)%TAU-Math.PI;p.face+=clamp(df,-tr,tr);
    if(p.run&&p.spd>p.vmax*.8)p.en=Math.max(0,p.en-.055*dt);else p.en=Math.min(p.enMax,p.en+(p.spd<2?.05:.03)*dt);
    p.stun=Math.max(0,p.stun-dt);p.shield=Math.max(0,p.shield-dt);p.hes=Math.max(0,p.hes-dt);p.hesCd=Math.max(0,p.hesCd-dt);p.noOwn=Math.max(0,p.noOwn-dt);p.tackleCd=Math.max(0,p.tackleCd-dt);p.kickT=Math.max(0,p.kickT-dt);p.lunge=Math.max(0,p.lunge-dt);p.tk=Math.max(0,p.tk-dt);p.hit=Math.max(0,p.hit-dt);p.down=Math.max(0,p.down-dt)}
  /* ---------- the referee and his two assistants ----------
     They decide nothing here (the laws above do): they are where a referee would be and their arms say what was decided, so
     that a picture can show a match that is being refereed. He runs a diagonal, some nine metres from the ball and out of its
     way; each assistant keeps level with the second-last defender of his half, on his touchline. */
  S.ref={x:-6,y:-9,vx:0,vy:0,face:0,spd:0,sig:null,sigT:0,sigTeam:0,card:null};S.ar=[{x:20,y:-HY-1.1,vx:0,face:Math.PI/2,flag:0,flagKind:null},{x:-20,y:HY+1.1,vx:0,face:-Math.PI/2,flag:0,flagKind:null}];
  function refSig(kind,dur,team){S.ref.sig=kind;S.ref.sigT=dur;S.ref.sigTeam=team}
  function flag(side,kind,dur,dir){const a=S.ar[side];a.flag=dur;a.flagKind=kind;a.flagDir=dir||1;a.flagT=0}
  function refStep(dt){const r=S.ref,D=S.dead;let tx,ty;
    /* a card: he goes to the man, and shows it when he is there (card.up counts from then) */
    if(r.card){const k=r.card;k.t+=dt;const p=S.players.find(q=>q.pid===k.pid);if(!p||k.t>4.4)r.card=null;else{const dx=r.x-p.x,dy=r.y-p.y,n=hyp(dx,dy)||1;tx=p.x+dx/n*2.2;ty=p.y+dy/n*2.2;if(k.up==null&&(n<3.6||k.t>1.7))k.up=0;if(k.up!=null){k.up+=dt;if(k.up>1.7)r.card=null}}}
    if(tx==null){if(S.phase==='dead'&&D){if(D.type==='kickoff'){tx=-6;ty=-10}else if(D.type==='pen'){tx=D.x-dirOf(D.team)*3;ty=9}else{tx=D.x-dirOf(D.team)*5;ty=D.y+(D.y>0?-8:8)}}
      else if(S.pen&&!S.pen.taken){tx=b.x-dirOf(S.pen.team)*3;ty=9}
      else{const side=b.y>3?-1:b.y<-3?1:(r.y>=b.y?1:-1);tx=b.x-4.5*Math.sign(b.vx||1)+b.vx*.5;ty=b.y+side*9}}
    tx=clamp(tx,-HX+2.5,HX-2.5);ty=clamp(ty,-HY+2.5,HY-2.5);const dx=tx-r.x,dy=ty-r.y,dist=hyp(dx,dy),sp=dist<.4?0:Math.min(6.6,dist*1.5),wx=dist?dx/dist*sp:0,wy=dist?dy/dist*sp:0;
    const ax=wx-r.vx,ay=wy-r.vy,a=hyp(ax,ay),mx=9*dt;if(a>mx){r.vx+=ax/a*mx;r.vy+=ay/a*mx}else{r.vx=wx;r.vy=wy}r.x+=r.vx*dt;r.y+=r.vy*dt;r.spd=hyp(r.vx,r.vy);
    for(const p of S.players){const ex=r.x-p.x,ey=r.y-p.y,e=hyp(ex,ey);if(e<1.2&&e>.01){r.x=p.x+ex/e*1.2;r.y=p.y+ey/e*1.2}}   /* (he gets out of a player's way; a player never gets out of his) */
    const cp=r.card&&r.card.up!=null?S.players.find(q=>q.pid===r.card.pid):null,want=cp?Math.atan2(cp.y-r.y,cp.x-r.x):r.spd>1.2?Math.atan2(r.vy,r.vx):Math.atan2(b.y-r.y,b.x-r.x);let df=((want-r.face+Math.PI)%TAU+TAU)%TAU-Math.PI;r.face+=clamp(df,-9*dt,9*dt);
    if(r.sigT>0){r.sigT-=dt;if(r.sigT<=0)r.sig=null}
    /* the assistants: level with the second-last man of the side that defends their half (or with the ball when it is nearer the goal line) */
    for(let k=0;k<2;k++){const a2=S.ar[k],t=k?0:1 /* k 0 runs the half team 1 defends (x>0) */,d=k?-1:1;let o1=-99,o2=-99;for(const q of S.players)if(q.team===t){const v=q.x*d;if(v>o1){o2=o1;o1=v}else if(v>o2)o2=v}
      const lx=clamp(Math.max(o2,b.x*d),0,HX)*d,ddx=lx-a2.x,v=clamp(ddx*3,-7.5,7.5),dv=v-a2.vx,m=12*dt;a2.vx+=clamp(dv,-m,m);a2.x+=a2.vx*dt;if(a2.flag>0){a2.flag=Math.max(0,a2.flag-dt);a2.flagT+=dt}}}
  /* ---------- a penalty ----------
     Until the ball is struck nobody but the two of them is in it. The taker stands three metres behind the ball; he chooses a
     side, a height and how hard — a computer by its striker's skill, a hand by where the stick points on the goal (across is
     the side, up is the height) and by how long the button is held, with more scatter the harder it is hit — and then runs up,
     which is the moment the choice is made and cannot be taken back. The keeper has to go before he can know. He picks a side
     (a hand may pick for its own keeper) and pushes off about when the ball is struck, so even on the right side he is there
     in time only for a ball that was not put near the post, and a ball hit softly gives him longer. Aimed at what penalties
     are: about three in four scored, most of the rest saved. */
  const aiPen=()=>({ay:(R()<.5?1:-1)*(GY-.4-R()*1.15),zt:.25+R()*R()*1.9,pw:.55+R()*.35,hand:false,t:0});
  function penFire(P,g){const tk=P.taker,gx=goalX(P.team),hand=g.hand,pw=g.pw,dx=gx-P.x,dist=hyp(dx,g.ay-P.y),v=hand?19+pw*9:21+pw*7,sg=(hand?.035+pw*.05:.058)+(100-tk.sho)*.0005,ang=Math.atan2(g.ay-P.y,dx)+gauss()*sg,T=dist/v;
    const z=Math.max(.12,g.zt+gauss()*(.2+(hand?pw*.45:.15)+(100-tk.sho)*.008));kick(tk,Math.cos(ang)*v,Math.sin(ang)*v,(z+4.9*T*T)/T,'shot',null);b.x=P.x;b.y=P.y;b.z=0;
    S.stat.shots[P.team]++;S.shot={team:P.team,p:tk,t:S.t,x:P.x,y:P.y,pen:true};P.taken=true;P.kt=S.t;for(const q of S.players)q.spot=null;
    const gk=P.gk;if(gk&&S.players.indexOf(gk)>=0){const tt=(gk.x-b.x)/b.vx,yh=b.y+b.vy*tt,zh=b.z+b.vz*tt-4.9*tt*tt,right=Math.sign(yh)||1;let side;
      if(HD[gk.team].on&&P.side)side=P.side;else{const r=R(),pr=.47+(gk.pos-60)*.003;side=r<pr?right:r<pr+.07?0:-right}
      gk.diveSet=true;gk.react=side===0?.12:Math.max(0,.01+R()*.2-(gk.ref-60)*.001);gk.diveY=side===0?yh*.25:side===right?yh+gauss()*.3:side*(1.7+R()*1.1);gk.diveZ=Math.max(0,zh);P.guess=side}}
  function penStep(dt){const P=S.pen,tk=P.taker,ht=HD[P.team],hk=HD[1-P.team],mine=ht.on,input=IN[P.team],gx=goalX(P.team);P.t+=dt;
    for(const p of S.players){if(p===tk)continue;p.manual=false;if(p.spot){p.tx=p.spot[0];p.ty=p.spot[1];p.run=hyp(p.tx-p.x,p.ty-p.y)>6}else{p.tx=p.x;p.ty=p.y}movePlayer(p,dt)}
    if(P.ask){tk.manual=true;tk.mvx=tk.mvy=0;tk.run=false;movePlayer(tk,dt);b.px=b.x=P.x;b.py=b.y=P.y;b.pz=b.z=0;b.vx=b.vy=b.vz=0;return}   /* (it is being taken somewhere else: penAnswer) */
    if(mine){const a=input.pen||{y:clamp(input.my||0,-1,1),z:0};if(!P.go)P.aim=[clamp(a.y,-1,1),clamp(a.z||0,0,1)]}
    if(hk.on){const ik=IN[1-P.team],a=ik.pen||{y:clamp(ik.my||0,-1,1),z:0};P.side=Math.abs(a.y)>.3?Math.sign(a.y):0}   /* (the other side's hand, if it has one, says where its keeper goes) */
    if(!P.go){if(mine){P.idle=isQuiet(input)?P.idle+dt:0;if(input.shoot!=null&&P.t>.35)P.go={ay:P.aim[0]*(GY-.25-(ht.A?.3:0)),zt:.25+P.aim[1]*2,pw:clamp(input.shoot,.2,1),hand:true,t:0};else if(P.idle>=3.2||P.t>=9)P.go=aiPen()}   /* (a penalty nobody takes is taken for him, with the numbers the computer would have drawn for itself) */
      else if(P.t>=P.at)P.go=aiPen()}
    tk.manual=true;tk.mvx=tk.mvy=0;tk.run=false;
    if(P.go){const g=P.go,ang=Math.atan2(g.ay-P.y,gx-P.x),sx=P.x-Math.cos(ang)*.55,sy=P.y-Math.sin(ang)*.55,dx=sx-tk.x,dy=sy-tk.y,d=hyp(dx,dy)||.001;g.t+=dt;
      if(tk.wind){const w=tk.wind,left=Math.max(.02,w.dur-w.t),v=Math.min(5,d/left);tk.mvx=dx/d*v;tk.mvy=dy/d*v;w.t+=dt;w.dir=ang;if(w.t>=w.dur){tk.wind=null;w.fire()}}
      else{const v=Math.min(4.6,1.2+g.t*8);tk.mvx=dx/d*v;tk.mvy=dy/d*v;if(d<v*.17+.06)wind(tk,'shot',g.pw,()=>ang,()=>penFire(P,g),.16)}}
    movePlayer(tk,dt);
    if(!P.taken){b.px=b.x=P.x;b.py=b.y=P.y;b.pz=b.z=0;b.vx=b.vy=b.vz=0}}
  /* A penalty that is played somewhere else (cfg.penAsk: the career opens its own penalty game for it). The match says
     `penask` when the men are in their places and stands still; penAnswer(out,how) is how the kick ended — 'goal', or a miss
     that was a 'save', the 'post' or 'off' — and what follows is the match's own: the goal and its kick-off, the ball in the
     keeper's hands, a goal kick. Only a match with a hand in it asks. */
  function penAnswer(out,how){const P=S.pen;if(!P||!P.ask||P.taken)return false;const team=P.team,tk=P.taker,gk=P.gk&&S.players.indexOf(P.gk)>=0?P.gk:null,gx=goalX(team),d=Math.sign(gx)||1;
    S.pen=null;S.prot=null;S.shot=null;for(const q of S.players)q.spot=null;tk.rs=null;tk.manual=false;tk.wind=null;S.stat.shots[team]++;
    b.owner=null;b.kind=null;b.passTo=null;b.off=null;b.vx=b.vy=b.vz=0;b.z=b.pz=0;b.last=tk;b.lastTeam=team;b.kicker=tk;b.assist=null;
    if(out==='goal'){S.stat.sot[team]++;S.score[team]++;b.x=b.px=gx+d*1.1;b.y=b.py=(R()<.5?-1:1)*(.8+R()*2.2);
      emit('goal',{team,pid:tk.pid,asst:null,og:null,pen:true,fk:false,score:[...S.score],y:b.y,fx:P.x,fy:P.y});tk.celeb=1;S.phase='goal';S.goalT=0;S.kickoffTeam=1-team;return true}
    if(how==='save'&&gk){S.stat.sot[team]++;S.stat.saves[gk.team]++;emit('shot',{sub:'save',team,pid:tk.pid,gk:gk.pid,gkTeam:gk.team,fx:P.x,fy:P.y,pen:true,fk:false});
      b.x=b.px=gk.x;b.y=b.py=gk.y;own(gk);gk.hold=1+R()*.7;return true}
    emit('shot',{sub:how==='post'?'post':'off',team,pid:tk.pid,fx:P.x,fy:P.y,pen:true,fk:false});setDead('gk',1-team,d*(HX-5.5),0);return true}
  let thinkT=0;
  const isQuiet=input=>hyp(input.mx||0,input.my||0)<.16&&!input.pass&&!input.lob&&input.shoot==null&&!input.tackle&&!input.sw&&!input.sprint&&!input.busy;
  /* input is the first hand's and input2 the second's, each as its own player sees the pitch: he attacks to his right. The
     second hand's side attacks -x here, so what it says is turned half a turn on the way in. */
  const turned=i=>({mx:-(i.mx||0),my:-(i.my||0),sprint:i.sprint,pass:i.pass,lob:i.lob,shoot:i.shoot,tackle:i.tackle,sw:i.sw,busy:i.busy,pen:i.pen?{y:-i.pen.y,z:i.pen.z}:undefined});
  function step(dt,input,input2){const ph=S.phase;IN[0]=input||NONE;IN[1]=input2&&HD[1].on?turned(input2):NONE;step0(dt,IN[0]);if(ph!=='half'&&ph!=='full')refStep(dt)}
  function step0(dt,input){S.t+=dt;
    if(S.phase==='half'||S.phase==='full')return;
    if(S.adv)advStep(dt);
    if(S.phase==='goal'){S.goalT+=dt;ballStep(b,dt);b.x=clamp(b.x,-HX-1.9,HX+1.9);for(const p of S.players){p.manual=false;p.tx=p.x;p.ty=p.y;movePlayer(p,dt)}if(S.goalT>2.6){for(const p of S.players)p.celeb=0;setDead('kickoff',S.kickoffTeam)}return}
    if(S.phase==='dead'){deadStep(dt);if(S.phase==='dead'){const D=S.dead;thinkT-=dt;if(thinkT<=0){thinkT=.12;if(D.type!=='kickoff'){const sx=b.x,sy=b.y;b.x=D.x;b.y=D.y;think(.12);if(!D.done){b.x=sx;b.y=sy}}}
        if(D.type!=='kickoff'){keepOff(D);for(const p of S.players){if(p===D.taker&&D.done)continue;p.manual=false;movePlayer(p,dt)}}}return}
    if(S.wall&&S.t>S.wall.until){for(const q of S.wall.men)q.wall=false;S.wall=null}
    if(S.pen){if(!S.pen.taken){penStep(dt);return}if(!S.shot||S.t-S.pen.kt>3.5)S.pen=null}
    for(const h of HD){H=h;pickCtrl(IN[h.team],dt)}H=HD[0];thinkT-=dt;if(thinkT<=0){thinkT=.12;think(.12)}
    const hps=[null,null];
    for(const h of HD){let hp=h.on&&h.ctrl>=0?S.players[h.ctrl]:null;
      if(hp){const quiet=isQuiet(IN[h.team]);h.idle=quiet?h.idle+dt:0;if(h.idle>1.2&&b.owner===hp){hp.manual=false;hp=null}
        else if(h.A&&!b.owner&&b.passTo===hp&&S.t-(b.t0||0)<1.6&&hyp(b.x-hp.x,b.y-hp.y)>1.4){hp.manual=false;hp=null}}   // a pass on its way to his man: the man goes to meet it, whatever the stick still says from the last one
      h.help=h.A&&hp&&b.owner===hp?hp:null;hps[h.team]=hp}
    for(const p of S.players){if(p.gk){if(b.owner!==p)dive(p,dt)}else if(p!==hps[0]&&p!==hps[1]){p.manual=false;p.press=false}}
    for(const h of HD)if(hps[h.team]){H=h;humanAct(hps[h.team],IN[h.team])}H=HD[0];
    const o0=b.owner;for(const p of S.players)if(p.wind&&p!==o0)p.wind=null;
    if(o0&&o0.wind){const w=o0.wind;w.t+=dt;w.dir=w.aim();if(w.t>=w.dur){o0.wind=null;w.fire()}}
    else if(o0&&o0!==hps[o0.team])carrier(o0,dt);else if(o0&&o0===hps[o0.team]&&o0.rs&&S.prot==null){if(o0.rs==='throw')carrier(o0,dt);else{o0.rs=null;o0.fk=null}}   /* (a throw-in nobody throws is thrown for him: it cannot be dribbled) */
    for(const p of S.players)movePlayer(p,dt);
    for(let i=0;i<S.players.length;i++)for(let j=i+1;j<S.players.length;j++){const p=S.players[i],q=S.players[j],dx=q.x-p.x,dy=q.y-p.y,d=hyp(dx,dy);if(d<.7&&d>.001){const k=(.7-d)/2/d;p.x-=dx*k;p.y-=dy*k;q.x+=dx*k;q.y+=dy*k}}
    if(S.prot){if(S.t>S.prot.until)S.prot=null;else for(const p of S.players)if(p.team!==S.prot.team&&!p.wall){const c=clearOf(p.x,p.y,S.prot.x,S.prot.y,S.prot.r);if(c){const dx=c[0]-p.x,dy=c[1]-p.y,d=hyp(dx,dy),k=Math.min(1,9*dt/(d||1));p.x+=dx*k;p.y+=dy*k}}}
    b.px=b.x;b.py=b.y;b.pz=b.z;
    if(b.owner){const p=b.owner,thr=p.rs==='throw',hands=(p.gk&&p.hold>0&&!p.feet)||thr,fw=thr?.05:hands?.3:.55;b.x=p.x+Math.cos(p.face)*fw;b.y=p.y+Math.sin(p.face)*fw;b.z=thr?2.05:hands?1:0;b.vx=p.vx;b.vy=p.vy;b.vz=0;
      if(goalLine())return;
      {const hh=HD[p.team];if(hh.help===p)for(const q of S.players)if(q.team!==p.team&&!q.gk&&q.hesCd<=0&&hyp(q.x-p.x,q.y-p.y)<2.6){q.hes=.5*hh.A;q.hesCd=2.6}}
      if(!hands&&!S.prot&&!(p.shield>0))for(const q of S.players){if(q.team===p.team||q.gk||q.tackleCd>0||q.stun>0||q.hes>0||(p.wind&&!(HD[q.team].on&&q.idx===HD[q.team].ctrl)))continue;   /* a man whose leg is back is not robbed by the computer's men (see wind); the coach's own man still can, as he always could in the moment a man took to choose */if(hyp(q.x-b.x,q.y-b.y)<.8||hyp(q.x-p.x,q.y-p.y)<.86){tackle(q,p,false);break}}}
    else{ballStep(b,dt);if(RULES.fouls)lateHit();if(S.phase==='play'&&!goalLine()){let best=null,bd=9;for(const p of S.players){if(p.noOwn>0||p.stun>0)continue;const kb=p.gk&&inBox(p.x,p.y,p.team),reach=kb?(p.dive?1.6:1.05)-(b.z>1.7?(b.z-1.7)*.5:0):p.wall?.5:.9;if(b.z>(kb?2.5:p.wall?2.15:1.25))continue;   /* (a keeper's hands reach less far to the top of his goal than along the ground) */const d=hyp(p.x-b.x,p.y-b.y);if(d<reach&&d<bd){bd=d;best=p}}if(best)touch(best,bd)}}
    if(S.phase==='play'&&!(b.owner&&b.owner.rs==='throw')&&outOfPlay())return;if(S.phase!=='play')return;   /* (a ball in a thrower's hands is behind the line, and is not out again) */
    if(b.kind==='shot'&&S.shot&&S.t-S.shot.t>4)S.shot=null;
    const before=Math.floor(S.clock/60);S.clock+=dt*rate;if(b.lastTeam>=0)S.stat.poss[b.owner?b.owner.team:b.lastTeam]+=dt;
    if(Math.floor(S.clock/60)!==before)emit('minute',{minute:Math.min(90,Math.floor(S.clock/60))});
    const lim=S.half===1?2700:5400;if(S.clock>=lim&&b.kind!=='shot'){S.clock=lim;if(S.adv){const F=S.adv;S.adv=null;if(F.card)S.owed.push({p:F.by,kind:F.card})}for(const c of S.owed)book(c.p,c.kind);S.owed.length=0;dismiss();if(S.half===1){S.phase='half';emit('half',{score:[...S.score]})}else{S.phase='full';emit('full',{score:[...S.score]})}}}
  function secondHalf(){if(S.phase!=='half')return;S.half=2;setDead('kickoff',1-firstKick)}
  const firstKick=cfg.kickoff===1?1:0;setDead('kickoff',firstKick);
  /* …or the other place could not take it: the penalty is the pitch's own after all, from its beginning (the men are in
     their places; whoever kicks has his whole time) */
  function penHere(){const P=S.pen;if(!P||!P.ask||P.taken)return false;P.ask=false;P.t=0;P.idle=0;P.go=null;return true}
  return {S,cfg,step,secondHalf,setTeam,penAnswer,penHere,drain(){const e=S.ev;S.ev=[];return e},
    /* who a pass would find now, with the stick where it is: null when the coach's man has no ball or nobody is that way */
    /* for tests and tools: a restart as the laws would award it, a foul as the referee would see it */
    award(type,team,x,y,more){setDead(type,team,x,y,more)},
    foul(by,on,o){o=o||{};const f=q=>S.players.find(p=>p.pid===q),a=f(by),c=f(on);if(a&&c)foul(a,c,!!o.lunge,!!o.behind,!!o.late,o)},offsideNow(team){const d=dirOf(team),L=Math.max(offLine(team),b.x*d);return {line:L*d,set:S.players.filter(m=>m.team===team&&m.x*d>L+.3)}},
    hint(input){const p=human===0&&S.ctrl>=0?S.players[S.ctrl]:null;if(!p||b.owner!==p||S.phase!=='play')return null;const mag=hyp(input.mx||0,input.my||0);return aimMate(p,mag>.16?input.mx/mag:Math.cos(p.face),mag>.16?input.my/mag:Math.sin(p.face),false)},
    view(){return S} /* the view reads players (x,y,vx,vy,face,spd,gk,team,pid,idx; wind {t,dur,kind,power,dir} with kid, kkind, kpow and kickT; tk, tkOk, tkLunge; hit; dive, diveY, diveZ; hold; celeb; got), ball (x,y,z,owner) and ctrl */}
}
