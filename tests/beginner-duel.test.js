// משחק חי מול חבר (src/beginner/duel.js): the room around the played match, one against another.
// Two jsdom windows on an injected channel (window.__duelNet) and a stand-in for the game (window.__playFactory: jsdom cannot
// load the module; what the game does with two hands and a link is tests/play-net.test.js). What is checked here is the room:
// the way in from the entry page, the invitation and its link, the league and the club, two elevens at their real strength
// handed to both phones, the link between the two games, the result and another match, leaving, a third phone, a guest who
// comes back in the middle, what a guest lets in from the channel, and that a career is the career it was.
const assert=require('node:assert/strict');const fs=require('fs');const path=require('path');const {JSDOM,VirtualConsole}=require('jsdom');
const root=path.join(__dirname,'..');const errors=[],wins=[];const html=fs.readFileSync(path.join(root,'beginner.html'),'utf8');
const open=(url,extra)=>{const vc=new VirtualConsole();vc.on('jsdomError',e=>{if(e.type==='unhandled exception')errors.push(e.message)});
  const w=new JSDOM(html,{url,runScripts:'dangerously',pretendToBeVisual:true,storageQuota:3e7,virtualConsole:vc,
    beforeParse(w){w.__ilmNoSplash=1;w.__noWindow=1;w.__noEnv=1;w.__noBook=1;w.__noHalf=1;w.__noInjStop=1;w.__noExtras=1;w.__noBids=1;w.matchMedia=()=>({matches:true});w.scrollTo=()=>{};if(extra)extra(w)}}).window;wins.push(w);return w};
const tick=(ms=0)=>new Promise(r=>setTimeout(r,ms));
const until=async(test,what,ms=15000)=>{const t0=Date.now();while(!test()){if(Date.now()-t0>ms)throw new Error('timed out waiting for '+what);await tick(10)}};
const tools=w=>({$:s=>w.document.querySelector(s),$$:s=>[...w.document.querySelectorAll(s)],run:code=>JSON.parse(w.eval(`JSON.stringify(${code})`))});
/* the channel: every message reaches everybody else in the room a moment later, as text (so each window gets its own objects) */
function makeBus(){const rooms={},bus={sent:[],drop:null,factory:w=>(code,onMsg)=>{const room=rooms[code]||(rooms[code]=[]),me={onMsg,closed:false,w};room.push(me);
    return Promise.resolve({send:p=>{const text=JSON.stringify(p);bus.sent.push(JSON.parse(text));if(bus.drop&&bus.drop(JSON.parse(text)))return;for(const o of room)if(o!==me&&!o.closed)setTimeout(()=>{if(!o.closed&&o.w.document)o.onMsg(o.w.JSON.parse(text))},0)},close:()=>{me.closed=true}})},
    inject:(code,p)=>{for(const o of rooms[code]||[])if(!o.closed&&o.w.document)o.onMsg(o.w.JSON.parse(JSON.stringify(p)))}};return bus}
