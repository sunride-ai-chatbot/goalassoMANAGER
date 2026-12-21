/* ---------- a penalty of the played match, taken in Penalty Hero 2 ----------
   Penalty Hero is the stand-alone penalty game (its own repository); nothing of it is in this one. The deploy stages
   what one kick of a pinned release needs beside a small host page (assets/penalty-kick/, scripts/stage-penalty-kick.mjs),
   and when the referee points to the spot in a played match that page is opened in a frame over the match: it is told
   who kicks, who keeps and in which colours, and says how it ended. This file is the manager's side of that.

     BpkProbe()        is a release staged here at all (ph.json)? asked once a visit, again after a failure
     BpkWarm()         its files into the browser's cache while a match is played, so the first penalty opens at once
     BpkSoon()         the whistle has gone: the frame is made and reads its modules behind the word "פנדל" (its stadium is
                       built when the kick is asked for, by when the match has let go of its buffers: one phone, one memory)
     BpkKick(req, cb)  the kick. False when Penalty Hero cannot take it; cb(null) when it failed before the kick was on
                       the screen (the caller then opens the game's own penalty game), cb({out, how, auto}) when it was taken
     BpkClose()        the match is over or left

   The two pages trust nothing they are told: same origin, the one window, the one tag and protocol number, and what
   comes back is one of four words. A frame that says nothing for a while is given up (BpkWatch): before the kick is on
   the screen the game's own penalty game takes over, after it the kick is decided by what was already said, else by
   the dice — a match never waits for a page that died.
   The match is played sideways, and on an upright phone it is turned in CSS (assets/play/game.js); the frame is turned
   the same way, so the penalty is seen as the match is, and the safe areas are handed over already turned. */
