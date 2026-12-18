/* ---------- the match you play ----------
   The coach's own match, played and not watched: eleven against eleven in real time (assets/play/, which knows nothing of a
   career). This file is the bridge. It takes the match the career has just created — the same M a watched match would use, so
   line-ups, kits, the cup tie or the European night are whatever they were going to be — hands the two elevens to the game with
   the players' own attributes, and writes what happens on the pitch back into M in the engine's own words (goals with scorer
   and provider, shots, saves, possession, corners, the minute). When the whistle goes M is done and the ordinary end of a match
   takes it from there: the table, the money, the paper, the ratings, penalties after a level cup tie.
   A match left in the middle is not lost: M holds the minute and the score, and the engine plays the rest as a watched match.
   Not in it yet: substitutions, the approach and the shout bar during a played match, cards and injuries (the played match has no
   fouls), offside. */
let Bself=null;
const BSELF_GK=['#f2c230','#29a985','#ff7a1a','#b388ff','#e9edf2'];
function BselfTeam(M,c,kit){const order={GK:0,DF:1,MF:2,FW:3},rows=xiPlayers(M,c).sort((x,y)=>order[x.e.slot||x.p.pos]-order[y.e.slot||y.p.pos]);
  return {id:c.id,name:c.name,short:c.short||c.name,kit:kit.fill,trim:kit.stroke,k:1,players:rows.map(({p,e},i)=>{const slot=e.slot||p.pos;
    /* the six numbers the game already shows for him, moved by what moves him in any match: form and morale, and a place that is not his */
    let d=0;try{d=effOvr(Object.assign({},p,{fit:100}))-p.ovr}catch(err){}if(slot!==p.pos&&slot!=='GK'&&p.pos!=='GK')d-=4;if((slot==='GK')!==(p.pos==='GK'))d-=18;
    return {pid:p.id,slot,name:fullName(p),short:p.last||p.first||fullName(p),number:p.no||i+1,fit:p.fit==null?100:p.fit,at:(slot==='GK'&&p.pos!=='GK'?[40,40,40,p.ovr-10,55,60]:attrs(p)).map(v=>clamp(Math.round(v+d),25,99))}})}}
function BselfConfig(M){const mine=me(),home=M.h===mine.id,opp=club(home?M.a:M.h),cols=matchColors(club(M.h),club(M.a));ensureNumbers(mine);ensureNumbers(opp);
  const a=BselfTeam(M,mine,home?cols.h:cols.a),b=BselfTeam(M,opp,home?cols.a:cols.h),far=c=>Math.min(colDist(c,a.kit),colDist(c,b.kit));
  const gks=BSELF_GK.slice().sort((x,y)=>far(y)-far(x));a.gkKit=gks[0];b.gkKit=gks[1];
  return {teams:[a,b],human:0,half:Bstate().playLen||180,level:Bstate().playLevel==null?1:Bstate().playLevel,kickoff:home?0:1,view:window.__playView||'auto'}}
