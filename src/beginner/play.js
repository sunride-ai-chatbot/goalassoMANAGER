/* ---------- the match you play ----------
   The coach's own match, played and not watched: eleven against eleven in real time (assets/play/, which knows nothing of a
   career). This file is the bridge. It takes the match the career has just created — the same M a watched match would use, so
   line-ups, kits, the cup tie or the European night are whatever they were going to be — hands the two elevens to the game with
   the players' own attributes, and writes what happens on the pitch back into M in the engine's own words (goals with scorer
   and provider, shots, saves, possession, corners, the minute). When the whistle goes M is done and the ordinary end of a match
   takes it from there: the table, the money, the paper, the ratings, penalties after a level cup tie.
   A match left in the middle is not lost: M holds the minute and the score, and the engine plays the rest as a watched match.
   The laws of the played match come back the same way: a yellow card is the engine's `yellow` on the man's entry of M.xi, a
   red (or a second yellow) takes him out of M.xi and suspends him as the engine would, a penalty is the engine's `pen` or
   `penmiss`. So the paper, the ratings, the suspension list and a match finished in watching all see a played match's cards
   as they see a watched one's. Fouls, offsides and advantage have no words in the engine and are not written.
   Not in it yet: substitutions, the approach and the shout bar during a played match, injuries. */
