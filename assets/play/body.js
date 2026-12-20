// A footballer's body: one continuous, smooth-skinned mesh on a skeleton of twenty-one bones.
//
// The players of the highlights (assets/demo3d/actors.js) are ellipsoids and tapered cylinders, each bound to one bone. From a
// broadcast distance that is enough; from the nearer camera of the match that is played the owner saw what they are: "they look
// like dolls". A doll is a figure whose parts meet at ball joints. So this body is one surface: rings of vertices lofted along
// the trunk and the limbs, with the weights of two bones blended across every joint, which is what lets a knee or an elbow bend
// as skin does instead of as a hinge between two solids.
//
// Everything is a number in metres, the figure stands 1.84 tall facing +z with y up (the convention of actors.js), and at rest
// every bone has the identity rotation — a pose is then simply "the direction this limb should point", which is what the motion
// engine (motion.js) works in. Arms rest twenty-two degrees out from the body, hands by the thighs.
//
// The face is one face: eyes, brows, a nose, a mouth, ears — the same on every man, as the figures of the highlights have
// always had theirs. It is there so that a head is a head when the camera comes down to a scorer, and it is nobody's: a real
// player is not drawn. What does differ from man to man is what a crowd tells them apart by at that distance — height, the
// cut and colour of his hair, his boots — dealt from his id so that he is the same in every match, and his skin, which is the
// tone measured from his own photograph where the game has one (PLAYER_VISUALS) and dealt like the rest where it has not.
import * as T from '../demo3d/vendor/three.js';

export const BONE={hips:0,spine:1,chest:2,neck:3,head:4,clavL:5,armL:6,foreL:7,handL:8,clavR:9,armR:10,foreR:11,handR:12,thighL:13,shinL:14,footL:15,toeL:16,thighR:17,shinR:18,footR:19,toeR:20};
const NAMES=Object.keys(BONE),PARENT=[-1,0,1,2,3,2,5,6,7,2,9,10,11,0,13,14,15,0,17,18,19];
const ARM_A=22*Math.PI/180,AX=Math.sin(ARM_A),AY=-Math.cos(ARM_A);
/* The legs are the first body's, to the millimetre: the motion model and its tests stand on them. From the hips up the joints
   are where the human mesh has them (scripts/build-play-man.py prints them and checks MAN_JOINT against its own), which is
   where a man has them: the first body's shoulders stood eleven centimetres too high, over legs that were short for it. */
const MAN_JOINT={neck:[0,1.4883,0.0193],head:[0,1.5855,0.0556],clavL:[0.0229,1.4134,0.0302],armL:[0.1876,1.3831,0.0256]};
export const DIM={upper:.30,fore:.26,hand:.10,thigh:.42,shin:.41,ankle:.09,ballOfFoot:.118,heel:.07,hipX:.098,hipY:.92,shoulderX:MAN_JOINT.armL[0],shoulderY:MAN_JOINT.armL[1],shoulderZ:MAN_JOINT.armL[2],armDir:[AX,AY,0],foot:.13,stand:.955,height:1.736};
/* joints, model space (left side; the right is mirrored) */
const JOINT=(()=>{const j={hips:[0,DIM.stand,0],spine:[0,1.09,0],chest:[0,1.27,0],neck:MAN_JOINT.neck,head:MAN_JOINT.head,
    clavL:MAN_JOINT.clavL,armL:MAN_JOINT.armL,thighL:[DIM.hipX,DIM.hipY,0],shinL:[DIM.hipX,DIM.hipY-DIM.thigh,0],footL:[DIM.hipX,DIM.ankle,0],toeL:[DIM.hipX,.032,.118]};
  j.foreL=[j.armL[0]+AX*DIM.upper,j.armL[1]+AY*DIM.upper,j.armL[2]];j.handL=[j.armL[0]+AX*(DIM.upper+DIM.fore),j.armL[1]+AY*(DIM.upper+DIM.fore),j.armL[2]];
  for(const k of Object.keys(j))if(k.endsWith('L'))j[k.slice(0,-1)+'R']=[-j[k][0],j[k][1],j[k][2]];return NAMES.map(n=>j[n])})();
export const REST=JOINT;
const HEAD_Y=1.628,HEAD_Z=.058;                                               // the middle of the skull
/* the lofted body was drawn for the first skeleton; its trunk is carried to this one: where a height of it is now, and how far forward */
const TYK=[[.8,.8],[1.019,1.019],[1.29,1.215],[1.44,1.335],[1.498,1.39],[1.549,1.438],[1.563,1.452],[1.59,1.49],[1.634,1.545],[2,1.9]],TY=y=>{for(let i=1;i<TYK.length;i++)if(y<=TYK[i][0]){const a=TYK[i-1],b=TYK[i];return a[1]+(b[1]-a[1])*(y-a[0])/(b[0]-a[0])}return y},TZ=y=>y<1.2?0:y<1.4?(y-1.2)/.2*.024:.024+Math.min(1,(y-1.4)/.15)*.022;

/* zones of the surface: what a vertex is made of. A player's colours are a palette over these, so one geometry serves a team. */
export const ZONE={skin:0,shirt:1,trim:2,shorts:3,sock:4,boot:5,sole:6,hair:7,eye:8,glove:9,band:10,brow:11,lip:12,hand:13,arm:14,white:15};

