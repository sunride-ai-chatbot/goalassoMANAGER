// The match you play: the loop that joins the simulation to a picture and to a pair of hands.
// createGame(host,cfg,cb) fills `host` (an element that covers the screen) and returns {dispose, sim, …}. It knows nothing
// of the career: cb.onEvent is told what happened, cb.onHalf / cb.onFull / cb.onQuit hand the match back.
//
// Two phones (cfg.net = {role:'host'|'guest', link:{send(message), on(handler)}}; net.js, docs/live-duel.md). The host runs
// the match as always, with a second hand whose thumbs arrive over the link, and sends what the picture reads ten times a
// second. The guest has no match at all: it sends its thumbs and draws the copy it is sent, in which it is team 0 and plays
// to the right — so cfg.teams on the guest's phone is its own eleven first. Nobody can pause a match two people are in:
// the button there is the way out (pressed twice; cb.onQuit gets the result so far, or null before the whistle). The host
// waits net.wait ms (15 s unless said) for the guest's picture to be ready and then kicks off without it.
import {createSim} from './sim.js';
import {createView2D} from './view2d.js';
import {createPacker,turn,createGhost,createHandOut,createHandIn,RATE} from './net.js';

const CSS=`
.pl-root{position:fixed;inset:0;z-index:13000;background:#030817;color:#f8fafc;font-family:Heebo,Arial,sans-serif;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;direction:ltr}
.pl-root.pl-rot{inset:auto;top:0;left:0;transform-origin:0 0}
.pl-stage,.pl-canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.pl-hud{position:absolute;inset:0;pointer-events:none}
.pl-score{position:absolute;top:max(8px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:8px;padding:6px 10px;border-radius:14px;background:rgba(5,10,26,.78);border:1px solid rgba(148,178,255,.28);font-weight:800;font-size:15px;white-space:nowrap}
.pl-score .pl-t{display:flex;align-items:center;gap:6px;max-width:30vw;overflow:hidden;text-overflow:ellipsis}.pl-score .pl-t i{width:12px;height:12px;border-radius:3px;flex:none;border:1px solid rgba(255,255,255,.5)}
.pl-score b{font-size:22px;font-weight:900;min-width:20px;text-align:center}.pl-score em{font-style:normal;font-weight:900;color:#00FF9D;margin-inline-start:6px;min-width:34px;text-align:center}
.pl-pause{position:absolute;top:max(8px,env(safe-area-inset-top));right:max(10px,env(safe-area-inset-right));width:46px;height:46px;border-radius:14px;border:1px solid rgba(148,178,255,.3);background:rgba(5,10,26,.78);color:#fff;font-size:18px;font-weight:900;pointer-events:auto}
.pl-pause.pl-leave{font-size:22px;line-height:1}.pl-pause.pl-leave.sure{width:auto;padding:0 14px;font-size:15px;border-color:#ff8f8f;background:rgba(120,14,24,.9)}
/* the name of the man he has: letters on the grass under his feet and nothing behind them. It was a solid green pill over his head, which on a phone hid him and whoever stood behind him */
.pl-tag{position:absolute;left:0;top:0;color:#eafff6;font-size:11px;font-weight:800;line-height:1;white-space:nowrap;opacity:.82;text-shadow:0 1px 2px rgba(0,0,0,.95),0 0 5px rgba(0,0,0,.8);transform:translate(-50%,0);will-change:transform;pointer-events:none}
/* what just happened, under the score and out of the play: a goal is said large, a throw-in in small type, and the pitch shows through both */
.pl-msg{position:absolute;left:50%;top:calc(max(8px,env(safe-area-inset-top)) + 50px);transform:translateX(-50%);padding:4px 14px;border-radius:12px;background:rgba(5,10,26,.42);font-size:20px;font-weight:900;white-space:nowrap;opacity:0;transition:opacity .25s;direction:rtl;text-shadow:0 1px 3px rgba(0,0,0,.9);pointer-events:none}
.pl-msg.on{opacity:.92}.pl-msg.sm{font-size:13px;font-weight:800;padding:3px 10px;background:rgba(5,10,26,.3)}.pl-msg.sm.on{opacity:.8}.pl-msg small{display:block;font-size:12px;font-weight:700;color:#c9d3ea;text-align:center}.pl-msg.sm small{display:inline;margin-inline-start:6px;font-size:12px}
.pl-pad{position:absolute;inset:0}
.pl-stick{position:absolute;width:112px;height:112px;margin:-56px 0 0 -56px;border-radius:50%;border:2px solid rgba(255,255,255,.35);background:rgba(255,255,255,.07);pointer-events:none;opacity:.55;left:17%;top:70%}
.pl-stick i{position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px 0 0 -26px;border-radius:50%;background:rgba(255,255,255,.55);box-shadow:0 2px 10px rgba(0,0,0,.4)}
.pl-stick.on{opacity:.95}
.pl-b{position:absolute;border-radius:50%;border:2px solid rgba(255,255,255,.4);background:rgba(8,16,36,.42);color:#fff;font:900 15px Heebo,Arial;display:grid;place-items:center;pointer-events:auto;touch-action:none;direction:rtl}
.pl-b.on{background:rgba(0,255,157,.35);border-color:#00FF9D;transform:scale(.95)}
.pl-b.shoot{width:86px;height:86px;right:max(22px,env(safe-area-inset-right));bottom:max(26px,env(safe-area-inset-bottom));border-color:#00FF9D}
.pl-b.pass{width:74px;height:74px;right:calc(max(22px,env(safe-area-inset-right)) + 98px);bottom:max(18px,env(safe-area-inset-bottom))}
.pl-b.run{width:66px;height:66px;right:calc(max(22px,env(safe-area-inset-right)) + 40px);bottom:calc(max(26px,env(safe-area-inset-bottom)) + 96px);font-size:13px}
.pl-pow{position:absolute;right:calc(max(22px,env(safe-area-inset-right)) + 96px);bottom:calc(max(26px,env(safe-area-inset-bottom)) + 100px);width:8px;height:60px;border-radius:5px;background:rgba(255,255,255,.18);overflow:hidden;opacity:0}
.pl-pow.on{opacity:1}.pl-pow i{position:absolute;left:0;right:0;bottom:0;height:0;background:linear-gradient(0deg,#00FF9D,#ffd45d,#ff5b4d)}
.pl-stam{position:absolute;right:calc(max(22px,env(safe-area-inset-right)) + 40px);bottom:calc(max(26px,env(safe-area-inset-bottom)) + 168px);width:66px;height:6px;border-radius:4px;background:rgba(255,255,255,.18);overflow:hidden}
.pl-stam i{display:block;height:100%;width:100%;background:#00FF9D}.pl-stam.low i{background:#ff8a4d}
.pl-panel{position:absolute;inset:0;display:grid;place-items:center;background:rgba(3,8,23,.78);pointer-events:auto;direction:rtl;padding:14px}
.pl-panel[hidden]{display:none}
.pl-card{width:min(520px,94%);max-height:94%;overflow:auto;padding:18px 20px;border-radius:22px;background:linear-gradient(180deg,#0f1d3d,#081024);border:1px solid rgba(148,178,255,.3);box-shadow:0 18px 50px rgba(0,0,0,.6);text-align:center}
.pl-card h2{margin:0 0 6px;font:900 26px/1.15 Heebo,Arial}.pl-card p{margin:6px 0;color:#c9d3ea;font-size:15px;line-height:1.45}
.pl-card .pl-big{font:900 44px/1 Heebo,Arial;margin:8px 0 10px;direction:ltr}
.pl-keys{display:grid;grid-template-columns:1fr 1fr;gap:6px 14px;margin:10px 0;text-align:start;font-size:14px;color:#dbe4f7}.pl-keys b{color:#00FF9D}
.pl-len{display:flex;gap:8px;justify-content:center;margin:10px 0}.pl-len button{flex:1;min-height:44px;border-radius:12px;border:1px solid rgba(148,178,255,.35);background:rgba(255,255,255,.05);color:#fff;font:800 14px Heebo,Arial}
.pl-len button[aria-pressed=true]{border-color:#00FF9D;background:rgba(0,255,157,.16);color:#00FF9D}
.pl-vs{margin:10px 0 2px;padding:8px 12px;border-radius:12px;background:rgba(255,255,255,.06);color:#eaf0ff;font-size:14px;line-height:1.4}.pl-vs b{color:#00FF9D}
.pl-go{display:block;width:100%;min-height:54px;margin-top:10px;border:0;border-radius:16px;background:linear-gradient(180deg,#3dffb5,#00c97c);color:#04211a;font:900 19px Heebo,Arial;box-shadow:0 5px 0 #067a4e}
.pl-alt{display:block;width:100%;min-height:46px;margin-top:10px;border-radius:14px;border:1px solid rgba(148,178,255,.35);background:transparent;color:#dbe4f7;font:800 15px Heebo,Arial}
/* the whole pitch in small, because the camera shows a third of it and a pass often goes to somebody it does not show */
.pl-radar{position:absolute;left:50%;bottom:max(6px,env(safe-area-inset-bottom));transform:translateX(-50%);width:132px;height:86px;border-radius:8px;background:rgba(5,30,18,.38);border:1px solid rgba(255,255,255,.22);opacity:.9}
.pl-root.pl-watch .pl-b,.pl-root.pl-watch .pl-stick,.pl-root.pl-watch .pl-stam,.pl-root.pl-watch .pl-tag{display:none}
/* a goal: the camera goes to the scorer and the controls step back for the two and a half seconds nobody steers */
.pl-b,.pl-stick,.pl-stam,.pl-radar,.pl-tag{transition:opacity .3s}.pl-root.pl-cine .pl-b,.pl-root.pl-cine .pl-stick,.pl-root.pl-cine .pl-stam,.pl-root.pl-cine .pl-radar,.pl-root.pl-cine .pl-tag{opacity:0!important}
.pl-msg i.pl-cd{display:inline-block;width:11px;height:15px;border-radius:2px;margin-inline-end:7px;vertical-align:-2px;box-shadow:0 1px 3px rgba(0,0,0,.6)}.pl-msg i.pl-cd.y{background:#ffd21e}.pl-msg i.pl-cd.r{background:#e5252a}
/* a penalty: where it is aimed, on the goal itself, and nothing on the screen that is not part of it */
.pl-aim{position:absolute;left:0;top:0;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:2px solid #00FF9D;box-shadow:0 0 0 2px rgba(0,0,0,.35),0 0 12px rgba(0,255,157,.6);pointer-events:none;will-change:transform}
.pl-aim::after{content:'';position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;background:#00FF9D}
.pl-root.pl-pen .pl-radar,.pl-root.pl-pen .pl-b.run,.pl-root.pl-pen .pl-b.pass,.pl-root.pl-pen .pl-stam,.pl-root.pl-pen .pl-tag{opacity:0!important;pointer-events:none}.pl-root.pl-pen.pl-keep .pl-b.shoot{opacity:0!important;pointer-events:none}
.pl-turn{position:absolute;left:50%;bottom:10px;transform:translateX(-50%);padding:4px 12px;border-radius:999px;background:rgba(5,10,26,.8);font-size:12px;color:#c9d3ea;direction:rtl;white-space:nowrap}
@media(max-height:360px){.pl-b.shoot{width:74px;height:74px}.pl-b.pass{width:64px;height:64px;right:calc(max(22px,env(safe-area-inset-right)) + 84px)}.pl-b.run{width:58px;height:58px;bottom:calc(max(26px,env(safe-area-inset-bottom)) + 82px)}.pl-stam{bottom:calc(max(26px,env(safe-area-inset-bottom)) + 146px)}}
`;
const DT=1/60,clamp=(v,a,b)=>v<a?a:v>b?b:v,esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
const LEN=[[120,'קצר · 4 דק׳'],[180,'רגיל · 6 דק׳'],[300,'ארוך · 10 דק׳']];
/* There is no level to choose. How hard a match is follows the two teams, as it does when the match is watched: whoever opens
   the game says how much help the hands get (cfg.assist, see sim.js) and, in words, what kind of opponent this is (cfg.vs).
   cfg.pace slows the whole match a little, which is time to look up from the thumb. */

