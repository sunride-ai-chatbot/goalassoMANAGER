/* ====================== משחק חי מול חבר: the played match, one against another (docs/live-duel.md) ======================
   The entry page's משחק רשת → משחק חי, and what an invitation link opens (beginner.html?live=CODE; goal-m.com/?live=CODE is sent
   on to it by beginnerFirst). The order is the owner's: an invitation on WhatsApp, a league and a club, the match.

   Whoever opens it is the host: his phone runs the match and the friend's phone draws what it is sent (assets/play/net.js).
   Two clubs meet **at their real strength** (the owner's word): nothing of the gap between them is taken out, as it is in a
   career's played match, and both hands get the same help.

   Like the penalty cup and the daily challenge it runs on a throw-away state: G is a newGame() state with no G.beginner,
   SANDBOX is on (so Bwrite writes nothing), the career waits in BDUEL.keep and BduelClose puts it back. Only a small record
   of wins, draws and defeats is kept (BDUEL_KEY).

   The room is a Supabase Realtime broadcast channel `play:<CODE>` (BduelChannel; window.__duelNet injects a transport for a
   test) with no database table behind it, as the penalty duel's is. Every message carries v and the sender's id (f):
     guest → host   hi{team,tname,name}   every second and a half while it is in the room and not in a match
     host → guest   room{to,team,tname,name,half}   the host's side of the room, in answer to every hi and when it changes
                    full{to}                         a third phone
                    start{to,n,teams,half,pace,seed,kickoff}   both elevens as the host built them, so the two phones need
                                                     the same protocol and not the same build. Repeated until the match
                                                     answers; sent again to a guest who came back in the middle.
     both           rdy · s · i    the match's own (game.js / net.js), handed straight through
                    quit           left the match (the room stays)
                    bye            left the room
   Nothing that arrives is trusted: the guest rebuilds the two elevens field by field (BduelClean) before anything is drawn. */
let BDUEL=null;
const BDUEL_KEY='goalasso.duel.v1',BDUEL_LEN=[[120,'4 דק׳'],[180,'6 דק׳'],[300,'10 דק׳']],BDUEL_V=1,BDUEL_TWIN=5e8;
const BduelCode=()=>{const a='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let s='';for(let i=0;i<5;i++)s+=a[Math.floor(Math.random()*a.length)];return s};
const BduelCodeOf=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,8);
function BduelRecord(){try{const r=JSON.parse(localStorage.getItem(BDUEL_KEY)||'{}');return {w:r.w|0,d:r.d|0,l:r.l|0}}catch(e){return {w:0,d:0,l:0}}}
async function BduelChannel(code,onMsg){if(window.__duelNet)return window.__duelNet(code,onMsg);
  if(!mpAvailable()||!(await mpLoadLib()))throw new Error('משחק רשת לא מוגדר בגרסה הזו');
  /* a client of its own: the game's shared one asks for five events a second, and a match sends ten each way */
  const cl=BduelChannel.cl||(BduelChannel.cl=window.supabase.createClient(SUPABASE_CFG.url,SUPABASE_CFG.key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'goalasso-duel'},realtime:{params:{eventsPerSecond:40}}}));
  const ch=cl.channel('play:'+code,{config:{broadcast:{self:false}}});ch.on('broadcast',{event:'m'},e=>onMsg(e.payload));
  await new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('אין חיבור לשרת המשחק')),12000);ch.subscribe(st=>{if(st==='SUBSCRIBED'){clearTimeout(t);res()}else if(st==='CHANNEL_ERROR'||st==='TIMED_OUT'){clearTimeout(t);rej(new Error('אין חיבור לשרת המשחק'))}})});
  return {send:p=>{try{ch.send({type:'broadcast',event:'m',payload:p})}catch(e){}},close:()=>{try{cl.removeChannel(ch)}catch(e){}}}}