function build(keeper){const P=[],Z=[],SI=[],SW=[],I=[];
  const vert=(x,y,z,zone,w)=>{P.push(x,y,z);Z.push(zone);const a=[0,0,0,0],b=[0,0,0,0];let s=0;for(let i=0;i<w.length&&i<4;i++){a[i]=w[i][0];b[i]=w[i][1];s+=w[i][1]}for(let i=0;i<4;i++)b[i]/=s||1;SI.push(...a);SW.push(...b);return P.length/3-1};
  /* a ring is n vertices; two rings of the same n are joined by a band of triangles, the surface facing away from the axis */
  const band=(a,b,n,flip)=>{for(let k=0;k<n;k++){const i0=a+k,i1=a+(k+1)%n,j0=b+k,j1=b+(k+1)%n;if(flip)I.push(i0,i1,j0,i1,j1,j0);else I.push(i0,j0,i1,i1,j0,j1)}};
  const fan=(c,a,n,flip)=>{for(let k=0;k<n;k++){const i0=a+k,i1=a+(k+1)%n;if(flip)I.push(c,i1,i0);else I.push(c,i0,i1)}};
  const se=(c,e)=>Math.sign(c)*Math.pow(Math.abs(c),e);                     // superellipse: e<1 squares a section off, as a rib cage is
  const mix=(a,b,t)=>[[a,1-t],[b,t]].filter(q=>q[1]>.001);
  const H=BONE,SK=ZONE.skin,ST=ZONE.shirt,TR=ZONE.trim,SH=ZONE.shorts,SO=ZONE.sock;

  /* ---- the trunk: rings in horizontal planes from the crotch to under the jaw. A section has its own depth in front and behind,
     because a body in profile is not a tube: the seat is behind the hips, the chest in front of the waist, the neck leans forward */
  const NT=18,hp=[[H.hips,1]],sp=[[H.spine,1]],ch=[[H.chest,1]],trunk=[  // y, half width, depth in front, depth behind, z, squareness, zone, weights
    [.885,.112,.084,.104,0,.95,SH,hp],[.93,.156,.100,.126,0,.9,SH,hp],[.975,.164,.104,.128,0,.88,SH,hp],[1.018,.160,.104,.116,0,.88,SH,hp],
    [1.019,.165,.109,.121,0,.88,ST,hp],[1.06,.157,.105,.108,.002,.88,ST,mix(H.hips,H.spine,.45)],[1.12,.153,.102,.101,.004,.88,ST,sp],[1.20,.163,.111,.104,.008,.86,ST,mix(H.spine,H.chest,.45)],
    [1.29,.180,.127,.112,.012,.84,ST,ch],[1.37,.190,.133,.119,.012,.84,ST,ch],[1.44,.200,.120,.121,.006,.80,ST,ch,.35],[1.498,.205,.094,.110,0,.78,ST,ch,.85],
    [1.528,.150,.081,.101,-.004,.92,ST,ch,.5],[1.548,.100,.072,.085,-.004,1,ST,mix(H.chest,H.neck,.4),.12],[1.549,.100,.072,.085,-.004,1,TR,mix(H.chest,H.neck,.4)],
    [1.562,.083,.068,.078,-.002,1,TR,mix(H.chest,H.neck,.5)],[1.563,.071,.064,.071,0,1,SK,mix(H.chest,H.neck,.6)],[1.590,.065,.061,.067,.004,1,SK,[[H.neck,1]]],[1.634,.061,.059,.063,.010,1,SK,mix(H.neck,H.head,.5)]];
  let prev=-1;for(const [y0,rx,zf,zb,zo0,e,zone,w,sh] of trunk){const s=P.length/3,y=TY(y0),zo=zo0+TZ(y);for(let k=0;k<NT;k++){const a=k/NT*Math.PI*2,c=Math.cos(a),sn=Math.sin(a);
      /* the hollow of the spine down the back, and of the breastbone down the chest */
      const groove=1-.07*Math.pow(Math.abs(sn),6)*(y0>1.05&&y0<1.46?1:0),x=rx*se(c,e);
      /* the shoulder line belongs to the collar-bones as well as to the chest: it rises when an arm does */
      let ww=w;if(sh){const t=Math.min(1,Math.max(0,(Math.abs(x)-.06)/.11)),k2=sh*t*t*(3-2*t);if(k2>.01)ww=[[H.chest,1-k2],[x>0?H.clavL:H.clavR,k2]]}vert(x,y,zo+(sn>=0?zf:zb)*se(sn,e)*groove,zone,ww)}if(prev>=0)band(prev,s,NT);else{const c=vert(0,y-.03,zo-.006,zone,w);fan(c,s,NT,true)}prev=s}

  /* ---- the head: latitude rings on an ellipsoid, narrowed to a jaw, with the nose as the one feature that is geometry */
  { const cy=HEAD_Y,cz=HEAD_Z,rx=.079,ry=.110,rz=.100,NH=18,LAT=12;let pr=-1;
    for(let i=0;i<=LAT;i++){const ph=-Math.PI/2+Math.PI*i/LAT,cp=Math.cos(ph),sp=Math.sin(ph);if(i===0){pr=vert(0,cy-ry*.93,cz+.014,SK,[[H.head,1]]);continue}
      if(i===LAT){const c=vert(0,cy+ry,cz-.006,ZONE.hair,[[H.head,1]]);fan(c,pr,NH,true);break}   /* (the crown faced inward: a hole in the top of every head, which nobody saw until a man lay on the grass) */
      const s=P.length/3;for(let k=0;k<NH;k++){const a=k/NH*Math.PI*2,c=Math.cos(a),sn=Math.sin(a);let x=rx*cp*c,y=cy+ry*sp,z=cz+rz*cp*sn;
        if(sp<-.15){const t=Math.min(1,(-sp-.15)/.85);x*=1-.22*t;z=cz+(z-cz)*(1-.20*t)+.016*t;y+=.012*t}              // jaw and chin
        if(sn>.2&&sp>-.55&&sp<.45)z-=.007*(1-Math.abs(sp));                                                          // the face is flatter than a ball
        const front=Math.max(0,sn-.84)/.16,nb=1-Math.abs(sp+.10)/.24;if(front>0&&nb>0)z+=.020*front*nb;              // nose
        if(sn>.5&&sp>.16&&sp<.34)z+=.004;                                                                             // brow
        if(Math.abs(c)>.93&&Math.abs(sp)<.22)x+=Math.sign(c)*.008;                                                    // ears
        /* hair: above a line that is high on the forehead and comes down behind the ears to the nape. Its vertices are marked
           (zone hair) and pushed out by the style when a man is made, so one head serves every cut */
        const line=sn>0?.34+.20*sn:.04-.34*Math.min(1,-sn*1.4)*(Math.abs(c)<.85?1:.4),hair=sp>line;let zone=hair?ZONE.hair:SK;
        vert(x,y,z,zone,[[H.head,1]])}
      if(i===1)fan(pr,s,NH);else band(pr,s,NH);pr=s}
    /* the face: small closed shapes set into the head */
    const ell=(x0,y0,z0,ax,ay,az,zone,nu,nv)=>{const top=vert(x0,y0+ay,z0,zone,[[H.head,1]]);let pv=-1;for(let j=1;j<nv;j++){const ph=Math.PI*j/nv,r0=P.length/3;for(let k=0;k<nu;k++){const a=k/nu*Math.PI*2;vert(x0+ax*Math.sin(ph)*Math.cos(a),y0+ay*Math.cos(ph),z0+az*Math.sin(ph)*Math.sin(a),zone,[[H.head,1]])}if(pv<0)fan(top,r0,nu,true);else band(pv,r0,nu,true);pv=r0}const bot=vert(x0,y0-ay,z0,zone,[[H.head,1]]);fan(bot,pv,nu)};
    for(const sd of [1,-1]){ell(sd*.031,cy+.010,cz+.0885,.0135,.0065,.008,ZONE.eye,8,4);ell(sd*.032,cy+.030,cz+.0895,.0195,.0042,.008,ZONE.brow,6,3);ell(sd*.0845,cy-.004,cz-.008,.009,.024,.014,SK,6,4)}
    ell(0,cy-.016,cz+.098,.0125,.024,.016,SK,6,4);ell(0,cy-.060,cz+.083,.023,.0042,.008,ZONE.lip,6,3) }

  /* ---- a limb: rings round an axis that points straight down from a joint; the arm is then turned out to where an arm rests.
     A row: distance down the axis, radius across, radius front to back, how far the section sits in front of the axis, zone, weights,
     and (the hand) a turn about the axis */
  const limb=(x0,y0,n,rows,turn,z0=0)=>{let pr=-1,first=-1;for(const [d,rx,rz,zo,zone,w,xo,tw] of rows){const s=P.length/3,ct=Math.cos((tw||0)*Math.sign(x0)),st=Math.sin((tw||0)*Math.sign(x0));for(let k=0;k<n;k++){const a=k/n*Math.PI*2,ex=rx*Math.cos(a),ez=zo+rz*Math.sin(a);let x=(xo||0)+ex*ct-ez*st,y=-d,z=ex*st+ez*ct;
        if(turn){const c=Math.cos(turn),sn=Math.sin(turn),xx=x*c-y*sn,yy=x*sn+y*c;x=xx;y=yy}vert(x0+x,y0+y,z0+z,zone,w)}if(pr>=0)band(pr,s,n,true);else first=s;pr=s}return [first,pr]};
  const endCap=(ring,n,d,x0,y0,zo,zone,w,turn,flip,z0=0)=>{zo+=z0;let x=0,y=-d;if(turn){const c=Math.cos(turn),sn=Math.sin(turn),xx=x*c-y*sn,yy=x*sn+y*c;x=xx;y=yy}const c=vert(x0+x,y0+y,zo,zone,w);fan(c,ring,n,flip)};

  for(const sd of [1,-1]){const L=sd>0,thigh=L?H.thighL:H.thighR,shin=L?H.shinL:H.shinR,foot=L?H.footL:H.footR,toe=L?H.toeL:H.toeR,arm=L?H.armL:H.armR,fore=L?H.foreL:H.foreR,hand=L?H.handL:H.handR,clav=L?H.clavL:H.clavR;
    const hx=sd*DIM.hipX,NL=12,th=[[thigh,1]],sn_=[[shin,1]];
    /* ---- shorts: a looser tube that hangs from the pelvis round the top of each thigh. There is no thigh under it: two skins
       there slide through each other the moment the leg lifts. The hem is closed back in to the leg */
    const shorts=[[-.035,.086,.104,-.004,SH,hp],[.04,.094,.116,.002,SH,mix(H.hips,thigh,.5)],[.12,.097,.117,.008,SH,mix(H.hips,thigh,.85)],[.205,.098,.114,.011,SH,th],[.206,.099,.115,.011,TR,th],[.220,.099,.115,.011,TR,th],[.221,.084,.097,.010,ZONE.sole,th]];
    limb(hx,DIM.hipY,NL,shorts);
    /* ---- leg: the thigh from under the hem, the knee as a blend, a calf that is fuller behind, a sock to under the knee */
    const leg=[[.19,.084,.096,.010,SK,th],[.27,.079,.088,.011,SK,th],[.345,.067,.074,.009,SK,th],[.39,.060,.065,.009,SK,mix(thigh,shin,.2)],[.42,.057,.060,.015,SK,mix(thigh,shin,.5)],[.45,.054,.056,.008,SK,mix(thigh,shin,.8)],[.462,.055,.057,.004,SK,sn_],
      [.463,.060,.062,.003,TR,sn_],[.478,.060,.063,0,TR,sn_],[.479,.060,.063,0,SO,sn_],[.54,.062,.069,-.010,SO,sn_],[.61,.059,.068,-.016,SO,sn_],[.70,.047,.052,-.006,SO,sn_],[.79,.038,.041,-.002,SO,sn_],[.835,.036,.039,-.002,SO,mix(shin,foot,.5)]];
    limb(hx,DIM.hipY,NL,leg);
    /* ---- boot: sections from the heel to the toe, flat underneath */
    { const ax=sd*DIM.hipX,secs=[[-.078,.026,.040],[-.055,.036,.070],[-.01,.041,.088],[.05,.045,.070],[.105,.048,.052],[.155,.044,.040],[.192,.030,.028]],NB=10;let pr=-1;
      secs.forEach(([z,w,h])=>{const s=P.length/3,wt=z<.07?[[foot,1]]:z<.12?mix(foot,toe,.5):[[toe,1]];for(let k=0;k<NB;k++){const a=k/NB*Math.PI*2,c=Math.cos(a),sn=Math.sin(a),yy=sn>=0?h*(.42+.58*sn):h*.42*(1-Math.pow(-sn,.55));vert(ax+w*se(c,.8),.004+yy,z-.006,sn<-.5?ZONE.sole:ZONE.boot,wt)}
        if(pr>=0)band(pr,s,NB);else{const c=vert(ax,.04,z-.022,ZONE.boot,[[foot,1]]);fan(c,s,NB,true)}pr=s});const c=vert(ax,.018,.205,ZONE.boot,[[toe,1]]);fan(c,pr,NB) }
    /* ---- arm: the cap of the shoulder (low: a shoulder is a slope and a round, not a ball on a shelf), a sleeve to the middle
       of the upper arm (to the wrist on a keeper), forearm, hand */
    const NA=10,SL=keeper?ST:SK,CU=keeper?ST:TR,turn=sd*ARM_A,sx=sd*DIM.shoulderX,sy=DIM.shoulderY,GL=keeper?ZONE.glove:SK,g=keeper?1.28:1,am=[[arm,1]],fo=[[fore,1]],hd=[[hand,1]];
    const rowsA=[[0,.018,.022,0,ST,mix(clav,arm,.5)],[.010,.034,.040,0,ST,mix(clav,arm,.62)],[.026,.046,.053,0,ST,mix(clav,arm,.78)],[.050,.053,.059,0,ST,mix(clav,arm,.92)],[.085,.055,.060,0,ST,am],[.110,.055,.059,0,ST,am],[.140,.055,.058,0,ST,am],
      [.141,.055,.058,0,CU,am],[.152,.055,.058,0,CU,am],[.153,.050,.053,.002,SL,am],[.20,.049,.052,.003,SL,am],[.262,.043,.045,0,SL,mix(arm,fore,.2)],[.30,.040,.042,-.002,SL,mix(arm,fore,.5)],[.335,.042,.044,0,SL,mix(arm,fore,.8)],
      [.38,.044,.046,.002,SL,fo],[.45,.038,.039,.002,SL,fo],[.525,.029,.031,0,keeper?TR:SL,mix(fore,hand,.35)],
      [.555,.022*g,.033*g,.004,GL,hd,0,.7],[.598,.026*g,.043*g,.008,GL,hd,0,.7],[.645,.025*g,.043*g,.008,GL,hd,0,.7],[.688,.020*g,.035*g,.006,GL,hd,0,.7]];
    const [first,last]=limb(sx,sy,NA,rowsA,turn,DIM.shoulderZ);endCap(last,NA,.716,sx,sy,.006,GL,hd,turn,false,DIM.shoulderZ);endCap(first,NA,-.005,sx,sy,0,ST,mix(clav,arm,.5),turn,true,DIM.shoulderZ);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('skinIndex',new T.Uint16BufferAttribute(SI,4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(SW,4));g.setIndex(I);g.computeVertexNormals();
  g.userData.zone=Uint8Array.from(Z);g.computeBoundingSphere();g.boundingSphere.radius=1.6;g.boundingSphere.center.set(0,.9,0);return g}

const BASE={};
const SKINS=['#f0c8a6','#e8b996','#d9a47c','#c98f66','#a8714c','#8a5a3c','#6b4530','#f0c8a6','#e2b08a','#c98f66'],HAIRS=['#15110e','#1d1612','#15110e','#3a2618','#2a1c12','#5b3d22','#8a6a3c','#c9a35a','#1d1612'],BOOTS=['#101216','#f4f4f0','#12161c','#e8ff3a','#ff5a1f','#19c2ff','#f4f4f0','#101216'];
const hash=n=>{let h=(Math.imul((n|0)+0x9e3779b9,2654435761)>>>0);h^=h>>>15;h=Math.imul(h,2246822519)>>>0;h^=h>>>13;return h>>>0};
const lum=c=>.299*c.r+.587*c.g+.114*c.b;

/* ---- the human surface --------------------------------------------------------------------------------------------------
   assets/play/man.bin, made by scripts/build-play-man.py from the MakeHuman base mesh (public domain, CC0): a real body — a
   head with ears and a nose, hands with fingers, calves, collar-bones — fitted to the skeleton above and dressed in a kit cut
   from its own surface. It is loaded once (loadMan), and from then on makeBody gives every man this surface; until then, in a
   browser that could not fetch it, and in the tests (which have no file to fetch), he is the lofted body below, which also
   stays as what throws his shadow. One geometry serves every man of a kind: what differs between two men is a palette of
   sixteen colours and a number, which are uniforms, and the cut of his hair (four geometries). The shader draws the collar,
   the cuffs, the band on the sock and the hem of the shorts from each vertex's distance to its garment's edge, so they are
   sharp at any size, and the number on his back from his own rest position, so it lies in the cloth and moves with it. */
let MAN=null,MAN_TRY=null;
export const manReady=()=>!!MAN;
export function parseMan(buf){try{const dv=new DataView(buf);if(dv.getUint32(0,true)!==0x4e414d47)return null;const jl=dv.getUint32(8,true),head=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,12,jl))),base=12+jl;
    /* a surface fitted to another skeleton is not this one's */
    for(const n of NAMES){const a=head.joint&&head.joint[n],b=JOINT[BONE[n]];if(!a||Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])+Math.abs(a[2]-b[2])>3e-3)return null}
    const part=(name,Type)=>{const [o,l]=head.buffers[name];return new Type(buf.slice(base+o,base+o+l))},p16=part('position',Int16Array),n=head.vertices,pos=new Float32Array(n*3);for(let i=0;i<n*3;i++)pos[i]=p16[i]*head.unit;
    return {head,n,pos,nrm:part('normal',Int8Array),si:part('skinIndex',Uint8Array),sw:part('skinWeight',Uint8Array),info:part('info',Uint8Array),index:part('index',Uint16Array),geo:{}}}catch(e){return null}}