export function createGame(host,cfg,cb={}){
  if(!document.getElementById('pl-css')){const st=document.createElement('style');st.id='pl-css';st.textContent=CSS;document.head.append(st)}
  const T=cfg.teams,root=document.createElement('div');root.className='pl-root';root.setAttribute('role','application');root.setAttribute('aria-label','משחק כדורגל');
  root.innerHTML=`<div class="pl-stage"></div><div class="pl-pad"><div class="pl-stick"><i></i></div></div>
    <div class="pl-hud"><div class="pl-score" dir="ltr"><span class="pl-t"><i style="background:${esc(T[0].kit)}"></i>${esc(T[0].short||T[0].name)}</span><b data-s0>0</b><span>:</span><b data-s1>0</b><span class="pl-t">${esc(T[1].short||T[1].name)}<i style="background:${esc(T[1].kit)}"></i></span><em data-clock>0′</em></div>
    <canvas class="pl-radar" width="264" height="172"></canvas><div class="pl-tag" hidden></div><div class="pl-aim" hidden></div><div class="pl-msg" aria-live="polite"></div><div class="pl-pow"><i></i></div><div class="pl-stam"><i></i></div>
    <button type="button" class="pl-pause" aria-label="הפסקה">II</button></div>
    <button type="button" class="pl-b run" data-b="run">ספרינט</button><button type="button" class="pl-b pass" data-b="pass">מסירה</button><button type="button" class="pl-b shoot" data-b="shoot">בעיטה</button>
    <div class="pl-panel" hidden></div>`;
  host.append(root);if(cfg.human===-1)root.classList.add('pl-watch');
  const $=s=>root.querySelector(s),stage=$('.pl-stage'),panel=$('.pl-panel'),tag=$('.pl-tag'),aim=$('.pl-aim'),msg=$('.pl-msg'),stick=$('.pl-stick'),knob=$('.pl-stick i'),pow=$('.pl-pow'),stam=$('.pl-stam'),radar=$('.pl-radar').getContext('2d');
  const ac=new AbortController(),on=(el,ev,fn,o)=>el.addEventListener(ev,fn,Object.assign({signal:ac.signal},o||{}));
  let sim=null,S=null,view=null,raf=0,last=0,acc=0,running=false,disposed=false,rot=false,LW=0,LH=0,half=cfg.half||180,pace=cfg.human===-1?1:clamp(+cfg.pace||1,.6,1),msgT=0,tagKey='',mode='',shootAt=0,passAt=0;
  const input={mx:0,my:0,sprint:false,pass:false,lob:false,shoot:null,tackle:false,sw:false},keys=new Set();let jid=null,jx=0,jy=0,jox=0,joy=0;
  const net=cfg.net||null,isGuest=!!net&&net.role==='guest',isHost=!!net&&net.role==='host';let pk=null,hin=null,hout=isGuest?createHandOut():null,ghost=isGuest?createGhost(T,{rate:RATE}):null,lastSnap=0,halfOn=false,halfAt=0,rdyAt=0,waitAt=0,peerGone=false;
  /* two phones: there is nothing to pause (the other one is playing), so the button is the way out, asked twice */
  let leaveT=0;if(net){const b=$('.pl-pause');b.textContent='×';b.setAttribute('aria-label','יציאה מהמשחק');b.classList.add('pl-leave')}
  function leaveAsk(){const b=$('.pl-pause');if(b.classList.contains('sure')){clearTimeout(leaveT);const f=cb.onQuit,st=S?result():null;dispose();f&&f(st);return}
    b.classList.add('sure');b.textContent='לצאת?';clearTimeout(leaveT);leaveT=setTimeout(()=>{if(disposed)return;b.classList.remove('sure');b.textContent='×'},3000)}

  /* a phone held upright is turned in CSS, so the pitch is always wide whatever the rotation lock says */
  function layout(){const w=innerWidth,h=innerHeight;rot=h>w*1.05;root.classList.toggle('pl-rot',rot);LW=rot?h:w;LH=rot?w:h;
    if(rot){root.style.width=h+'px';root.style.height=w+'px';root.style.transform=`translateX(${w}px) rotate(90deg)`}else{root.style.width=root.style.height=root.style.transform=''}
    view&&view.resize()}
  const local=e=>rot?[e.clientY,innerWidth-e.clientX]:[e.clientX,e.clientY];
  function setView(v){if(view)view.dispose();view=v;view.resize()}
  function say(html,ms=1800,small){msg.innerHTML=html;msg.classList.toggle('sm',!!small);msg.classList.add('on');msgT=performance.now()+ms}
  const hasBall=()=>!!S&&S.ctrl>=0&&S.ball.owner===S.players[S.ctrl];
  /* a penalty that is the coach's to take (until he has set off), and one he faces */
  const penNow=()=>S&&S.pen&&!S.pen.taken?S.pen:null,myPen=()=>{const P=penNow();return !!P&&cfg.human!==-1&&P.team===0&&!P.go},canKick=()=>hasBall()||myPen();

  /* ---------- hands ---------- */
  on($('.pl-pad'),'pointerdown',e=>{const [x,y]=local(e);if(jid!=null||x>LW*.55)return;jid=e.pointerId;jox=x;joy=y;jx=jy=0;stick.style.left=x+'px';stick.style.top=y+'px';stick.classList.add('on');knob.style.transform='';e.preventDefault()});
  on(root,'pointermove',e=>{if(e.pointerId!==jid)return;const [x,y]=local(e);let dx=x-jox,dy=y-joy;const d=Math.hypot(dx,dy),m=46;if(d>m){dx*=m/d;dy*=m/d}jx=dx/m;jy=dy/m;knob.style.transform=`translate(${dx}px,${dy}px)`});
  const jend=e=>{if(e.pointerId!==jid)return;jid=null;jx=jy=0;stick.classList.remove('on');knob.style.transform='';stick.style.left=stick.style.top=''};on(root,'pointerup',jend);on(root,'pointercancel',jend);
  function press(k,down){const now=performance.now();
    if(k==='run'){input.sprint=down;return}
    /* the guest's picture is a little late, so it does not decide what a press was: it says which button and for how long */
    if(isGuest){if(k==='pass'){if(down)passAt=now;else if(passAt){hout.pass(now-passAt);passAt=0}}
      else if(k==='shoot'){if(down){shootAt=now;pow.classList.add('on')}else if(shootAt){hout.shoot(Math.min(1,.25+(now-shootAt)/700*.75));shootAt=0;pow.classList.remove('on')}}return}
    if(k==='pass'){if(penNow())return;if(down){if(hasBall())passAt=now;else input.sw=true}else if(passAt){if(now-passAt>300)input.lob=true;else input.pass=true;passAt=0}}
    if(k==='shoot'){if(down){if(canKick()){shootAt=now;pow.classList.add('on')}else if(!penNow())input.tackle=true}else if(shootAt){input.shoot=Math.min(1,.25+(now-shootAt)/700*.75);shootAt=0;pow.classList.remove('on')}}}
  for(const el of root.querySelectorAll('.pl-b')){const k=el.dataset.b;on(el,'pointerdown',e=>{e.preventDefault();e.stopPropagation();try{el.setPointerCapture(e.pointerId)}catch(_){}el.classList.add('on');press(k,true)});
    for(const ev of ['pointerup','pointercancel'])on(el,ev,e=>{e.stopPropagation();el.classList.remove('on');press(k,false)})}
  const KEY={KeyZ:'pass',KeyJ:'pass',KeyX:'shoot',KeyK:'shoot',Space:'shoot',ShiftLeft:'run',ShiftRight:'run',KeyC:'run'};
  on(window,'keydown',e=>{if(!running)return;if(e.code==='Escape'||e.code==='KeyP'){pausePanel();return}if(KEY[e.code]){if(!e.repeat)press(KEY[e.code],true);e.preventDefault();return}if(/^Arrow|^Key[WASD]$/.test(e.code)){keys.add(e.code);e.preventDefault()}});
  on(window,'keyup',e=>{if(KEY[e.code]){press(KEY[e.code],false);return}keys.delete(e.code)});
  on(root,'contextmenu',e=>e.preventDefault());on(window,'resize',layout);on(window,'orientationchange',()=>setTimeout(layout,250));
  on(document,'visibilitychange',()=>{if(document.hidden&&running)pausePanel()});
  on($('.pl-pause'),'click',()=>net?leaveAsk():pausePanel());
  function readInput(){let kx=(keys.has('ArrowRight')||keys.has('KeyD')?1:0)-(keys.has('ArrowLeft')||keys.has('KeyA')?1:0),ky=(keys.has('ArrowDown')||keys.has('KeyS')?1:0)-(keys.has('ArrowUp')||keys.has('KeyW')?1:0);
    if(kx||ky){const n=Math.hypot(kx,ky);input.mx=kx/n;input.my=ky/n}else{input.mx=jx;input.my=jy}input.busy=!!(shootAt||passAt);
    /* a penalty seen from behind the ball: across the stick is across the goal, up the stick is up the goal */
    const P=penNow();input.pen=P&&view&&view.pen?{y:clamp(input.mx*(P.team===0?1:-1),-1,1),z:clamp(-input.my,0,1)}:null;return input}

  /* ---------- panels ---------- */
  function show(html,handlers){running=false;panel.innerHTML=`<div class="pl-card">${html}</div>`;panel.hidden=false;for(const [sel,fn] of Object.entries(handlers||{}))for(const el of panel.querySelectorAll(sel))el.addEventListener('click',e=>fn(e,el))}
  function hide(){panel.hidden=true;panel.innerHTML='';running=true;last=performance.now();acc=0}
  const scoreHTML=()=>`<div class="pl-big">${S.score[0]} : ${S.score[1]}</div><p>${esc(T[0].name)} · ${esc(T[1].name)}</p>`;
  function introPanel(){show(`<h2>אתה על המגרש</h2><p>${esc(T[0].name)} תוקפת ימינה. השליטה עוברת לבד לשחקן שלך שעם הכדור או הכי קרוב אליו.</p>
      <div class="pl-keys"><span><b>צד שמאל</b> · גוררים כדי לרוץ</span><span><b>מסירה</b> · נגיעה; החזקה = כדור גבוה</span><span><b>בעיטה</b> · מחזיקים לעוצמה ומשחררים</span><span><b>בלי כדור</b> · החלף שחקן / תיקול</span></div>
      <div class="pl-len">${LEN.map(([s,l])=>`<button type="button" data-len="${s}" aria-pressed="${s===half}">${l}</button>`).join('')}</div>
      ${cfg.vs?`<p class="pl-vs">${cfg.vs}</p>`:''}
      <button type="button" class="pl-go" data-go>לשריקת הפתיחה</button>${cb.onCancel?'<button type="button" class="pl-alt" data-cancel>חזרה</button>':''}`,
    {'[data-len]':(e,el)=>{half=+el.dataset.len;for(const x of panel.querySelectorAll('[data-len]'))x.setAttribute('aria-pressed',String(x===el))},'[data-go]':()=>start(),'[data-cancel]':()=>{const f=cb.onCancel;dispose();f()}})}
  function pausePanel(){if(net||!running||!S||S.phase==='full')return;show(`<h2>הפסקה</h2>${scoreHTML()}<button type="button" class="pl-go" data-go>ממשיכים</button>${cb.onQuit?'<button type="button" class="pl-alt" data-quit>לסיים בצפייה: המשחק ימשיך לבד מהדקה הזאת</button>':''}`,
    {'[data-go]':()=>hide(),'[data-quit]':()=>{const f=cb.onQuit,st=result();dispose();f(st)}})}
  function halfPanel(){if(net){halfOn=true;halfAt=performance.now();show(`<h2>מחצית</h2>${scoreHTML()}<p>בעיטות: ${S.stat.shots[0]} · ${S.stat.shots[1]} · למסגרת: ${S.stat.sot[0]} · ${S.stat.sot[1]}</p><p class="pl-vs">המחצית השנייה מתחילה מיד</p>`,{});return}
    show(`<h2>מחצית</h2>${scoreHTML()}<p>בעיטות: ${S.stat.shots[0]} · ${S.stat.shots[1]} · למסגרת: ${S.stat.sot[0]} · ${S.stat.sot[1]}</p><button type="button" class="pl-go" data-go>למחצית השנייה</button>${cb.onHalf?'<button type="button" class="pl-alt" data-subs>חילופים</button>':''}`,
    {'[data-go]':()=>{sim.secondHalf();hide()},'[data-subs]':()=>cb.onHalf(api)})}
  function fullPanel(){show(`<h2>שריקת הסיום</h2>${scoreHTML()}<button type="button" class="pl-go" data-go>לתוצאה</button>`,{'[data-go]':()=>{const f=cb.onFull,st=result();dispose();f&&f(st)}})}
  const result=()=>({score:[...S.score],minute:Math.min(90,Math.floor(S.clock/60)),stat:JSON.parse(JSON.stringify(S.stat)),half:S.half});

  /* ---------- a penalty played somewhere else ----------
     cb.onPenalty(info,done): the career opens a penalty game for a penalty of a played match, and done(out,how) is how
     the kick ended ('goal', or 'miss' with 'save' | 'post' | 'off') — or done('here'): nobody could take it there, and it
     is taken on this pitch as every penalty used to be. The whistle and the word are shown here; the walk to the
     spot is not watched (the men are in their places when the match comes back); nothing is stepped or drawn meanwhile.
     cb.onPenaltySoon({team}) is said earlier, with the whistle, so that game can be made ready behind the word.
     Not in a match two people are in: there each phone would need its own half of the kick. */
  const penAway=!net&&typeof cb.onPenalty==='function',QUIET={};let penFF=0,penOn=false;
  /* the other game draws its own stadium over this one: while it does, this picture lets go of its large buffers (a phone
     holds both games' pictures in one memory), and takes them back when the match is seen again */
  const park=v=>{try{view&&view.park&&view.park(v)}catch(err){}};
  function penOut(e){penOn=true;running=false;park(true);const done=(out,how)=>{if(disposed||!penOn)return;penOn=false;park(false);try{if(out==='here')sim.penHere();else sim.penAnswer(out==='goal'?'goal':'miss',how||null)}catch(err){console.warn('penalty',err)}running=true;last=performance.now();acc=0;events()};
    try{cb.onPenalty({team:e.team,pid:e.pid,gk:e.gk,minute:e.m,score:[...S.score]},done)}catch(err){console.warn('penalty',err);done('here')}}
  /* ---------- the loop ---------- */
  const nameOf=(team,pid)=>{const p=T[team]&&T[team].players.find(p=>p.pid===pid);return p?(p.short||p.name):''};
  function handle(e){
      if(e.type==='goal'){view.goal&&view.goal(e.team,e.y);say(`${e.pen?'שער בפנדל!':e.fk?'שער בבעיטה חופשית!':'שער!'} ${esc(e.pid!=null?nameOf(e.team,e.pid):'שער עצמי')}<small>${esc(T[e.team].name)} · ${e.m}′</small>`,2600)}
      else if(e.type==='shot'&&e.pen)say(e.sub==='save'?`הפנדל נהדף! ${esc(nameOf(e.gkTeam,e.gk))}`:'הפנדל הוחמץ',1900);
      else if(e.type==='shot'&&e.sub==='save')say(`הצלה של ${esc(nameOf(e.gkTeam,e.gk))}`,1300,true);
      else if(e.type==='shot'&&e.sub==='post')say('קורה!',1300,true);
      /* the laws: what the referee gave, in the words a crowd would use */
      else if(e.type==='penalty'){say(`פנדל!<small>${esc(T[e.team].name)}</small>`,2400);if(penAway){penFF=performance.now()+1700;try{view&&view.calm&&view.calm(4)}catch(err){}try{cb.onPenaltySoon&&cb.onPenaltySoon({team:e.team})}catch(err){}}}
      else if(e.type==='penask'){penOut(e);return}
      else if(e.type==='card'){const n=esc(nameOf(e.team,e.pid));if(e.kind==='red')say(`<i class="pl-cd r"></i>${e.second?'צהוב שני ואדום':'כרטיס אדום'} · ${n}<small>${esc(T[e.team].short||T[e.team].name)} בחיסרון</small>`,2800);else if(!e.second)say(`<i class="pl-cd y"></i>כרטיס צהוב · ${n}`,2000)}
      else if(e.type==='foul'){if(!e.pen&&!e.card)say(`עבירה<small>${esc(nameOf(e.team,e.pid))}</small>`,1200,true)}
      else if(e.type==='adv')say('יתרון · ממשיכים',1200,true);
      else if(e.type==='offside')say(`נבדל<small>${esc(nameOf(e.team,e.pid))}</small>`,1500,true);
      else if(e.type==='keeper')say(`${esc(nameOf(e.team,e.pid))} עומד בשער`,1600,true);
      else if(e.type==='dead'&&e.kind==='fk'){if(!msgT||msg.classList.contains('sm'))say((e.ind?'בעיטה חופשית עקיפה':'בעיטה חופשית')+`<small>${esc(T[e.team].short||T[e.team].name)}</small>`,1300,true)}
      else if(e.type==='dead'&&e.kind!=='kickoff'&&e.kind!=='pen')say(({corner:'קרן',throw:'זריקת חוץ',gk:'בעיטת שער'})[e.kind]+`<small>${esc(T[e.team].short||T[e.team].name)}</small>`,1100,true);
      else if(e.type==='half'){cb.onEvent&&cb.onEvent(e,S);halfPanel();return}
      else if(e.type==='full'){cb.onEvent&&cb.onEvent(e,S);fullPanel();return}
      cb.onEvent&&cb.onEvent(e,S)}
  function events(){for(const e of sim.drain()){pk&&pk.event(e);handle(e)}}
  function hud(now){root.classList.toggle('pl-cine',S.phase==='goal'&&view&&view.kind==='3d');$('[data-s0]').textContent=S.score[0];$('[data-s1]').textContent=S.score[1];$('[data-clock]').textContent=Math.min(90,Math.floor(S.clock/60))+'′';
    if(msgT&&now>msgT){msg.classList.remove('on');msgT=0}
    const c=S.ctrl>=0?S.players[S.ctrl]:null,P=cfg.human===-1?null:penNow(),m=P?'pen':hasBall()?(c.rs==='throw'?'thr':'att'):'def';
    if(m!==mode){mode=m;$('.pl-b.pass').textContent=m==='thr'?'זריקה':m==='def'?'החלף':'מסירה';$('.pl-b.shoot').textContent=m==='thr'?'רחוק':m==='def'?'תיקול':'בעיטה';
      if(m==='thr')say('זריקת חוץ שלך<small>הג׳ויסטיק מכוון, מסירה זורקת</small>',2200,true);
      if(m==='pen')say(P.team===0?'הפנדל שלך<small>הג׳ויסטיק מכוון על השער · החזיקו בעיטה לעוצמה</small>':'פנדל נגדך<small>ג׳ויסטיק לצד: לשם השוער שלך קופץ</small>',3600)}
    root.classList.toggle('pl-pen',!!P);root.classList.toggle('pl-keep',!!P&&P.team!==0);
    /* where the penalty is aimed: a ring on the goal itself */
    if(P&&P.team===0&&view.point){const e=1,q=view.point(e*52.5,P.aim[0]*3.2,.25+P.aim[1]*2);if(q){aim.hidden=false;aim.style.transform=`translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px)`}else aim.hidden=true}else aim.hidden=true;
    if(c){const key=c.team+':'+c.pid;if(key!==tagKey){tagKey=key;tag.textContent=c.short||c.name}const q=view.screen(c,true);if(q){tag.hidden=false;tag.style.transform=`translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px) translate(-50%,0)`}else tag.hidden=true;
      stam.firstChild.style.width=Math.round(c.en*100)+'%';stam.classList.toggle('low',c.en<.2)}else tag.hidden=true;
    if(shootAt)pow.firstChild.style.height=Math.min(100,(now-shootAt)/7)+'%';
    const g=radar,w=264,h=172,X=x=>(x+56)/112*w,Y=y=>(y+37)/74*h;g.clearRect(0,0,w,h);g.strokeStyle='rgba(255,255,255,.45)';g.lineWidth=2;g.strokeRect(X(-52.5),Y(-34),X(52.5)-X(-52.5),Y(34)-Y(-34));g.beginPath();g.moveTo(X(0),Y(-34));g.lineTo(X(0),Y(34));g.stroke();
    for(const p of S.players){g.fillStyle=p.idx===S.ctrl?'#00FF9D':T[p.team].kit;g.beginPath();g.arc(X(p.x),Y(p.y),p.idx===S.ctrl?7:5,0,7);g.fill();if(p.idx!==S.ctrl){g.strokeStyle='rgba(255,255,255,.7)';g.lineWidth=1;g.stroke()}}
    g.fillStyle='#fff';g.beginPath();g.arc(X(S.ball.x),Y(S.ball.y),4,0,7);g.fill()}
  /* the other phone's man has the ball (or the penalty is his) at this instant: what its press means depends on it */
  const has2=()=>{const c=S&&S.ctrl2>=0?S.players[S.ctrl2]:null,P=S&&S.pen;return !!(c&&S.ball.owner===c)||!!(P&&!P.taken&&P.team===1&&!P.go)};
  if(net)net.link.on(m=>{if(disposed||!m)return;
    if(isHost){if(m.t==='rdy'){if(!S&&view&&waitAt)start()}else if(m.t==='i'&&hin)hin.take(m,performance.now(),has2)}
    else if(m.t==='s'){try{ghost.push(turn(m.d),performance.now())}catch(e){api.error=String(e&&e.message||e)}}});
  /* the host between frames: packets go out whether the match is running or standing at the break (a break is a state too),
     the second half begins by itself, and a guest who has gone quiet leaves his team to play on by itself */
  function pump(now){if(now-lastSnap>=1000/RATE-3){lastSnap=now;net.link.send({t:'s',d:pk.snap()})}
    if(halfOn&&now-halfAt>7000){halfOn=false;sim.secondHalf();hide()}
    const quiet=hin.last>0&&now-hin.last>6000;if(quiet&&!peerGone){peerGone=true;hin.quiet();say('השחקן השני לא מחובר<small>הקבוצה שלו ממשיכה לבד</small>',4000,true)}else if(!quiet)peerGone=false}
  /* the guest: no match of its own. Its thumbs go out, and it draws the moment its copy has reached */
  function gframe(now){const dtR=Math.max(0,Math.min(.1,(now-last)/1000));last=now;const inp=readInput(),m=hout.packet(inp,now);if(m)net.link.send(m);
    if(!ghost.advance(now,dtR,pace)){if(now-rdyAt>900){rdyAt=now;net.link.send({t:'rdy'})}if(view&&view.idle)view.idle(now);return}
    if(!S){S=ghost.S;hide();cb.onStart&&cb.onStart({half})}
    const P=penNow();if(P&&P.team===0&&!P.go&&inp.pen)P.aim=[clamp(inp.pen.y,-1,1),clamp(inp.pen.z,0,1)];   /* (his own aim is shown where his thumb is now, not where it was) */
    for(const e of ghost.events()){handle(e);if(disposed)return}
    if(halfOn&&S.phase!=='half'){halfOn=false;hide()}
    if(ghost.stale>2500&&S.phase!=='full')say('ממתין לחיבור…',700,true);
    hud(now);view.draw(S,now)}
  function frame(now){if(disposed)return;raf=requestAnimationFrame(frame);if(isGuest)return gframe(now);
    if(!S){if(view&&view.idle)view.idle(now);if(isHost&&waitAt&&now-waitAt>(+net.wait||15000))start();return}   /* (before the whistle the picture is the ground itself, seen from high on the near side) */
    if(penOn)return;   /* (the penalty is being played in the game that was asked for it, which covers this one) */
    if(penFF&&now>=penFF&&running){penFF=0;let n=0;while(running&&!penOn&&S.phase==='dead'&&S.dead&&S.dead.type==='pen'&&n++<2400){sim.step(DT*pace,QUIET);events()}last=now;acc=0;if(penOn||disposed)return}
    if(running){acc+=Math.max(0,Math.min(.1,(now-last)/1000));last=now;const inp=readInput();let n=0;while(acc>=DT&&n<6){sim.step(DT*pace,inp,hin?hin.input:undefined);if(hin){hin.spent();pk.watch()}inp.pass=inp.lob=inp.sw=inp.tackle=false;inp.shoot=null;acc-=DT;n++}if(n===6)acc=0;events()}
    if(disposed)return;if(isHost)pump(now);hud(now);view.draw(S,now)}
  function start(){if(isGuest||S)return;sim=createSim({teams:T.map(t=>({name:t.name,k:t.k||1,players:t.players})),human:cfg.human==null?0:cfg.human,human2:isHost,half:half*pace /* a slower match is not a longer one */,seed:cfg.seed,kickoff:cfg.kickoff,assist:cfg.assist||0,assist2:cfg.assist2==null?cfg.assist||0:cfg.assist2,penAsk:penAway});S=sim.S;api.sim=sim;
    if(isHost){pk=createPacker(sim);hin=createHandIn();waitAt=0}hide();cb.onStart&&cb.onStart({half})}
  async function boot(){layout();setView(createView2D(stage,T));
    if(cfg.view!=='2d'){try{const gl=document.createElement('canvas').getContext('webgl2')||document.createElement('canvas').getContext('webgl');if(gl){const m=await import('./view3d.js');await m.ready;if(!disposed)setView(m.createView3D(stage,T,{low:matchMedia('(pointer:coarse)').matches,level:cfg.quality|0,fixed:!!cfg.fixedQuality,hint:()=>sim&&sim.hint(input),onSlow:()=>{if(!disposed&&view.kind==='3d'){setView(createView2D(stage,T));api.fellBack=true}}}))}}catch(e){api.error=String(e&&e.message||e);if(!disposed&&(!view||view.kind!=='2d'))setView(createView2D(stage,T))}}
    api.view=()=>view.kind;if(!disposed){if(net){show(`<h2>${isHost?'ממתין לשחקן השני…':'מתחבר למשחק…'}</h2><p>${esc(T[0].name)} · ${esc(T[1].name)}</p>`,{});waitAt=performance.now()}else if(cfg.autostart){start()}else introPanel();raf=requestAnimationFrame(frame)}}
  function dispose(){if(disposed)return;disposed=true;running=false;cancelAnimationFrame(raf);ac.abort();try{view&&view.dispose()}catch(e){}root.remove()}
  const api={dispose,sim:null,fellBack:false,error:null,view:()=>view?view.kind:'',get running(){return running},get state(){return S},resume:hide,result,
    /* after substitutions at the break: the coach's eleven as it stands now */
    setTeam(i,players){T[i].players=players;sim&&sim.setTeam(i,players)},press,input,pause:pausePanel,get penalty(){return penOn},hold(v){running=!v;last=performance.now();acc=0},
    /* for a test or a script: advance the match without a clock */
    advance(seconds,inp){const n=Math.round(seconds/DT);for(let i=0;i<n&&S&&S.phase!=='full'&&S.phase!=='half';i++){sim.step(DT,inp||input);if(inp){inp.pass=inp.lob=inp.sw=inp.tackle=false;inp.shoot=null}view&&view.pose&&view.pose(S)}events()},
    get viewApi(){return view},get ghost(){return ghost},net:net?net.role:''};
  boot();return api}
