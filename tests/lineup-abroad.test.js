// The limit on foreigners is the Israeli leagues' rule (src/js/06-lineup.js: bestXI, autoLineupFor, fixedLineup, xiLimited).
// It used to be applied to every club. At a club abroad everybody but an Israeli is "foreign", so its weakest man made way
// for an Israeli on its bench whatever his place: Crystal Palace's goalkeeper for a defender, and the side played every
// match with nobody in goal (found by the walk through the whole catalogue in tests/beginner-duel.test.js).
// Held here: no club abroad loses a man over a passport, every eleven of the catalogue has one goalkeeper and he is in goal,
// the Israeli clubs are still held to six foreigners, and where the rule holds the goal changes hands between goalkeepers only.
const assert=require('node:assert/strict');const fs=require('fs');const path=require('path');const {JSDOM,VirtualConsole}=require('jsdom');
const root=path.join(__dirname,'..');const errors=[],wins=[];
const open=(file,url)=>{const vc=new VirtualConsole();vc.on('jsdomError',e=>{if(e.type==='unhandled exception')errors.push(e.message)});
  const w=new JSDOM(fs.readFileSync(path.join(root,file),'utf8'),{url,runScripts:'dangerously',pretendToBeVisual:true,storageQuota:3e7,virtualConsole:vc,
    beforeParse(w){w.__ilmNoSplash=1;w.__ilmUnlock=1;w.__noWindow=1;w.__noEnv=1;w.__noBook=1;w.__noHalf=1;w.__noInjStop=1;w.__noExtras=1;w.__noBids=1;w.__noFatigue=1;w.matchMedia=()=>({matches:true});w.scrollTo=()=>{}}}).window;wins.push(w);return w};
const J=(w,code)=>JSON.parse(w.eval(`JSON.stringify(${code})`));
/* what the page is asked: the eleven a quota alone would pick (the best of each line), and what each of the three functions made of it */
const HELP=`
  window.T={
    quota:c=>{const counts=FORMATIONS[c.formation]||FORMATIONS['4-3-3'],av=available(c),xi=[];POS.forEach((pos,i)=>xi.push(...av.filter(p=>p.pos===pos).sort(byEff).slice(0,counts[i])));return xi},
    best:c=>(typeof bestXI0==='function'?bestXI0:bestXI)(c),
    look:c=>{const b=T.best(c),q=T.quota(c),slots=slotsFor(c.formation),auto=autoLineupFor(c).map(id=>c.players.find(p=>p.id===id)||null),gkSlot=slots.indexOf('GK'),out=c.players.filter(p=>p.pos!=='GK'&&!p.inj&&!p.susp).length;
      return {name:c.name,n:b.length,gk:b.filter(p=>p.pos==='GK').length,foreign:b.filter(p=>p.foreign).length,missing:q.filter(p=>!b.includes(p)).map(p=>p.pos+' '+(p.last||p.first)),
        autoGk:!!(auto[gkSlot]&&auto[gkSlot].pos==='GK'),autoKeepers:auto.filter(p=>p&&p.pos==='GK').length,autoForeign:auto.filter(p=>p&&p.foreign).length,autoN:auto.filter(Boolean).length,outfield:out,limited:xiLimited(c)}}};`;