export function loadMan(url){if(MAN)return Promise.resolve(true);if(MAN_TRY)return MAN_TRY;
  const wait=new Promise(r=>setTimeout(()=>r(false),9000)),get=(async()=>{try{const r=await fetch(url||new URL('./man.bin',import.meta.url));if(!r.ok)return false;MAN=parseMan(await r.arrayBuffer());return !!MAN}catch(e){return false}})();
  return MAN_TRY=Promise.race([get,wait]).then(ok=>{if(!ok)MAN_TRY=null;return ok})}
export function useMan(buf){MAN=buf?parseMan(buf):null;return !!MAN}      /* (for a page or a test that has the bytes already; nothing puts the lofted body back) */
const HAIR_VOL=[0,.005,.013,.009],HAIR_TOP=[0,.003,.012,.034];
function manGeo(keeper,cut){const key=(keeper?'k':'p')+cut;if(MAN.geo[key])return MAN.geo[key];const {n,pos,info,head}=MAN,p=new Float32Array(pos),sk=head.skull,vol=HAIR_VOL[cut],top=HAIR_TOP[cut];
  for(let i=0;i<n;i++){const j=i*3;
    if(info[i*4+3]){const x=p[j]-sk[0],y=p[j+1]-sk[1],z=p[j+2]-sk[2],L=Math.hypot(x,y,z)||1,up=Math.max(0,y/L),k=vol+top*up*up;p[j]+=x/L*k;p[j+1]+=y/L*k;p[j+2]+=z/L*k}     /* the cut of his hair: the layer over his scalp, pushed out from the middle of the skull */
    else if(keeper&&info[i*4]===ZONE.hand){const w=JOINT[p[j]>0?BONE.handL:BONE.handR];for(let k=0;k<3;k++)p[j+k]=w[k]+(p[j+k]-w[k])*1.2}}                                    /* a keeper's gloves are his hands, a fifth larger */
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('normal',new T.BufferAttribute(MAN.nrm,3,true));g.setAttribute('skinIndex',new T.BufferAttribute(MAN.si,4));g.setAttribute('skinWeight',new T.BufferAttribute(MAN.sw,4,true));
  g.setAttribute('aInfo',new T.BufferAttribute(info,4));g.setIndex(new T.BufferAttribute(MAN.index,1));g.boundingSphere=new T.Sphere(new T.Vector3(0,.9,0),1.6);return MAN.geo[key]=g}
