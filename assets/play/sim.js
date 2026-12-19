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

/* cfg = {teams:[{name,players:[{pid,slot,name,short,number,at:[6],fit}],k}], human:0|-1, half:seconds of real play in one half, seed}
   at = the game's own six attributes: an outfield player's pace, shooting, passing, dribbling, defending, strength; a goalkeeper's
   reflexes, handling, positioning, kicking, speed, strength. k scales a team's legs and touch (1 = as rated). */
export function createSim(cfg){
  const R=rng(cfg.seed==null?(Math.random()*1e9)|0:cfg.seed),gauss=()=>(R()+R()+R()+R()-2)*.87;
  const S={t:0,clock:0,half:1,phase:'dead',score:[0,0],ctrl:-1,players:[],dead:null,prot:null,shot:null,goalT:0,
    ball:{x:0,y:0,z:0,vx:0,vy:0,vz:0,owner:null,last:null,lastTeam:-1,kicker:null,kind:null,passTo:null,assist:null,px:0,py:0,pz:0},
    idle:0,help:null,sw:null,stat:{shots:[0,0],sot:[0,0],passes:[0,0],corners:[0,0],poss:[0,0],saves:[0,0]},path:[],ev:[],ctrlLock:0,ctrlT:0,kickoffTeam:0};
  const b=S.ball,human=cfg.human===0?0:-1,rate=2700/(cfg.half||180);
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
  const dirOf=t=>t?-1:1,goalX=t=>dirOf(t)*HX /* the goal team t attacks */,ownX=t=>-dirOf(t)*HX;
  function mkPlayer(src,team,i){const gk=src.slot==='GK',a=src.at||[60,60,60,60,60,60],k=(cfg.teams[team].k||1),fit=clamp((src.fit==null?100:src.fit)/100,.35,1);
    return {pid:src.pid,team,i,slot:gk?'GK':src.slot,gk,name:src.name||'',short:src.short||src.name||'',number:src.number||i+1,
      pace:gk?a[4]:a[0],sho:gk?40:a[1],pas:gk?a[3]:a[2],dri:gk?45:a[3],def:gk?50:a[4],phy:a[5],ref:gk?a[0]:50,han:gk?a[1]:50,pos:gk?a[2]:50,
      vmax:(6.3+((gk?a[4]:a[0])-50)*.042)*k*(.94+.06*fit),acc:11,k,x:0,y:0,vx:0,vy:0,face:team?Math.PI:0,spd:0,tx:0,ty:0,run:false,manual:false,mvx:0,mvy:0,
      en:.5+.5*fit,enMax:.5+.5*fit,think:R()*.3,shield:0,hes:0,hesCd:0,press:false,pr:null,stun:0,noOwn:0,tackleCd:0,kickT:0,dive:0,diveSet:false,react:0,diveY:0,diveZ:0,hold:0,celeb:0,rs:null,lunge:0,bx:0,by:0,
      wind:null,kid:0,kkind:null,kpow:0,tk:0,tkOk:false,tkLunge:false,hit:0,got:0}}
  function setTeam(team,list){const old=S.players.filter(p=>p.team===team),rest=S.players.filter(p=>p.team!==team);
    const ps=list.map((src,i)=>{const p=mkPlayer(src,team,i),o=old.find(o=>o.pid===src.pid)||old[i];if(o&&old.length){p.x=o.x;p.y=o.y;p.face=o.face}return p});
    const by={};for(const p of ps)(by[p.slot]=by[p.slot]||[]).push(p);
    for(const slot of Object.keys(by)){const g=by[slot],ys=LINE_Y[g.length]||g.map((_,j)=>-28+56*j/Math.max(1,g.length-1));g.forEach((p,j)=>{p.bx=BASE_X[slot]==null?-13:BASE_X[slot];p.by=slot==='GK'?0:ys[j]})}
    S.players=team===0?[...ps,...rest]:[...rest,...ps];S.players.forEach((p,i)=>p.idx=i);if(b.owner&&b.owner.team===team)b.owner=ps.find(p=>p.pid===b.owner.pid)||null;S.ctrl=-1}
  setTeam(0,cfg.teams[0].players);setTeam(1,cfg.teams[1].players);
  const mates=p=>S.players.filter(q=>q.team===p.team&&q!==p),opps=p=>S.players.filter(q=>q.team!==p.team);
  const inBox=(x,y,team)=>Math.abs(y)<BOXY&&(ownX(team)<0?x<-HX+BOXX:x>HX-BOXX)&&Math.abs(x)<=HX+.5;
  const nearOpp=p=>{let m=99;for(const o of S.players)if(o.team!==p.team){const d=hyp(o.x-p.x,o.y-p.y);if(d<m)m=d}return m};
  const emit=(type,o)=>S.ev.push(Object.assign({type,m:Math.min(90,Math.floor(S.clock/60)+1),t:S.t},o||{}));

  /* ---------- where a player stands when nothing calls him elsewhere: his line, moved with the ball ---------- */
  function anchor(p){const d=dirOf(p.team),bx=b.x*d,by=b.y*d,o=b.owner,mine=o&&o.team===p.team,theirs=o&&o.team!==p.team;
    let x=p.bx+clamp(bx,-42,42)*(p.slot==='DF'?.52:p.slot==='MF'?.6:.62)+(mine?(p.slot==='DF'?6:p.slot==='MF'?9:11):theirs?(p.slot==='FW'?-3:-5):2);
    const y=p.by*(mine?1.1:.8)+by*(mine?.18:.34);
    x=p.slot==='DF'?clamp(x,-45,18):p.slot==='MF'?clamp(x,-38,36):clamp(x,-22,45);
    return [x*d,clamp(y,-31,31)*d]}

  /* ---------- the ball ---------- */
  function ballStep(o,dt){
    if(o.z>.02||Math.abs(o.vz)>.5){o.vz-=GRAV*dt;const k=Math.exp(-.1*dt);o.vx*=k;o.vy*=k;o.z+=o.vz*dt;
      if(o.z<=0){o.z=0;if(Math.abs(o.vz)>1.6){o.vz=-o.vz*.52;o.vx*=.8;o.vy*=.8}else o.vz=0}}
    else{o.z=0;o.vz=0;const sp=hyp(o.vx,o.vy);if(sp>0){const ns=Math.max(0,sp*Math.exp(-.42*dt)-1.3*dt);o.vx*=ns/sp;o.vy*=ns/sp}}
    o.x+=o.vx*dt;o.y+=o.vy*dt}
  function predict(){S.path.length=0;const o={x:b.x,y:b.y,z:b.z,vx:b.vx,vy:b.vy,vz:b.vz};for(let k=0;k<=36;k++){S.path.push([o.x,o.y,o.z]);for(let j=0;j<2;j++)ballStep(o,.05)}}
  /* when can he be at the ball: the first tenth of a second in which the ball is low enough and within his legs */
  function meet(p){for(let k=0;k<S.path.length;k++){const q=S.path[k];if(q[2]>1.2)continue;if(hyp(q[0]-p.x,q[1]-p.y)-.8<=p.vmax*.9*k*.1)return k}return 99}
  function kick(p,vx,vy,vz,kind,to){b.owner=null;b.x=p.x+Math.cos(p.face)*.55;b.y=p.y+Math.sin(p.face)*.55;b.z=b.z>.5?.6:0;b.vx=vx;b.vy=vy;b.vz=vz;b.kicker=p;b.last=p;b.lastTeam=p.team;b.kind=kind;b.passTo=to||null;b.t0=S.t;
    p.kickT=.34;p.noOwn=.34;p.rs=null;p.hold=0;if(S.prot)S.prot=null;p.face=Math.atan2(vy,vx)}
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
    b.owner=p;b.last=p;b.lastTeam=p.team;b.kind=null;b.passTo=null;b.vx=b.vy=b.vz=0;b.z=0;p.diveSet=false;p.got=S.t;
    /* he has made up his mind while the ball was on its way, so his leg goes back at once (he used to stand a seventh of a second over it). With help, a man the coach's own man is closing down still takes that touch first, as every man used to: it is where a thumb wins the ball */
    {const c=A&&p.team===1&&S.ctrl>=0&&S.idle<=1.2?S.players[S.ctrl]:null;p.think=Math.min(p.think,c&&c.press&&hyp(c.x-p.x,c.y-p.y)<4?.14*Math.min(1,A/.7):0)}if(A&&S.idle<=1.2&&p.team===0&&!p.gk)p.shield=.45*A}
  function touch(p,dist){const sp=hyp(b.vx,b.vy,b.vz),theirs=b.last&&b.last.team!==p.team;
    if(p.gk&&inBox(p.x,p.y,p.team)){
      if(b.kind==='shot'&&theirs){S.stat.sot[b.last.team]++;S.stat.saves[p.team]++;emit('shot',{sub:'save',team:b.last.team,pid:b.last.pid,gk:p.pid,gkTeam:p.team,fx:S.shot?S.shot.x:b.x,fy:S.shot?S.shot.y:b.y});S.shot=null;
        if((sp>21||dist>1)&&R()<.75+(60-p.han)*.004){const s=b.y>=p.y?1:-1,back=R()<.4;b.vx=(back?1:-1)*Math.sign(b.vx||-dirOf(p.team))*(2+R()*3);b.vy=s*(5+R()*4);b.vz=2+R()*2.5;b.last=p;b.lastTeam=p.team;b.kicker=p;b.kind=null;b.passTo=null;p.noOwn=.55;return}}
      own(p);p.hold=1+R()*.7;return}
    if(b.kind==='shot'&&theirs&&sp>12){b.vx=-b.vx*(.2+R()*.25)+gauss()*2;b.vy=b.vy*.3+gauss()*3;b.vz=1+R()*3;b.last=p;b.lastTeam=p.team;b.kind=null;p.noOwn=.45;p.stun=.2;return}
    if(sp>16&&R()>.5+p.dri/220){b.vx=b.vx*.22+gauss()*1.5;b.vy=b.vy*.22+gauss()*1.5;b.vz=R()*2;b.last=p;b.lastTeam=p.team;if(b.kicker&&b.kicker.team!==p.team){b.kicker=p;b.assist=null}b.kind=null;b.passTo=null;p.noOwn=.4;return}
    own(p)}

  /* ---------- restarts ---------- */
  function lineUp(team){for(const p of S.players){const d=dirOf(p.team);let x=p.gk?-49.5:Math.min(p.bx+(p.slot==='FW'?-10:0),-1.5),y=p.by;
      if(p.team!==team&&!p.gk&&Math.hypot(x,y)<10.5)x=-10.5;p.x=x*d;p.y=y*d;p.vx=p.vy=0;p.face=p.team?Math.PI:0;p.stun=0;p.dive=0;p.celeb=0;p.hold=0;p.rs=null;p.manual=false;p.diveSet=false}
    const f=S.players.filter(p=>p.team===team&&p.slot==='FW'),t=f[Math.floor(f.length/2)]||S.players.find(p=>p.team===team&&!p.gk);t.x=-.5*dirOf(team);t.y=0;const m=f.find(p=>p!==t);if(m){m.x=-1*dirOf(team);m.y=4*dirOf(team)}return t}
  function setDead(type,team,x,y){for(const p of S.players)p.wind=null;S.phase='dead';S.dead={type,team,x,y,t:0,done:false,taker:null};b.owner=null;b.kind=null;b.passTo=null;b.vx=b.vy=b.vz=0;S.shot=null;S.prot=null;emit('dead',{kind:type,team});
    if(type==='kickoff'){b.x=b.y=b.z=b.vx=b.vy=b.vz=0;S.dead.taker=lineUp(team);S.dead.done=true}}
  function deadStep(dt){const D=S.dead;D.t+=dt;
    if(!D.done&&D.t>=.55){D.done=true;b.x=D.x;b.y=D.y;b.z=0;b.vx=b.vy=b.vz=0;const c=S.players.filter(p=>p.team===D.team&&(D.type==='gk'?p.gk:!p.gk));
      let tk=c[0];for(const p of c)if(hyp(p.x-D.x,p.y-D.y)<hyp(tk.x-D.x,tk.y-D.y))tk=p;D.taker=tk;const ix=-Math.sign(D.x)||0,iy=-Math.sign(D.y)||0,n=hyp(ix,iy)||1;
      const inx=D.type==='gk'?dirOf(D.team):D.type==='corner'?ix/n:0,iny=D.type==='gk'?0:D.type==='corner'?iy/n:iy;tk.x=D.x-inx*.5;tk.y=D.y-iny*.5;tk.vx=tk.vy=0;tk.face=Math.atan2(iny,inx);tk.stun=0}
    if(D.done&&D.type!=='kickoff')for(const p of S.players)if(p.team!==D.team){const dx=p.x-D.x,dy=p.y-D.y,d=hyp(dx,dy),r=6.5;if(d<r){const k=d>.01?r/d:1;p.x=clamp(D.x+(d>.01?dx*k:r*dirOf(D.team)),-HX,HX);p.y=clamp(D.y+dy*k,-HY,HY);p.vx=p.vy=0}}
    if(D.t>=(D.type==='kickoff'?1.3:1.15)){const tk=D.taker;S.phase='play';b.owner=tk;b.last=tk;b.lastTeam=tk.team;b.kicker=null;b.assist=null;tk.rs=D.type;tk.think=.45+R()*.4;if(tk.gk)tk.hold=.7;
      S.prot={team:D.team,until:S.t+2.4,r:D.type==='kickoff'?9.15:6.5,x:b.x,y:b.y};S.dead=null}}
  function outOfPlay(){const sx=Math.sign(b.x),sy=Math.sign(b.y)||1,lt=b.lastTeam;
    if(Math.abs(b.y)>HY+.15&&Math.abs(b.x)<=HX+.2){setDead('throw',lt===0?1:0,clamp(b.x,-HX+1.5,HX-1.5),sy*(HY-.25));return true}
    if(Math.abs(b.x)>HX+.15){const defend=sx>0?1:0 /* whose goal line */;if(b.kind==='shot'&&S.shot)emit('shot',{sub:'off',team:S.shot.team,pid:S.shot.p.pid,fx:S.shot.x,fy:S.shot.y});
      if(lt===defend){S.stat.corners[1-defend]++;emit('corner',{team:1-defend});setDead('corner',1-defend,sx*(HX-.35),sy*(HY-.35))}else setDead('gk',defend,sx*(HX-5.5),0);return true}
    return false}
  function goalLine(){ /* did the ball cross a goal line in this step, and where */
    const ax=Math.abs(b.px),bx=Math.abs(b.x);if(!(ax<=HX&&bx>HX)||Math.sign(b.x)!==Math.sign(b.px||b.x))return false;const f=(HX-ax)/(bx-ax),yc=b.py+(b.y-b.py)*f,zc=b.pz+(b.z-b.pz)*f,side=Math.sign(b.x);
    if(Math.abs(yc)<GY-.06&&zc<GZ-.06){const team=side>0?0:1;S.score[team]++;S.stat.sot[team]++;let sc=b.owner&&b.owner.team===team?b.owner:b.kicker&&b.kicker.team===team?b.kicker:null,og=null;
      if(b.last&&b.last.team!==team){if(S.shot&&S.shot.team===team&&S.t-S.shot.t<3)sc=S.shot.p;else{og=b.last;sc=null;S.stat.sot[team]--}}
      if(sc&&!S.shot&&b.owner===sc)S.stat.shots[team]++;
      const as=sc&&b.assist&&b.assist.p.team===team&&b.assist.p!==sc&&S.t-b.assist.t<12?b.assist.p:null;
      emit('goal',{team,pid:sc?sc.pid:null,asst:as?as.pid:null,og:og?og.pid:null,score:[...S.score],y:yc,fx:S.shot&&S.shot.team===team?S.shot.x:(sc?sc.x:b.px),fy:S.shot&&S.shot.team===team?S.shot.y:(sc?sc.y:b.py)});if(sc)sc.celeb=1;
      S.phase='goal';S.goalT=0;S.kickoffTeam=1-team;b.owner=null;b.kind=null;S.shot=null;b.vx*=.25;b.vy*=.25;b.vz=0;return true}
    if(Math.abs(yc)<GY+.16&&zc<GZ+.16){if(b.kind==='shot'&&S.shot)emit('shot',{sub:'post',team:S.shot.team,pid:S.shot.p.pid,fx:S.shot.x,fy:S.shot.y});b.x=side*(HX-.12);b.vx=-b.vx*.45;b.vy+=gauss()*2;b.kind=null;b.passTo=null;S.shot=null;return true}
    return false}

  /* ---------- a team thinks ---------- */
  function lane(p,m){let best=99;const dx=m.x-p.x,dy=m.y-p.y,L2=dx*dx+dy*dy,L=Math.sqrt(L2);for(const o of S.players){if(o.team===p.team)continue;const t=clamp(((o.x-p.x)*dx+(o.y-p.y)*dy)/L2,0,1);if(t<.08)continue;const c=hyp(o.x-(p.x+dx*t),o.y-(p.y+dy*t))-t*L*.07;if(c<best)best=c}return best}
  function bestPass(p,urgent,noKeeper){const d=dirOf(p.team),gx=goalX(p.team),dSelf=hyp(gx-p.x,p.y);let best=null;
    for(const m of S.players){if(m.team!==p.team||m===p||(m.gk&&(noKeeper||!urgent)))continue;const L=hyp(m.x-p.x,m.y-p.y);if(L<5||L>42)continue;const ln=lane(p,m),need=1.4+(100-p.pas)*.012;
      const loft=ln<need&&L>18;if(ln<need&&!loft)continue;let open=99;for(const o of S.players)if(o.team!==p.team){const q=hyp(o.x-m.x,o.y-m.y);if(q<open)open=q}
      const sc=(m.x-p.x)*d*.55+Math.min(open,10)*.9+(dSelf-hyp(gx-m.x,m.y))*.45-L*.12-(loft?5:0)+(m.slot==='FW'?2:0)+(urgent?5:0)+R()*2.5;if(!best||sc>best.sc)best={m,sc,loft}}
    return best}
  const toMate=(p,m)=>()=>Math.atan2(m.y-p.y,m.x-p.x),passTo=(p,m,loft,ease,base,again)=>wind(p,loft?'lob':'pass',loft?.7:.5,toMate(p,m),()=>{const o=again&&again(m);if(o)doPass(p,o.m,o.loft,ease);else doPass(p,m,loft,ease)},base);
  /* is the man he drew his leg back for still on? if not, who is */
  const still=(p,urgent,noKeeper)=>m=>{const L=hyp(m.x-p.x,m.y-p.y);if(L>=5&&L<=42&&lane(p,m)>=1.4+(100-p.pas)*.012)return null;return bestPass(p,urgent,noKeeper)};
  function carrier(p,dt){const d=dirOf(p.team),gx=goalX(p.team),dist=hyp(gx-p.x,p.y),press=nearOpp(p);if(p.wind)return;p.think-=dt;
    if(p.gk){p.tx=p.x;p.ty=p.y;p.run=false;if(p.hold>0){p.hold-=dt;return}const o=bestPass(p,true,true);if(o){const lf=o.loft||hyp(o.m.x-p.x,o.m.y-p.y)>26;wind(p,lf?'punt':'throw',.6,toMate(p,o.m),()=>{const n=bestPass(p,true,true)||o;doPass(p,n.m,n.loft||hyp(n.m.x-p.x,n.m.y-p.y)>26)},lf?.2:.16)}else{const a=(R()-.5)*.8;wind(p,'punt',1,()=>Math.atan2(Math.sin(a)*21,Math.cos(a)*21*d),()=>kick(p,Math.cos(a)*21*d,Math.sin(a)*21,10,'pass',null),.2)}return}
    if(p.think>0)return;p.think=.17+R()*.2+(85-p.pas)*.002;
    if(p.rs){const type=p.rs;if(type==='corner'){let m=null,bd=99;for(const q of S.players)if(q.team===p.team&&q!==p&&!q.gk){const s=hyp(q.x-(gx-11*d),q.y);if(s<bd){bd=s;m=q}}if(m){passTo(p,m,true,1,.18);return}}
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
  /* a shot is coming: where it will pass him, after how long he moves, how fast he goes. The numbers are the whole of a save —
     from sixteen metres a ball into the corner beats him, the same ball a metre and a half inside it does not */
  function dive(p,dt){const d=dirOf(p.team);
    if(b.kind==='shot'&&b.last&&b.last.team!==p.team&&!b.owner&&b.vx*-d>3){const tt=(p.x-b.x)/b.vx;
      if(tt>0&&tt<1.7){if(!p.diveSet){const yh=b.y+b.vy*tt,zh=b.z+b.vz*tt-4.9*tt*tt;if(Math.abs(yh)<GY+1.2&&zh<3){p.diveSet=true;p.react=.32-(p.ref-50)*.002;p.diveY=yh+gauss()*(100-p.pos)*.006;p.diveZ=Math.max(0,zh)}}
        if(p.diveSet){p.react-=dt;if(p.react<=0){const dy=p.diveY-p.y,vd=3.9+(p.ref-50)*.03;p.manual=true;p.mvx=0;p.mvy=Math.abs(dy)<.15?0:Math.sign(dy)*vd;if(Math.abs(dy)>.9||p.dive)p.dive=(Math.sign(p.dive)||Math.sign(dy))*Math.min(1,Math.abs(p.dive)+dt*5)}return true}}}
    else if(p.diveSet){p.diveSet=false;p.manual=false}
    if(!p.diveSet&&p.dive)p.dive=Math.abs(p.dive)<.05?0:p.dive*(1-Math.min(1,dt*3));return false}
  function keeper(p){if(p.diveSet)return;const gx=ownX(p.team);p.manual=false;
    const dx=b.x-gx,dy=b.y,dist=hyp(dx,dy)||1,o=b.owner;
    /* a man is shaping to shoot: a keeper sets himself and stops coming. He used to face a ball that left in the instant it was
       chosen; while the leg is back he would otherwise gain a metre on every shot, and a one-on-one from ten metres went in 42
       times in 120 instead of 74. Setting himself like this it is 74 again. */
    if(o&&o.team!==p.team&&o.wind&&o.wind.kind==='shot'){p.tx=p.x;p.ty=p.y;p.run=false;p.vx*=.7;p.vy*=.7;return}let out=clamp(2.2+dist*.06,2.2,7);
    if(o&&o.team!==p.team&&dist<16){let cov=99;for(const q of S.players)if(q.team===p.team&&!q.gk)cov=Math.min(cov,hyp(q.x-o.x,q.y-o.y));if(cov>3.2)out=S.help===o?clamp(2.2+(dist-4.7)*(1-.5*Math.min(1,A)),2.2,9):clamp(dist-2.5,2.2,9)}
    p.tx=gx+dx/dist*out;p.ty=clamp(dy/dist*out,-GY+.2,GY-.2);p.run=false;
    if(!o&&b.kind!=='shot'&&S.path.length){const k=meet(p);if(k<99){const q=S.path[k];if(inBox(q[0],q[1],p.team)){let ok=true;for(const e of S.players)if(e.team!==p.team&&meet(e)<=k+2){ok=false;break}if(ok){p.tx=q[0];p.ty=q[1];p.run=true}}}}}
  function think(dt){const o=b.owner;if(!o)predict();else S.path.length=0;
    for(const team of [0,1]){const hm=A&&team===0&&S.ctrl>=0&&S.players[S.ctrl].manual&&!S.players[S.ctrl].press&&b.owner!==S.players[S.ctrl]?S.players[S.ctrl]:null,ps=S.players.filter(p=>p.team===team&&!p.gk&&p!==hm);let chaser=null,cover=null,second=null;
      if(!o){let bk=99;for(const p of ps){const k=meet(p);if(k<bk){bk=k;chaser=p}}if(b.passTo&&b.passTo.team===team&&!b.passTo.gk)chaser=b.passTo}
      else if(o.team!==team&&!(o.gk&&o.hold>0)){const s=ps.map(p=>[hyp(p.x-o.x,p.y-o.y),p]).sort((x,y)=>x[0]-y[0]);chaser=s[0]&&s[0][1];const gx=ownX(team);for(const [,p] of s.slice(1))if(Math.abs(p.x-gx)<Math.abs(o.x-gx)+4){cover=p;break}
        if(Math.abs(o.x-gx)<(S.help===o?30:44))for(const [d,p] of s.slice(1))if(p!==cover&&d<11&&p.slot!=='FW'){second=p;break}}
      for(const p of S.players){if(p.team!==team)continue;if(p.gk){if(b.owner!==p)keeper(p);continue}if(b.owner===p||p===hm)continue;if(A&&team===0&&p.idx===S.ctrl&&p.manual&&p.press)continue;
        if(p===chaser||p===second){if(!o){const k=Math.min(meet(p),S.path.length-1),q=S.path[Math.max(0,k)]||[b.x,b.y];p.tx=q[0];p.ty=q[1]}else{const gx=ownX(team),ux=gx-o.x,uy=-o.y,n=hyp(ux,uy)||1,dd=hyp(p.x-o.x,p.y-o.y),ld=clamp(dd/7.5,.15,1.3);if(dd<2.6){p.tx=b.x+o.vx*.15;p.ty=b.y+o.vy*.15}else{p.tx=o.x+o.vx*ld+ux/n*.5;p.ty=o.y+o.vy*ld+uy/n*.5}}p.run=p.en>.2;continue}
        if(p===cover){const gx=ownX(team),ux=gx-o.x,uy=-o.y,n=hyp(ux,uy)||1;p.tx=o.x+ux/n*7;p.ty=o.y+uy/n*7;p.run=hyp(p.tx-p.x,p.ty-p.y)>8&&p.en>.3;continue}
        let [ax,ay]=anchor(p);
        if(o&&o.team!==team){let mk=null,md=9;for(const q of S.players)if(q.team!==team&&!q.gk&&q!==o){const s=hyp(q.x-ax,q.y-ay);if(s<md){md=s;mk=q}}if(mk){const gx=ownX(team),ux=gx-mk.x,uy=-mk.y,n=hyp(ux,uy)||1;ax=(ax+mk.x+ux/n*1.6)/2;ay=(ay+mk.y+uy/n*1.6)/2}}
        else if(o&&o.team===team){const s=hyp(o.x-ax,o.y-ay);if(s<7){const ux=ax-o.x,uy=ay-o.y,n=hyp(ux,uy)||1;ax=o.x+ux/n*8;ay=o.y+uy/n*8}}
        p.tx=clamp(ax,-HX+.5,HX-.5);p.ty=clamp(ay,-HY+.5,HY-.5);p.run=hyp(p.tx-p.x,p.ty-p.y)>14&&p.en>.45}}}

  /* ---------- whoever plays: which of his men he has, and what his hands ask for ---------- */
  function pickCtrl(input,dt){const was=S.ctrl;pickCtrl0(input,dt);if(A&&S.ctrl!==was&&S.ctrl>=0){const m=hyp(input.mx||0,input.my||0);S.sw={t:S.t,x:m>.16?input.mx/m:0,y:m>.16?input.my/m:0}}}
  function pickCtrl0(input,dt){if(human<0){S.ctrl=-1;return}S.ctrlLock-=dt;S.ctrlT-=dt;const cur=S.players[S.ctrl],o=b.owner;
    if(o&&o.team===0&&!o.gk){S.ctrl=o.idx;return}if(b.passTo&&b.passTo.team===0&&!b.passTo.gk&&!o){S.ctrl=b.passTo.idx;return}
    const cand=S.players.filter(p=>p.team===0&&!p.gk),score=p=>o?hyp(p.x-o.x,p.y-o.y)/7:(S.path.length?meet(p)*.1+hyp(p.x-b.x,p.y-b.y)*.01:hyp(p.x-b.x,p.y-b.y)/7);
    const ranked=cand.map(p=>[score(p),p]).sort((x,y)=>x[0]-y[0]);
    if(input&&input.sw){const nx=ranked.find(([,p])=>p!==cur);if(nx){S.ctrl=nx[1].idx;S.ctrlLock=1.4}return}
    if(!cur||cur.team!==0||cur.gk){S.ctrl=ranked[0][1].idx;return}
    if(S.ctrlLock>0||S.ctrlT>0)return;S.ctrlT=.3;if(ranked[0][1]!==cur&&ranked[0][0]<score(cur)-.55)S.ctrl=ranked[0][1].idx}
  function tackle(dfn,car,lunge){const h=A&&car===S.help?A:0;dfn.tackleCd=.7+.4*h;dfn.tk=.45;dfn.tkLunge=!!lunge;dfn.tkOk=false;const behind=(Math.cos(car.face)*(dfn.x-car.x)+Math.sin(car.face)*(dfn.y-car.y))<-.2;
    let ps=.5+(dfn.def-car.dri)/100+(lunge?.08:0)-(behind?.25:0)+(car.spd<1?.2:!behind&&car.spd>car.vmax*.8?.12:0);if(human===0&&dfn.idx===S.ctrl)ps+=.05+(S.idle<=1.2?.12*A:0);ps-=.2*h;
    if(R()<clamp(ps,.15,.92)){car.stun=.4;car.noOwn=.5;car.hit=.45;car.wind=null;dfn.tkOk=true;if(R()<.55-.15*h){b.owner=dfn;b.last=dfn;b.lastTeam=dfn.team;b.kicker=null;b.assist=null;b.kind=null;dfn.think=.25}else{b.owner=null;const a=R()*TAU;b.vx=Math.cos(a)*(3+R()*3);b.vy=Math.sin(a)*(3+R()*3);b.vz=0;b.z=0;b.last=dfn;b.lastTeam=dfn.team;b.kicker=null;b.assist=null;b.kind=null}return true}
    dfn.stun=(lunge?.7:.45)+.35*h-(A&&lunge&&dfn.team===0?.3:0);return false}
  function aimMate(p,ax,ay,lob){let best=null,bs=-9;for(const m of S.players){if(m.team!==p.team||m===p)continue;const dx=m.x-p.x,dy=m.y-p.y,L=hyp(dx,dy);if(L<3||L>48)continue;const c=(dx*ax+dy*ay)/L;if(c<(A?.3:.55)||(m.gk&&c<.9))continue;let s=c*c*c/(1+Math.abs(L-(lob?30:16))/28);
      if(A){let open=99;for(const o of S.players)if(o.team!==p.team){const q=hyp(o.x-m.x,o.y-m.y);if(q<open)open=q}s*=(lob||lane(p,m)>=1.3?1:.4)*(.6+Math.min(open,8)/20)}   // with help: a man who is free, down a lane that is open
      if(s>bs){bs=s;best=m}}return best}
  function humanAct(p,input){const mag=hyp(input.mx||0,input.my||0),has=b.owner===p;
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
      p.press=pr;const w=S.sw;if(A&&!has&&w&&S.t-w.t<.45&&(w.x||w.y)&&ux0*w.x+uy0*w.y>.82)p.manual=false;
      else{p.manual=true;p.mvx=ux*sp;p.mvy=uy*sp;p.run=!!input.sprint&&p.en>.1}}
    else if(has){p.manual=true;p.mvx=p.mvy=0;p.run=false;p.press=false}else{p.manual=false;p.press=false}
    const ax=mag>.16?input.mx/mag:Math.cos(p.face),ay=mag>.16?input.my/mag:Math.sin(p.face);
    if(has&&p.stun<=0&&!p.wind){
      if(input.pass||input.lob){const ez=A?.7:1,lob=!!input.lob,stick=mag>.16,pick=()=>{let best=aimMate(p,ax,ay,lob);if(A&&(!best||!stick)){const o=bestPass(p,true,false);if(o&&(!best||!stick))best=o.m}return best};   // no stick, or nobody that way: the pass his own eyes would pick
        const first=pick();wind(p,lob?'lob':'pass',.6,first?toMate(p,first):()=>Math.atan2(ay,ax),()=>{const best=pick();if(best){const L=hyp(best.x-p.x,best.y-p.y);doPass(p,best,lob||L>32||(lane(p,best)<1.1&&L>16),ez)}else kick(p,ax*(lob?19:17),ay*(lob?19:17),lob?9:2,'pass',null)})}
      else if(input.shoot!=null){const gk=S.players.find(q=>q.team===1&&q.gk),st=mag>.16?input.my/mag:0,across=Math.abs(input.my||0)>.3&&mag>.16,pw=clamp(Math.max(input.shoot,A?.6:0),.25,1);
        /* where it is aimed is settled when the foot arrives, not when the leg goes back: the keeper has moved by then. With help the
           foot knows what the eye does: the side of the goal the keeper has left open. The stick still chooses a side when it is pushed clearly across */
        const pick=()=>{const dg=hyp(HX-p.x,p.y),am=A?clamp(1.3+dg*.04,1.5,2.4):2.4,gap=sd=>{const tx=HX-p.x,ty=sd*am-p.y,t=clamp(((gk.x-p.x)*tx+(gk.y-p.y)*ty)/(tx*tx+ty*ty),0,1);return hyp(gk.x-(p.x+tx*t),gk.y-(p.y+ty*t))},
            side=!gk?1:A?(gap(1)>=gap(-1)?1:-1):(gk.y>0?-1:1);return A?(Math.abs(st)>.75?Math.sign(st):side)*am:across?clamp(st*3.9,-3.2,3.2):side*2.4};
        wind(p,'shot',pw,()=>Math.atan2(pick()-p.y,HX-p.x),()=>doShot(p,pick(),pw,1-.15*Math.min(1,A)))}}
    else if(!has&&(input.shoot!=null||input.tackle)&&p.tackleCd<=0&&p.stun<=0){const o=b.owner;p.lunge=.35;p.tackleCd=.85;
      if(o&&o.team===1&&!(o.gk&&inBox(o.x,o.y,1))){const bxx=o.x+Math.cos(o.face)*.55,byy=o.y+Math.sin(o.face)*.55;if(hyp(bxx-p.x,byy-p.y)<1.9+.5*Math.min(1.2,A))tackle(p,o,true);else{p.stun=.3-.15*Math.min(1,A);p.tk=.45;p.tkOk=false;p.tkLunge=true}}else{p.tk=.45;p.tkOk=false;p.tkLunge=true}}}

  /* ---------- one step ---------- */
  function movePlayer(p,dt){let dvx=0,dvy=0;const has=b.owner===p;
    if(p.stun>0||p.celeb>0){}else if(p.manual){dvx=p.mvx;dvy=p.mvy}
    else{const dx=p.tx-p.x,dy=p.ty-p.y,dist=hyp(dx,dy);if(dist>.2){const sp=Math.min(p.vmax*(has?.78+p.dri*.001:1)*(p.run&&p.en>.1?1:.74),dist*3.4);dvx=dx/dist*sp;dvy=dy/dist*sp}}
    if(p.hes>0){dvx*=.45;dvy*=.45}
    const ax=dvx-p.vx,ay=dvy-p.vy,a=hyp(ax,ay),mx=(p.dive||p.idx===S.ctrl?16:p.acc)*dt;if(a>mx){p.vx+=ax/a*mx;p.vy+=ay/a*mx}else{p.vx=dvx;p.vy=dvy}
    p.x=clamp(p.x+p.vx*dt,-HX-2.5,HX+2.5);p.y=clamp(p.y+p.vy*dt,-HY-1.8,HY+1.8);p.spd=hyp(p.vx,p.vy);
    const w=p.wind,want=w?w.dir:p.spd>.7&&!p.dive?Math.atan2(p.vy,p.vx):(has||p.gk&&p.hold>0?p.face:Math.atan2(b.y-p.y,b.x-p.x)),tr=(w?16:10)*dt;let df=((want-p.face+Math.PI)%TAU+TAU)%TAU-Math.PI;p.face+=clamp(df,-tr,tr);
    if(p.run&&p.spd>p.vmax*.8)p.en=Math.max(0,p.en-.055*dt);else p.en=Math.min(p.enMax,p.en+(p.spd<2?.05:.03)*dt);
    p.stun=Math.max(0,p.stun-dt);p.shield=Math.max(0,p.shield-dt);p.hes=Math.max(0,p.hes-dt);p.hesCd=Math.max(0,p.hesCd-dt);p.noOwn=Math.max(0,p.noOwn-dt);p.tackleCd=Math.max(0,p.tackleCd-dt);p.kickT=Math.max(0,p.kickT-dt);p.lunge=Math.max(0,p.lunge-dt);p.tk=Math.max(0,p.tk-dt);p.hit=Math.max(0,p.hit-dt)}
  let thinkT=0;
  function step(dt,input){S.t+=dt;input=input||{};
    if(S.phase==='half'||S.phase==='full')return;
    if(S.phase==='goal'){S.goalT+=dt;ballStep(b,dt);b.x=clamp(b.x,-HX-1.9,HX+1.9);for(const p of S.players){p.manual=false;p.tx=p.x;p.ty=p.y;movePlayer(p,dt)}if(S.goalT>2.6){for(const p of S.players)p.celeb=0;setDead('kickoff',S.kickoffTeam)}return}
    if(S.phase==='dead'){deadStep(dt);if(S.phase==='dead'){thinkT-=dt;if(thinkT<=0){thinkT=.12;const D=S.dead;if(D.type!=='kickoff'){const sx=b.x,sy=b.y;b.x=D.x;b.y=D.y;think(.12);if(!D.done){b.x=sx;b.y=sy}}}
        if(S.dead.type!=='kickoff')for(const p of S.players){if(p===S.dead.taker)continue;p.manual=false;movePlayer(p,dt)}}return}
    pickCtrl(input,dt);thinkT-=dt;if(thinkT<=0){thinkT=.12;think(.12)}
    let hp=human===0&&S.ctrl>=0?S.players[S.ctrl]:null;
    if(hp){const quiet=hyp(input.mx||0,input.my||0)<.16&&!input.pass&&!input.lob&&input.shoot==null&&!input.tackle&&!input.sw&&!input.sprint&&!input.busy;S.idle=quiet?S.idle+dt:0;if(S.idle>1.2&&b.owner===hp){hp.manual=false;hp=null}
      else if(A&&!b.owner&&b.passTo===hp&&S.t-(b.t0||0)<1.6&&hyp(b.x-hp.x,b.y-hp.y)>1.4){hp.manual=false;hp=null}}   // a pass on its way to his man: the man goes to meet it, whatever the stick still says from the last one
    S.help=A&&hp&&b.owner===hp?hp:null;
    for(const p of S.players){if(p.gk){if(b.owner!==p)dive(p,dt)}else if(p!==hp){p.manual=false;p.press=false}}
    if(hp)humanAct(hp,input);
    const o0=b.owner;for(const p of S.players)if(p.wind&&p!==o0)p.wind=null;
    if(o0&&o0.wind){const w=o0.wind;w.t+=dt;w.dir=w.aim();if(w.t>=w.dur){o0.wind=null;w.fire()}}
    else if(o0&&o0!==hp)carrier(o0,dt);else if(o0&&o0===hp&&o0.rs&&S.prot==null)o0.rs=null;
    for(const p of S.players)movePlayer(p,dt);
    for(let i=0;i<S.players.length;i++)for(let j=i+1;j<S.players.length;j++){const p=S.players[i],q=S.players[j],dx=q.x-p.x,dy=q.y-p.y,d=hyp(dx,dy);if(d<.7&&d>.001){const k=(.7-d)/2/d;p.x-=dx*k;p.y-=dy*k;q.x+=dx*k;q.y+=dy*k}}
    if(S.prot){if(S.t>S.prot.until)S.prot=null;else for(const p of S.players)if(p.team!==S.prot.team){const dx=p.x-b.x,dy=p.y-b.y,d=hyp(dx,dy);if(d<S.prot.r&&d>.01){p.x=b.x+dx/d*S.prot.r;p.y=b.y+dy/d*S.prot.r}}}
    b.px=b.x;b.py=b.y;b.pz=b.z;
    if(b.owner){const p=b.owner,hands=p.gk&&p.hold>0;b.x=p.x+Math.cos(p.face)*(hands?.3:.55);b.y=p.y+Math.sin(p.face)*(hands?.3:.55);b.z=hands?1:0;b.vx=p.vx;b.vy=p.vy;b.vz=0;
      if(goalLine())return;
      if(S.help===p)for(const q of S.players)if(q.team!==p.team&&!q.gk&&q.hesCd<=0&&hyp(q.x-p.x,q.y-p.y)<2.6){q.hes=.5*A;q.hesCd=2.6}
      if(!hands&&!S.prot&&!(p.shield>0))for(const q of S.players){if(q.team===p.team||q.gk||q.tackleCd>0||q.stun>0||q.hes>0||(p.wind&&!(human===0&&q.idx===S.ctrl)))continue;   /* a man whose leg is back is not robbed by the computer's men (see wind); the coach's own man still can, as he always could in the moment a man took to choose */if(hyp(q.x-b.x,q.y-b.y)<.8||hyp(q.x-p.x,q.y-p.y)<.86){tackle(q,p,false);break}}}
    else{ballStep(b,dt);if(!goalLine()){let best=null,bd=9;for(const p of S.players){if(p.noOwn>0||p.stun>0)continue;const kb=p.gk&&inBox(p.x,p.y,p.team),reach=kb?(p.dive?1.6:1.05):.9;if(b.z>(kb?2.5:1.25))continue;const d=hyp(p.x-b.x,p.y-b.y);if(d<reach&&d<bd){bd=d;best=p}}if(best)touch(best,bd)}}
    if(S.phase==='play'&&outOfPlay())return;if(S.phase!=='play')return;
    if(b.kind==='shot'&&S.shot&&S.t-S.shot.t>4)S.shot=null;
    const before=Math.floor(S.clock/60);S.clock+=dt*rate;if(b.lastTeam>=0)S.stat.poss[b.owner?b.owner.team:b.lastTeam]+=dt;
    if(Math.floor(S.clock/60)!==before)emit('minute',{minute:Math.min(90,Math.floor(S.clock/60))});
    const lim=S.half===1?2700:5400;if(S.clock>=lim&&b.kind!=='shot'){S.clock=lim;if(S.half===1){S.phase='half';emit('half',{score:[...S.score]})}else{S.phase='full';emit('full',{score:[...S.score]})}}}
  function secondHalf(){if(S.phase!=='half')return;S.half=2;setDead('kickoff',1-firstKick)}
  const firstKick=cfg.kickoff===1?1:0;setDead('kickoff',firstKick);
  return {S,cfg,step,secondHalf,setTeam,drain(){const e=S.ev;S.ev=[];return e},
    /* who a pass would find now, with the stick where it is: null when the coach's man has no ball or nobody is that way */
    hint(input){const p=human===0&&S.ctrl>=0?S.players[S.ctrl]:null;if(!p||b.owner!==p||S.phase!=='play')return null;const mag=hyp(input.mx||0,input.my||0);return aimMate(p,mag>.16?input.mx/mag:Math.cos(p.face),mag>.16?input.my/mag:Math.sin(p.face),false)},
    view(){return S} /* the view reads players (x,y,vx,vy,face,spd,gk,team,pid,idx; wind {t,dur,kind,power,dir} with kid, kkind, kpow and kickT; tk, tkOk, tkLunge; hit; dive, diveY, diveZ; hold; celeb; got), ball (x,y,z,owner) and ctrl */}
}