async function main(){
  // ---- every club of the beginner catalogue, as a career builds it
  const w=open('beginner.html','https://goal-m.com/beginner.html');w.eval(HELP);w.eval("Bcreate('mta',{name:'בדיקה',league:'il1'})");
  const all=J(w,`(()=>{const out=[];for(const c of BcatBase())if(!c.cup)for(const l of c.leagues)for(const x of l.clubs){let club=null;try{club=BaddClub(x)||BclubByKey(x.key)}catch(e){}if(!club){out.push({name:x.name,none:true});continue}out.push(Object.assign(T.look(club),{key:x.key,abroad:!!(club.country&&club.country!=='ישראל')}))}return out})()`);
  assert.ok(all.length>=150,'the whole catalogue ('+all.length+')');assert.deepEqual(all.filter(c=>c.none).map(c=>c.name),[],'every club is built');
  const abroad=all.filter(c=>c.abroad),home=all.filter(c=>!c.abroad);assert.ok(abroad.length>=90&&home.length>=40,'clubs abroad and at home: '+abroad.length+', '+home.length);
  for(const c of all){assert.equal(c.n,11,c.name+': eleven men');assert.equal(c.gk,1,c.name+': one goalkeeper in the eleven, and one only');assert.ok(c.autoGk,c.name+': and he stands in goal');assert.equal(c.autoKeepers,1,c.name+': a second keeper plays nowhere else');assert.equal(c.autoN,11)}
  for(const c of abroad){assert.equal(c.limited,false,c.name+' is not held to the Israeli rule');assert.deepEqual(c.missing,[],c.name+': nobody made way over a passport')}
  for(const c of home){assert.equal(c.limited,true,c.name+' is held to it');assert.ok(c.foreign<=6&&c.autoForeign<=6,c.name+': six foreigners at most ('+c.foreign+', '+c.autoForeign+')')}
  // the club it was found at: its Israeli is a defender on the bench, its goalkeeper the lowest rating of its eleven
  const cp=all.find(c=>c.name==='קריסטל פאלאס');assert.ok(cp,'Crystal Palace is in the catalogue');assert.equal(cp.gk,1);assert.ok(cp.foreign>=10,'an eleven abroad is all but all foreigners, and that is nobody\'s business');
  { const r=J(w,`(()=>{const c=BclubByKey(${JSON.stringify(cp.key)}),b=T.best(c),isr=c.players.filter(p=>!p.foreign),gk=b.find(p=>p.pos==='GK'),best=c.players.filter(p=>p.pos==='GK').sort(byEff)[0];
      const M=createMatch(me(),c,{kind:'friendly'}),xi=M.xi[c.id].map(e=>({slot:e.slot,pos:c.players.find(p=>p.id===e.pid).pos}));
      return {israelis:isr.length,isrIn:isr.filter(p=>b.includes(p)).length,gkBest:gk===best,weakest:b.slice().sort((x,y)=>x.ovr-y.ovr)[0].pos,match:xi.filter(e=>e.slot==='GK').map(e=>e.pos),matchN:xi.length,str:Math.round(strength(c))}})()`);
    assert.ok(r.israelis>=1,'it has an Israeli');assert.equal(r.isrIn,0,'who does not start by right');assert.ok(r.gkBest,'its best goalkeeper is in goal');assert.deepEqual(r.match,['GK'],'in a match too');assert.equal(r.matchN,11) }
  // ---- where the rule holds: built on an Israeli club so the numbers are the test's own
  const syn=J(w,`(()=>{const c=club('mta');c.formation='4-3-3';for(const p of c.players){p.inj=0;p.susp=0;p.foreign=false;p.fit=100;p.form=0;p.morale=65}
      const xi0=T.best(c),gk=xi0.find(p=>p.pos==='GK'),out=xi0.filter(p=>p.pos!=='GK'),gks=c.players.filter(p=>p.pos==='GK');
      for(const g of gks)g.foreign=true;gk.ovr=Math.min(...xi0.map(p=>p.ovr))-3;gks.filter(g=>g!==gk).forEach((g,i)=>g.ovr=gk.ovr-2-i);out.slice(0,7).forEach(p=>p.foreign=true);   /* eight foreigners start, the keeper the weakest of them, and no Israeli keeper anywhere */
      const res={};const snap=(k)=>{const b=T.best(c),slots=slotsFor(c.formation),auto=autoLineupFor(c).map(id=>c.players.find(p=>p.id===id));c.lineup=xi0.map(p=>p.id);const order={GK:0,DF:1,MF:2,FW:3};c.lineup=xi0.slice().sort((a,b)=>order[a.pos]-order[b.pos]).map(p=>p.id);const fx=fixedLineup(c).map(e=>({slot:e.slot,p:c.players.find(p=>p.id===e.pid)}));
        res[k]={gk:b.filter(p=>p.pos==='GK').length,gkIs:b.find(p=>p.pos==='GK')===gk?'starter':(b.find(p=>p.pos==='GK')||{}).foreign===false?'israeli':'other',foreign:b.filter(p=>p.foreign).length,n:b.length,
          autoGk:auto[slots.indexOf('GK')].pos,autoKeepers:auto.filter(p=>p.pos==='GK').length,autoForeign:auto.filter(p=>p.foreign).length,
          fixGk:fx.find(e=>e.slot==='GK').p.pos,fixKeepers:fx.filter(e=>e.p.pos==='GK').length,fixForeign:fx.filter(e=>e.p.foreign).length,fixN:fx.length,fixWrong:fx.filter(e=>(e.slot==='GK')!==(e.p.pos==='GK')).length}};
      snap('noIsraeliKeeper');
      const spare=gks.find(g=>g!==gk);spare.foreign=false;snap('israeliKeeperOnBench');
      G.blitz=true;res.blitz=xiLimited(c);delete G.blitz;res.noCountry=xiLimited({});res.abroad=xiLimited({country:'אנגליה'});res.israel=xiLimited({country:'ישראל'});return res})()`);
  for(const k of ['noIsraeliKeeper','israeliKeeperOnBench']){const r=syn[k];assert.equal(r.n,11);assert.equal(r.gk,1,k+': one goalkeeper');assert.equal(r.foreign,6,k+': the rule is kept, six foreigners');assert.equal(r.autoGk,'GK');assert.equal(r.autoKeepers,1);assert.equal(r.autoForeign,6);
    assert.equal(r.fixN,11);assert.equal(r.fixGk,'GK',k+': a chosen eleven keeps a goalkeeper in goal');assert.equal(r.fixKeepers,1);assert.equal(r.fixForeign,6);assert.equal(r.fixWrong,0,k+': and nobody changes between the goal and the pitch')}
  assert.equal(syn.noIsraeliKeeper.gkIs,'starter','with no Israeli keeper the foreign one stays and outfield foreigners make way');assert.equal(syn.israeliKeeperOnBench.gkIs,'israeli','with one on the bench the weakest foreigner, the keeper, makes way for him');
  assert.deepEqual([syn.blitz,syn.noCountry,syn.abroad,syn.israel],[false,true,false,true],'who is held to the rule: not the quick tournament, not a club abroad');
  // ---- the full game: the clubs it meets in Europe are clubs abroad too
  const f=open('ligat-haal-manager.html','https://goal-m.com/index.html');f.eval(HELP);f.eval("newGame('mta','בדיקה')");
  const eu=J(f,`EURO_CLUBS.map(d=>{const c=clubFromDef(d,'t');c.formation='4-3-3';return T.look(c)})`);assert.ok(eu.length>=30,'the clubs of Europe ('+eu.length+')');
  for(const c of eu){assert.equal(c.limited,false);assert.equal(c.n,11);if(c.outfield>=10){assert.equal(c.gk,1,c.name+': one goalkeeper');assert.ok(c.autoGk,c.name)}assert.deepEqual(c.missing,[],c.name+': nobody made way over a passport')}
  const il=J(f,`G.clubs.concat(G.leumit).map(c=>T.look(c))`);for(const c of il){assert.equal(c.limited,true,c.name);assert.ok(c.foreign<=6&&c.autoForeign<=6,c.name+': six foreigners at most');assert.equal(c.gk,1,c.name)}
  console.log(`lineup abroad: ${abroad.length} clubs abroad keep the eleven their ratings pick, ${all.length} elevens with one goalkeeper in goal (Crystal Palace among them, in a match too), ${home.length+il.length} Israeli clubs held to six foreigners, the goal changes hands between goalkeepers only, ${eu.length} European opponents of the full game`);
}
main().then(()=>{console.log('errors',JSON.stringify(errors))},e=>{console.error(e);console.log('errors',JSON.stringify([String(e&&e.message||e)].concat(errors)));process.exitCode=1}).finally(()=>{for(const w of wins){try{w.close()}catch(e){}}});
