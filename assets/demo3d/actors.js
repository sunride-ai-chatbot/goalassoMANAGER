import * as T from './vendor/three.js';
const skinColors=[0xc99673,0x774b35,0xe3b796,0xa76b49,0x543b2c];
const hairColors=[0x211913,0x34241b,0x211b18,0x65442c,0x181714];
function createRig(team,number,variant,kit=null){
 // cloth, not plastic: a little less rough so the environment shows as a sheen along the forms
 const cloth=new T.MeshStandardMaterial({vertexColors:true,roughness:.72,metalness:0,envMapIntensity:1.15});
 const bones=[],names={};const bone=(name,parent,x,y,z)=>{const b=new T.Bone();b.name=name;b.position.set(x,y,z);if(parent)parent.add(b);names[name]=bones.length;bones.push(b);return b};
 const root=bone('hips',null,0,.97,0),spine=bone('spine',root,0,.12,0),head=bone('head',spine,0,.57,0);
 for(const [label,s] of [['L',-1],['R',1]]){const arm=bone(label+'arm',spine,s*.186,.43,0),fore=bone(label+'fore',arm,0,-.29,0);bone(label+'hand',fore,0,-.25,0);const thigh=bone(label+'thigh',root,s*.105,-.01,0),shin=bone(label+'shin',thigh,0,-.43,0);bone(label+'foot',shin,0,-.43,0)}
 const P=[],N=[],C=[],I=[],W=[],ind=[];const col=new T.Color();
 function shape(geo,scale,pos,color,name){geo.scale(...scale);geo.translate(...pos);const p=geo.attributes.position,n=geo.attributes.normal,offset=P.length/3;col.setHex(color);for(let i=0;i<p.count;i++){P.push(p.getX(i),p.getY(i),p.getZ(i));N.push(n.getX(i),n.getY(i),n.getZ(i));C.push(col.r,col.g,col.b);I.push(names[name],0,0,0);W.push(1,0,0,0)}if(geo.index)for(const a of geo.index.array)ind.push(offset+a);else for(let i=0;i<p.count;i++)ind.push(offset+i);geo.dispose()}
 const ell=(size,pos,c,b)=>shape(new T.SphereGeometry(1,14,10),size,pos,c,b);
 const taper=(rt,rb,len,pos,c,b,scale=[1,1,1])=>shape(new T.CylinderGeometry(rt,rb,len,14),scale,pos,c,b);
 const skin=skinColors[variant%skinColors.length],hair=hairColors[variant%hairColors.length];const jersey=kit?new T.Color(kit.kit).getHex():team==='red'?0xbc1731:team==='white'?0xefeee8:team==='keeperRed'?0xe7b529:0x29a985;const trim=kit?new T.Color(kit.trim).getHex():team==='red'?0xf0e5ce:team==='white'?0x203e65:0x172b37;
 taper(.207,.15,.5,[0,1.325,0],jersey,'spine',[1,1,.66]);ell([.152,.118,.112],[0,1.155,0],jersey,'spine');
 taper(.062,.076,.145,[0,1.648,0],skin,'head');taper(.088,.098,.032,[0,1.585,0],trim,'spine');
 ell([.097,.126,.103],[0,1.80,.009],skin,'head');ell([.076,.068,.083],[0,1.724,.03],skin,'head');ell([.022,.030,.037],[0,1.791,.110],skin,'head');for(const s of [-1,1]){ell([.02,.032,.018],[s*.098,1.80,0],skin,'head');ell([.012,.0075,.005],[s*.038,1.818,.102],0x202023,'head')}
 shape(new T.SphereGeometry(1,14,10,0,Math.PI*2,0,Math.PI*.46),[.1,.132,.107],[0,1.812,.001],hair,'head');
 // Club-neutral original kits, collar, shirt crest and central sponsor stripe.
 shape(new T.BoxGeometry(.038,.05,.007),[1,1,1],[-.096,1.47,.142],trim,'spine');shape(new T.BoxGeometry(.165,.023,.007),[1,1,1],[0,1.32,.147],trim,'spine');
 const shorts=kit?new T.Color(kit.trim).getHex():team==='white'?0xe7e9e7:team==='red'?0x9e142a:0x18303a;
 ell([.19,.14,.125],[0,.98,0],shorts,'hips');
 for(const [l,s] of [['L',-1],['R',1]]){
  ell([.073,.082,.075],[s*.186,1.5,0],jersey,l+'arm');taper(.07,.058,.2,[s*.186,1.4,0],jersey,l+'arm');taper(.062,.06,.03,[s*.186,1.3,0],jersey,l+'arm');taper(.057,.046,.125,[s*.186,1.243,0],skin,l+'arm');ell([.045,.047,.046],[s*.186,1.218,0],skin,l+'fore');taper(.049,.037,.235,[s*.186,1.095,0],skin,l+'fore');ell([.04,.062,.033],[s*.186,.935,.008],team.startsWith('keeper')?0xe9efdb:skin,l+'hand');
  taper(.115,.10,.25,[s*.105,.86,0],shorts,l+'thigh',[1,1,1.05]);taper(.098,.073,.20,[s*.105,.66,0],skin,l+'thigh');ell([.071,.072,.071],[s*.105,.532,0],skin,l+'shin');taper(.074,.044,.32,[s*.105,.34,0],jersey,l+'shin');taper(.076,.075,.05,[s*.105,.487,0],jersey,l+'shin');taper(.045,.045,.09,[s*.105,.15,0],jersey,l+'shin');ell([.061,.054,.137],[s*.105,.065,.064],variant%3===0?0xe7d65b:0x18222c,l+'foot');shape(new T.BoxGeometry(.12,.019,.21),[1,1,1],[s*.105,.024,.05],0x111b20,l+'foot');
 }
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(P,3));geometry.setAttribute('normal',new T.Float32BufferAttribute(N,3));geometry.setAttribute('color',new T.Float32BufferAttribute(C,3));geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(I,4));geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(W,4));geometry.setIndex(ind);const mesh=new T.SkinnedMesh(geometry,cloth);mesh.add(root);mesh.bind(new T.Skeleton(bones));mesh.castShadow=true;mesh.frustumCulled=false;
 // Back numbers are attached to the spine and follow the player's movement.
 const cn=document.createElement('canvas');cn.width=128;cn.height=128;const cx=cn.getContext('2d');cx.fillStyle=kit?(()=>{const c=new T.Color(kit.kit);return .299*c.r+.587*c.g+.114*c.b>.42?'#14263d':'#fff6e2'})():team==='white'?'#17334e':'#fff1d7';cx.font='900 90px Arial';cx.textAlign='center';cx.fillText(String(number),64,100);const tex=new T.CanvasTexture(cn);tex.colorSpace=T.SRGBColorSpace;const num=new T.Mesh(new T.PlaneGeometry(.21,.21),new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,side:T.DoubleSide}));num.position.set(0,.27,-.148);num.rotation.y=Math.PI;spine.add(num);
 const group=new T.Group();group.add(mesh);const shadow=new T.Mesh(new T.CircleGeometry(.46,20),new T.MeshBasicMaterial({color:0x162416,transparent:true,opacity:.19,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.position.y=.025;shadow.scale.set(1,.65,1);return {group,mesh,bones,names,shadow,number};
}
export function makePlayers(scene){const result=[];for(let team=0;team<2;team++)for(let i=0;i<11;i++){const a=createRig(i===0?(team===0?'keeperRed':'keeperWhite'):(team===0?'red':'white'),[1,2,4,5,3,6,8,11,10,9,7][i],i+team*3);a.team=team;a.index=i;scene.add(a.group,a.shadow);result.push(a)}return result}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function posePlayer(actor,state,t){const {bones:b,names:n}=actor;for(const bone of b)bone.rotation.set(0,0,0);actor.group.position.set(state.x,0,state.z);actor.group.rotation.y=state.angle;actor.shadow.position.set(state.x,.025,state.z);const speed=state.speed,run=clamp(speed/4.8,0,1),phase=state.phase??t*(7+run*4)+actor.index*.67;const cycle=Math.sin(phase);b[n.hips].position.y=.97+Math.abs(Math.cos(phase))*.045*run;b[n.spine].rotation.x=.10*run;b[n.spine].rotation.y=cycle*.09*run;b[n.head].rotation.y=-cycle*.035*run;
 for(const [side,s] of [['L',1],['R',-1]]){const swing=cycle*s;b[n[side+'thigh']].rotation.x=-swing*.70*run;b[n[side+'shin']].rotation.x=Math.max(0,-swing)*1.20*run+.04;b[n[side+'foot']].rotation.x=-Math.max(0,-swing)*.35*run;b[n[side+'arm']].rotation.x=swing*.54*run;b[n[side+'arm']].rotation.z=side==='L'?.10:-.10;b[n[side+'fore']].rotation.x=-.50-.4*run;}
 if(state.kick>0){const k=state.kick;b[n.Rthigh].rotation.x=-1.15*k;b[n.Rshin].rotation.x=.12*k;b[n.Rfoot].rotation.x=-.18*k;b[n.spine].rotation.x=.18*k;b[n.Larm].rotation.z=.7*k;b[n.Rarm].rotation.z=-.6*k;}
 /* A keeper waiting for a penalty does not stand to attention: he is low, his feet are apart, his weight is
    forward and his hands are away from his body. Standing straight was most of why he read as a doll. */
 if(state.keeper){b[n.Larm].rotation.z=.34;b[n.Rarm].rotation.z=-.34;b[n.Larm].rotation.x=-.1;b[n.Rarm].rotation.x=-.1;
  b[n.Lfore].rotation.x=-.42;b[n.Rfore].rotation.x=-.42;b[n.Lfore].rotation.z=-.22;b[n.Rfore].rotation.z=.22;
  b[n.Lthigh].rotation.x=-.4;b[n.Rthigh].rotation.x=-.4;b[n.Lthigh].rotation.z=-.13;b[n.Rthigh].rotation.z=.13;
  b[n.Lshin].rotation.x=.66;b[n.Rshin].rotation.x=.66;b[n.Lfoot].rotation.x=-.26;b[n.Rfoot].rotation.x=-.26;
  b[n.spine].rotation.x=.13;b[n.head].rotation.x=-.1;b[n.spine].rotation.y=Math.sin(t*1.1)*.055;b[n.hips].position.y=.84;
 if(state.dive>0){const d=state.dive;b[n.hips].rotation.z=d*1.25;b[n.hips].position.y=.9-.32*d;b[n.Larm].rotation.z=2.0*d;b[n.Rarm].rotation.z=1.4*d;b[n.Lfore].rotation.x=-.15;b[n.Rfore].rotation.x=-.15;b[n.Lthigh].rotation.x=-.28;b[n.Rthigh].rotation.x=.18;}}
 if(state.celebrate){const c=state.celebrate;b[n.Larm].rotation.z=2.3*c;b[n.Rarm].rotation.z=-2.3*c;b[n.Lfore].rotation.x=-.25;b[n.Rfore].rotation.x=-.25;b[n.hips].position.y+=Math.max(0,Math.sin(t*5))*.10*c;b[n.head].rotation.x=-.12*c;}
}
/* The same pose with a body in it, for the match that is played. posePlayer is a run cycle and a kick, which from a broadcast
   distance is enough; from the nearer camera of the played match twenty-two men who stand to attention between strides, never
   look at the ball and turn like figures on a turntable read as dolls. What is added, most telling first: the head and
   shoulders follow the ball; a man who stands is ready (knees soft, feet apart, weight moving) and not at attention; a sprint
   is a different gait from a jog (lean, knee lift, elbows at a right angle); he banks into a turn; the man with the ball is
   lower with his arms out; a lunge is a slide. Feet land where the ground is: the cycle is driven by distance run
   (state.phase), not by the clock. Everything here is optional state, so the highlights and the penalty view are as they were. */
export function poseLive(actor,st,t){posePlayer(actor,st,t);const b=actor.bones,n=actor.names,g=actor.group;g.rotation.z=0;if(st.dive>0)return;
 const sp=st.speed||0,sprint=clamp((sp-4.6)/2.6,0,1),idle=1-clamp(sp/1.3,0,1),k=actor.index*1.7;
 if(!st.keeper){
  if(sprint>0){b[n.spine].rotation.x+=.13*sprint;b[n.head].rotation.x-=.08*sprint;b[n.hips].position.y-=.02*sprint;
   for(const s of ['L','R']){b[n[s+'thigh']].rotation.x*=1+.28*sprint;b[n[s+'shin']].rotation.x*=1+.22*sprint;b[n[s+'arm']].rotation.x=b[n[s+'arm']].rotation.x*(1+.2*sprint)+.16*sprint;b[n[s+'fore']].rotation.x-=.42*sprint}}   // elbows at a right angle and carried a little behind the body, not reaching forward
  if(idle>0&&!(st.kick>0)&&!st.celebrate){const sway=Math.sin(t*.9+k),br=Math.sin(t*1.7+k*.6);
   b[n.hips].position.y-=.04*idle;b[n.hips].rotation.z=sway*.028*idle;b[n.spine].rotation.x+=(.08+br*.014)*idle;b[n.spine].rotation.z=-sway*.022*idle;
   for(const [s,d] of [['L',1],['R',-1]]){b[n[s+'thigh']].rotation.x-=(.17-d*sway*.03)*idle;b[n[s+'thigh']].rotation.z=-d*.085*idle;b[n[s+'shin']].rotation.x+=.31*idle;b[n[s+'foot']].rotation.x-=.13*idle;
    b[n[s+'arm']].rotation.z+=d*.09*idle;b[n[s+'arm']].rotation.x+=.06*idle;b[n[s+'fore']].rotation.x+=(.14+br*.03)*idle}}
  if(st.carry&&!(st.kick>0)){b[n.hips].position.y-=.025;b[n.spine].rotation.x+=.06;b[n.Larm].rotation.z+=.2;b[n.Rarm].rotation.z-=.2}
  if(st.slide>0){const q=clamp(st.slide,0,1);b[n.hips].position.y=.97-.5*q;b[n.hips].rotation.x=-.75*q;b[n.spine].rotation.x=.55*q;b[n.Rthigh].rotation.x=-1.05*q;b[n.Rshin].rotation.x=.1;b[n.Lthigh].rotation.x=-.2*q;b[n.Lshin].rotation.x=1.5*q;b[n.Larm].rotation.z=.9*q;b[n.Rarm].rotation.z=-.5*q;b[n.Larm].rotation.x=-.6*q}
  else g.rotation.z=clamp(st.bank||0,-.22,.22)}
 /* three ways to be glad, by the man: both arms up and jumping (the pose every view has), down on his knees leaning back
    with his arms wide, or standing with his arms out and his chest to the stand */
 if(st.celebrate&&!st.keeper){const c=st.celebrate,way=actor.index%3;
  if(way===1){b[n.hips].position.y=.56;b[n.hips].rotation.x=-.3*c;b[n.spine].rotation.x=-.28*c;b[n.head].rotation.x=-.3*c;for(const [s,d] of [['L',1],['R',-1]]){b[n[s+'thigh']].rotation.x=-.22;b[n[s+'thigh']].rotation.z=-d*.2;b[n[s+'shin']].rotation.x=1.95;b[n[s+'foot']].rotation.x=.7;b[n[s+'arm']].rotation.z=d*(1.35+Math.sin(t*5)*.06);b[n[s+'arm']].rotation.x=-.2;b[n[s+'fore']].rotation.x=-.2}}
  else if(way===2){b[n.hips].position.y=.97;b[n.spine].rotation.x=-.16*c;b[n.head].rotation.x=-.22*c;for(const [s,d] of [['L',1],['R',-1]]){b[n[s+'arm']].rotation.z=d*(1.5+Math.sin(t*3.2)*.1);b[n[s+'arm']].rotation.x=.15;b[n[s+'fore']].rotation.x=-.12;b[n[s+'thigh']].rotation.z=-d*.1}}}
 if(st.look!=null&&!st.celebrate){const y=clamp(st.look,-1.25,1.25);b[n.spine].rotation.y+=y*.22;b[n.head].rotation.y+=y*.62;b[n.head].rotation.x+=clamp(st.lookDown||0,0,.4)}}
export function makeBall(scene){const canvas=document.createElement('canvas');canvas.width=512;canvas.height=256;const c=canvas.getContext('2d');c.fillStyle='#f4f3e8';c.fillRect(0,0,512,256);for(let row=0;row<4;row++)for(let col=0;col<8;col++){const x=col*64+(row%2)*32,y=row*64+32;c.beginPath();for(let n=0;n<5;n++){const a=n*Math.PI*2/5;c.lineTo(x+19*Math.cos(a),y+19*Math.sin(a))}c.closePath();c.fillStyle='#1a2633';c.fill();c.strokeStyle='#afb4ac';c.lineWidth=2;c.stroke()}const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;const ball=new T.Mesh(new T.SphereGeometry(.145,20,14),new T.MeshStandardMaterial({map:tex,roughness:.65}));ball.castShadow=true;scene.add(ball);const shadow=new T.Mesh(new T.CircleGeometry(.19,16),new T.MeshBasicMaterial({color:0x08140c,transparent:true,opacity:.16,depthWrite:false}));shadow.rotation.x=-Math.PI/2;scene.add(shadow);return {ball,shadow};}

// Real roster identity and kit colours; bodies remain original generic characters.
export function makeRosterPlayer(scene,p,index){
 const a=createRig(p.slot==='GK'?(p.side?'keeperWhite':'keeperRed'):(p.side?'white':'red'),p.number,index,p);
 a.pid=p.pid;a.teamId=p.team;a.index=index;scene.add(a.group,a.shadow);return a;
}