/* a spot in the engine's own picture of a pitch: 105 by 68, the shooting side always going toward x = 105 */
const BselfSpot=(e,team)=>{const d=team===0?1:-1,x=e.fx==null?40*d:e.fx,y=e.fy==null?0:e.fy;return {x:+clamp(52.5+x*d,55,104).toFixed(1),y:+clamp(34+y*d,3,65).toFixed(1)}};
function BselfEvent(M,e,S){const mine=me(),opp=club(M.h===mine.id?M.a:M.h),cOf=t=>t===0?mine:opp,T=Bself&&Bself._teams;
  const pl=(c,pid)=>pid==null?null:c.players.find(p=>p.id===pid)||null;M.sot=M.sot||{[M.h]:0,[M.a]:0};M.corners=M.corners||{[M.h]:0,[M.a]:0};
  if(S){for(const t of [0,1]){const c=cOf(t);M.shots[c.id]=S.stat.shots[t];M.sot[c.id]=S.stat.sot[t];M.corners[c.id]=S.stat.corners[t];M.passes[c.id]=S.stat.passes[t]}}
  if(e.type==='minute'){M.m=Math.max(M.m,Math.min(90,e.minute));if(S){const k=M._pl||(M._pl=[0,0]),d0=S.stat.poss[0]-k[0],d1=S.stat.poss[1]-k[1],f=d0+d1>0?d0/(d0+d1):.5;M._pl=[S.stat.poss[0],S.stat.poss[1]];M.poss[mine.id]+=f;M.poss[opp.id]+=1-f;(M.pm=M.pm||[]).push((f>=.5)===(M.h===mine.id)?1:0)}
    if(M.m===45||M.m%15===0)Bwrite();return}
  if(e.type==='goal'){const c=cOf(e.team),p=pl(c,e.pid),spot=BselfSpot(e,e.team),as=pl(c,e.asst);if(c.id===M.h)M.gh++;else M.ga++;M.m=Math.max(M.m,Math.min(90,e.m));
    const ev={m:M.m,t:'goal',team:c.id,pid:p?p.id:null,name:p?fullName(p):'שער עצמי',x:spot.x,y:spot.y,xg:xgOf(spot.x,spot.y),path:[[+clamp(spot.x-14,20,104).toFixed(1),+clamp(spot.y+(spot.y>34?-9:9),2,66).toFixed(1)],[spot.x,spot.y]],played:true};
    if(!p)ev.own=true;else{const s=pstat(M,c.id,p.id);s.sh++;s.sot++;s.g++;s.xg+=ev.xg;if(as){ev.asst=as.id;ev.asstName=fullName(as);pstat(M,c.id,as.id).a++}}
    M.ev.push(ev);M.mo={m:M.m,team:c.id};try{CROWD.goal(e.team===0)}catch(err){}try{buzz('goal')}catch(err){}Bwrite();return}
  if(e.type==='shot'){const c=cOf(e.team),p=pl(c,e.pid),spot=BselfSpot(e,e.team),kind=e.sub==='save'?'save':e.sub==='post'?'post':'off';if(!p)return;
    const ev={m:Math.max(M.m,Math.min(90,e.m)),t:'shot',sub:kind,team:c.id,pid:p.id,name:fullName(p),x:spot.x,y:spot.y,xg:xgOf(spot.x,spot.y),path:[[+clamp(spot.x-12,20,104).toFixed(1),spot.y],[spot.x,spot.y]],played:true,quiet:kind==='off'};
    const s=pstat(M,c.id,p.id);s.sh++;s.xg+=ev.xg;if(kind==='save'){s.sot++;const o=cOf(1-e.team),gk=pl(o,e.gk);if(gk){ev.gk=gk.id;ev.shooter=ev.name;ev.name=fullName(gk);pstat(M,o.id,gk.id).sv++}try{CROWD.chance()}catch(err){}}
    M.ev.push(ev);return}
  if(e.type==='corner'){M.ev.push({m:Math.max(M.m,Math.min(90,e.m)),t:'corner',team:cOf(e.team).id,quiet:true});return}
  if(e.type==='half'){M.m=Math.max(M.m,45);Bstate().live.half=true;Bwrite();try{SFX.whistle()}catch(err){}return}
  if(e.type==='full'){try{SFX.whistleEnd()}catch(err){}}}
function BselfClose(){const g=Bself;Bself=null;document.body.classList.remove('bself-on');try{g&&g.dispose()}catch(e){}try{CROWD.end()}catch(e){}}
/* the whistle: the match is the career's again */
function BselfDone(M){BselfClose();const b=Bstate();if(!b.live||b.live.M!==M)return;M.m=90;M.done=true;delete M._pl;b.live.self=false;b.played=(b.played||0)+1;Bwrite();Btick()}
/* left in the middle: the engine plays what is left, and he watches it */
function BselfWatch(M){BselfClose();const b=Bstate();if(!b.live||b.live.M!==M)return;delete M._pl;b.live.self=false;b.live.paused=false;Bwrite();BbroadcastView();window.scrollTo?.(0,0)}
async function BselfOpen(){const b=Bstate(),live=b&&b.live;if(!live||Bself)return;const M=live.M;let make=window.__playFactory||null;
  if(!make){try{const id=document.querySelector('meta[name="goalasso-build"]')?.content||'';make=(await import('./assets/play/game.js'+(id?'?v='+id:''))).createGame}catch(e){console.warn('play',e);live.self=false;Bwrite();BbroadcastView();Bdialog(`<h2>המשחק לא נטען</h2><p>לא הצלחתי לפתוח את המגרש. המשחק ממשיך בצפייה רגילה.</p>${Bbutton('הבנתי','data-bclose')}`);return}}
  if(Bstate().live!==live)return;const cfg=BselfConfig(M);document.querySelector('.bdialog')?.remove();document.body.classList.add('bself-on');
  Bself=make(document.body,cfg,{onEvent:(e,S)=>{try{BselfEvent(M,e,S)}catch(err){console.warn('play event',err)}},
    onStart:o=>{b.playLen=o.half;b.playLevel=o.level;Bwrite();try{CROWD.kickoff(M.att||12000)}catch(e){}try{SFX.whistle()}catch(e){}},
    onFull:()=>BselfDone(M),onQuit:()=>BselfWatch(M),onCancel:()=>BselfWatch(M)});Bself._teams=cfg.teams}
/* the button in the window before the whistle. A daily challenge and a career's match that is already running are watched. */
function BselfButtonHTML(){const b=Bstate();if(!b||b.daily||b.live||window.__noPlay)return '';
  return `<div class="bself-row">${Bbutton('<span class="bself-new">חדש</span> לשחק את המשחק בעצמי','data-action="play-self"','secondary')}<small>אתה שולט בשחקנים על המגרש, בתלת־ממד, והתוצאה נכנסת לטבלה. מחזיקים את הטלפון לרוחב.</small></div>`}
document.addEventListener('click',e=>{const el=e.target.closest&&e.target.closest('[data-action="play-self"]');if(!el||!document.body.classList.contains('beginner'))return;e.preventDefault();Bplay(true)});