/* a texture of soft noise for the folds of cloth and the lie of hair (made without a page: three channels at three scales) */
let FOLDS=null;
function foldsTexture(){if(FOLDS)return FOLDS;const N=128,d=new Uint8Array(N*N*4);let s=77123;const r=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296};
  const lat=n=>{const a=new Float32Array(n*n);for(let i=0;i<a.length;i++)a[i]=r();return (u,v)=>{const fx=u*n,fy=v*n,x0=Math.floor(fx)%n,y0=Math.floor(fy)%n,x1=(x0+1)%n,y1=(y0+1)%n,tx=fx-Math.floor(fx),ty=fy-Math.floor(fy),sx=tx*tx*(3-2*tx),sy=ty*ty*(3-2*ty);return (a[y0*n+x0]*(1-sx)+a[y0*n+x1]*sx)*(1-sy)+(a[y1*n+x0]*(1-sx)+a[y1*n+x1]*sx)*sy}},A=lat(5),B2=lat(11),C=lat(23),D=lat(47);
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const k=(j*N+i)*4,u=i/N,v=j/N;d[k]=(A(u,v)*.6+B2(u,v)*.4)*255;d[k+1]=(B2(u,v)*.5+C(u,v)*.5)*255;d[k+2]=(C(u,v)*.45+D(u,v)*.55)*255;d[k+3]=255}
  const t=new T.DataTexture(d,N,N,T.RGBAFormat);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return FOLDS=t}