/* the stand-in: createGame(host,cfg,cb). It keeps what it was given and what came over the link. */
const standIn=w=>{const games=[];w.__playFactory=(host,cfg,cb)=>{const g={cfg,cb,disposed:false,got:[],score:[0,0],dispose(){g.disposed=true},view:()=>'test',error:null,get state(){return {score:g.score}},result:()=>({score:[...g.score],minute:30,stat:{},half:1})};cfg.net.link.on(m=>g.got.push(m));games.push(g);return g};return games};
const colour=/^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
async function main(){
  const bus=makeBus();
  // ---- the host: a coach with a career, on the entry page
  const h=open('https://goal-m.com/beginner.html',w=>{w.__duelNet=bus.factory(w)}),H=tools(h),hg=standIn(h);
  h.eval("Bcreate('hbs',{name:'דני',league:'il1'});Bstate().paperPop=[];try{closeFrontPage(true)}catch(e){}");await tick(30);const BK=h.eval('BK'),saved=h.localStorage.getItem(BK);assert.ok(saved,'a career is stored');
  h.eval('showSplash()');H.$('#spNetwork').click();assert.equal(H.$('#spNet').hidden,false);assert.deepEqual(H.$$('#spNet button').map(b=>b.id),['spLive','spPens','spLg'],'three ways to play with friends, the played match first');assert.match(H.$('#spLive').textContent,/משחק חי.*אחד מול השני/);
  H.$('#spLive').click();await until(()=>H.$('#bduel .bduel-inv')&&h.eval('BDUEL.state')==='open','the room');assert.equal(h.eval('splashOpen()'),false,'the entry page made way');
  const code=h.eval('BDUEL.code');assert.match(code,/^[A-Z2-9]{5}$/);assert.equal(h.eval('BDUEL.host'),true);assert.equal(h.eval('SANDBOX'),true);assert.equal(h.eval('!!G.beginner'),false,'a throw-away state');
  // the invitation: a WhatsApp link, the short address on the game's own domain, and the code to read out
  const link=h.eval('BduelLink()');assert.equal(link,'https://goal-m.com/?live='+code);const wa=H.$('.bduel-wa');assert.ok(wa.href.startsWith('https://wa.me/?text='));assert.ok(decodeURIComponent(wa.href.split('text=')[1]).endsWith(link),'the message ends with the link');assert.match(decodeURIComponent(wa.href),/משחק חי/);
  assert.equal(wa.target,'_blank');assert.ok(H.$('[data-duel-share]')&&H.$('[data-duel-copy]'));assert.match(H.$('.bduel-code').textContent,new RegExp(code));assert.match(H.$('.bduel-peer').textContent,/עוד לא נכנס/);
  assert.equal(H.$('[data-duel-go]').disabled,true,'nothing to start yet');assert.match(H.$('.bduel-go .bduel-wait').textContent,/קודם בוחרים קבוצה/);assert.deepEqual(H.$$('.bduel h2 i').map(x=>x.textContent),['1','2','3'],'invite, choose, play');
  { const f=h.beginnerFirst,L=(hostname,pathname,search='',hash='')=>({hostname,pathname,search,hash});assert.equal(f(L('goal-m.com','/','?live='+code)),true,'the short address is sent on to this page');assert.equal(f(L('goal-m.com','/','?live=')),false);assert.equal(f(L('goal-m.com','/','?live=a b')),false) }
  // drawing the room changes nothing
  { const g0=h.eval('JSON.stringify(G)');h.eval('BduelPaint();BduelPaint()');assert.equal(h.eval('JSON.stringify(G)'),g0);assert.equal(h.localStorage.getItem(BK),saved) }
  // ---- the guest: a phone that has never seen the game, from the link
  const g=open('https://goal-m.com/beginner.html?live='+code,w=>{w.__duelNet=bus.factory(w)}),Gs=tools(g),gg=standIn(g);
  await until(()=>Gs.$('#bduel')&&g.eval('BDUEL.state')==='joined','the guest in the room');assert.equal(g.eval('BDUEL.host'),false);assert.equal(g.eval('BDUEL.code'),code);assert.equal(g.location.search,'','the code is used once and leaves the address');
  assert.match(Gs.$('.bduel-inv h2').textContent,/הוזמנת למשחק חי/);assert.equal(Gs.$('.bduel-wa'),null,'a guest invites nobody');assert.equal(Gs.$('[data-duel-go]'),null,'and starts nothing');assert.match(Gs.$('.bduel-peer').textContent,/דני.*בוחר קבוצה/,'he sees who invited him');
  await until(()=>/בחדר ובוחר קבוצה/.test(H.$('.bduel-peer').textContent),'the host sees him');assert.ok(H.$('.bduel-peer').classList.contains('in'));assert.equal(H.$('[data-duel-join]'),null,'no code to type once the friend is in');
  // ---- league and club, each on his own phone
  assert.ok(Gs.$$('[data-duel-league]').length>=8,'the whole catalogue');Gs.$('[data-duel-league="es1"]').click();assert.ok(Gs.$$('[data-duel-club]').length>=8);assert.ok(Gs.$('[data-duel-league=""]'),'a way back to the leagues');
  const gKey=Gs.$('[data-duel-club]').dataset.duelClub,gName=Gs.$('[data-duel-club]>b').textContent;Gs.$('[data-duel-club]').click();assert.equal(g.eval('BDUEL.my.key'),gKey);assert.match(Gs.$('.bduel-mine').textContent,new RegExp(gName));assert.match(Gs.$('.bduel-go .bduel-wait').textContent,/המארח יבחר קבוצה/);
  await until(()=>new RegExp('בחר: '+gName).test(H.$('.bduel-peer').textContent),'the host sees his choice');assert.equal(H.$('[data-duel-go]').disabled,true,'the host has not chosen');
  H.$('[data-duel-league="il1"]').click();H.$('[data-duel-club="mta"]').click();assert.equal(H.$('[data-duel-go]').disabled,false);await until(()=>/בחר: מכבי תל אביב/.test(Gs.$('.bduel-peer').textContent),'the guest sees the host choose');assert.match(Gs.$('.bduel-go .bduel-wait').textContent,/ישרוק לפתיחה/);
  H.$('[data-duel-len="180"]').click();assert.equal(H.$('[data-duel-len="180"]').getAttribute('aria-pressed'),'true');await until(()=>g.eval('BDUEL.half')===180,'the length reaches the guest');assert.match(Gs.$('.bduel-real').textContent,/6 דקות/);
  // ---- the whistle: both elevens are built on the host's phone and sent
  H.$('[data-duel-go]').click();await until(()=>hg.length===1&&gg.length===1,'both games open');assert.ok(h.document.body.classList.contains('bself-on')&&g.document.body.classList.contains('bself-on'));assert.equal(H.$('#bduel').hidden,true);assert.equal(Gs.$('#bduel').hidden,true);
  const hc=hg[0].cfg,gc=gg[0].cfg;assert.equal(hc.net.role,'host');assert.equal(gc.net.role,'guest');assert.equal(hc.human,0);assert.equal(gc.human,0);assert.equal(hc.half,180);assert.equal(gc.half,180);assert.equal(hc.assist,.7);assert.equal(hc.assist2,.7,'the same help for both hands');assert.ok(hc.net.wait>=30000,'a friend whose phone is still loading is waited for');
  assert.equal(hc.teams[0].name,'מכבי תל אביב');assert.equal(hc.teams[1].name,gName);assert.equal(gc.teams[0].name,gName,'on his own phone every player is the first side');assert.equal(gc.teams[1].name,'מכבי תל אביב');
  assert.equal(JSON.stringify(gc.teams[0]),JSON.stringify(hc.teams[1]),'the same eleven on both phones');assert.equal(JSON.stringify(gc.teams[1]),JSON.stringify(hc.teams[0]));assert.ok(Number.isInteger(hc.seed)&&[0,1].includes(hc.kickoff));
  for(const t of hc.teams){assert.equal(t.players.length,11);assert.equal(t.players[0].slot,'GK');assert.equal(t.players.filter(p=>p.slot==='GK').length,1);assert.ok(colour.test(t.kit)&&colour.test(t.trim)&&colour.test(t.gkKit));assert.equal(new Set(t.players.map(p=>p.number)).size,11);
    for(const p of t.players){assert.ok(p.name&&p.short);assert.equal(p.at.length,6);assert.equal(p.fit,100)}}
  assert.ok(h.eval(`colDist(${JSON.stringify(hc.teams[0].kit)},${JSON.stringify(hc.teams[1].kit)})`)>=110,'two kits that can be told apart');assert.notEqual(hc.teams[0].gkKit,hc.teams[1].gkKit);
  // real strength: the six numbers the game shows for each man, moved by nothing (a career's played match takes a quarter of the gap out)
  for(const [t,key] of [[hc.teams[0],'mta'],[hc.teams[1],gKey]]){const want=H.run(`(()=>{const c=BduelClub(${JSON.stringify(key)});return ${JSON.stringify(t.players.map(p=>p.pid))}.map(id=>attrs(c.players.find(p=>p.id===id)).map(v=>Math.round(v)))})()`);
    assert.equal(JSON.stringify(t.players.map(p=>p.at)),JSON.stringify(want),'attributes as they are');assert.equal(t.lvl,H.run(`(()=>{const c=BduelClub(${JSON.stringify(key)}),ids=${JSON.stringify(t.players.map(p=>p.pid))};return Math.round(ids.reduce((s,id)=>s+c.players.find(p=>p.id===id).ovr,0)/11)})()`))}
  assert.ok(hc.teams[1].lvl-hc.teams[0].lvl>=10,'a giant of Spain against an Israeli club is not made a fair fight');
  // ---- the link between the two games: the match's own messages and nobody else's
  gc.net.link.send({t:'rdy'});await until(()=>hg[0].got.length===1,'the guest is ready');assert.equal(hg[0].got[0].t,'rdy');hc.net.link.send({t:'s',d:{n:1}});await until(()=>gg[0].got.length===1,'a packet');assert.equal(gg[0].got[0].d.n,1);
  gc.net.link.send({t:'i',q:1,mx:.5});await until(()=>hg[0].got.length===2,'his thumbs');bus.inject(code,{v:1,f:'stranger01',t:'i',q:9,mx:1});bus.inject(code,{v:2,f:g.eval('BDUEL.id'),t:'i'});bus.inject(code,{t:'i'});await tick(20);assert.equal(hg[0].got.length,2,'a stranger in the room steers nobody');
  // a third phone with the code
  const x=open('https://goal-m.com/beginner.html?live='+code,w=>{w.__duelNet=bus.factory(w)}),X=tools(x);await until(()=>X.$('#bduel')&&x.eval('BDUEL.state')==='error','the third phone is told');assert.match(X.$('#bduel').textContent,/החדר הזה כבר מלא/);X.$('[data-duel-close]').click();assert.equal(X.$('#bduel'),null);assert.equal(x.eval('BDUEL'),null);
  assert.equal(h.eval('BDUEL.peerId'),g.eval('BDUEL.id'),'the friend is still the friend');
  // ---- full time on both phones: each sees his own result, and the record is his own
  hg[0].score=[2,1];gg[0].score=[1,2];hg[0].cb.onFull(hg[0].result());gg[0].cb.onFull(gg[0].result());assert.equal(H.$('#bduel').hidden,false);assert.match(H.$('.bduel-res h2').textContent,/ניצחת/);assert.match(Gs.$('.bduel-res h2').textContent,/הפסדת/);
  assert.equal(H.$('.bduel-score .sd-h').textContent,'2');assert.equal(H.$('.bduel-score .sd-a').textContent,'1');assert.equal(Gs.$('.bduel-score .sd-h').textContent,'1');assert.equal(Gs.$$('.bduel-score span')[0].textContent,gName,'his own club first');
  assert.deepEqual(H.run('BduelRecord()'),{w:1,d:0,l:0});assert.deepEqual(Gs.run('BduelRecord()'),{w:0,d:0,l:1});assert.ok(!h.document.body.classList.contains('bself-on'));assert.equal(Gs.$('[data-duel-go]'),null);assert.match(Gs.$('.bduel-wait').textContent,/עוד משחק/);
  // ---- another match in the same room, with another club for the guest
  Gs.$('[data-duel-room]').click();Gs.$('[data-duel-league="il1"]').click();Gs.$('[data-duel-club="mhf"]').click();g.eval('BduelTick()');await until(()=>/בחר: מכבי חיפה/.test(H.$('#bduel').textContent)||h.eval('BDUEL.peer&&BDUEL.peer.key')==='mhf','the new choice reaches the host');
  h.eval('BduelTick()');await tick(20);assert.ok(H.$('[data-duel-go]'),'the host may start another');H.$('[data-duel-go]').click();await until(()=>hg.length===2&&gg.length===2,'the second match');assert.equal(hg[1].cfg.teams[1].name,'מכבי חיפה');assert.equal(gg[1].cfg.teams[0].name,'מכבי חיפה');assert.notEqual(hg[1].cfg.seed,undefined);
  // a start that is repeated (the first may be lost) opens nothing twice
  { const st=bus.sent.filter(m=>m.t==='start').pop();bus.inject(code,st);await tick(20);assert.equal(gg.length,2) }
  // ---- the guest leaves in the middle: the host's match goes on (his team plays by itself), the guest is back in the room
  gg[1].cfg.net.link.send({t:'rdy'});await until(()=>hg[1].got.length===1,'ready again');gg[1].score=[0,1];gg[1].cb.onQuit(gg[1].result());assert.match(Gs.$('.bduel-res h2').textContent,/המשחק הופסק/);assert.match(Gs.$('#bduel').textContent,/יצאת מהמשחק/);assert.deepEqual(Gs.run('BduelRecord()'),{w:0,d:0,l:1},'a match that was left is no result');
  await tick(20);assert.equal(hg[1].disposed,false,'the host plays on');g.eval('BduelTick()');await tick(20);assert.equal(gg.length,2,'and the guest is not pulled back in');
  hg[1].score=[3,0];hg[1].cb.onFull(hg[1].result());assert.deepEqual(H.run('BduelRecord()'),{w:2,d:0,l:0});
  // ---- the host leaves a match: the guest's game is closed and he is told
  g.eval('BduelTick()');await tick(20);h.eval('BduelTick()');H.$('[data-duel-go]').click();await until(()=>hg.length===3&&gg.length===3,'a third match');gg[2].cfg.net.link.send({t:'rdy'});await tick(20);
  hg[2].cb.onQuit(null);await until(()=>gg[2].disposed,'the guest is taken out');assert.match(Gs.$('#bduel').textContent,/המארח יצא מהמשחק/);assert.equal(H.$('.bduel-res'),null,'a match left before the whistle has no result');assert.match(H.$('#bduel').textContent,/יצאת מהמשחק/);
  // ---- a guest who comes back in the middle (his page was opened again from the link): the match is sent to him again
  g.eval('BduelTick()');await tick(20);h.eval('BduelTick()');H.$('[data-duel-go]').click();await until(()=>hg.length===4&&gg.length===4,'a fourth match');gg[3].cfg.net.link.send({t:'rdy'});await tick(20);
  g.eval('BduelClose()');await tick(20);assert.equal(h.eval('BDUEL.peerId'),null,'he said goodbye');assert.equal(hg[3].disposed,false);
  const g2=open('https://goal-m.com/beginner.html?live='+code,w=>{w.__duelNet=bus.factory(w)}),G2=tools(g2),gg2=standIn(g2);await until(()=>gg2.length===1,'the match reaches the phone that came back');assert.equal(gg2[0].cfg.net.role,'guest');assert.equal(gg2[0].cfg.teams[0].name,'מכבי חיפה');assert.equal(h.eval('BDUEL.peerId'),g2.eval('BDUEL.id'));
  gg2[0].cfg.net.link.send({t:'i',q:1});await until(()=>hg[3].got.some(m=>m.t==='i'),'and his thumbs count again');
  hg[3].score=[1,1];hg[3].cb.onFull(hg[3].result());gg2[0].score=[1,1];gg2[0].cb.onFull(gg2[0].result());assert.match(H.$('.bduel-res h2').textContent,/תיקו/);assert.deepEqual(G2.run('BduelRecord()'),{w:0,d:1,l:0});
  // ---- the host closes the room: the guest is told, and the career is the career it was
  H.$('[data-duel-close]').click();assert.equal(H.$('#bduel'),null);assert.equal(h.eval('BDUEL'),null);assert.equal(h.eval('SANDBOX'),false);assert.equal(h.eval('G.beginner.coach'),'דני');assert.equal(h.eval('me().id'),'hbs');assert.equal(h.eval('splashOpen()'),true,'back on the entry page');
  assert.equal(h.localStorage.getItem(BK),saved,'nothing of the career was written');h.eval('hideSplash();Bwrite();G=null;Bload()');assert.equal(h.eval('G.beginner.coach'),'דני','and it is written and read as before');assert.equal(h.eval('me().id'),'hbs');
  await until(()=>/המארח יצא מהחדר/.test(G2.$('#bduel').textContent),'the guest sees the room is empty');G2.$('[data-duel-close]').click();assert.equal(g2.eval('G'),null,'a phone with no career has none afterwards');
  // ---- the same club on both sides: the same men under other numbers, in two kits
  h.eval('BduelOpen({})');await until(()=>h.eval('BDUEL&&BDUEL.state')==='open','a new room');const code2=h.eval('BDUEL.code');assert.notEqual(code2,code);
  const g3=open('https://goal-m.com/beginner.html',w=>{w.__duelNet=bus.factory(w)}),G3=tools(g3),gg3=standIn(g3);
  // … reached by typing the code: he opened a room of his own first
  g3.eval('BduelOpen({back:true})');await until(()=>g3.eval('BDUEL&&BDUEL.state')==='open','his own room');assert.ok(G3.$('[data-duel-join]'));G3.$('[data-duel-league="es1"]').click();G3.$('[data-duel-club="eu0"]').click();
  G3.$('#bduelCode').value=' '+code2.toLowerCase()+' ';G3.$('[data-duel-join]').dispatchEvent(new g3.Event('submit',{bubbles:true,cancelable:true}));await until(()=>g3.eval('BDUEL&&!BDUEL.host&&BDUEL.state')==='joined','joined by code');assert.equal(g3.eval('BDUEL.code'),code2);assert.equal(g3.eval('BDUEL.my.key'),'eu0','the club he had chosen comes with him');assert.equal(g3.eval('BDUEL.back'),true);
  H.$('[data-duel-league="es1"]').click();H.$('[data-duel-club="eu0"]').click();await until(()=>h.eval('BDUEL.peer&&BDUEL.peer.key')==='eu0','both chose the same club');H.$('[data-duel-go]').click();await until(()=>hg.length===5&&gg3.length===1,'the mirror match');
  { const [a,b]=hg[4].cfg.teams;assert.equal(a.name,b.name);assert.notEqual(a.id,b.id);assert.ok(h.eval(`colDist(${JSON.stringify(a.kit)},${JSON.stringify(b.kit)})`)>=110,'two kits');const pa=new Set(a.players.map(p=>p.pid));assert.ok(b.players.every(p=>!pa.has(p.pid)),'no man is on both sides');
    assert.equal(JSON.stringify(a.players.map(p=>[p.name,p.at])),JSON.stringify(b.players.map(p=>[p.name,p.at])),'and they are the same men');assert.equal(JSON.stringify(gg3[0].cfg.teams[0]),JSON.stringify(b)) }
  hg[4].cb.onFull(hg[4].result());gg3[0].cb.onFull(gg3[0].result());
  // ---- what a guest lets in. Nothing from the channel is drawn as it came.
  { const T=JSON.parse(JSON.stringify(hg[4].cfg.teams)),clean=t=>JSON.parse(g3.eval(`JSON.stringify(BduelClean(${JSON.stringify(t)}))`));assert.equal(JSON.stringify(clean(T)),JSON.stringify(T),'an honest pair comes through as it was');
    const bad=JSON.parse(JSON.stringify(T));bad[0].kit='red;background:url(//x)';bad[0].name='<img src=x onerror=alert(1)>'+'א'.repeat(80);bad[0].players[3].at=[999,-5,'x',50,50,50];bad[0].players[3].number=1e9;bad[1].looks={[bad[1].players[0].pid]:{skin:'"><script>'}};
    const c=clean(bad);assert.equal(c[0].kit,'#2a5bd7','a colour that is not a colour is replaced');assert.equal(c[0].name.length,40);assert.deepEqual(c[0].players[3].at,[99,25,50,50,50,50]);assert.equal(c[0].players[3].number,99);assert.deepEqual(c[1].looks,{});
    for(const f of [t=>{t[0].players.pop()},t=>{t[0].players[1].pid='7'},t=>{t[0].players[1].pid=t[0].players[2].pid},t=>{t[1].players[5].slot='GK'},t=>{t[1].players[0].slot='ST'},t=>{t[1].players[2].at=[1,2,3]},t=>{t.pop()},t=>{t[0]=null}]){const b2=JSON.parse(JSON.stringify(T));f(b2);assert.equal(clean(b2),null,'a pair that is not two elevens is refused')}
    // a start that is refused opens nothing and says so
    G3.$('[data-duel-room]')&&G3.$('[data-duel-room]').click();const n0=gg3.length;bus.inject(code2,{v:1,f:h.eval('BDUEL.id'),to:g3.eval('BDUEL.id'),t:'start',n:99,teams:[T[0]],half:120});await tick(20);assert.equal(gg3.length,n0);assert.match(G3.$('#bduel').textContent,/גרסה אחרת של המשחק/) }
  // ---- every club of the catalogue can take the pitch, and is let in by the other phone as it was built
  { const res=H.run(`(()=>{const out={n:0,bad:[]};for(const c of BcatBase())if(!c.cup)for(const l of c.leagues)for(const x of l.clubs){out.n++;try{const club=BduelClub(x.key);if(!club){out.bad.push(x.key+': no club');continue}const t=BduelTeam(club,{fill:x.c1,stroke:x.c2||'#ffffff'},false);t.gkKit='#f2c230';const t2=BduelTeam(club,{fill:'#111',stroke:'#fff'},true);t2.gkKit='#29a985';const c2=BduelClean([t,t2]);if(!c2)out.bad.push(x.key+': refused');else if(JSON.stringify(c2)!==JSON.stringify([t,t2]))out.bad.push(x.key+': changed')}catch(e){out.bad.push(x.key+': '+e.message)}}return out})()`);
    assert.ok(res.n>=150,'the whole catalogue ('+res.n+')');assert.deepEqual(res.bad,[],'every club') }
  // the eleven is the duel's own: 4-3-3, a goalkeeper in goal whatever the squad is like, and nobody made way for anybody over a passport
  { const r=H.run(`(()=>{const out={n:0,noGk:[],twoGk:[],shape:[],moved:0,rule:[]};for(const c of BcatBase())if(!c.cup)for(const l of c.leagues)for(const x of l.clubs){const club=BduelClub(x.key);if(!club)continue;out.n++;const xi=BduelXI(club),slots=xi.map(e=>e.slot).join(),gk=xi.find(e=>e.slot==='GK');
      if(slots!=='GK,DF,DF,DF,DF,MF,MF,MF,FW,FW,FW')out.shape.push(x.key);if(!gk||gk.p.pos!=='GK')out.noGk.push(x.key);if(xi.filter(e=>e.p.pos==='GK').length>1&&club.players.filter(p=>p.pos!=='GK').length>=10)out.twoGk.push(x.key);
      const best=pos=>club.players.filter(p=>p.pos===pos).sort((a,b)=>b.ovr-a.ovr)[0];for(const pos of ['GK','DF','MF','FW']){const b=best(pos);if(b&&!xi.some(e=>e.p===b))out.rule.push(x.key+' '+pos)}
      const t=BduelTeam(club,{fill:'#111',stroke:'#fff'},false);xi.forEach((e,i)=>{if(e.slot!==e.p.pos){out.moved++;const want=attrs(e.p).map(v=>clamp(Math.round(v-4),25,99));if(e.slot!=='GK'&&e.p.pos!=='GK'&&JSON.stringify(t.players[i].at)!==JSON.stringify(want))out.rule.push(x.key+' moved')}})}return out})()`);
    assert.deepEqual(r.shape,[],'4-3-3 everywhere');assert.deepEqual(r.noGk,[],'a goalkeeper in every goal');assert.deepEqual(r.twoGk,[],'and one only');assert.deepEqual(r.rule,[],'the best man of every line plays, and a man out of his line pays the game\'s four points');assert.ok(r.moved>0,'some squads have a line too short ('+r.moved+' men out of their line in '+r.n+' clubs)') }
  H.$('[data-duel-close]').click();G3.$('[data-duel-close]').click();assert.equal(g3.eval('splashOpen()'),true);assert.equal(h.eval('G.beginner.coach'),'דני');assert.equal(h.localStorage.getItem(BK)!==null,true);
  // a live match of the career keeps the room shut
  h.eval('Bplay()');assert.equal(h.eval('BduelOpen({})'),false);assert.equal(h.eval('BDUEL'),null);
  console.log('beginner duel: the way in, the invitation, league and club, two elevens at their real strength on both phones, the link, results and the record, leaving and coming back, a third phone, what a guest lets in, every club of the catalogue, the career untouched');
}
main().then(()=>{console.log('errors',JSON.stringify(errors))},e=>{console.error(e);console.log('errors',JSON.stringify([String(e&&e.message||e)].concat(errors)));process.exitCode=1}).finally(()=>{for(const w of wins){try{w.close()}catch(e){}}});
