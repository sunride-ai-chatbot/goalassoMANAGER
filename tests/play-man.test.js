// The men's own surface (assets/play/man.bin, made by scripts/build-play-man.py; read by assets/play/body.js). A picture says
// whether it looks like a man; what is held here is what has to be true for it to be drawn at all and to move with the motion
// the other suite holds: it is fitted to this skeleton and no other, every vertex hangs on bones that add up to one, every
// garment is there, both sides are one shape, and a body made from it runs through the motion model without coming apart.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goalasso-man-'));fs.writeFileSync(path.join(dir,'package.json'),'{"type":"module"}');
  fs.copyFileSync('assets/demo3d/vendor/three.js',path.join(dir,'three.js'));
  for(const f of ['body','motion'])fs.writeFileSync(path.join(dir,f+'.js'),fs.readFileSync('assets/play/'+f+'.js','utf8').replace("'../demo3d/vendor/three.js'","'./three.js'"));
  const load=f=>import(pathToFileURL(path.join(dir,f)).href);
  try{
  const T=await load('three.js'),{makeBody,parseMan,useMan,manReady,BONE:B,DIM,ZONE,REST}=await load('body.js'),{createMotion}=await load('motion.js');
  const file=fs.readFileSync('assets/play/man.bin'),buf=file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength);
  assert.ok(file.length>200e3&&file.length<900e3,'the file is half a megabyte, not five: '+file.length);
  // ---- before it is loaded a man is the lofted body, and a file that is not this file is refused
  assert.equal(manReady(),false);assert.ok(!makeBody({id:3}).hi,'without the file he is the lofted body');
  assert.equal(parseMan(new ArrayBuffer(64)),null,'nonsense is not a body');
  { const bad=buf.slice(0),dv=new DataView(bad),jl=dv.getUint32(8,true),js=new TextDecoder().decode(new Uint8Array(bad,12,jl)),moved=js.replace(/"armL":\[[^\]]*\]/,'"armL":[0.25,1.5,0]');
    assert.notEqual(moved,js);new Uint8Array(bad,12,jl).set(new TextEncoder().encode(moved.padEnd(jl,' ').slice(0,jl)));assert.equal(parseMan(bad),null,'a surface fitted to another skeleton is refused') }
  const M=parseMan(buf);assert.ok(M,'the file is read');const H=M.head,n=M.n;
  assert.match(H.source,/CC0/,'and says where it is from and that it is free');
  // ---- it is this skeleton's
  for(const name of Object.keys(B)){const a=H.joint[name],b=REST[B[name]];assert.ok(Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])+Math.abs(a[2]-b[2])<1e-3,'the joint '+name+' is where body.js has it')}
  assert.ok(Math.abs(H.top-DIM.height)<.01,'and its crown is the height body.js says: '+H.top);
  // ---- every vertex is held, by bones that exist, with weights that add up to one
  assert.ok(n>9000&&n<30000,'a body is some thousands of vertices: '+n);assert.equal(M.index.length,H.triangles*3);
  let lo=9,hi=-9,sumL=0,sumR=0;const zones=new Set(),count={};
  for(let i=0;i<n;i++){const w=M.sw[i*4]+M.sw[i*4+1]+M.sw[i*4+2]+M.sw[i*4+3];assert.equal(w,255,'the weights of a vertex add up to one');for(let j=0;j<4;j++)assert.ok(M.si[i*4+j]<21);
    const x=M.pos[i*3],y=M.pos[i*3+1];lo=Math.min(lo,y);hi=Math.max(hi,y);if(x>.01)sumL++;else if(x<-.01)sumR++;const z=M.info[i*4];zones.add(z);count[z]=(count[z]||0)+1;assert.ok(M.info[i*4+2]>=40,'no vertex is in the dark altogether')}
  for(const i of M.index)assert.ok(i<n,'a triangle names a vertex that is there');
  assert.ok(lo>-.005&&lo<.02,'he stands on the ground: '+lo);assert.ok(hi>1.72&&hi<1.76,'and is as tall as his legs make him: '+hi);
  assert.ok(Math.abs(sumL-sumR)<n*.02,'left and right are one shape: '+sumL+' and '+sumR);
  for(const k of ['skin','shirt','shorts','sock','boot','sole','hair','eye','white','brow','lip','hand','arm'])assert.ok(zones.has(ZONE[k])&&count[ZONE[k]]>=6,'he has '+k);
  { /* the hair is the part that a cut pushes out, and nothing else is */
    let hair=0,other=0;for(let i=0;i<n;i++)if(M.info[i*4+3]){if(M.info[i*4]===ZONE.hair)hair++;else other++}assert.ok(hair>200&&other===0,'only hair is pushed: '+hair+', '+other) }
  { /* a garment's edge is drawn from how far a vertex is from it: every garment has vertices on its edge and vertices far from it */
    for(const k of ['shirt','shorts','sock']){let near=0,far=0;for(let i=0;i<n;i++)if(M.info[i*4]===ZONE[k]){if(M.info[i*4+1]<8)near++;if(M.info[i*4+1]>120)far++}assert.ok(near>10&&far>10,k+': an edge and a middle ('+near+', '+far+')')} }
  // ---- loaded, every man is made of it, and the same man is the same man
  assert.equal(useMan(buf),true);assert.equal(manReady(),true);
  const a=makeBody({id:41,kit:'#c8102e',trim:'#ffffff'}),b=makeBody({id:41,kit:'#c8102e',trim:'#ffffff'}),k=makeBody({id:7,keeper:true}),plain=makeBody({id:41,plain:true});
  assert.ok(a.hi&&k.hi&&!plain.hi,'the human surface, unless the lofted one is asked for');assert.equal(a.bones.length,21);assert.equal(a.mesh.geometry.attributes.position.count,n);
  assert.deepEqual(Array.from(a.col),Array.from(b.col),'the same id is the same man');assert.equal(a.cut,b.cut);assert.equal(a.mesh.geometry,b.mesh.geometry,'and two men of one cut share one geometry');
  assert.ok(a.shadowGeometry&&a.shadowGeometry.attributes.position.count<3000,'what throws his shadow is the light body');
  { const looks=new Set();for(let id=1;id<=60;id++){const m=makeBody({id});looks.add(m.cut+':'+m.skin.getHexString())}assert.ok(looks.size>=12,'sixty men are not one man: '+looks.size) }
  { /* a keeper: gloves a fifth larger than his hands, sleeves in his shirt's colour */
    const hand=(g,sd)=>{const p=g.attributes.position;let r=0;const w=REST[sd>0?B.handL:B.handR];for(let i=0;i<n;i++)if(M.info[i*4]===ZONE.hand&&(p.getX(i)>0)===(sd>0))r=Math.max(r,Math.hypot(p.getX(i)-w[0],p.getY(i)-w[1],p.getZ(i)-w[2]));return r};
    const r0=hand(a.mesh.geometry,1),r1=hand(k.mesh.geometry,1);assert.ok(r1>r0*1.15&&r1<r0*1.25,'gloves: '+r0.toFixed(3)+' and '+r1.toFixed(3));
    const pal=k.col,z=(i,j)=>pal[i*3+j];for(let j=0;j<3;j++)assert.equal(z(ZONE.arm,j),z(ZONE.shirt,j),'a keeper\'s sleeves are long');assert.notEqual(Array.from(a.col.slice(ZONE.arm*3,ZONE.arm*3+3)).join(),Array.from(a.col.slice(ZONE.shirt*3,ZONE.shirt*3+3)).join()) }
  // ---- and it moves: the motion model drives it through a run, a kick and a keeper's dive, and it stays whole and on the grass
  { const finite=q=>q.bones.every(c=>Number.isFinite(c.quaternion.x+c.quaternion.y+c.quaternion.z+c.quaternion.w+c.position.x+c.position.y+c.position.z)),w=new T.Vector3(),m=createMotion(a),dt=1/60;let x=0;
    for(let t=0;t<3;t+=dt){x+=5*dt;const tk=t-1.5,s={x,z:0,vx:5,vz:0,yaw:Math.PI/2,has:tk<.1};if(tk>=0&&tk<.1)s.kick={id:1,t:tk,dur:.14,kind:'shot',power:.8,yaw:Math.PI/2,fire:tk>=.1-dt};m.update(s,dt);a.group.updateMatrixWorld(true);assert.ok(finite(a),'whole at '+t.toFixed(2));
      for(const i of [B.footL,B.footR]){a.bones[i].getWorldPosition(w);assert.ok(w.y>-.02,'no foot under the grass')}a.bones[B.head].getWorldPosition(w);assert.ok(w.y>1.2&&w.y<1.75,'his head is where a running man\'s is: '+w.y.toFixed(2))}
    /* the skin goes with the bones: with an arm straight up, the vertices of that hand are above his head */
    a.mesh.skeleton.update();a.bones[B.armL].quaternion.setFromAxisAngle(new T.Vector3(0,0,1),Math.PI-22*Math.PI/180);a.bones[B.foreL].quaternion.identity();a.group.position.set(0,0,0);a.group.rotation.set(0,0,0);a.bones[B.hips].position.set(0,DIM.stand,0);a.bones[B.hips].quaternion.identity();
    for(const i of [B.spine,B.chest,B.neck,B.head,B.clavL])a.bones[i].quaternion.identity();a.group.updateMatrixWorld(true);a.mesh.skeleton.update();
    const p=new T.Vector3();let up=0,cnt=0;const pos=a.mesh.geometry.attributes.position;for(let i=0;i<n;i++)if(M.info[i*4]===ZONE.hand&&pos.getX(i)>0){a.mesh.getVertexPosition(i,p);up+=p.y;cnt++}
    assert.ok(cnt>100&&up/cnt>DIM.height+.05,'a raised arm takes its hand over his head: '+(up/cnt).toFixed(2)) }
  console.log('play man: the file is read and refused when it is another skeleton\'s, '+n+' vertices each held by bones that add up to one, every garment with an edge and a middle, left and right one shape, the same man every time and sixty men not one, a keeper\'s gloves and sleeves, the light body for his shadow, and the motion model runs it; errors []');
  }finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exit(1)});