const MAN_VS_PARS='attribute vec4 aInfo;varying vec4 vInfo;varying vec3 vRest;varying vec3 vRestN;\n',MAN_VS_MAIN='\n vInfo=aInfo;vRest=position;vRestN=normal;\n';
const MAN_FS_PARS=`uniform vec3 uPal[16];uniform vec3 uTrim[3];uniform vec3 uNumS;uniform vec4 uNumC;uniform sampler2D uNum,uFolds;uniform float uRim,uLong;varying vec4 vInfo;varying vec3 vRest;varying vec3 vRestN;
float manFold(){vec3 f=texture2D(uFolds,vRest.xy*vec2(1.3,3.4)+vRest.z*.5).rgb,g=texture2D(uFolds,vec2(vRest.x+vRest.z*.6,vRest.y)*vec2(4.,9.)).rgb;return f.r*.7+f.g*.22+g.g*.08;}
vec3 manBump(vec3 N,float h,float amp){vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition);float hx=dFdx(h),hy=dFdy(h);vec3 r1=cross(py,N),r2=cross(N,px);float det=dot(px,r1);return normalize(abs(det)*N-amp*sign(det)*(hx*r1+hy*r2));}
`;
const MAN_FS_COLOR=`
 int mz=int(vInfo.x+.5);vec3 mc=uPal[mz];float me=vInfo.y*.0005,ma=max(fwidth(me),.0004),mao=vInfo.z/255.,mcloth=0.,mrough=.62,mrim=1.;
 if(mz==1){mcloth=1.;mrough=.80;
   mc=mix(mc,uTrim[0],1.-smoothstep(.017-ma,.017+ma,me));                                           /* the collar and the cuffs */
   /* his number, on his back: where he is in his own rest pose says where on the cloth this is */
   if(vRestN.z<-.25&&uNumC.a>0.){vec2 nu=vec2(.5-vRest.x/.25,(vRest.y-1.125)/.25);if(nu.x>0.&&nu.x<1.&&nu.y>0.&&nu.y<1.){float na=texture2D(uNum,nu).a;mc=mix(mc,uNumC.rgb,na*smoothstep(-.25,-.5,vRestN.z));}}}
 else if(mz==3){mcloth=1.;mrough=.78;mc=mix(mc,uTrim[1],1.-smoothstep(.013-ma,.013+ma,me));
   if(vRestN.z>.3&&uNumC.a>0.){vec2 nu=vec2((vRest.x-.045)/.085,(vRest.y-.695)/.085);if(nu.x>0.&&nu.x<1.&&nu.y>0.&&nu.y<1.)mc=mix(mc,uNumS,texture2D(uNum,nu).a*.92);}}   /* and small on the front of his shorts */
 else if(mz==4){mcloth=.5;mrough=.84;mc=mix(mc,uTrim[2],(1.-smoothstep(.034-ma,.034+ma,me))*smoothstep(.006-ma,.006+ma,me));}
 else if(mz==7){float hs=texture2D(uFolds,vec2(atan(vRest.x,vRest.z+.0001)*2.2,vRest.y*3.)*vec2(9.,1.6)).b;mc*=.78+.44*hs;mrough=.62;mrim=.35;}                                  /* hair has a lie */
 else if(mz==5){mrough=.38;}else if(mz==6){mrough=.7;}else if(mz==8){mrough=.2;}else if(mz==15){mrough=.3;}else if(mz==9){mrough=.7;mcloth=.3;}
 else if(mz==14&&uLong>.5){mcloth=.6;mrough=.8;}
 else if(mz==0||mz==13||mz==14||mz==12||mz==11){mrough=.58;if(mz!=11)mc*=vec3(.90,.86,.84);}                         /* skin under a lamp: it is the palest thing on the pitch and the first to burn out */
 float mfold=mcloth>0.?manFold():.5;
 diffuseColor.rgb=mc*(mcloth>0.?(.95+.10*mfold):1.)*mix(1.,mao,.62);
`;
function manMaterial(u){const m=new T.MeshStandardMaterial({roughness:.7,metalness:0,envMapIntensity:1.05});m.userData.u=u;
  m.onBeforeCompile=sh=>{Object.assign(sh.uniforms,u);
    sh.vertexShader=MAN_VS_PARS+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>'+MAN_VS_MAIN);
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\n'+MAN_FS_PARS).replace('#include <color_fragment>','#include <color_fragment>'+MAN_FS_COLOR)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=mrough;')
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n if(mcloth>0.)normal=manBump(normal,mfold,.0045*mcloth);')
      /* the shade he keeps on himself takes the light of the sky and of the stands more than a lamp's, and a cold edge of light stands him off the grass */
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n {float rimF=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),3.2);totalEmissiveRadiance+=vec3(.46,.60,.82)*rimF*uRim*mao*mrim*(.35+.65*clamp(normal.y*.5+.5,0.,1.));}')
      .replace('#include <lights_fragment_end>','#include <lights_fragment_end>\n reflectedLight.indirectDiffuse*=mao;reflectedLight.indirectSpecular*=mao*mao;')};
  m.customProgramCacheKey=()=>'play-man-1';return m}