let Bself=null;
const BSELF_GK=['#f2c230','#29a985','#ff7a1a','#b388ff','#e9edf2'];
function BselfTeam(M,c,kit){const order={GK:0,DF:1,MF:2,FW:3},rows=xiPlayers(M,c).sort((x,y)=>order[x.e.slot||x.p.pos]-order[y.e.slot||y.p.pos]);
  /* looks: what the picture may know of a man beyond his kit. Only one thing: the skin tone measured from his own photograph, where the game has one.
     Everything else about a figure is dealt from his id by the picture itself and is nobody's likeness. */
  let lvl=0;const looks={};for(const {p} of rows){let f=null;try{f=playerVisual(p)}catch(err){}if(f&&/^#[0-9a-f]{6}$/i.test(f.skin||''))looks[p.id]={skin:f.skin}}
  const out={id:c.id,name:c.name,short:c.short||c.name,kit:kit.fill,trim:kit.stroke,looks,k:1,players:rows.map(({p,e},i)=>{const slot=e.slot||p.pos;
    /* the six numbers the game already shows for him, moved by what moves him in any match: form and morale, and a place that is not his */
    let d=0;try{d=effOvr(Object.assign({},p,{fit:100}))-p.ovr}catch(err){}if(slot!==p.pos&&slot!=='GK'&&p.pos!=='GK')d-=4;if((slot==='GK')!==(p.pos==='GK'))d-=18;lvl+=p.ovr+d;
    return {pid:p.id,slot,name:fullName(p),short:p.last||p.first||fullName(p),number:p.no||i+1,fit:p.fit==null?100:p.fit,yel:e.yel|0,at:(slot==='GK'&&p.pos!=='GK'?[40,40,40,p.ovr-10,55,60]:attrs(p)).map(v=>clamp(Math.round(v+d),25,99))}})};out.lvl=lvl/Math.max(1,rows.length);return out}
/* How hard a played match is. Nobody chooses a level: it follows the two elevens, as a watched match does.
   — The pitch is steeper than the engine: two computers four rating points apart end like the engine's eight (the better side
     wins six in ten and loses one), and eight apart is a walk-over. So half of the gap between the two elevens is taken out
     before they go on (each side moved a quarter of it toward the other); the level of the match itself stays, so a lower
     league is slower and easier to play in than a higher one.
   — The help his hands get (assist, see assets/play/sim.js) is .7 against an eleven of his own level in the middle of the top
     division: measured with a stand-in for a beginner's thumb that is 43 wins, 33 draws and 23 defeats in a hundred, with six
     tenths of the match in the other half. It grows against a weaker opponent and in a weaker league, and shrinks the other way. */
function BselfLevel(a,b){const gap=b.lvl-a.lvl,sh=Math.round(gap*.25),mv=(t,d)=>{for(const p of t.players)p.at=p.at.map(v=>clamp(v+d,25,99))};if(sh){mv(a,sh);mv(b,-sh)}
  const how=gap>=6?'חזקה מכם</b> · יהיה קשה יותר מהרגיל':gap>=3?'קצת יותר חזקה מכם</b>':gap>-3?'ברמה שלכם</b>':gap>-6?'קצת יותר חלשה מכם</b>':'חלשה מכם</b> · יהיה קל יותר מהרגיל';
  return {gap:+gap.toFixed(1),assist:+clamp(.7-(b.lvl-62)*.008-gap*.01,.45,.95).toFixed(2),vs:`<b>${esc(b.name)} ${how}<br>אין רמה לבחור: הקושי הוא היריבה.`}}
function BselfConfig(M){const mine=me(),home=M.h===mine.id,opp=club(home?M.a:M.h),cols=matchColors(club(M.h),club(M.a));ensureNumbers(mine);ensureNumbers(opp);
  const a=BselfTeam(M,mine,home?cols.h:cols.a),b=BselfTeam(M,opp,home?cols.a:cols.h),far=c=>Math.min(colDist(c,a.kit),colDist(c,b.kit));
  const gks=BSELF_GK.slice().sort((x,y)=>far(y)-far(x));a.gkKit=gks[0];b.gkKit=gks[1];const L=BselfLevel(a,b);
  return {teams:[a,b],human:0,half:Bstate().playLen||180,assist:L.assist,gap:L.gap,vs:L.vs,pace:.9,kickoff:home?0:1,view:window.__playView||'auto'}}
/* a spot in the engine's own picture of a pitch: 105 by 68, the shooting side always going toward x = 105 */
const BselfSpot=(e,team)=>{const d=team===0?1:-1,x=e.fx==null?40*d:e.fx,y=e.fy==null?0:e.fy;return {x:+clamp(52.5+x*d,55,104).toFixed(1),y:+clamp(34+y*d,3,65).toFixed(1)}};
function BselfEvent(M,e,S){const mine=me(),opp=club(M.h===mine.id?M.a:M.h),cOf=t=>t===0?mine:opp,T=Bself&&Bself._teams;
  const pl=(c,pid)=>pid==null?null:c.players.find(p=>p.id===pid)||null;M.sot=M.sot||{[M.h]:0,[M.a]:0};M.corners=M.corners||{[M.h]:0,[M.a]:0};
  if(S){for(const t of [0,1]){const c=cOf(t);M.shots[c.id]=S.stat.shots[t];M.sot[c.id]=S.stat.sot[t];M.corners[c.id]=S.stat.corners[t];M.passes[c.id]=S.stat.passes[t]}}
  if(e.type==='minute'){M.m=Math.max(M.m,Math.min(90,e.minute));if(S){const k=M._pl||(M._pl=[0,0]),d0=S.stat.poss[0]-k[0],d1=S.stat.poss[1]-k[1],f=d0+d1>0?d0/(d0+d1):.5;M._pl=[S.stat.poss[0],S.stat.poss[1]];M.poss[mine.id]+=f;M.poss[opp.id]+=1-f;(M.pm=M.pm||[]).push((f>=.5)===(M.h===mine.id)?1:0)}
    if(M.m===45||M.m%15===0)Bwrite();return}
  if(e.type==='goal'){const pen=!!e.pen,c=cOf(e.team),p=pl(c,e.pid),spot=pen?{x:94,y:34}:BselfSpot(e,e.team),as=pen?null:pl(c,e.asst);if(c.id===M.h)M.gh++;else M.ga++;M.m=Math.max(M.m,Math.min(90,e.m));
    const ev={m:M.m,t:pen&&p?'pen':'goal',team:c.id,pid:p?p.id:null,name:p?fullName(p):'שער עצמי',x:spot.x,y:spot.y,xg:pen?.76:xgOf(spot.x,spot.y),path:[[+clamp(spot.x-14,20,104).toFixed(1),+clamp(spot.y+(spot.y>34?-9:9),2,66).toFixed(1)],[spot.x,spot.y]],played:true};
    if(!p)ev.own=true;else{const s=pstat(M,c.id,p.id);s.sh++;s.sot++;s.g++;s.xg+=ev.xg;if(as){ev.asst=as.id;ev.asstName=fullName(as);pstat(M,c.id,as.id).a++}}
    M.ev.push(ev);M.mo={m:M.m,team:c.id};if(!(pen&&BselfHeard())){try{CROWD.goal(e.team===0)}catch(err){}try{buzz('goal')}catch(err){}}Bwrite();return}
  /* a penalty that was not scored, in the engine's word for it */
  if(e.type==='shot'&&e.pen){const c=cOf(e.team),p=pl(c,e.pid);if(!p)return;const how=e.sub==='save'?'save':'off',ev={m:Math.max(M.m,Math.min(90,e.m)),t:'penmiss',team:c.id,pid:p.id,name:fullName(p),x:94,y:34,xg:.76,path:[[82,34],[94,34]],how,played:true};
    const s=pstat(M,c.id,p.id);s.sh++;s.xg+=.76;if(how==='save'){s.sot++;const o=cOf(1-e.team),gk=pl(o,e.gk);if(gk){ev.gk=gk.id;ev.gkName=fullName(gk);pstat(M,o.id,gk.id).sv++}}M.ev.push(ev);if(!BselfHeard()){try{CROWD.chance()}catch(err){}}Bwrite();return}
  /* cards. A yellow is counted on his entry of the eleven; a red (the second yellow too, which the engine tells as a red alone)
     takes him out of it and suspends him for the next match, as a watched match's red does */
  if(e.type==='card'){const c=cOf(e.team),p=pl(c,e.pid);if(!p)return;const x=(M.xi[c.id]||[]).find(q=>q.pid===p.id);M.m=Math.max(M.m,Math.min(90,e.m));
    if(e.kind==='yel'){if(x)x.yel=(x.yel|0)+1;if(!e.second)M.ev.push({m:M.m,t:'yellow',team:c.id,pid:p.id,name:fullName(p),played:true})}
    else{if(x){markOut(M,c,x);M.xi[c.id]=M.xi[c.id].filter(q=>q!==x)}p.susp=Math.max(p.susp||0,1);M.ev.push({m:M.m,t:'red',team:c.id,pid:p.id,name:fullName(p),played:true});try{buzz('card')}catch(err){}}
    Bwrite();return}
  /* a keeper was sent off and one of the ten took the gloves: he is the eleven's keeper for whatever is left of the match */
  if(e.type==='keeper'){const c=cOf(e.team),x=(M.xi[c.id]||[]).find(q=>q.pid===e.pid);if(x)x.slot='GK';Bwrite();return}
  if(e.type==='shot'){const c=cOf(e.team),p=pl(c,e.pid),spot=BselfSpot(e,e.team),kind=e.sub==='save'?'save':e.sub==='post'?'post':'off';if(!p)return;
    const ev={m:Math.max(M.m,Math.min(90,e.m)),t:'shot',sub:kind,team:c.id,pid:p.id,name:fullName(p),x:spot.x,y:spot.y,xg:xgOf(spot.x,spot.y),path:[[+clamp(spot.x-12,20,104).toFixed(1),spot.y],[spot.x,spot.y]],played:true,quiet:kind==='off'};
    const s=pstat(M,c.id,p.id);s.sh++;s.xg+=ev.xg;if(kind==='save'){s.sot++;const o=cOf(1-e.team),gk=pl(o,e.gk);if(gk){ev.gk=gk.id;ev.shooter=ev.name;ev.name=fullName(gk);pstat(M,o.id,gk.id).sv++}try{CROWD.chance()}catch(err){}}
    M.ev.push(ev);return}
  if(e.type==='corner'){M.ev.push({m:Math.max(M.m,Math.min(90,e.m)),t:'corner',team:cOf(e.team).id,quiet:true});return}
  if(e.type==='half'){M.m=Math.max(M.m,45);Bstate().live.half=true;Bwrite();try{SFX.whistle()}catch(err){}return}
  if(e.type==='full'){try{SFX.whistleEnd()}catch(err){}}}
function BselfClose(){const g=Bself;Bself=null;document.body.classList.remove('bself-on');try{BpkClose()}catch(e){}try{g&&g.dispose()}catch(e){}try{CROWD.end()}catch(e){}}
/* A penalty of a played match is taken in Penalty Hero 2 (the owner asked for it; pk.js opens it in a frame over the match):
   his kick when the penalty is his side's, his keeper's dive when it is against him. The match stands still and is told how
   it ended; what is written into M comes afterwards from the match's own events, as for any goal or shot.
   Penalty Hero is not part of this repository, so there is a second way: where no release of it is staged beside the page,
   or its frame does not answer, the kick is taken in the game's own penalty game — the filmed one that a watched match opens
   (that one ends the stadium's sound when it closes, so the match's crowd is started again). And where that cannot run either,
   by the dice. G.penGame===false in the settings leaves the penalty on the pitch, as every penalty was before.
   The men are the men of the pitch: the colours and the numbers the match was played in (Bself._teams), the skills the
   penalty game always used (penShootSkill, penKeepSkill — the same two formulas Penalty Hero's own catalogue was built with),
   and whoever stands in goal now, which after a red card may be an outfield man. */
let BselfPkHeard=false;
/* a kick taken in Penalty Hero was cheered or groaned at there, when it happened: the match does not say it a second time */
const BselfHeard=()=>{const h=BselfPkHeard;BselfPkHeard=false;return h};
function BselfFace(p){try{const f=playerVisual(p);if(!f)return '';const src=facePackCache.get(f.pack)?.[playerVisualId(p)];if(!src)loadFacePack(f.pack);return src||''}catch(e){return ''}}
function BselfKits(team){const T=Bself&&Bself._teams;if(!T)return null;const a=T[team],d=T[1-team];let trim=a.trim;if(colDist(a.kit,trim)<60)trim=colDist(a.kit,'#10151d')>120?'#10151d':'#f2f2f2';return {kit:a.kit,trim,oppKit:d.kit,gkKit:d.gkKit||'#f2b233'}}
function BselfPkReq(M,info){const T=Bself&&Bself._teams,kits=BselfKits(info.team);if(!kits)return null;const a=T[info.team],d=T[1-info.team],mine=me(),opp=club(M.h===mine.id?M.a:M.h),cOf=t=>t===0?mine:opp;
  const tk=a.players.find(p=>p.pid===info.pid),gk=d.players.find(p=>p.pid===info.gk)||d.players.find(p=>p.slot==='GK'),tp=tk&&cOf(info.team).players.find(p=>p.id===tk.pid),gp=gk?cOf(1-info.team).players.find(p=>p.id===gk.pid):null;if(!tp)return null;
  const sc=info.score||[0,0];
  /* (a little longer to kick and to dive than a shoot-out gives: here the screen has just changed under his hands) */
  return {mode:info.team===0?'kick':'keep',minute:M.m,pressure:M.m>=85,party:false,timeKick:12000,timeDive:7000,
    taker:{name:fullName(tp),no:tk.number||tp.no||9,shot:Math.round(penShootSkill(tp)),pid:String(tp.id),face:BselfFace(tp)},
    keeper:{name:gp?fullName(gp):'השוער',no:gk&&gk.number||1,keep:Math.round(penKeepSkill(gp))},kits,
    /* a club as Penalty Hero knows one: its full name and its own two colours are what that game draws a club's crest from
       (its catalogue is this game's, so the crest is the one he knows from there), the short name is what the scoreboard shows */
    clubs:{taker:BselfPkClub(cOf(info.team),sc[info.team]),keeper:BselfPkClub(cOf(1-info.team),sc[1-info.team])},me:BselfPkMe()}}
function BselfPkClub(c,goals){return {name:c.name,short:c.short||c.name,c1:c.c1,c2:c.c2,goals:goals|0}}
function BselfPkMe(){const n=String(Bstate()?.coach||'').trim();return n&&n!=='המאמן'?n:''}
/* Two places a penalty of the played match can be taken: Penalty Hero 2 (its frame, pk.js), and where that cannot take it
   — no release beside the page, a frame that gave up or was too slow, or he would rather not wait — the pitch itself, as
   every penalty was before (done('here')), with a line that says so and why (BpkSay).
   There was a third, in between: the game's own penalty game, the one a watched match opens. It shows the same filmed taker
   as Penalty Hero and is not Penalty Hero, the page draws it upright while the match may be lying on its side in CSS, and
   when the owner said "these are not the right penalties" nobody could tell which of the two he had been shown. */
function BselfPenalty(M,info,done){const here=()=>done('here');M.m=Math.max(M.m,Math.min(90,info.minute||M.m));
  let req=null;try{req=BselfPkReq(M,info)}catch(e){console.warn('play penalty',e)}
  if(!req)return here();
  if(!BpkKick(req,res=>{if(!res)return here();if(!res.auto){if(info.team===0&&res.out==='goal')M.penMine=(M.penMine||0)+1;if(info.team===1&&res.how==='save')M.penSaved=(M.penSaved||0)+1}BselfPkHeard=!!res.heard;done(res.out,res.how);BselfPkHeard=false},{where:'הפנדל נבעט במגרש'}))here()}
/* whoever plays his matches himself will meet a penalty sooner or later: its films are fetched behind the menus, so that the
   first one of a visit does not have to wait for eleven megabytes (BpkWarm spares a connection that asked to be spared) */
setTimeout(()=>{try{if(typeof Bstate==='function'&&Bstate()?.playLen&&!window.__noPlay&&G.penGame!==false)BpkWarm()}catch(e){}},15000);
/* the whistle: the match is the career's again */
function BselfDone(M){BselfClose();const b=Bstate();if(!b.live||b.live.M!==M)return;M.m=90;M.done=true;delete M._pl;b.live.self=false;b.played=(b.played||0)+1;Bwrite();Btick()}
/* left in the middle: the engine plays what is left, and he watches it */
function BselfWatch(M){BselfClose();const b=Bstate();if(!b.live||b.live.M!==M)return;delete M._pl;b.live.self=false;b.live.paused=false;Bwrite();BbroadcastView();window.scrollTo?.(0,0)}
async function BselfOpen(){const b=Bstate(),live=b&&b.live;if(!live||Bself)return;const M=live.M;let make=window.__playFactory||null;
  if(!make){try{const id=document.querySelector('meta[name="goalasso-build"]')?.content||'';make=(await import('./assets/play/game.js'+(id?'?v='+id:''))).createGame}catch(e){console.warn('play',e);live.self=false;Bwrite();BbroadcastView();Bdialog(`<h2>המשחק לא נטען</h2><p>לא הצלחתי לפתוח את המגרש. המשחק ממשיך בצפייה רגילה.</p>${Bbutton('הבנתי','data-bclose')}`);return}}
  if(Bstate().live!==live)return;const cfg=BselfConfig(M),away=G.penGame!==false&&!window.__noPlayPen;document.querySelector('.bdialog')?.remove();document.body.classList.add('bself-on');
  Bself=make(document.body,cfg,{onEvent:(e,S)=>{try{BselfEvent(M,e,S)}catch(err){console.warn('play event',err)}},
    onStart:o=>{b.playLen=o.half;delete b.playLevel;Bwrite();try{CROWD.kickoff(M.att||12000)}catch(e){}try{SFX.whistle()}catch(e){}},
    onFull:()=>BselfDone(M),onQuit:()=>BselfWatch(M),onCancel:()=>BselfWatch(M),
    onPenaltySoon:()=>{try{BpkSoon()}catch(e){}},
    onPenalty:away?(info,done)=>BselfPenalty(M,info,done):undefined});Bself._teams=cfg.teams;if(away)BpkWarm()}
/* the button beside the whistle in the window before a match: "משחק חי", the owner's name for it. It was a card of its own above
   the two buttons; he asked for the whistle made smaller and this put next to it. A daily challenge and a career's match that
   is already running are watched. */
function BselfButtonHTML(){const b=Bstate();if(!b||b.daily||b.live||window.__noPlay)return '';
  return Bbutton('<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M7 7h10a5 5 0 0 1 4.9 6l-.8 4a2.6 2.6 0 0 1-4.5 1.3L14.5 16h-5l-2.1 2.3A2.6 2.6 0 0 1 2.9 17l-.8-4A5 5 0 0 1 7 7Zm.2 3v1.6H5.6v1.6h1.6v1.6h1.6v-1.6h1.6v-1.6H8.8V10Zm8.3 0a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Zm2.2 2.3a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Z"/></svg> משחק חי','data-action="play-self" title="לשחק את המשחק בעצמך: אתה שולט בשחקנים על המגרש" aria-label="משחק חי: לשחק את המשחק בעצמך"','secondary bself-btn')}
document.addEventListener('click',e=>{const el=e.target.closest&&e.target.closest('[data-action="play-self"]');if(!el||!document.body.classList.contains('beginner'))return;e.preventDefault();Bplay(true)});