const BPK_TAG='goalasso-pk',BPK_V=1,BPK_HOME='assets/penalty-kick/';
const BPK={info:undefined,probe:null,warmed:false,f:null,n:0,bad:0,badAt:0};
function BpkProbe(){if(BPK.probe&&BPK.info!==null)return BPK.probe;
  const take=j=>BPK.info=j&&typeof j==='object'&&/^ph-[0-9a-f]{7}$/.test(j.dir)?{dir:j.dir,version:String(j.version||'').slice(0,20),warm:Array.isArray(j.warm)?j.warm.filter(f=>typeof f==='string'&&/^[\w./-]+$/.test(f)&&!f.includes('..')).slice(0,80):[]}:null;
  if(window.__noPk)return BPK.probe=Promise.resolve(BPK.info=null);
  if(window.__pkInfo!==undefined)return BPK.probe=Promise.resolve(take(window.__pkInfo));
  if(typeof fetch!=='function')return BPK.probe=Promise.resolve(BPK.info=null);
  return BPK.probe=fetch(BPK_HOME+'ph.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).then(take).catch(()=>BPK.info=null)}
/* one file after the other, and not on a connection that asked to be spared */
function BpkWarm(){BpkProbe().then(info=>{if(!info||BPK.warmed||window.__pkNet||typeof fetch!=='function')return;const c=navigator.connection;if(c&&(c.saveData||/2g/.test(c.effectiveType||'')))return;BPK.warmed=true;
  const list=info.warm.slice(),next=()=>{const f=list.shift();if(!f)return;fetch(BPK_HOME+info.dir+'/'+f).then(r=>r.ok?r.blob():null).catch(()=>null).then(()=>setTimeout(next,80))};setTimeout(next,7000)})}
/* the safe areas of this page, and then as the frame sees them: turned on its side its left is the phone's top */
function BpkSafe(rot){let s={t:0,r:0,b:0,l:0};try{const d=document.createElement('div');d.style.cssText='position:fixed;inset:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';document.body.appendChild(d);
    const c=getComputedStyle(d),n=v=>Math.max(0,Math.min(90,parseFloat(v)||0));s={t:n(c.paddingTop),r:n(c.paddingRight),b:n(c.paddingBottom),l:n(c.paddingLeft)};d.remove()}catch(e){}
  return rot?{l:s.t,r:s.b,t:s.r,b:s.l}:s}
function BpkFit(f){const w=innerWidth,h=innerHeight,rot=h>w*1.05;for(const el of [f.el,f.wait]){if(!el)continue;const s=el.style;if(rot){s.width=h+'px';s.height=w+'px';s.transform=`translateX(${w}px) rotate(90deg)`}else s.width=s.height=s.transform='';el.classList.toggle('rot',rot)}
  if(f.rot!==rot&&f.rot!==undefined)f.post({t:'safe',safe:BpkSafe(rot)});f.rot=rot}
/* a frame that failed is not asked again for the same penalty, and after two failures not again this visit */
function BpkBad(){BPK.bad++;BPK.badAt=Date.now()}
function BpkOpen(){if(BPK.f)return BPK.f;const info=BPK.info;if(!info||BPK.bad>=2||Date.now()-BPK.badAt<20000)return null;
  const f={kid:'',cb:null,ready:false,shown:false,res:null,q:[],at:Date.now(),k:0,s:0,idle:0,tick:0,rot:undefined,el:null,wait:null,off:()=>{}};
  f.post=m=>{if(!f.ready&&m.t!=='stop'){f.q.push(m);return}f.send(m)};
  if(window.__pkNet){const n=window.__pkNet(m=>BpkMsg(f,m));f.send=m=>{try{n.send(Object.assign({src:BPK_TAG,v:BPK_V},m))}catch(e){}};f.off=()=>{try{n.kill&&n.kill()}catch(e){}}}
  else{const el=f.el=document.createElement('iframe'),wait=f.wait=document.createElement('div'),b=document.querySelector('meta[name="goalasso-build"]')?.content||'';
    el.className='bpk';el.title='פנדל';el.setAttribute('allow','autoplay');el.src=BPK_HOME+'index.html?ph='+info.dir+(b?'&v='+encodeURIComponent(b):'');
    wait.className='bpk-wait';wait.hidden=true;wait.innerHTML='<p>השופט מניח את הכדור על הנקודה…</p>';
    const on=e=>{if(e.source!==el.contentWindow||e.origin!==location.origin)return;const d=e.data;if(!d||d.src!==BPK_TAG||d.v!==BPK_V)return;BpkMsg(f,d)},fit=()=>BpkFit(f);
    window.addEventListener('message',on);window.addEventListener('resize',fit);document.body.append(wait,el);BpkFit(f);
    f.send=m=>{try{el.contentWindow.postMessage(Object.assign({src:BPK_TAG,v:BPK_V},m),location.origin)}catch(e){}};
    f.off=()=>{window.removeEventListener('message',on);window.removeEventListener('resize',fit);el.remove();wait.remove()}}
  BPK.f=f;return f}
/* the frame is gone: whatever it was asked is answered once. A frame that drew the kick stays for a moment after the match
   is drawn again (the pitch is never seen empty) and is not told to stop first: its last picture is what is seen meanwhile */
function BpkDrop(f,res){if(BPK.f===f)BPK.f=null;clearInterval(f.tick);const cb=f.cb;f.cb=null;
  if(f.shown&&f.el)setTimeout(f.off,160);else{try{f.send({t:'stop'})}catch(e){}f.off()}
  if(cb)try{cb(res)}catch(e){console.warn('penalty kick',e)}}
const BPK_HOW=['goal','save','post','off'];
function BpkMsg(f,d){if(BPK.f!==f||!d||typeof d.t!=='string')return;f.idle=0;
  if(d.t==='ready'){f.ready=true;if(f.el)f.el.classList.add('up');const q=f.q;f.q=[];q.forEach(f.send);return}
  if(d.t==='fail'){console.warn('penalty kick: the frame gave up',String(d.why||'').slice(0,120));BpkBad();return BpkDrop(f,f.shown?f.res||BpkDice():null)}
  if(!f.kid||d.id!==f.kid)return;
  if(d.t==='shown'){f.shown=true;if(f.el)f.el.classList.add('on');if(f.wait)f.wait.hidden=true;return}
  if(d.t==='cue'){try{if(d.k==='whistle')SFX.whistle();else if(d.k==='buzz')buzz(d.kind==='kick'?'kick':'tap');else if(d.k==='contact'&&!f.mine)buzz('kick')}catch(e){}return}
  if(d.t==='result'||d.t==='done'){const how=BPK_HOW.includes(d.how)?d.how:null,out=d.out==='goal'?'goal':'miss';
    if(!f.res&&how&&(out==='goal')===(how==='goal')){f.res={out,how,auto:!!d.auto,heard:true};const mine=f.mine;   /* (heard: the stand has answered this kick, at the moment the ball went in or did not) */
      try{if(how==='goal'){CROWD.goal(mine)||SFX.goal(mine);buzz('goal')}else mine?SFX.groan():CROWD.chance()}catch(e){}}
    if(d.t==='done')BpkDrop(f,f.res||BpkDice())}}
function BpkDice(){const goal=Math.random()<.76;return {out:goal?'goal':'miss',how:goal?'goal':'save',auto:true}}
/* a page that says nothing is not waited for. Before the kick is on the screen: seven seconds for the page itself, eight
   without a sign of life while the stadium loads, twenty-five in all. After it, the kick has its own clocks (ten seconds to
   kick, the flight, the replay); eighty seconds is a page that died in the middle. Only time the game was on the screen
   counts: a phone that was put down for a minute has not lost its penalty. */
function BpkWatch(f){if(BPK.f!==f||!f.cb)return;const now=Date.now(),dt=document.hidden?0:Math.min(1000,now-f.at);f.at=now;f.k+=dt;f.idle+=dt;
  if(f.shown){f.s+=dt;if(f.s>80000)BpkDrop(f,f.res||BpkDice());return}
  if((!f.ready&&f.k>7000)||f.idle>8000||f.k>25000){console.warn('penalty kick: the frame did not answer');BpkBad();BpkDrop(f,null)}}
function BpkSoon(){if(!BPK.info)return;const f=BpkOpen();if(f&&!f.kid)f.post({t:'warm',safe:BpkSafe(f.rot)})}
function BpkKick(req,cb){const f=BpkOpen();if(!f||f.cb)return false;
  f.kid='k'+(++BPK.n)+Date.now().toString(36);f.cb=cb;f.mine=req.mode==='kick';f.res=null;f.shown=false;f.at=Date.now();f.k=f.s=f.idle=0;
  if(f.wait)f.wait.hidden=false;if(f.el)f.el.classList.add('live');
  f.post(Object.assign({},req,{t:'kick',id:f.kid,safe:BpkSafe(f.rot)}));f.tick=setInterval(()=>BpkWatch(f),400);return true}
function BpkClose(){const f=BPK.f;if(!f)return;f.cb=null;f.shown=false;BpkDrop(f,null)}