const lin=c=>new T.Color(c);
function makeMan(opts,id,h,keeper){const cut=opts.cut!=null?opts.cut:opts.hair?1+(h>>>5)%3:[1,1,2,0,1,2,3,1,2,1,0,2][(h>>>5)%12],geo=manGeo(keeper,cut);
  const bones=NAMES.map(n=>{const b=new T.Bone();b.name=n;return b});bones.forEach((b,i)=>{const p=PARENT[i],j=JOINT[i];if(p<0)b.position.set(j[0],j[1],j[2]);else{const q=JOINT[p];b.position.set(j[0]-q[0],j[1]-q[1],j[2]-q[2]);bones[p].add(b)}});
  const pal=new Float32Array(48),trims=new Float32Array(9),numC=new T.Vector4(1,1,1,0),u={uPal:{value:pal},uTrim:{value:trims},uNumC:{value:numC},uNumS:{value:new T.Color(1,1,1)},uNum:{value:null},uFolds:{value:foldsTexture()},uRim:{value:opts.rim!=null?opts.rim:.3},uLong:{value:keeper?1:0}};
  const mat=manMaterial(u),mesh=new T.SkinnedMesh(geo,mat);mesh.castShadow=true;mesh.frustumCulled=false;const group=new T.Group();group.add(bones[0]);group.add(mesh);group.updateMatrixWorld(true);mesh.bind(new T.Skeleton(bones));
  const body={group,mesh,bones,keeper,id,cut,hi:true,zone:MAN.info,col:pal,
    paint(o){const kit=lin(o.kit||'#c8102e'),trim=lin(o.trim||'#ffffff'),skin=lin(o.skin||SKINS[h%SKINS.length]),hair0=lin(o.hair||HAIRS[(h>>>9)%HAIRS.length]),hair=cut===0?skin.clone().lerp(hair0,.5):hair0;
      const shorts=lin(o.shorts||(Math.abs(lum(kit)-lum(trim))<.12?(lum(kit)>.5?'#1c2430':'#f1f1ee'):o.trim||'#ffffff')),socks=lin(o.socks||o.kit||'#c8102e'),boot=lin(o.boots||BOOTS[(h>>>13)%BOOTS.length]),glove=lin(o.glove||'#f4f6f2');
      const P=[skin,kit,trim,shorts,socks,boot,boot.clone().multiplyScalar(.3),hair,lin('#2a1a10'),glove,lin('#ffd23a'),cut===0?skin.clone().multiplyScalar(.5):hair.clone().lerp(skin,.2),skin.clone().multiply(lin('#c98a84')).lerp(skin,.45),keeper?glove:skin,keeper?kit:skin,lin('#d9d6cf')];
      P.forEach((c,i)=>{pal[i*3]=c.r;pal[i*3+1]=c.g;pal[i*3+2]=c.b});
      /* the trim: the collar and cuffs in the club's second colour; the hem of the shorts in the shirt's unless they are the shirt's colour already; a band on the sock */
      const tS=trim,tH=Math.abs(lum(shorts)-lum(kit))<.08?trim:kit,tK=Math.abs(lum(socks)-lum(trim))<.08?shorts:trim;[tS,tH,tK].forEach((c,i)=>{trims[i*3]=c.r;trims[i*3+1]=c.g;trims[i*3+2]=c.b});
      const nc=lin(o.numberColor||(lum(kit)>.36?'#14263d':'#fff6e2'));numC.set(nc.r,nc.g,nc.b,u.uNum.value?1:0);u.uNumS.value.copy(lin(lum(shorts)>.36?'#14263d':'#fff6e2'));this.kitLum=lum(kit);this.skin=skin;this.long=keeper;return this}};
  if(opts.number!=null&&typeof document!=='undefined'){const cv=document.createElement('canvas');cv.width=cv.height=128;const x=cv.getContext('2d');x.clearRect(0,0,128,128);x.fillStyle='#fff';x.font='900 '+(String(opts.number).length>1?86:100)+'px "Arial Narrow", Arial, sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(String(opts.number),64,70);
    const tx=new T.CanvasTexture(cv);tx.anisotropy=4;u.uNum.value=tx;body.numberTex=tx}
  body.paint(opts);
  /* what throws his shadow, and what a far or slow picture may draw instead of him: the lofted body on the same bones */
  body.shadowGeometry=BASE[keeper?'k':'p']||(BASE[keeper?'k':'p']=build(keeper));
  body.dispose=()=>{mat.dispose();mesh.skeleton.dispose();if(body.numberTex)body.numberTex.dispose()};return body}

