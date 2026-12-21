// Beginner career: the match the coach plays himself (src/beginner/play.js, the bridge to assets/play/).
// jsdom cannot load the game's module, so the game here is a stand-in that records what it was given and lets the suite
// say what happened on the pitch. What is checked is the bridge: the way in, the two elevens it hands over, what it writes
// into the career's match, and that the ordinary end of a match takes it from there.
const assert=require('node:assert/strict');const fs=require('fs');const path=require('path');const {JSDOM,VirtualConsole}=require('jsdom');
const root=path.join(__dirname,'..');const errors=[];const vc=new VirtualConsole();vc.on('jsdomError',e=>{if(e.type==='unhandled exception')errors.push(e.message)});
const w=new JSDOM(fs.readFileSync(path.join(root,'beginner.html'),'utf8'),{url:'https://play.test/beginner.html',runScripts:'dangerously',pretendToBeVisual:true,storageQuota:3e7,virtualConsole:vc,
  beforeParse(w){w.__noExtras=1;w.__noInjStop=1;w.__ilmNoSplash=1;w.__noWindow=1;w.__noEnv=1;w.__noHalf=1;w.__noBids=1;w.__noStrain=1;w.__noBook=1;w.matchMedia=()=>({matches:true});w.scrollTo=()=>{}}}).window;