/* ---------- the clubs ---------- */
function BduelEntry(key){for(const c of BcatBase())if(!c.cup)for(const l of c.leagues){const x=l.clubs.find(x=>x.key===key);if(x)return {x,l,c}}return null}
function BduelClub(key){const D=BDUEL,cache=D.clubs||(D.clubs={});if(cache[key])return cache[key];const e=BduelEntry(key);if(!e)return null;const x=e.x;let c=null;
  try{if(META[x.key])c=G.clubs.find(q=>q.id===x.key)||null;else if(/^eu\d+$/.test(x.key))c=clubFromDef(EURO_CLUBS[+x.key.slice(2)],'b');else c=BaddClub(x)}catch(err){console.warn('duel club',err)}
  if(c)cache[key]=c;return c}
/* The eleven: 4-3-3 as every club of this game lines up, each place to the best man of that line while there is one. A place
   nobody of its line is left for goes to the best outfield man who is free (a second keeper only when the squad has nobody
   else), so that every man has a place and the match knows who is out of his line. (It was written when bestXI still held
   every club to the Israeli league's limit on foreigners and a club abroad could come out without a goalkeeper; that is
   mended in 06-lineup.js, and this stays because bestXI gives men and not places.) */
function BduelXI(c){const order={GK:0,DF:1,MF:2,FW:3},fit=c.players.filter(p=>!p.inj&&!p.susp),pool=fit.length>=11?fit:c.players.slice(),by=(a,b)=>b.ovr-a.ovr||a.id-b.id,used=new Set(),out=[],left=[];
  const take=(slot,ok)=>{const p=pool.filter(p=>!used.has(p.id)&&ok(p)).sort(by)[0];if(p){used.add(p.id);out.push({p,slot})}return !!p};
  for(const s of slotsFor('4-3-3'))if(!take(s,p=>p.pos===s))left.push(s);
  for(const s of left)take(s,p=>s==='GK'||p.pos!=='GK')||take(s,()=>true);
  return out.sort((a,b)=>order[a.slot]-order[b.slot])}
/* an eleven as the match takes it: each man with the six numbers the game shows for him. Nothing is moved but what a place
   that is not his moves in any match of this game (the same rule as a career's played match, BselfTeam).
   `twin` is the same club on the other side of the pitch: the same men under other numbers, so the two elevens never share one. */