/* opts: {id, kit, trim, shorts, socks, skin, hair, cut (0 shaved, 1 short, 2 full, 3 high), boots, keeper, glove, number,
   captain}. Whatever is not given is dealt from the id, so a man looks the same in every match. Returns {group, mesh, bones…}. */
export function makeBody(opts={}){const keeper=!!opts.keeper,id=opts.id|0,h=hash(id);if(MAN&&!opts.plain)return makeMan(opts,id,h,keeper);
  const base=BASE[keeper?'k':'p']||(BASE[keeper?'k':'p']=build(keeper)),geo=new T.BufferGeometry();
  for(const k of ['normal','skinIndex','skinWeight'])geo.setAttribute(k,base.getAttribute(k));geo.setIndex(base.getIndex());geo.boundingSphere=base.boundingSphere;
  const zone=base.userData.zone,col=new Float32Array(zone.length*3);geo.setAttribute('color',new T.BufferAttribute(col,3));
  /* the cut of his hair: the head's hair vertices pushed out from the middle of the skull */
  const cut=opts.cut!=null?opts.cut:opts.hair?1+(h>>>5)%3:[1,1,2,0,1,2,3,1,2,1,0,2][(h>>>5)%12],vol=[0,.006,.016,.011][cut],top=[0,.002,.010,.034][cut];
  if(vol||top){const src=base.getAttribute('position'),pos=new Float32Array(src.array);for(let i=0;i<zone.length;i++)if(zone[i]===ZONE.hair){const x=pos[i*3],y=pos[i*3+1]-HEAD_Y,z=pos[i*3+2]-HEAD_Z,L=Math.hypot(x,y,z)||1,up=Math.max(0,y/L),k=vol+top*up*up;pos[i*3]+=x/L*k;pos[i*3+1]+=y/L*k;pos[i*3+2]+=z/L*k}geo.setAttribute('position',new T.BufferAttribute(pos,3))}
  else geo.setAttribute('position',base.getAttribute('position'));
  const bones=NAMES.map(n=>{const b=new T.Bone();b.name=n;return b});bones.forEach((b,i)=>{const p=PARENT[i],j=JOINT[i];if(p<0)b.position.set(j[0],j[1],j[2]);else{const q=JOINT[p];b.position.set(j[0]-q[0],j[1]-q[1],j[2]-q[2]);bones[p].add(b)}});
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.74,metalness:0,envMapIntensity:1.1}),mesh=new T.SkinnedMesh(geo,mat);mesh.castShadow=true;mesh.frustumCulled=false;
  const group=new T.Group();group.add(bones[0]);group.add(mesh);group.updateMatrixWorld(true);mesh.bind(new T.Skeleton(bones));
  const body={group,mesh,bones,keeper,id,zone,col,cut,paint(o){const c=new T.Color(),kit=new T.Color(o.kit||'#c8102e'),trim=new T.Color(o.trim||'#ffffff');
      const skin=new T.Color(o.skin||SKINS[h%SKINS.length]),hair0=new T.Color(o.hair||HAIRS[(h>>>9)%HAIRS.length]),hair=cut===0?skin.clone().lerp(hair0,.42):hair0;
      /* shorts and socks: the club's second colour unless that would be the shirt again */
      const shorts=new T.Color(o.shorts||(Math.abs(lum(kit)-lum(trim))<.12?(lum(kit)>.5?'#1c2430':'#f1f1ee'):o.trim||'#ffffff')),socks=new T.Color(o.socks||o.kit||'#c8102e'),boot=new T.Color(o.boots||BOOTS[(h>>>13)%BOOTS.length]);
      const pal=[skin,kit,trim,shorts,socks,boot,boot.clone().multiplyScalar(.3),hair,new T.Color('#17120f'),new T.Color(o.glove||'#f4f6f2'),new T.Color('#ffd23a'),cut===0?skin.clone().multiplyScalar(.45):hair.clone().lerp(skin,.15),skin.clone().multiplyScalar(.62)];
      for(let i=0;i<zone.length;i++){c.copy(pal[zone[i]]);col[i*3]=c.r;col[i*3+1]=c.g;col[i*3+2]=c.b}geo.attributes.color.needsUpdate=true;this.kitLum=lum(kit);this.skin=skin;return this}};
  body.paint(opts);
  /* when one man leaves in the middle of a match (a substitution). His geometry is not disposed of here: it shares its buffers
     with every other body, and they are let go together when the view is */
  body.dispose=()=>{mat.dispose();mesh.skeleton.dispose();if(body.numberMesh){body.numberMesh.geometry.dispose();body.numberMesh.material.map.dispose();body.numberMesh.material.dispose()}};
  /* the number on his back rides the chest, dark on a light shirt and light on a dark one */
  if(opts.number!=null&&typeof document!=='undefined'){const cv=document.createElement('canvas');cv.width=cv.height=128;const x=cv.getContext('2d');x.clearRect(0,0,128,128);x.fillStyle=opts.numberColor||(body.kitLum>.42?'#14263d':'#fff6e2');x.font='900 96px Arial, sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(String(opts.number),64,70);
    const tx=new T.CanvasTexture(cv);tx.colorSpace=T.SRGBColorSpace;const pl=new T.Mesh(new T.PlaneGeometry(.2,.2),new T.MeshBasicMaterial({map:tx,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3}));pl.position.set(0,1.262-JOINT[BONE.chest][1],-.106);pl.rotation.y=Math.PI;bones[BONE.chest].add(pl);body.numberMesh=pl}
  return body}