const $=s=>w.document.querySelector(s),$$=s=>[...w.document.querySelectorAll(s)];const run=code=>JSON.parse(w.eval(`JSON.stringify(${code})`));
const quiet=()=>w.eval("(()=>{Bstate().paperPop=[];try{closeFrontPage(true)}catch(e){}try{closeReveal(true)}catch(e){}document.getElementById('bpack')?.remove();document.querySelector('.bdialog')?.remove()})()");
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(test,what,ms=15000)=>{const t0=Date.now();while(!test()){if(Date.now()-t0>ms)throw new Error('timed out waiting for '+what);await wait(10)}};
/* the stand-in: createGame(host,cfg,cb) */
const games=[];w.__playFactory=(host,cfg,cb)=>{const g={cfg,cb,disposed:false,dispose(){g.disposed=true},view:()=>'test',error:null};games.push(g);return g};
async function main(){
  w.eval("Bcreate('mta',{name:'בדיקה',league:'il1'})");quiet();
  // ---- the way in: "משחק חי", beside the whistle in the bar at the foot of the window (it was a card of its own above the bar)
  const s0=w.eval('JSON.stringify(Bstate())');w.eval('Bprematch()');const btn=$('.bdialog .bdock [data-action="play-self"]');assert.ok(btn,'the button is in the bar before the whistle');assert.match(btn.textContent,/משחק חי/);assert.match(btn.getAttribute('aria-label'),/לשחק את המשחק בעצמך/);
  assert.equal($$('.bdialog .bdock .bbtn').map(x=>x.dataset.action).join(),'play,play-self,edit-lineup','the whistle, the live match, the line-up');assert.ok($('.bdialog .bdock').classList.contains('three'));assert.equal($('.bdialog .bself-row'),null,'no card of its own any more');
  assert.equal($('.bdialog .bdock [data-action="edit-lineup"]').getAttribute('aria-label'),'עריכת ההרכב');assert.equal(w.eval('JSON.stringify(Bstate())'),s0,'drawing the window changes nothing');
  { const css=fs.readFileSync(path.join(root,'beginner.html'),'utf8');assert.match(css,/\.bdialog \.bdock\.three \.bbtn\.primary\{flex:1\.3 1 0;font-size:14\.5px/,'the whistle is no longer the whole bar');assert.match(css,/\.bdock\.three \.bbtn\.bself-btn\{[^}]*border:2px solid #00FF9D/) }
  w.__noPlay=1;w.eval('Bprematch()');assert.equal($('.bdialog [data-action="play-self"]'),null);assert.equal($$('.bdialog .bdock .bbtn').map(x=>x.dataset.action).join(),'play,edit-lineup');assert.match($('.bdialog .bdock [data-action="edit-lineup"]').textContent,/עריכת ההרכב/,'two buttons keep the long name');w.__noPlay=0;w.eval('Bprematch()');
  const pair=run('Bnext()'),home=pair[0]===run('G.me'),oppId=pair[home?1:0];
  $('.bdialog [data-action="play-self"]').click();await wait(30);
  assert.equal(games.length,1,'the game was opened');assert.equal($('.bdialog'),null,'and the window closed');assert.ok(w.document.body.classList.contains('bself-on'));assert.equal(run('Bstate().live.self'),true);assert.equal(run('document.body.dataset.btab')==='live',false,'the broadcast was not started');
  // ---- what the game is given: the two elevens of the career's own match
  const g=games[0],T=g.cfg.teams,M=()=>run('Bstate().live.M');assert.equal(T.length,2);assert.equal(g.cfg.human,0);assert.equal(T[0].id,run('G.me'),'his club is the side he plays');assert.equal(T[1].id,oppId);assert.equal(g.cfg.kickoff,home?0:1,'the home side kicks off');
  for(const t of T){assert.equal(t.players.length,11);assert.equal(t.players.filter(p=>p.slot==='GK').length,1);assert.equal(t.players[0].slot,'GK');assert.ok(/^#[0-9a-f]{6}$/i.test(t.kit)&&/^#[0-9a-f]{6}$/i.test(t.gkKit));
    for(const p of t.players){assert.ok(p.name&&p.short&&p.number>0);assert.equal(p.at.length,6);assert.ok(p.at.every(v=>v>=25&&v<=99));assert.ok(p.fit>=35&&p.fit<=100)}assert.equal(new Set(t.players.map(p=>p.number)).size,11,'eleven shirt numbers')}
  const ids=a=>JSON.stringify(Array.from(a).sort((x,y)=>x-y));   // arrays of the page are another realm's arrays: compared as text
  assert.equal(ids(T[0].players.map(p=>p.pid)),ids(M().xi[run('G.me')].map(e=>e.pid)),'exactly the eleven the match has');assert.equal(ids(T[1].players.map(p=>p.pid)),ids(M().xi[oppId].map(e=>e.pid)));
  assert.ok(run(`colDist(${JSON.stringify(T[0].kit)},${JSON.stringify(T[1].kit)})`)>=100,'two kits that can be told apart');assert.ok(run(`Math.min(colDist(${JSON.stringify(T[0].gkKit)},${JSON.stringify(T[0].kit)}),colDist(${JSON.stringify(T[0].gkKit)},${JSON.stringify(T[1].kit)}))`)>60,'and a keeper in neither');
  const real=run(`(()=>{const c=me(),p=c.players.find(p=>p.id===${T[0].players[5].pid});return {name:fullName(p),at:attrs(p),ovr:p.ovr}})()`);assert.equal(T[0].players[5].name,real.name);assert.ok(Math.abs(T[0].players[5].at[0]-real.at[0])<=3+Math.abs(Math.round(g.cfg.gap*.25)),'his own attributes, moved a little by form and morale and by the half of the gap that is taken out');
  // ---- nobody chooses a level: how hard it is follows the two elevens
  assert.equal(g.cfg.level,undefined,'no level is handed over');assert.equal(g.cfg.pace,.9);assert.ok(g.cfg.assist>=.45&&g.cfg.assist<=.95,'help for the hands: '+g.cfg.assist);assert.ok(g.cfg.vs.includes(run(`club(${JSON.stringify(oppId)}).name`)),'the panel says who the opponent is');assert.match(g.cfg.vs,/אין רמה לבחור: הקושי הוא היריבה/);
  { const mk=(lvl,name)=>({name,lvl,players:Array.from({length:11},(_,i)=>({at:[lvl,lvl,lvl,lvl,lvl,lvl]}))}),L=(a,b)=>{w.__a=mk(a,'אנחנו');w.__b=mk(b,'הם');const r=run('BselfLevel(__a,__b)');return {r,a:run('__a.players[3].at[0]'),b:run('__b.players[3].at[0]')}};
    const eq=L(64,64),weak=L(64,52),bitWeak=L(64,60),strong=L(64,76),bitStrong=L(64,68),low=L(50,50),top=L(78,78);
    assert.equal(eq.r.assist,.68);assert.deepEqual([eq.a,eq.b],[64,64]);assert.match(eq.r.vs,/הם ברמה שלכם/);
    assert.ok(weak.r.assist>bitWeak.r.assist&&bitWeak.r.assist>eq.r.assist&&eq.r.assist>bitStrong.r.assist&&bitStrong.r.assist>strong.r.assist,'the weaker the opponent, the more help: '+[weak,bitWeak,eq,bitStrong,strong].map(x=>x.r.assist));
    assert.ok(low.r.assist>eq.r.assist&&eq.r.assist>top.r.assist,'and a weaker league is easier than a stronger one at the same gap: '+[low.r.assist,eq.r.assist,top.r.assist]);
    assert.match(weak.r.vs,/הם חלשה מכם<\/b> · יהיה קל יותר מהרגיל/);assert.match(bitWeak.r.vs,/קצת יותר חלשה מכם/);assert.match(bitStrong.r.vs,/קצת יותר חזקה מכם/);assert.match(strong.r.vs,/הם חזקה מכם<\/b> · יהיה קשה יותר מהרגיל/);
    assert.deepEqual([weak.a,weak.b],[61,55],'half of the gap between the two elevens is taken out before they go on');assert.deepEqual([strong.a,strong.b],[67,73]);assert.equal(weak.r.gap,-12);
    for(const x of [weak,strong,low,top])assert.ok(x.r.assist>=.45&&x.r.assist<=.95) }
  // a tired man has shorter legs on the pitch too: the fitness he arrives with is handed over
  w.eval('Bstate().playLevel=2');g.cb.onStart({half:120});assert.equal(run('Bstate().playLen'),120,'the length he chose is remembered');assert.equal(run('Bstate().playLevel===undefined'),true,'and a level saved by an older build is dropped');
  // ---- what happens on the pitch is written into the match in the engine's own words
  const mine=T[0],opp=T[1],fw=mine.players.filter(p=>p.slot==='FW')[0],mf=mine.players.filter(p=>p.slot==='MF')[0],S=(shots,sot,passes,corners,poss)=>({stat:{shots,sot,passes,corners,poss}});
  g.cb.onEvent({type:'minute',minute:1,m:1},S([0,0],[0,0],[2,1],[0,0],[3,1]));assert.equal(M().m,1);
  g.cb.onEvent({type:'shot',sub:'save',team:1,pid:opp.players[9].pid,gk:mine.players[0].pid,gkTeam:0,m:7,fx:-36,fy:4},S([0,1],[0,1],[9,7],[0,0],[14,10]));
  let m=M();const sv=m.ev.find(e=>e.t==='shot');assert.ok(sv&&sv.sub==='save'&&sv.team===oppId&&sv.gk===mine.players[0].pid&&sv.played);assert.equal(m.shots[oppId],1);assert.equal(m.sot[oppId],1);assert.equal(m.ps[run('G.me')][mine.players[0].pid].sv,1,'the save is the keeper\'s');assert.ok(sv.x>=55&&sv.x<=104&&sv.xg>0,'in the engine\'s own picture of the pitch');
  g.cb.onEvent({type:'corner',team:0,m:12},S([1,1],[0,1],[14,9],[1,0],[30,18]));
  g.cb.onEvent({type:'goal',team:0,pid:fw.pid,asst:mf.pid,og:null,score:[1,0],m:23,fx:41,fy:-3,y:1},S([2,1],[1,1],[20,12],[1,0],[50,30]));
  m=M();const goal=m.ev.find(e=>e.t==='goal');assert.ok(goal);assert.equal(goal.team,run('G.me'));assert.equal(goal.pid,fw.pid);assert.equal(goal.asst,mf.pid);assert.equal(goal.m,23);assert.equal(goal.name,run(`fullName(me().players.find(p=>p.id===${fw.pid}))`));
  assert.deepEqual([home?m.gh:m.ga,home?m.ga:m.gh],[1,0]);assert.equal(m.ps[run('G.me')][fw.pid].g,1);assert.equal(m.ps[run('G.me')][mf.pid].a,1);assert.equal(m.corners[run('G.me')],1);assert.equal(m.shots[run('G.me')],2);assert.ok(Array.isArray(goal.path)&&goal.path.length===2);
  g.cb.onEvent({type:'goal',team:1,pid:null,asst:null,og:mine.players[2].pid,score:[1,1],m:40,fx:-50,fy:0},S([2,2],[1,1],[30,22],[1,0],[70,50]));m=M();assert.deepEqual([home?m.gh:m.ga,home?m.ga:m.gh],[1,1]);assert.equal(m.ev.filter(e=>e.t==='goal')[1].own,true,'an own goal is nobody\'s goal');
  // ---- the laws: a card, a second yellow and a penalty are the engine's own yellow, red and penmiss
  { const bad=opp.players[2],st=opp.players[9],xi=()=>M().xi[oppId];assert.equal(xi().length,11);
    g.cb.onEvent({type:'foul',team:1,pid:bad.pid,on:fw.pid,onTeam:0,m:41,x:10,y:0});g.cb.onEvent({type:'card',team:1,pid:bad.pid,kind:'yel',second:false,m:41});
    m=M();const y=m.ev.filter(e=>e.t==='yellow');assert.equal(y.length,1);assert.ok(y[0].team===oppId&&y[0].pid===bad.pid&&y[0].m===41&&y[0].played);assert.equal(xi().find(e=>e.pid===bad.pid).yel,1,'counted on his place in the eleven');assert.equal(xi().length,11);
    assert.equal(m.ev.filter(e=>e.t==='foul').length,0,'a foul has no word in the engine and is not written');
    g.cb.onEvent({type:'card',team:1,pid:bad.pid,kind:'yel',second:true,m:43});g.cb.onEvent({type:'card',team:1,pid:bad.pid,kind:'red',second:true,m:43});g.cb.onEvent({type:'off',team:1,pid:bad.pid,m:43});
    m=M();assert.equal(m.ev.filter(e=>e.t==='yellow').length,1,'a second yellow is told as the red it is');const rd=m.ev.filter(e=>e.t==='red');assert.equal(rd.length,1);assert.ok(rd[0].pid===bad.pid&&rd[0].team===oppId&&rd[0].m===43);
    assert.equal(xi().length,10,'he is out of the eleven');assert.ok(!xi().some(e=>e.pid===bad.pid));assert.ok(run(`club(${JSON.stringify(oppId)}).players.find(p=>p.id===${bad.pid}).susp`)>=1,'and misses the next match');assert.ok(m.mins[oppId][bad.pid]>=0);
    g.cb.onEvent({type:'penalty',team:1,by:mine.players[3].pid,on:st.pid,m:44});g.cb.onEvent({type:'shot',sub:'save',pen:true,team:1,pid:st.pid,gk:mine.players[0].pid,gkTeam:0,m:44,fx:-41.5,fy:0},S([2,3],[1,2],[30,22],[1,0],[70,50]));
    m=M();const pm=m.ev.find(e=>e.t==='penmiss');assert.ok(pm&&pm.team===oppId&&pm.pid===st.pid&&pm.how==='save'&&pm.gk===mine.players[0].pid&&pm.played,'a penalty saved');assert.equal(m.ps[run('G.me')][mine.players[0].pid].sv,2);assert.deepEqual([home?m.gh:m.ga,home?m.ga:m.gh],[1,1]);
    const pg=run(`(()=>{const M=JSON.parse(JSON.stringify(Bstate().live.M)),n=M.gh+M.ga;BselfEvent(M,{type:'goal',team:0,pid:${fw.pid},asst:${mf.pid},pen:true,m:44,fx:41.5,fy:0},null);const e=M.ev[M.ev.length-1];return {t:e.t,xg:e.xg,asst:e.asst==null,pid:e.pid,up:M.gh+M.ga-n}})()`);
    assert.deepEqual(pg,{t:'pen',xg:.76,asst:true,pid:fw.pid,up:1},'and a penalty scored is the engine\'s pen');
    const kp=run(`(()=>{const M=JSON.parse(JSON.stringify(Bstate().live.M));BselfEvent(M,{type:'keeper',team:1,pid:${opp.players[5].pid},m:44},null);return M.xi[${JSON.stringify(oppId)}].find(e=>e.pid===${opp.players[5].pid}).slot})()`);assert.equal(kp,'GK','whoever takes the gloves is the eleven\'s keeper') }
  // ---- a penalty of a played match is taken in Penalty Hero 2 (pk.js; the frame is a stand-in here): the match asks, the
  //      frame is told who kicks, who keeps and in which colours — the men and the colours of the pitch — and how the kick
  //      ended goes back; nothing is written until the match says so
  { assert.equal(typeof g.cb.onPenalty,'function','the match is told to ask outside');assert.equal(typeof g.cb.onPenaltySoon,'function');
    const net={sent:[],on:null};w.__pkNet=on=>{net.on=on;return {send:m=>net.sent.push(JSON.parse(JSON.stringify(m))),kill(){}}};const say=m=>net.on(Object.assign({src:'goalasso-pk',v:1},m)),last=()=>net.sent[net.sent.length-1];
    w.__pkInfo={dir:'ph-9447dd3',version:'2.29.0',warm:[]};await w.eval('BpkProbe()');assert.equal(run('BPK.info.dir'),'ph-9447dd3');
    const n0=M().ev.length,sc0=[M().gh,M().ga];let ans=null;
    g.cb.onPenaltySoon({team:0});assert.ok(net.on,'the frame is made with the whistle');say({t:'ready'});assert.equal(last().t,'warm');
    g.cb.onPenalty({team:0,pid:fw.pid,gk:opp.players[0].pid,minute:44,score:[1,1]},(out,how)=>{ans=[out,how]});const k=last();assert.equal(k.t,'kick');assert.equal($('#penGame'),null,'the game\'s own penalty game is not opened');
    assert.equal(k.mode,'kick','his side\'s penalty is his kick');assert.equal(k.taker.name,run(`fullName(me().players.find(p=>p.id===${fw.pid}))`));assert.equal(k.taker.no,fw.number,'the number he wears on the pitch');assert.equal(k.taker.pid,String(fw.pid));
    assert.equal(k.taker.shot,run(`Math.round(penShootSkill(me().players.find(p=>p.id===${fw.pid})))`));assert.equal(k.keeper.name,run(`fullName(club(${JSON.stringify(oppId)}).players.find(p=>p.id===${opp.players[0].pid}))`));assert.equal(k.keeper.no,opp.players[0].number);
    assert.equal(k.keeper.keep,run(`Math.round(penKeepSkill(club(${JSON.stringify(oppId)}).players.find(p=>p.id===${opp.players[0].pid})))`));assert.equal(k.kits.kit,T[0].kit);assert.equal(k.kits.oppKit,T[1].kit);assert.equal(k.kits.gkKit,T[1].gkKit,'in the colours the match is played in');
    const idOf=code=>run(`(c=>({name:c.name,short:c.short||c.name,c1:c.c1,c2:c.c2}))(${code})`),mc=idOf('me()'),oc=idOf(`club(${JSON.stringify(oppId)})`);
    assert.deepEqual(k.clubs,{taker:Object.assign({},mc,{goals:1}),keeper:Object.assign({},oc,{goals:1})},'each club by its full name, its short one and its own two colours (Penalty Hero draws a club\'s crest from them), and the match\'s score');
    assert.ok(mc.name&&/^#[0-9a-f]{6}$/i.test(mc.c1)&&/^#[0-9a-f]{6}$/i.test(oc.c2),'which the game has for every club');assert.equal(k.me,'בדיקה','and the coach by the name he gave');
    assert.equal(run("(n=>{const b=Bstate(),was=b.coach;b.coach=n;const r=BselfPkMe();b.coach=was;return r})('המאמן')"),'','a coach who gave no name is not called "the coach"');assert.equal(k.minute,44);assert.equal(k.party,false,'the squad\'s celebration is the match\'s own');assert.deepEqual([k.timeKick,k.timeDive],[12000,7000]);
    assert.equal(ans,null,'the match waits');say({t:'shown',id:k.id});say({t:'result',id:k.id,out:'goal',how:'goal',auto:false});assert.equal(ans,null);say({t:'done',id:k.id,out:'goal',how:'goal'});
    assert.deepEqual(ans,['goal','goal']);assert.equal(M().penMine,1,'a penalty he scored with his own hand is counted');assert.equal(M().ev.length,n0,'the frame writes nothing itself');assert.deepEqual([M().gh,M().ga],sc0);
    // against him: his keeper's dive, and the man in goal is whoever the match says stands there
    ans=null;g.cb.onPenalty({team:1,pid:opp.players[9].pid,gk:mine.players[4].pid,minute:44,score:[1,1]},(out,how)=>{ans=[out,how]});say({t:'ready'});const k2=last();assert.equal(k2.mode,'keep');assert.equal(k2.kits.kit,T[1].kit);assert.equal(k2.kits.gkKit,T[0].gkKit);
    assert.equal(k2.keeper.name,run(`fullName(me().players.find(p=>p.id===${mine.players[4].pid}))`),'an outfield man who took the gloves');assert.equal(k2.keeper.keep,40);assert.deepEqual([k2.clubs.taker.name,k2.clubs.keeper.name],[oc.name,mc.name],'the other side kicks, his club keeps');
    say({t:'shown',id:k2.id});say({t:'result',id:k2.id,out:'miss',how:'save',auto:false});say({t:'done',id:k2.id,out:'miss',how:'save'});assert.deepEqual(ans,['miss','save']);assert.equal(M().penSaved,1);
    ans=null;g.cb.onPenalty({team:1,pid:opp.players[9].pid,gk:mine.players[0].pid,minute:44,score:[1,1]},(out,how)=>{ans=[out,how]});say({t:'ready'});const k3=last();say({t:'shown',id:k3.id});say({t:'result',id:k3.id,out:'miss',how:'save',auto:true});say({t:'done',id:k3.id});
    assert.deepEqual(ans,['miss','save']);assert.equal(M().penSaved,1,'a dive the clock made for him is not his save');
    // the stand answered the kick when it happened: the match does not say it a second time
    { const heard=run(`(()=>{const M=JSON.parse(JSON.stringify(Bstate().live.M)),goal=CROWD.goal,calls=[];CROWD.goal=()=>{calls.push('goal')};try{BselfPkHeard=true;BselfEvent(M,{type:'goal',team:0,pid:${fw.pid},pen:true,m:44},null);BselfEvent(M,{type:'goal',team:0,pid:${fw.pid},pen:true,m:44},null)}finally{CROWD.goal=goal}return calls.length})()`);assert.equal(heard,1,'once, for the penalty that was not taken there') }
    // a frame that gives up before the kick is on the screen: the penalty goes back to the pitch, and a line says so and why
    { const note=()=>$('.bpk-note')?.textContent||null,clear=()=>$$('.bpk-note').forEach(n=>n.remove());
      ans=null;g.cb.onPenalty({team:0,pid:fw.pid,gk:opp.players[0].pid,minute:44,score:[1,1]},(out,how)=>{ans=[out,how]});say({t:'ready'});assert.equal(ans,null);say({t:'fail',why:'the film did not load'});
      assert.deepEqual(ans,['here',undefined],'the match is told to take it itself');assert.equal($('#penGame'),null,'and no other penalty game is opened in its place');
      assert.match(note(),/Penalty Hero לא נטען הפעם.*שגיאה בטעינה · הפנדל נבעט במגרש/);assert.equal(M().penMine,1,'nothing is counted for a kick that was not taken there');
      // on an upright phone the match lies on its side, and so does the line
      clear();w.eval('BPK.bad=0;BPK.badAt=0');const size=[w.innerWidth,w.innerHeight];w.innerWidth=390;w.innerHeight=844;
      ans=null;g.cb.onPenalty({team:1,pid:opp.players[9].pid,gk:mine.players[0].pid,minute:44,score:[1,1]},(out,how)=>{ans=[out,how]});say({t:'ready'});say({t:'fail',why:'again'});
      assert.deepEqual(ans,['here',undefined]);assert.ok($('.bpk-note').classList.contains('rot'));assert.equal($('.bpk-note').style.transform,'translateX(390px) rotate(90deg)');[w.innerWidth,w.innerHeight]=size;clear();
      w.__pkNet=undefined;w.__pkInfo=null;w.eval("BPK.info=null;BPK.bad=0;BPK.badAt=0;BPK.told=false;BPK.pend=''") } }
  // ---- where no release of Penalty Hero is staged (this tree, a build without the deploy): every such penalty is the
  //      pitch's own, as penalties were before, and why is said once
  { const n0=M().ev.length,sc0=[M().gh,M().ga],note=()=>$('.bpk-note')?.textContent||null;let ans=null;
    g.cb.onPenalty({team:0,pid:fw.pid,gk:opp.players[0].pid,minute:44,score:[1,1]},(out,how)=>{ans=[out,how]});
    assert.deepEqual(ans,['here',undefined],'at once');assert.equal($('#penGame'),null);assert.equal($('iframe.bpk'),null);assert.match(note(),/לא נמצא באתר · הפנדל נבעט במגרש/);$$('.bpk-note').forEach(n=>n.remove());
    ans=null;g.cb.onPenalty({team:1,pid:opp.players[9].pid,gk:mine.players[0].pid,minute:44,score:[1,1]},(out,how)=>{ans=[out,how]});assert.deepEqual(ans,['here',undefined]);assert.equal(note(),null,'once a visit');
    assert.equal(M().ev.length,n0,'nothing is written but what the match then says');assert.deepEqual([M().gh,M().ga],sc0);
    assert.doesNotMatch(fs.readFileSync(path.join(root,'beginner.html'),'utf8'),/body\.bself-on \.pg/,'the game\'s own penalty game has no place over a played match any more');
    // a man the match names and the career does not know is not a reason to hang
    ans=null;g.cb.onPenalty({team:0,pid:-5,gk:null,minute:44,score:[1,1]},(out,how)=>{ans=[out,how]});assert.deepEqual(ans,['here',undefined],'the pitch takes it: the match knows its own man');assert.equal($('#penGame'),null) }
  for(let k=2;k<=45;k++)g.cb.onEvent({type:'minute',minute:k,m:k},S([2,2],[1,1],[30+k,22],[1,0],[70+k*2,50+k]));g.cb.onEvent({type:'half',m:45,score:[1,1]});
  m=M();assert.equal(m.m,45);assert.equal(run('Bstate().live.half'),true);assert.ok(m.poss[run('G.me')]>m.poss[oppId]&&Math.abs(m.poss[run('G.me')]+m.poss[oppId]-45)<.01,'possession, a minute at a time');assert.equal(m.done,false);
  assert.equal(run('JSON.parse(localStorage.getItem(BK)).G.beginner.live.M.m'),45,'the match is in the save at the break');
  g.cb.onEvent({type:'goal',team:0,pid:fw.pid,asst:null,og:null,score:[2,1],m:77,fx:44,fy:2},S([5,3],[3,1],[80,50],[2,1],[200,150]));
  for(let k=46;k<=90;k++)g.cb.onEvent({type:'minute',minute:k,m:k},S([5,3],[3,1],[80,50],[2,1],[200+k,150+k]));g.cb.onEvent({type:'full',m:90,score:[2,1]});
  // ---- the whistle: the ordinary end of a match
  const r0=run('Bstate().round'),p0=run('[me().P,me().pts]');g.cb.onFull();await wait(30);
  assert.equal(g.disposed,true);assert.ok(!w.document.body.classList.contains('bself-on'));assert.equal(run('!!Bstate().live'),false);assert.equal(run('Bstate().round'),r0+1,'the round was played');assert.deepEqual(run('[me().P,me().pts,me().GF,me().GA]'),[p0[0]+1,p0[1]+3,2,1],'and counted in the table');
  assert.ok($('.bdialog .bresult'),'the result window');assert.match($('.bdialog .bresult').textContent,new RegExp(run(`fullName(me().players.find(p=>p.id===${fw.pid}))`)),'with who scored');assert.ok($$('.bdialog .bratings li').length>=21,'and the ratings of both sides');assert.match($('.bdialog .bresult').textContent,/🟥/,'with the red card');
  assert.equal(run(`Bstate().playerStats[${fw.pid}].goals`),2);assert.equal(run(`Bstate().playerStats[${mf.pid}].assists`),1);assert.equal(run('Bstate().played'),1);assert.deepEqual(run('Bstate().last'),{h:pair[0],a:pair[1],gh:home?2:1,ga:home?1:2});
  assert.ok(run(`me().players.find(p=>p.id===${fw.pid}).fit`)<=100);quiet();
  // ---- left in the middle: the engine plays the rest and he watches
  w.eval('Bprematch()');$('.bdialog [data-action="play-self"]').click();await wait(30);assert.equal(games.length,2);const g2=games[1];assert.equal(g2.cfg.half,120,'the length he chose last time');assert.equal(g2.cfg.level,undefined);
  assert.equal(typeof g2.cb.onPenalty,'function');
  for(let k=1;k<=30;k++)g2.cb.onEvent({type:'minute',minute:k,m:k},S([1,0],[0,0],[k,k],[0,0],[k,k]));g2.cb.onQuit();await wait(30);
  assert.equal(g2.disposed,true);assert.equal(run('Bstate().live.self'),false);assert.equal(run('Bstate().live.M.m'),30,'from the minute he left it');assert.equal(run('document.body.dataset.btab'),'live','the broadcast took over');
  w.eval('BstopBroadcast();for(let i=0;i<200&&Bstate().live;i++)Btick(true)');assert.equal(run('!!Bstate().live'),false);assert.equal(run('Bstate().round'),r0+2,'and the match ends as any match');quiet();
  // ---- a game that does not load: the match is watched, and he is told
  w.__playFactory=null;w.eval('Bprematch()');$('.bdialog [data-action="play-self"]').click();await wait(120);
  assert.equal(run('Bstate().live.self'),false);assert.equal(run('document.body.dataset.btab'),'live');assert.match($('.bdialog')?$('.bdialog').textContent:'',/המשחק לא נטען/);quiet();w.eval('BstopBroadcast();for(let i=0;i<200&&Bstate().live;i++)Btick(true)');quiet();
  // ---- a match that is already running is not offered again, nor is the daily challenge
  // ---- with the penalty game switched off in the settings, a penalty stays on the pitch
  w.__playFactory=(host,cfg,cb)=>{const x={cfg,cb,dispose(){x.disposed=true}};games.push(x);return x};w.eval('G.penGame=false;Bprematch()');$('.bdialog [data-action="play-self"]').click();await wait(30);{const g3=games[games.length-1];assert.equal(g3.cb.onPenalty,undefined,'nothing to ask');g3.cb.onQuit();await wait(30);w.eval('delete G.penGame;BstopBroadcast();for(let i=0;i<200&&Bstate().live;i++)Btick(true)');quiet()}
  w.__playFactory=(host,cfg,cb)=>{const x={cfg,cb,dispose(){x.disposed=true}};games.push(x);return x};w.eval('Bplay()');assert.equal(w.eval('BselfButtonHTML()'),'','not while a match is on');w.eval('BstopBroadcast();for(let i=0;i<200&&Bstate().live;i++)Btick(true)');quiet();
  console.log('beginner play: the way in, the two elevens handed over, goals, saves, corners and possession written into the match, cards, a sending-off and penalties as the engine tells them, a penalty taken in Penalty Hero 2 (a stand-in for its frame) and handed back to the pitch where that could not take it, the whistle and the table, a match left in the middle, a game that does not load passed; errors',errors);
}
main().catch(e=>{console.error(e);process.exit(1)}).finally(()=>w.close());