function BduelTeam(c,kit,twin){try{ensureNumbers(c)}catch(e){}const xi=BduelXI(c),looks={},id=p=>twin?p.id+BDUEL_TWIN:p.id;let lvl=0;
  const players=xi.map(({p,slot},i)=>{let d=0;if(slot!==p.pos&&slot!=='GK'&&p.pos!=='GK')d-=4;if((slot==='GK')!==(p.pos==='GK'))d-=18;lvl+=p.ovr+d;
    let f=null;try{f=playerVisual(p)}catch(e){}if(f&&/^#[0-9a-f]{6}$/i.test(f.skin||''))looks[id(p)]={skin:f.skin};
    return {pid:id(p),slot,name:fullName(p),short:p.last||p.first||fullName(p),number:p.no||i+1,fit:100,at:(slot==='GK'&&p.pos!=='GK'?[40,40,40,p.ovr-10,55,60]:attrs(p)).map(v=>clamp(Math.round(v+d),25,99))}});
  return {id:c.id+(twin?'_2':''),name:c.name,short:c.short||c.name,kit:kit.fill,trim:kit.stroke,looks,k:1,lvl:Math.round(lvl/Math.max(1,players.length)),players}}
function BduelSides(){const D=BDUEL,same=D.my.key===D.peer.key,A=BduelClub(D.my.key),B=BduelClub(D.peer.key);if(!A||!B)return null;
  const cols=matchColors(A,same?{c1:A.c2&&A.c2.toLowerCase()!==String(A.c1).toLowerCase()?A.c2:'#ffffff',c2:A.c1}:B),a=BduelTeam(A,cols.h,false),b=BduelTeam(B,cols.a,same);
  const far=c=>Math.min(colDist(c,a.kit),colDist(c,b.kit)),gks=BSELF_GK.slice().sort((x,y)=>far(y)-far(x));a.gkKit=gks[0];b.gkKit=gks[1];return [a,b]}
/* what a guest lets in: two elevens rebuilt field by field. A colour is a colour, a name is a short text, a number a number. */
function BduelClean(teams){const col=(v,d)=>/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(v||''))?String(v):d,str=(v,n)=>String(v==null?'':v).slice(0,n),SL=['GK','DF','MF','FW'],out=[];if(!Array.isArray(teams)||teams.length!==2)return null;
  for(const t of teams){if(!t||!Array.isArray(t.players)||t.players.length!==11)return null;const looks={},seen=new Set(),players=[];
    for(const p of t.players){if(!p||typeof p.pid!=='number'||!isFinite(p.pid)||seen.has(p.pid)||!Array.isArray(p.at)||p.at.length!==6||!SL.includes(p.slot))return null;seen.add(p.pid);
      players.push({pid:p.pid,slot:p.slot,name:str(p.name,40),short:str(p.short,24),number:clamp(p.number|0,1,99),fit:100,at:p.at.map(v=>clamp(Math.round(+v||50),25,99))});
      const l=t.looks&&t.looks[p.pid];if(l&&/^#[0-9a-f]{6}$/i.test(String(l.skin||'')))looks[p.pid]={skin:String(l.skin)}}
    if(players.filter(p=>p.slot==='GK').length!==1)return null;
    out.push({id:str(t.id,40),name:str(t.name,40),short:str(t.short,24),kit:col(t.kit,'#2a5bd7'),trim:col(t.trim,'#ffffff'),looks,k:1,lvl:clamp(Math.round(+t.lvl||60),25,99),players,gkKit:col(t.gkKit,'#f2c230')})}
  return out}

/* ---------- the room ---------- */
function BduelOpen(o){o=o||{};if(BDUEL)return false;if(G&&G.beginner&&G.beginner.live){Bflash('סיים קודם את המשחק הפעיל');return false}if((typeof PCUP!=='undefined'&&PCUP)||(typeof BDAILY!=='undefined'&&BDAILY))return false;
  const keep={G,uid,sandbox:SANDBOX,tab:typeof Btab==='undefined'?'home':Btab},name=String((keep.G&&keep.G.beginner&&keep.G.beginner.coach)||'').slice(0,24);SANDBOX=true;
  try{newGame(Object.keys(META)[0],name||'המאמן')}catch(e){G=keep.G;uid=keep.uid;SANDBOX=keep.sandbox;console.warn('duel',e);Bflash('לא הצלחנו לפתוח את המשחק ברשת');return false}
  const code=BduelCodeOf(o.code),host=!code;
  const D=BDUEL={keep,back:!!o.back,host,code:host?BduelCode():code,id:Math.random().toString(36).slice(2,12),name,stage:'room',state:'connecting',my:null,peer:null,peerId:null,peerAt:0,half:120,pick:null,game:null,gameOn:null,opening:false,start:null,n:0,ack:false,last:null,sides:null,note:'',err:'',ch:null,tick:0,clubs:null};
  D.send=m=>{if(D.ch)D.ch.send(Object.assign({v:BDUEL_V,f:D.id},m))};
  const el=document.createElement('div');el.id='bduel';el.className='bduel';el.dir='rtl';el.addEventListener('click',BduelClick);el.addEventListener('submit',BduelSubmit);document.body.append(el);document.body.classList.add('bduel-on');BduelPaint();
  BduelChannel(D.code,BduelMsg).then(ch=>{if(BDUEL!==D){ch.close();return}D.ch=ch;D.state='open';D.tick=setInterval(BduelTick,1500);BduelTick();BduelPaint()},e=>{if(BDUEL!==D)return;D.state='error';D.err=String(e&&e.message||e);BduelPaint()});return true}
function BduelClose(o){const D=BDUEL;if(!D)return;clearInterval(D.tick);try{D.send({t:'bye'})}catch(e){}try{D.game&&D.game.dispose()}catch(e){}try{CROWD.end()}catch(e){}try{D.ch&&D.ch.close()}catch(e){}
  document.body.classList.remove('bself-on','bduel-on');document.getElementById('bduel')?.remove();G=D.keep.G;uid=D.keep.uid;SANDBOX=D.keep.sandbox;BDUEL=null;if(o&&o.quiet)return;
  if(D.back&&typeof showSplash==='function')showSplash();else{try{Btab=D.keep.tab||'home';Brender()}catch(e){}}}
function BduelRoomMsg(){const D=BDUEL;return {t:'room',to:D.peerId,team:D.my?D.my.key:null,tname:D.my?D.my.name:'',name:D.name,half:D.half}}
function BduelTick(){const D=BDUEL;if(!D||!D.ch)return;const now=Date.now();
  if(!D.host){if(!D.game&&!D.opening)D.send({t:'hi',team:D.my?D.my.key:null,tname:D.my?D.my.name:'',name:D.name});
    else if(D.game&&D.peerAt&&now-D.peerAt>25000)BduelDrop('החיבור למארח אבד')}
  else{if(D.start&&!D.ack&&D.peerId)D.send(D.start);if(D.peerId&&!D.game&&!D.opening&&now-D.peerAt>8000){D.peerId=null;D.peer=null;BduelPaint()}}}
function BduelMsg(m){const D=BDUEL;if(!D||!m||m.v!==BDUEL_V||typeof m.f!=='string'||m.f===D.id)return;const now=Date.now();
  if(m.t==='rdy'||m.t==='s'||m.t==='i'){if(!D.peerId||m.f!==D.peerId)return;D.peerAt=now;if(D.host)D.ack=true;if(D.gameOn)D.gameOn(m);return}
  if(D.host){
    if(m.t==='hi'){if(D.peerId&&m.f!==D.peerId){if(now-D.peerAt<8000)return D.send({t:'full',to:m.f});D.ack=false}   /* (the one we knew has gone quiet: this is the friend, back) */
      const key=String(m.team||''),was=JSON.stringify(D.peer);D.peerId=m.f;D.peerAt=now;
      D.peer={key:key&&BduelEntry(key)?key:null,name:String(m.name||'').slice(0,24),tname:String(m.tname||'').slice(0,40),unknown:!!key&&!BduelEntry(key)};
      D.send(BduelRoomMsg());if(D.start){if(D.game||D.opening){D.start=Object.assign({},D.start,{to:m.f});D.send(D.start)}else D.start=null}if(was!==JSON.stringify(D.peer)&&!D.game)BduelPaint()}
    else if((m.t==='bye'||m.t==='quit')&&m.f===D.peerId){if(m.t==='bye'){D.peerId=null;D.peer=null}if(!D.game)BduelPaint()}
    return}
  if(m.to&&m.to!==D.id)return;
  if(m.t==='room'){if(D.peerId&&m.f!==D.peerId&&now-D.peerAt<8000)return;const was=JSON.stringify([D.peer,D.half,D.state]);D.peerId=m.f;D.peerAt=now;D.state='joined';
    D.peer={key:m.team?String(m.team):null,name:String(m.name||'').slice(0,24),tname:String(m.tname||'').slice(0,40)};if(BDUEL_LEN.some(x=>x[0]===+m.half))D.half=+m.half;if(!D.game&&was!==JSON.stringify([D.peer,D.half,D.state]))BduelPaint()}
  else if(m.t==='full'){if(D.state==='joined')return;D.state='error';D.err='החדר הזה כבר מלא';BduelPaint()}
  else if(m.t==='start'){if(D.game||D.opening||m.n===D.n)return;const T=BduelClean(m.teams);if(!T){D.err='אצל המארח גרסה אחרת של המשחק. עדכנו את שני הטלפונים ונסו שוב.';return BduelPaint()}
    D.n=m.n;D.peerId=m.f;D.peerAt=now;if(BDUEL_LEN.some(x=>x[0]===+m.half))D.half=+m.half;BduelPlay({teams:T,half:D.half,pace:.9},'guest')}
  else if((m.t==='bye'||m.t==='quit')&&m.f===D.peerId){if(D.game||D.opening)return BduelDrop(m.t==='bye'?'המארח יצא מהחדר':'המארח יצא מהמשחק');if(m.t==='bye'){D.peer=null;D.state='left';BduelPaint()}}}
/* the host: both have chosen, so both elevens are built here and sent, and the match opens */
function BduelGo(){const D=BDUEL;if(!D||!D.host||D.game||D.opening||!D.my||!D.peer||!D.peer.key||!D.peerId)return;D.err='';const T=BduelSides();if(!T){D.err='לא הצלחנו לבנות את הקבוצות. בחרו קבוצה אחרת.';return BduelPaint()}
  D.ack=false;D.start={t:'start',to:D.peerId,n:++D.n,teams:T,half:D.half,pace:.9,seed:Math.floor(Math.random()*1e9),kickoff:Math.random()<.5?0:1};D.send(D.start);BduelPlay(D.start,'host')}
async function BduelPlay(st,role){const D=BDUEL;if(!D||D.game||D.opening)return;D.opening=true;D.err='';D.note='';D.stage='match';BduelPaint();let make=window.__playFactory||null;
  if(!make){try{const id=document.querySelector('meta[name="goalasso-build"]')?.content||'';make=(await import('./assets/play/game.js'+(id?'?v='+id:''))).createGame}catch(e){console.warn('duel play',e);if(BDUEL===D){D.opening=false;D.stage='room';if(D.host){D.send({t:'quit'});D.start=null}D.err='המגרש לא נטען. בדקו את החיבור ונסו שוב.';BduelPaint()}return}}
  if(BDUEL!==D)return;D.opening=false;if(D.stage!=='match')return;const T=role==='guest'?[st.teams[1],st.teams[0]]:st.teams;D.sides=T;
  const sound=e=>{try{if(e.type==='goal'){CROWD.goal(e.team===0);buzz('goal')}else if(e.type==='shot'&&(e.sub==='save'||e.pen))CROWD.chance();else if(e.type==='half')SFX.whistle();else if(e.type==='full')SFX.whistleEnd()}catch(err){}};
  D.game=make(document.body,{teams:T,human:0,half:st.half,pace:st.pace,seed:st.seed,kickoff:st.kickoff,assist:.7,assist2:.7,view:window.__playView||'auto',net:{role,wait:45000,link:{send:m=>D.send(m),on:f=>{D.gameOn=f}}}},
    {onEvent:sound,onStart:()=>{try{CROWD.kickoff(14000)}catch(e){}try{SFX.whistle()}catch(e){}},onFull:r=>BduelOver(r,true),onQuit:r=>{D.send({t:'quit'});D.note='יצאת מהמשחק';BduelOver(r,false)}});document.body.classList.add('bself-on')}
/* the match is over (or was left): back in the room, which stays open for another */
function BduelOver(r,whole){const D=BDUEL;if(!D)return;try{CROWD.end()}catch(e){}document.body.classList.remove('bself-on');D.game=null;D.gameOn=null;D.opening=false;D.start=null;D.ack=false;D.last=r&&Array.isArray(r.score)?{score:[r.score[0]|0,r.score[1]|0],whole:!!whole}:null;D.stage=D.last?'over':'room';
  if(D.last&&whole){const s=D.last.score,k=s[0]>s[1]?'w':s[0]<s[1]?'l':'d',rec=BduelRecord();rec[k]++;try{localStorage.setItem(BDUEL_KEY,JSON.stringify(rec))}catch(e){}}BduelPaint()}
function BduelDrop(why){const D=BDUEL;if(!D)return;let r=null;try{r=D.game&&D.game.state?D.game.result():null}catch(e){}try{D.game&&D.game.dispose()}catch(e){}D.note=why;BduelOver(r,false)}

/* ---------- the screen ---------- */
function BduelLink(){const code=BDUEL.code;try{if(/^(www\.)?goal-m\.com$/.test(location.hostname))return 'https://goal-m.com/?live='+code;return new URL('beginner.html?live='+code,location.href).href}catch(e){return 'https://goal-m.com/?live='+code}}
const BduelInvite=()=>'בוא לשחק נגדי משחק חי ב-GOALASSO ⚽ לוחצים על הקישור, בוחרים קבוצה ומשחקים:';
function BduelPickHTML(){const D=BDUEL;if(D.my&&!D.pick)return `<div class="bduel-mine">${Bhex(D.my)}<div><b>${esc(D.my.name)}</b><small>כוח <bdi>${D.my.str||'–'}</bdi></small></div><button type="button" class="blink" data-duel-repick>החלף קבוצה</button></div>`;
  const cat=BcatBase().filter(c=>!c.cup),lg=D.pick&&D.pick.league?cat.flatMap(c=>c.leagues).find(l=>l.id===D.pick.league):null;
  if(lg)return `<button type="button" class="blink bduel-up" data-duel-league="">כל הליגות</button><h3>${esc(lg.name)}</h3><div class="bduel-clubs">${lg.clubs.map(x=>`<button type="button" class="bduel-club" data-duel-club="${esc(x.key)}">${Bhex(x)}<b>${esc(x.name)}</b><small>כוח <bdi>${x.str||'–'}</bdi></small></button>`).join('')}</div>`;
  return cat.map(c=>`<div class="bduel-country"><h3>${esc(c.name)}</h3><div class="bduel-leagues">${c.leagues.filter(l=>l.clubs.length).map(l=>`<button type="button" class="bchip" data-duel-league="${esc(l.id)}">${esc(l.name)}<small><bdi>${l.clubs.length}</bdi> קבוצות</small></button>`).join('')}</div></div>`).join('')}
function BduelPaint(){const D=BDUEL,el=document.getElementById('bduel');if(!D||!el)return;el.hidden=D.stage==='match';if(D.stage==='match')return;
  const head=`<header class="bduel-top"><button type="button" class="blink" data-duel-close>${D.back?'חזרה':'סגור'}</button><h1>משחק חי מול חבר</h1></header>`,err=D.err?`<p class="bnote bad" role="alert">${esc(D.err)}</p>`:'',note=D.note?`<p class="bnote">${esc(D.note)}</p>`:'';
  if(D.state==='error')return void(el.innerHTML=`<div class="bduel-in">${head}<section class="bpanel"><h2>לא התחברנו</h2><p>${esc(D.err||'נסו שוב בעוד רגע.')}</p>${Bbutton('חזרה','data-duel-close','secondary')}</section></div>`);
  const hereNow=!!D.peerId&&(D.host||D.state==='joined');
  if(D.stage==='over'){const s=D.last.score,T=D.sides||[{name:''},{name:''}],word=!D.last.whole?'המשחק הופסק':s[0]>s[1]?'ניצחת!':s[0]<s[1]?'הפסדת':'תיקו',rec=BduelRecord();
    return void(el.innerHTML=`<div class="bduel-in">${head}<section class="bpanel bduel-res"><h2>${word}</h2>${note}<div class="bduel-score"><span>${esc(T[0].name)}</span>${scoreSides(s[0],s[1],{label:`${T[0].name} ${s[0]}, ${T[1].name} ${s[1]}`})}<span>${esc(T[1].name)}</span></div>
      <p class="bduel-rec">מול חברים עד עכשיו: <bdi>${rec.w}</bdi> ניצחונות · <bdi>${rec.d}</bdi> תיקו · <bdi>${rec.l}</bdi> הפסדים</p>${err}
      ${D.host?(hereNow&&D.peer&&D.peer.key?Bbutton('עוד משחק','data-duel-go'):`<p class="bduel-wait">${hereNow?'החבר בוחר קבוצה':'החבר יצא מהחדר'}</p>`):`<p class="bduel-wait">${D.state==='left'?'המארח יצא מהחדר':'כשהמארח ילחץ על עוד משחק, מתחילים'}</p>`}
      ${Bbutton('החלף קבוצה','data-duel-room','secondary')}</section></div>`)}
  const who=(p,d)=>`<b>${esc((p&&p.name)||d)}</b>`;
  const peerLine=D.state==='connecting'?(D.host?'פותח חדר…':'מתחבר לחדר…'):D.host?(D.peerId?(D.peer&&D.peer.key?`${who(D.peer,'החבר')} בחדר · בחר: ${esc(D.peer.tname)}`:D.peer&&D.peer.unknown?'אצל החבר גרסה אחרת של המשחק. שיעדכן וינסה שוב.':`${who(D.peer,'החבר')} בחדר ובוחר קבוצה`):'החבר עוד לא נכנס')
    :(D.state==='joined'?(D.peer&&D.peer.key?`${who(D.peer,'המארח')} בחר: ${esc(D.peer.tname)}`:`${who(D.peer,'המארח')} בוחר קבוצה`):D.state==='left'?'המארח יצא מהחדר':'מחפש את המארח… אם הוא סגר את המשחק, בקשו ממנו קישור חדש');
  const url=BduelLink();
  const invite=D.host?`<section class="bpanel bduel-inv"><h2><i>1</i>מזמינים חבר</h2><p>שולחים לו קישור. הוא לוחץ ונכנס ישר לחדר הזה.</p>
      <a class="bbtn primary bduel-wa" href="https://wa.me/?text=${encodeURIComponent(BduelInvite()+' '+url)}" target="_blank" rel="noopener">שלח הזמנה בוואטסאפ</a>
      <div class="bduel-row">${Bbutton('שיתוף אחר','data-duel-share','secondary')}${Bbutton('העתק קישור','data-duel-copy','secondary')}</div>
      <p class="bduel-code">קוד החדר <bdi>${esc(D.code)}</bdi></p><p class="bduel-peer${D.peerId?' in':''}" aria-live="polite">${peerLine}</p></section>`
    :`<section class="bpanel bduel-inv"><h2>הוזמנת למשחק חי</h2><p class="bduel-code">חדר <bdi>${esc(D.code)}</bdi></p><p class="bduel-peer${D.state==='joined'?' in':''}" aria-live="polite">${peerLine}</p></section>`;
  const ready=!!(D.my&&D.peer&&D.peer.key&&D.peerId);
  const last=D.host?`<section class="bpanel bduel-go"><h2><i>3</i>משחקים</h2><div class="bduel-len" role="group" aria-label="אורך המשחק">${BDUEL_LEN.map(([s,l])=>`<button type="button" class="bchip" data-duel-len="${s}" aria-pressed="${s===D.half}">${l}</button>`).join('')}</div>
      <p class="bduel-real">שתי הקבוצות משחקות בכוח האמיתי שלהן.</p>${Bbutton('לשריקת הפתיחה','data-duel-go'+(ready?'':' disabled'))}${ready?'':`<p class="bduel-wait">${!D.my?'קודם בוחרים קבוצה':!D.peerId?'מחכים שהחבר ייכנס מהקישור':'מחכים שהחבר יבחר קבוצה'}</p>`}</section>`
    :`<section class="bpanel bduel-go"><h2><i>2</i>משחקים</h2><p class="bduel-real">שתי הקבוצות משחקות בכוח האמיתי שלהן · משחק של <bdi>${Math.round(D.half/30)}</bdi> דקות</p><p class="bduel-wait">${D.my?(D.peer&&D.peer.key?'מחכים שהמארח ישרוק לפתיחה':'מחכים שהמארח יבחר קבוצה'):'קודם בוחרים קבוצה'}</p></section>`;
  const join=D.host&&!D.peerId?`<form class="bduel-join" data-duel-join><label for="bduelCode">קיבלת קוד מחבר?</label><div><input id="bduelCode" name="code" inputmode="latin" autocapitalize="characters" autocomplete="off" maxlength="8" placeholder="הקוד שלו" dir="ltr">${Bbutton('הצטרף','type="submit"','secondary')}</div></form>`:'';
  el.innerHTML=`<div class="bduel-in">${head}${note}${invite}<section class="bpanel bduel-pick"><h2><i>${D.host?2:1}</i>ליגה וקבוצה</h2>${BduelPickHTML()}</section>${err}${last}${join}</div>`}
function BduelSubmit(e){const f=e.target.closest&&e.target.closest('[data-duel-join]');if(!f)return;e.preventDefault();const code=BduelCodeOf(f.querySelector('input')?.value),D=BDUEL;if(!D||code.length<4)return;if(code===D.code)return Bflash('זה הקוד של החדר שלך');
  const back=D.back,my=D.my;BduelClose({quiet:true});if(BduelOpen({code,back})){if(my){BDUEL.my=my;BduelPaint()}}else if(back&&typeof showSplash==='function')showSplash()}
function BduelClick(e){const D=BDUEL;if(!D)return;const t=e.target.closest('[data-duel-close],[data-duel-share],[data-duel-copy],[data-duel-league],[data-duel-club],[data-duel-repick],[data-duel-len],[data-duel-go],[data-duel-room]');if(!t)return;
  if(t.dataset.duelClose!=null)return BduelClose();
  if(t.dataset.duelShare!=null){const url=BduelLink();if(navigator.share)navigator.share({title:'משחק חי ב-GOALASSO',text:BduelInvite(),url}).catch(()=>{});else if(navigator.clipboard)navigator.clipboard.writeText(url).then(()=>Bflash('הקישור הועתק'),()=>Bflash(esc(url)));else Bflash(esc(url));return}
  if(t.dataset.duelCopy!=null){const url=BduelLink();if(navigator.clipboard)navigator.clipboard.writeText(url).then(()=>Bflash('הקישור הועתק'),()=>Bflash(esc(url)));else Bflash(esc(url));return}
  if(t.dataset.duelLeague!=null){D.pick={league:t.dataset.duelLeague||null};D.err='';return BduelPaint()}
  if(t.dataset.duelClub!=null){const e2=BduelEntry(t.dataset.duelClub);if(!e2)return;D.my={key:e2.x.key,name:e2.x.name,c1:e2.x.c1,c2:e2.x.c2,str:e2.x.str};D.pick=null;D.err='';if(D.host){if(D.peerId)D.send(BduelRoomMsg())}else BduelTick();BduelPaint();document.getElementById('bduel')?.scrollTo?.(0,0);return}
  if(t.dataset.duelRepick!=null){D.pick={league:null};return BduelPaint()}
  if(t.dataset.duelLen!=null){if(!D.host)return;D.half=+t.dataset.duelLen||120;if(D.peerId)D.send(BduelRoomMsg());return BduelPaint()}
  if(t.dataset.duelGo!=null)return BduelGo();
  if(t.dataset.duelRoom!=null){D.stage='room';D.pick={league:null};D.err='';D.note='';return BduelPaint()}}
/* an invitation: beginner.html?live=CODE. The code is used once and taken out of the address, so that a page opened again
   later does not walk into an empty room. */
function BduelFromLink(){let code='';try{code=BduelCodeOf(new URLSearchParams(location.search).get('live'))}catch(e){}if(code.length<4||BDUEL)return;
  try{const u=new URL(location.href);u.searchParams.delete('live');history.replaceState(null,'',u.pathname+u.search+u.hash)}catch(e){}
  setTimeout(()=>{try{if(BduelOpen({code,back:true})&&typeof hideSplash==='function')hideSplash()}catch(e){console.warn('duel link',e)}},400)}