/* What a referee and his assistants carry: hung on a hand bone (body.bones[BONE.handR]), where a limb points along its own -y.
   The flag is a stick and a cloth of two colours; the card is a card, and is shown only while it is shown. */
export function makeFlag(){const g=new T.Group(),st=new T.Mesh(new T.CylinderGeometry(.011,.011,.6,6),new T.MeshStandardMaterial({color:0x26282c,roughness:.6}));st.position.y=-.33;g.add(st);
  let map=null;if(typeof document!=='undefined'){const cv=document.createElement('canvas');cv.width=cv.height=2;const x=cv.getContext('2d');x.fillStyle='#ffd21e';x.fillRect(0,0,2,2);x.fillStyle='#e8322c';x.fillRect(0,0,1,1);x.fillRect(1,1,1,1);map=new T.CanvasTexture(cv);map.magFilter=T.NearestFilter;map.colorSpace=T.SRGBColorSpace}
  const cl=new T.Mesh(new T.PlaneGeometry(.36,.28),new T.MeshStandardMaterial({color:map?0xffffff:0xffd21e,map,side:T.DoubleSide,roughness:.8,emissive:0x664400,emissiveIntensity:.35}));cl.position.set(0,-.48,.19);cl.rotation.y=Math.PI/2;g.add(cl);
  g.userData.dispose=()=>{st.geometry.dispose();st.material.dispose();cl.geometry.dispose();cl.material.dispose();map&&map.dispose()};return g}
export function makeCard(){const m=new T.Mesh(new T.BoxGeometry(.085,.115,.005),new T.MeshBasicMaterial({color:0xffd21e,fog:false}));m.position.set(0,-.15,.025);m.visible=false;
  m.userData.show=k=>{m.visible=!!k;if(k)m.material.color.set(k==='red'?0xe5252a:0xffd21e)};m.userData.dispose=()=>{m.geometry.dispose();m.material.dispose()};return m}

