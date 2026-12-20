// How a body (body.js) moves. Nothing here is a recorded clip: the owner chose movement built in code over files of captured
// motion, so this is a small model of a man on his feet — and the one rule everything else hangs from is that A FOOT THAT IS
// ON THE GROUND STAYS WHERE IT IS.
//
// A played clip slides: the figure is carried along by the simulation while its legs run a cycle that knows nothing of how
// far it has gone, and the eye reads that as a doll on a string. Here the feet are the ground truth. Each foot is either
// planted at a point of the pitch (in world co-ordinates, where it stays while the body travels over it) or in the air on its
// way to where it will be needed next: ahead of the hip by a little under half the distance the body will cover while it
// stands on it. The pelvis rides as high as the standing leg allows, the legs are solved from hip to ankle (two-bone inverse
// kinematics), and everything above the pelvis answers the legs: the pelvis turns with the stride, the chest against it, the
// arms against the legs, and the head stays on what the man is looking at. Walking, jogging, sprinting, side-stepping, backing
// off and turning on the spot are therefore one thing at different numbers (cadence, how long a foot stays down, how high it
// lifts), not six clips with joins between them.
//
// On top of that sit actions, which are short and have a moment that must be exact: a kick meets the ball at the instant the
// simulation lets it go (the swing is timed backwards from that instant), a keeper's hands go to where the ball is. They are
// written as paths for a foot or a hand and solved by the same inverse kinematics.
//
// Co-ordinates: the world is x along the pitch, z across it, y up. A body faces its own +z; its left is its own +x. "Local"
// below always means the frame that stands on the ground under the man and is turned as he is (not the frame of a bone).
import * as T from '../demo3d/vendor/three.js';
import {BONE as B,DIM,REST} from './body.js';

const V3=T.Vector3,Qn=T.Quaternion,PI=Math.PI;
const clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t,sat=t=>t<0?0:t>1?1:t,smooth=t=>{t=sat(t);return t*t*(3-2*t)};
const wrap=a=>{a=(a+PI)%(2*PI);if(a<0)a+=2*PI;return a-PI},damp=(cur,to,rate,dt)=>cur+(to-cur)*(1-Math.exp(-rate*dt)),hyp=Math.hypot;
const AX=new V3(1,0,0),AY=new V3(0,1,0),AZ=new V3(0,0,1),DOWN=new V3(0,-1,0);
const rel=(a,b)=>new V3(REST[a][0]-REST[b][0],REST[a][1]-REST[b][1],REST[a][2]-REST[b][2]);
const O_SPINE=rel(B.spine,B.hips),O_CHEST=rel(B.chest,B.spine);
const O_HIP=[rel(B.thighL,B.hips),rel(B.thighR,B.hips)],O_SH=[rel(B.armL,B.chest),rel(B.armR,B.chest)],O_CLAV=[rel(B.clavL,B.chest),rel(B.clavR,B.chest)],O_ARM=[rel(B.armL,B.clavL),rel(B.armR,B.clavR)];
const ARM_REST=[new V3(DIM.armDir[0],DIM.armDir[1],0),new V3(-DIM.armDir[0],DIM.armDir[1],0)];
const ARM_C=ARM_REST.map(d=>new Qn().setFromUnitVectors(DOWN,d).invert());            // takes the direction an arm rests in to straight down
const ELBOW=ARM_REST.map(d=>new V3().crossVectors(d,AZ).normalize());                  // the axis an elbow bends about, so that it bends forward
const THIGH=[B.thighL,B.thighR],SHIN=[B.shinL,B.shinR],FOOT=[B.footL,B.footR],TOE=[B.toeL,B.toeR],ARM=[B.armL,B.armR],FORE=[B.foreL,B.foreR],HAND=[B.handL,B.handR],CLAV=[B.clavL,B.clavR];
const LEG=DIM.thigh+DIM.shin,ARMLEN=DIM.upper+DIM.fore;

/* ---- the numbers of a gait, all as functions of speed in metres a second */
export const GAIT={
  cadence:s=>1.55+.33*Math.min(s,8.5),                                   // steps a second: 2 walking, 2.7 jogging, 4.2 flat out
  sweep:s=>.70+.10*sat((s-1)/2.5),                                       // metres the body travels over one planted foot: about the same at any run, because a leg is as long as it is
  duty:s=>s<.3?.6:clamp(GAIT.sweep(s)*GAIT.cadence(s)/(2*s),.21,.6),     // the share of a stride one foot is down: under a half is a run (both feet off the ground)
  lift:s=>Math.min(.50,.05+.012*s+.0062*s*s),                            // how high the foot comes: a walk clears the grass, a sprint brings the heel to the hip
  width:s=>Math.max(.045,.095-.007*s),                                   // half the distance between the two lines of footprints
  lean:s=>.02+.021*Math.min(s,8.5),                                      // radians forward
  drop:s=>.004+.007*Math.min(s,8),                                      // how much lower the pelvis rides than standing
  ahead:s=>.42-.06*sat((s-1.8)/2.6)};                                    // of that sweep, the part in front of the hip when the foot lands                                      // how much lower the pelvis rides than standing
const MOVE=.25,REACH=.56,LMAX=LEG-.004;

/* an orientation from the direction a limb points (its own -y) and the way its front should face (its own +z) */
const a1=new V3(),a2=new V3(),a3=new V3(),mB=new T.Matrix4();
function aimQ(out,dir,front){const y=a1.copy(dir).multiplyScalar(-1),z=a2.copy(front).addScaledVector(y,-front.dot(y));if(z.lengthSq()<1e-8){z.copy(Math.abs(y.z)<.9?AZ:AX);z.addScaledVector(y,-z.dot(y))}z.normalize();a3.crossVectors(y,z);mB.makeBasis(a3,y,z);return out.setFromRotationMatrix(mB)}
/* two bones from a joint to a target: where the middle joint goes. Lengths a and b, the bend toward pole. The target is pulled
   in when it is out of reach; returns true when it was. */
const b1=new V3(),b2=new V3(),b3=new V3();
function twoBone(root,target,a,b,pole,mid){const d=b1.subVectors(target,root);let L=d.length(),cut=false;const max=a+b-.003,min=Math.abs(a-b)+.03;if(L>max){d.multiplyScalar(max/L);L=max;cut=true}else if(L<min){if(L<1e-5)d.set(0,-1,0);else d.multiplyScalar(min/L);L=min}
  const dir=b2.copy(d).divideScalar(L),ca=clamp((a*a+L*L-b*b)/(2*a*L),-1,1),sa=Math.sqrt(1-ca*ca),perp=b3.copy(pole).addScaledVector(dir,-pole.dot(dir));if(perp.lengthSq()<1e-8){perp.copy(AZ).addScaledVector(dir,-dir.z)}perp.normalize();
  mid.copy(root).addScaledVector(dir,a*ca).addScaledVector(perp,a*sa);target.copy(root).add(d);return cut}
const hash=n=>{let h=(Math.imul((n|0)+0x9e3779b9,2654435761)>>>0);h^=h>>>15;h=Math.imul(h,2246822519)>>>0;h^=h>>>13;return h>>>0};

function newFoot(i){return {i,side:i?-1:1,down:true,skip:false,hold:false,busy:false,miss:0,tgt:null,pp:0,x:0,y:0,z:0,lx:0,lz:0,lyaw:0,t:0,T:.3,st:0,yaw:0,pitch:0,u:.5,fw:0,lx_:0,lz_:0,cut:false}}

/* opts: {scale: how much larger than its own metres the body is drawn (the view draws a man a little over life size); everything
   here runs in the body's metres, so a bigger man takes a longer stride and not a quicker one; ballR: the ball's radius as drawn;
   left: true or false to say which foot he kicks with} */
export function createMotion(body,opts={}){const bn=body.bones,idh=hash(body.id|0),KS=opts.scale||1,BALL_R=(opts.ballR||.11)/KS;
  const m={body,x:0,z:0,yaw:0,vx:0,vz:0,speed:0,ax:0,az:0,phase:0,clock:false,fix:false,started:false,time:0,feet:[newFoot(0),newFoot(1)],
    hipY:DIM.hipY,lean:0,bank:0,sway:0,crouch:0,carry:0,wide:0,lookY:0,lookP:0,tw:0,list:0,mood:0,
    kickSide:opts.left!=null?(opts.left?0:1):(idh%5===0?0:1),              // the foot he kicks with: one man in five is left-footed
    seed:(idh%1000)/1000,ball:new V3(),ballOn:false};
  /* what the frame is solved from: filled by the gait, changed by whatever he is doing */
  const R={hp:new V3(),hx:0,hy:0,hz:0,sx:0,sy:0,sz:0,nx:0,ny:0,nz:0,
    foot:[{p:new V3(),gx:0,gy:0,gz:0,pitch:0,yaw:0,pole:new V3(),ground:true,down:true,late:false,air:false},{p:new V3(),gx:0,gy:0,gz:0,pitch:0,yaw:0,pole:new V3(),ground:true,down:true,late:false,air:false}],fit:true,
    arm:[{ab:0,sig:0,el:0,ik:0,tg:new V3(),pole:new V3()},{ab:0,sig:0,el:0,ik:0,tg:new V3(),pole:new V3()}]};
  m.rig=R;
  const hipsQ=new Qn(),spineQ=new Qn(),chestQ=new Qn(),q1=new Qn(),q2=new Qn(),q3=new Qn(),inv=new Qn(),eu=new T.Euler(0,0,0,'YXZ');
  const hipsP=new V3(),chestP=new V3(),v1=new V3(),v2=new V3(),v3=new V3(),v4=new V3(),knee=new V3(),ank=new V3(),rootJ=new V3(),dir=new V3(),up=new V3(),h=new V3(),sh=new V3(),el=new V3(),wr=new V3();
  const setLocal=(i,worldQ,parentQ)=>{bn[i].quaternion.copy(inv.copy(parentQ).invert()).multiply(worldQ)};
  /* between the world (the pitch's metres) and his own frame (the body's metres, on the ground under him, turned as he is) */
  const toLocal=(out,wx,wy,wz)=>{const c=Math.cos(m.yaw),s=Math.sin(m.yaw),dx=wx/KS-m.x,dz=wz/KS-m.z;return out.set(dx*c-dz*s,wy/KS,dx*s+dz*c)};
  const toWorld=(out,l)=>{const c=Math.cos(m.yaw),s=Math.sin(m.yaw);return out.set((m.x+l.x*c+l.z*s)*KS,l.y*KS,(m.z-l.x*s+l.z*c)*KS)};
  /* a point of the ground in his own metres (where feet are kept) to his frame */
  const gLocal=(out,gx,gy,gz)=>{const c=Math.cos(m.yaw),s=Math.sin(m.yaw),dx=gx-m.x,dz=gz-m.z;return out.set(dx*c-dz*s,gy,dx*s+dz*c)},gWorld=(out,l)=>{const c=Math.cos(m.yaw),s=Math.sin(m.yaw);return out.set(m.x+l.x*c+l.z*s,l.y,m.z-l.x*s+l.z*c)};
  m.toLocal=toLocal;m.toWorld=toWorld;m.scale=KS;
  const homeOf=(f,out)=>{const w=GAIT.width(m.speed)+m.wide,c=Math.cos(m.yaw),s=Math.sin(m.yaw);out.x=m.x+f.side*w*c;out.z=m.z-f.side*w*s;return out};
  const err=f=>{homeOf(f,h);return Math.max(hyp(f.x-h.x,f.z-h.z)/.22,Math.abs(wrap(f.yaw-m.yaw))/.7)};
  function plant(f){homeOf(f,h);f.down=true;f.x=h.x;f.z=h.z;f.y=0;f.pitch=0;f.yaw=m.yaw;f.u=.5;f.st=0;f.skip=false;f.hold=false;f.busy=false;f.tgt=null}
  m.reset=s=>{m.resets=(m.resets||0)+1;m.x=s.x/KS;m.z=s.z/KS;m.yaw=s.yaw||0;m.vx=m.vz=m.speed=m.ax=m.az=0;m.clock=false;m.fix=false;for(const f of m.feet)plant(f);m.started=true;m.hipY=DIM.hipY-m.crouch*.15;m.ballOn=false;if(m.clear)m.clear()};

  /* ================= where he is, how fast, which way ================= */
  function root(s,dt){const sx=s.x/KS,sz=s.z/KS,jump=hyp(sx-m.x,sz-m.z);if(!m.started||jump>Math.max(.7,13*dt)){const cr=m.crouch;m.reset(s);m.crouch=cr}   /* he has been put somewhere else (a restart): no stride covers that. (Nobody runs at forty metres a second: the line used to be a metre and a half in a frame, and a man moved one metre at a restart trailed a leg behind him) */
    let vx=s.vx!=null?s.vx/KS:(dt>0?(sx-m.x)/dt:0),vz=s.vz!=null?s.vz/KS:(dt>0?(sz-m.z)/dt:0);const k=1-Math.exp(-20*dt),pvx=m.vx,pvz=m.vz;
    /* how fast he is said to be going, unless that is not how he is moving: a man held up against another is told to sprint and
       goes nowhere, and legs that believed the telling strode out at a foot they could not reach */
    if(dt>0&&s.vx!=null&&m.started){const rx=(sx-m.x)/dt,rz=(sz-m.z)/dt,d=hyp(rx-vx,rz-vz);if(d>.8){const w=sat((d-.8)/1.6);vx+=(rx-vx)*w;vz+=(rz-vz)*w}}
    m.vx+=(vx-m.vx)*k;m.vz+=(vz-m.vz)*k;m.x=sx;m.z=sz;m.speed=hyp(m.vx,m.vz);
    if(dt>0){m.ax=damp(m.ax,(m.vx-pvx)/dt,7,dt);m.az=damp(m.az,(m.vz-pvz)/dt,7,dt)}
    m.yaw=wrap(m.yaw+wrap((s.yaw==null?m.yaw:s.yaw)-m.yaw)*(1-Math.exp(-(s.turn||12)*dt)));m.time+=dt}

  /* ================= the feet: which is down, where, and where the one in the air is going ================= */
  function lift(f,T){f.down=false;f.lx=f.x;f.lz=f.z;f.lyaw=f.yaw;f.t=0;f.T=T;f.skip=true}
  function stepFeet(s,dt){const sp=m.speed,moving=sp>MOVE,duty=GAIT.duty(sp),T2=2/GAIT.cadence(sp),stanceT=duty*T2,swingT=Math.max(.13,(1-duty)*T2),L=m.feet[0],Rf=m.feet[1],air=!L.down||!Rf.down;
    /* standing: nothing steps unless a foot has been left behind or the body has turned over it */
    let fix=false;if(!moving&&!air){const e=Math.max(L.busy?0:err(L),Rf.busy?0:err(Rf));fix=m.fix?e>.35:e>1}m.fix=fix;
    const run=moving||fix;
    if(run&&!m.clock){let first=L;                                           // the clock starts with the foot that is furthest behind
      if(moving){const d0=(L.x-m.x)*m.vx+(L.z-m.z)*m.vz,d1=(Rf.x-m.x)*m.vx+(Rf.z-m.z)*m.vz;first=d0<=d1?L:Rf}else first=err(L)>=err(Rf)?L:Rf;
      m.phase=(duty-(first.i?.5:0)+1.0005)%1;L.skip=Rf.skip=false}
    m.clock=run;if(run)m.phase=(m.phase+dt/T2)%1;
    const c=Math.cos(m.yaw),sn=Math.sin(m.yaw);
    for(const f of m.feet){if(f.busy)continue;const p=(m.phase+(f.i?.5:0))%1,win=p>=duty;if(p<f.pp)f.skip=false;f.pp=p;   /* one lift a stride: a foot that left early (the body ran on without it) has had its turn until its clock comes round again */
      if(f.down){f.st+=dt;let go=false;
        if(run&&win&&!f.skip&&!f.hold){if(moving||err(f)>.35)go=true;else f.skip=true}
        /* the body has gone on without it. That lifts a foot whoever asked it to stay (the foot a kick stands on, the one a
           tackle is made from): held where it stood while he ran on, a leg was stretched out behind him for as long as it took */
        if(!go){const hx=m.x+f.side*DIM.hipX*c,hz=m.z-f.side*DIM.hipX*sn;if(hyp(f.x-hx,f.z-hz)>REACH+(f.hold?.12:0))go=true}
        if(go)lift(f,moving?swingT:.24)}
      if(!f.down){f.t+=dt;const u=Math.min(1,f.t/f.T),rem=f.T-f.t;homeOf(f,h);   /* rem goes below nothing in the frame it lands: it came down that long ago, where the target was then */
        /* it lands where the hip will be when it comes down, plus what the body covers in the first part of standing on it */
        const ahead=rem+stanceT*GAIT.ahead(sp),g=f.tgt,tx=g?g.x:h.x+m.vx*ahead,tz=g?g.z:h.z+m.vz*ahead,e=smooth(u);f.x=lerp(f.lx,tx,e);f.z=lerp(f.lz,tz,e);
        f.y=(moving?GAIT.lift(sp):.07)*Math.sin(PI*Math.pow(u,.78));f.yaw=f.lyaw+wrap((g?g.yaw:m.yaw)-f.lyaw)*e;f.u=u;
        if(u>=1){f.down=true;f.y=0;f.st=0;f.tgt=null}}}}

  /* ================= the gait as a pose ================= */
  function gaitPose(s,dt){const sp=m.speed,go=sat(sp/1.2),run=sat((sp-1.8)/2.6),c=Math.cos(m.yaw),sn=Math.sin(m.yaw),k=dt>0?dt:1;
    const vf=m.vx*sn+m.vz*c,af=m.ax*sn+m.az*c,al=m.ax*c-m.az*sn,back=vf<-.3?sat(-vf/1.6):0,fwdGo=sat(Math.abs(vf)/1.2);
    const stanceT=GAIT.duty(sp)*2/GAIT.cadence(sp),Ls=Math.max(.2,sp*stanceT);
    m.crouch=damp(m.crouch,s.crouch||0,9,k);m.carry=damp(m.carry,s.carry?1:0,8,k);m.wide=damp(m.wide,(s.crouch||0)*.11+(s.wide||0),8,k);
    m.idleT=(m.idleT||m.seed*20)+dt;const br=Math.sin(m.idleT*1.7+m.seed*6),drift=Math.sin(m.idleT*.63+m.seed*9);
    /* the feet as the body sees them, and how far through its time on the ground each is */
    let dip=0,low=1e9,nDown=0,swL=0,swR=0;const AH=GAIT.ahead(sp),vl=m.vx*c-m.vz*sn;
    for(const f of m.feet){const F=R.foot[f.i];gLocal(v1,f.x,0,f.z);f.px=v1.x;f.pz=v1.z;f.fw=clamp(v1.z/.40,-1,1);
      let pitch;
      if(f.down){nDown++;const along=sp>MOVE?((f.x-m.x)*m.vx+(f.z-m.z)*m.vz)/sp:0,u=sp>MOVE?clamp(AH-along/Ls,0,1):.5;f.u=u;
        /* heel first when walking, flat when running; the heel comes up before the foot leaves */
        pitch=u<.16?lerp(-.30*(1-run)*go*(1-back),0,u/.16):u>.5?(.60+.34*run)*go*smooth((u-.5)/.5):0;if(s.toes)pitch=Math.max(pitch,s.toes);
        dip=Math.max(dip,Math.sin(PI*u))}
      else{const u=f.u,off=(.60+.34*run)*go;pitch=lerp(off,-.10-.16*(1-run)*go,smooth((u-.12)/.62));if(f.i)swR=Math.sin(PI*u);else swL=Math.sin(PI*u)}
      f.pitch=damp(f.pitch,pitch,34,k);
      F.gx=v1.x;F.gy=f.y;F.gz=v1.z;F.pitch=f.pitch;F.yaw=wrap(f.yaw-m.yaw)+f.side*.11;F.ground=true;F.down=f.down;F.late=f.down&&f.u>=.5&&sp>MOVE;   /* a foot being left behind by a man who is going somewhere lifts its heel; under a man who stands, the pelvis comes down to it instead */
      F.pole.set(Math.sin(F.yaw)*.9+f.side*.12,0,Math.cos(F.yaw)*.9+.4).normalize();
      /* the pelvis can be no higher than a leg that has just come down can reach, and it is already there when the foot arrives */
      if(f.down&&f.u<.62){ankleOf(F,F.pitch,v2);const dx=v2.x-f.side*DIM.hipX,dz=v2.z-m.lean*.12,lim=Math.sqrt(Math.max(.04,LMAX*LMAX-dx*dx-dz*dz))+v2.y;if(lim<low)low=lim}
      else if(!f.down&&f.u>.5&&sp>MOVE){const lx=f.side*(GAIT.width(sp)+m.wide-DIM.hipX)+vl*stanceT*AH,lz=(m.vx*sn+m.vz*c)*stanceT*AH-m.lean*.12,lim=Math.sqrt(Math.max(.04,LMAX*LMAX-lx*lx-lz*lz))+DIM.ankle+(1-smooth((f.u-.5)/.42))*.25;if(lim<low)low=lim}}
    /* ---- pelvis: lean with speed and with what he is doing to his speed, bank into a turn, ride as the legs allow */
    const leanT=(GAIT.lean(sp)*(1-back*1.4)+clamp(af*.026,-.2,.26))*go+m.crouch*.20+m.carry*.05;m.lean=damp(m.lean,leanT,9,k);
    m.bank=damp(m.bank,clamp(-al*.021,-.26,.26)+(s.bank||0),8,k);
    let hy=DIM.hipY-GAIT.drop(sp)*go-m.crouch*.15-m.carry*.025-run*.042*dip+(1-go)*br*.003;if(low<hy)hy=low;
    m.hipY=damp(m.hipY,hy,26,k);
    const tw=-(m.feet[0].fw-m.feet[1].fw)/2*(.11+.08*run)*fwdGo;m.tw=damp(m.tw,tw,22,k);
    const only=nDown===1?(m.feet[0].down?1:-1):0;m.sway=damp(m.sway,(1-run)*go*.02*only+(1-go)*drift*.008,9,k);
    m.list=damp(m.list,(swR-swL)*.05*go,16,k);                               // the hip of the leg in the air hangs a little
    R.hp.set(m.sway,m.hipY+(DIM.stand-DIM.hipY),m.lean*.12);R.fit=true;
    R.hx=m.lean*.40+m.carry*.03;R.hy=m.tw;R.hz=m.bank*.5+m.list+(1-go)*drift*.018;
    /* ---- spine and chest: the rest of the lean, the shoulders turning against the hips */
    const ct=(m.feet[0].fw-m.feet[1].fw)/2*(.15+.11*run)*fwdGo;
    R.sx=m.lean*.60+(1-go)*br*.012+m.crouch*.10;R.sy=ct-m.tw;R.sz=m.bank*.5-m.list*1.2-(1-go)*drift*.018;
    /* ---- head: level, and on the ball */
    let ly=0,lp=0;if(s.look){toLocal(v2,s.look.x,s.look.y||0,s.look.z);const d=hyp(v2.x,v2.z);if(d>.3&&v2.z>-d*.45){ly=clamp(Math.atan2(v2.x,v2.z),-1.2,1.2);lp=clamp(Math.atan2(1.62-v2.y,d)*.7,-.35,.5)}else if(d<=.3)lp=.5}
    else lp=.12;                                                               // nothing to look at: the grass a dozen metres ahead, which is where a footballer's eyes rest
    m.lookY=damp(m.lookY,ly,8,k);m.lookP=damp(m.lookP,lp+(s.lookDown||0),8,k);
    R.ny=m.lookY-ct;R.nx=-m.lean*.80+m.lookP-m.crouch*.22;R.nz=-m.bank*.7;
    /* ---- arms: against the legs, elbows more bent the faster he goes; out from the body when he has the ball or is braced */
    const jogs=sat((sp-1.3)/1.7),out=.10+m.carry*.17+m.crouch*.30+Math.abs(m.bank)*.3,elb=lerp(.26+.10*go,1.42+.03*Math.min(sp,8),jogs)+m.crouch*.55;   // an arm hangs when he walks and is folded to a right angle from the moment he runs
    for(let i=0;i<2;i++){const A=R.arm[i],g=m.feet[1-i].fw*fwdGo,sg=g>=0?(.10+.08*Math.min(sp,8))*g:(.26+.10*Math.min(sp,8))*g;
      A.sig=sg-.05*go+(1-go)*(.05+br*.012)+m.crouch*.35;A.ab=out-Math.max(0,g)*.10*run+(1-go)*.02;A.el=elb+Math.max(0,g)*.30*jogs+Math.min(0,g)*.28*jogs;A.ik=0}}

  /* where the ankle is for a foot on (or over) the ground: over the sole when the foot is flat; when the heel lifts it goes up
     and forward round the ball of the foot, when the toe lifts, round the heel */
  function ankleOf(F,p,out){let ay=DIM.ankle,az=0;if(p>0){ay=DIM.ankle*Math.cos(p)+DIM.ballOfFoot*Math.sin(p);az=DIM.ballOfFoot*(1-Math.cos(p))+DIM.ankle*Math.sin(p)}else if(p<0){ay=DIM.ankle*Math.cos(p)-DIM.heel*Math.sin(p);az=-DIM.heel*(1-Math.cos(p))+DIM.ankle*Math.sin(p)}
    return out.set(F.gx+Math.sin(F.yaw)*az,F.gy+ay,F.gz+Math.cos(F.yaw)*az)}
  /* ================= bones from the frame ================= */
  function solve(){eu.set(R.hx,R.hy,R.hz);hipsQ.setFromEuler(eu);hipsP.copy(R.hp);bn[B.hips].position.copy(hipsP);bn[B.hips].quaternion.copy(hipsQ);
    eu.set(R.sx*.5,R.sy*.45,R.sz*.5);q1.setFromEuler(eu);bn[B.spine].quaternion.copy(q1);spineQ.copy(hipsQ).multiply(q1);
    eu.set(R.sx*.5,R.sy*.55,R.sz*.5);q1.setFromEuler(eu);bn[B.chest].quaternion.copy(q1);chestQ.copy(spineQ).multiply(q1);
    chestP.copy(O_SPINE).applyQuaternion(hipsQ).add(hipsP).add(v1.copy(O_CHEST).applyQuaternion(spineQ));
    eu.set(R.nx*.45,R.ny*.45,R.nz*.5);q1.setFromEuler(eu);bn[B.neck].quaternion.copy(q1);eu.set(R.nx*.55,R.ny*.55,R.nz*.5);q1.setFromEuler(eu);bn[B.head].quaternion.copy(q1);
    /* the legs have to reach. A foot that has just come down pulls the pelvis down to it; a foot that is being left behind
       lifts its heel as far as the leg needs, round the ball of the foot, which is how a planted foot stays planted to the end */
    let dropBy=0;for(let i=0;i<2;i++){const F=R.foot[i];if(!F.ground){const p=F.pitch,lo=F.air?.07:p>=0?Math.sin(p)*.19+Math.cos(p)*.06:-Math.sin(p)*DIM.heel+Math.cos(p)*DIM.ankle;if(F.p.y<lo+.004)F.p.y=lo+.004;continue}ankleOf(F,F.pitch,F.p);if(R.fit&&F.down&&!F.late){rootJ.copy(O_HIP[i]).applyQuaternion(hipsQ).add(hipsP);const dx=F.p.x-rootJ.x,dz=F.p.z-rootJ.z,dh=dx*dx+dz*dz,dy=rootJ.y-F.p.y;if(dh+dy*dy>LMAX*LMAX)dropBy=Math.max(dropBy,dy-Math.sqrt(Math.max(1e-4,LMAX*LMAX-dh)))}}
    if(dropBy>0){hipsP.y-=dropBy;m.hipY-=dropBy;bn[B.hips].position.copy(hipsP);chestP.y-=dropBy}
    for(let i=0;i<2;i++){const F=R.foot[i],f=m.feet[i];if(!(R.fit&&F.ground&&F.down&&F.late))continue;rootJ.copy(O_HIP[i]).applyQuaternion(hipsQ).add(hipsP);
      if(rootJ.distanceTo(F.p)>LMAX){let lo=F.pitch,hi=1.35;if(rootJ.distanceTo(ankleOf(F,hi,v2))<=LMAX){for(let n=0;n<9;n++){const mid=(lo+hi)/2;if(rootJ.distanceTo(ankleOf(F,mid,v2))<=LMAX)hi=mid;else lo=mid}}F.pitch=hi;f.pitch=hi;ankleOf(F,hi,F.p)}}
    for(let i=0;i<2;i++){const F=R.foot[i],f=m.feet[i];
      rootJ.copy(O_HIP[i]).applyQuaternion(hipsQ).add(hipsP);ank.copy(F.p);f.miss=Math.max(0,rootJ.distanceTo(ank)-LEG);
      /* A foot the leg can no longer reach has left the ground. It is lifted here, in the frame that happens, and swings on from
         where it stood. It used to wait for the stride's clock, or for the body to be a set distance away, and until then it
         was dragged along the grass at the end of a straight leg — which is what happens to a man who turns sharply or steps
         sideways, so in a real match nine stances in a hundred slid more than five centimetres while every gait of the lab,
         which runs straight, was clean to the millimetre */
      if(f.miss>.012&&f.down&&!f.busy&&F.ground&&R.fit){lift(f,m.speed>MOVE?Math.max(.13,(1-GAIT.duty(m.speed))*2/GAIT.cadence(m.speed)):.24);F.ground=false}
      f.cut=twoBone(rootJ,ank,DIM.thigh,DIM.shin,F.pole,knee);
      dir.subVectors(knee,rootJ).normalize();aimQ(q1,dir,F.pole);setLocal(THIGH[i],q1,hipsQ);
      dir.subVectors(ank,knee).normalize();up.subVectors(knee,rootJ).cross(v1.subVectors(ank,knee)).cross(dir);if(up.lengthSq()<1e-10)up.copy(F.pole);if(up.dot(F.pole)<0)up.negate();aimQ(q2,dir,up);setLocal(SHIN[i],q2,q1);
      eu.set(F.pitch,F.yaw,0);q3.setFromEuler(eu);setLocal(FOOT[i],q3,q2);bn[TOE[i]].quaternion.setFromAxisAngle(AX,F.pitch>0&&F.ground&&(f.down||f.y<.1)?-Math.min(F.pitch,.8)*(f.down?1:1-f.y/.1):0);
      f.ax=ank.x;f.ay=ank.y;f.az=ank.z}
    for(let i=0;i<2;i++){const A=R.arm[i],sd=i?-1:1;
      dir.set(sd*Math.sin(A.ab),-Math.cos(A.ab)*Math.cos(A.sig),Math.cos(A.ab)*Math.sin(A.sig));v2.set(-sd*.25,.1,1);
      aimQ(q1,dir,v2);q1.multiply(ARM_C[i]);q2.setFromAxisAngle(ELBOW[i],A.el);let lift=dir.y,cl=smooth((lift+.25)/1.15)*.40;
      if(A.ik>0){ /* a hand that has somewhere to be: shoulder to wrist by the same two-bone rule, in the frame of the chest. Twice, because
           where the shoulder is depends on how high the arm goes (the collar-bone turns), and how high the arm goes on where the shoulder is */
        inv.copy(chestQ).invert();let cb=1;
        for(let pass=0;pass<2;pass++){q3.setFromAxisAngle(AZ,sd*cl);sh.copy(O_ARM[i]).applyQuaternion(q3).add(O_CLAV[i]).applyQuaternion(chestQ).add(chestP);wr.copy(A.tg);twoBone(sh,wr,DIM.upper,DIM.fore,A.pole,el);
          dir.subVectors(el,sh).normalize().applyQuaternion(inv);v3.subVectors(wr,el).normalize().applyQuaternion(inv);cb=clamp(dir.dot(v3),-1,1);cl=smooth((lerp(lift,dir.y,A.ik)+.25)/1.15)*.40}
        up.copy(v3).addScaledVector(dir,-cb);if(up.lengthSq()<1e-8)up.set(0,0,1);aimQ(q3,dir,up);q3.multiply(ARM_C[i]);q1.slerp(q3,A.ik);q3.setFromAxisAngle(ELBOW[i],Math.acos(cb));q2.slerp(q3,A.ik)}
      /* a raised arm takes the shoulder up with it, or the arm would grow out of the side of a bottle */
      q3.setFromAxisAngle(AZ,sd*cl);bn[CLAV[i]].quaternion.copy(q3);inv.copy(q3).invert();q1.premultiply(inv);
      bn[ARM[i]].quaternion.copy(q1);bn[FORE[i]].quaternion.copy(q2);bn[HAND[i]].quaternion.identity()}
    body.group.position.set(m.x*KS,0,m.z*KS);body.group.rotation.y=m.yaw}

  /* ================= the ball at his feet ================= */
  /* While a man has the ball the simulation keeps it at one point in front of him. Nobody runs with a ball like that: it is
     pushed ahead with a touch, rolls, and he arrives at it with the same foot a stride or two later. So the picture has its own
     ball while he owns it (m.ball, with m.ballOn), in step with his feet; the view draws that one and goes back to the
     simulation's the moment the ball is free. The two are never more than a stride apart. */
  const BL={on:false,x:0,y:BALL_R,z:.36,q:1,T:.6,A:0,from:null,ft:0,fT:.16,hold:0,over:0,l:new V3()},OVER=new V3(0,DIM.height+BALL_R+.05,-.03);   // (OVER: where a ball is held for a throw-in, in his frame)
  function ballLayer(s,dt){if(!s.has){BL.on=false;m.ballOn=false;BL.hold=0;BL.over=0;BL.from=null;return}   /* (the ball he was receiving is gone with the rest: left set, a first touch that was cut short went on for ever, with his other foot held where it stood while he walked away from it) */
    const sp=m.speed,sg=m.kickSide?-1:1,f=m.feet[m.kickSide],k=dt>0?dt:1;
    if(!BL.on){BL.on=true;BL.q=1;BL.A=0;BL.x=sg*.085;BL.z=.36;BL.hold=s.hold?1:0;BL.over=s.over?1:0;/* where it came to him from, if it came from near: a ball won off another man's feet was never on its way to him, and the last place it had been free can be the other end of the pitch */
      if(s.from){toLocal(v1,s.from.x,s.from.y,s.from.z);if(hyp(v1.x,v1.z)<1.8){BL.from=v1.clone();BL.ft=0;BL.fT=s.hold?.26:.16}else BL.from=null}else BL.from=null}
    BL.hold=damp(BL.hold,s.hold?1:0,14,k);
    const z0=.33+.022*Math.min(sp,8);
    if(sp>.9&&!s.hold){BL.q+=dt/BL.T;if(BL.q>=.86&&!f.down&&!f.busy&&f.u>.62&&f.u<.92){BL.q=0;BL.T=(2/GAIT.cadence(sp))*(sp>5.6?2:1);BL.A=.07+.082*sp}}else BL.q=1;
    const q=sat(BL.q),zt=z0+BL.A*4*q*(1-q);BL.z=damp(BL.z,zt,30,k);BL.x=damp(BL.x,sg*.085,10,k);BL.y=BALL_R;
    BL.l.set(BL.x,BL.y,BL.z);
    if(BL.hold>.001){ /* in a keeper's hands: in front of his chest, wherever his chest is */
      spineFK();v2.set(0,-.09,.27).applyQuaternion(chestQ).add(chestP);BL.l.lerp(v2,smooth(BL.hold))}
    BL.over=damp(BL.over,s.over?1:0,12,k);if(BL.over>.001)BL.l.lerp(OVER,smooth(BL.over));   /* a throw-in: in both hands, over his head */
    if(BL.from){BL.ft+=dt;const w=smooth(BL.ft/BL.fT);BL.l.lerpVectors(BL.from,BL.l,w);if(w>=1)BL.from=null}
    toWorld(m.ball,BL.l);m.ballOn=true}
  /* where the chest is with the frame as it stands (the bones are only solved at the end) */
  function spineFK(){eu.set(R.hx,R.hy,R.hz);hipsQ.setFromEuler(eu);hipsP.copy(R.hp);eu.set(R.sx*.5,R.sy*.45,R.sz*.5);q1.setFromEuler(eu);spineQ.copy(hipsQ).multiply(q1);eu.set(R.sx*.5,R.sy*.55,R.sz*.5);q1.setFromEuler(eu);chestQ.copy(spineQ).multiply(q1);
    chestP.copy(O_SPINE).applyQuaternion(hipsQ).add(hipsP).add(v4.copy(O_CHEST).applyQuaternion(spineQ))}

  /* ================= a kick ================= */
  /* The simulation says when the ball will leave (a short wind-up it now has for exactly this), and everything is timed back
     from that instant: the foot is drawn back, comes through low and is at the ball in the frame the ball goes. Shots and long
     balls are struck with the instep, the leg following through; a pass is pushed with the inside of the foot, which is turned
     out to do it; a keeper kicks from his hands. Which foot does it is decided by where his feet are: the one that is planted
     stays planted and the other swings, as a man in stride has no time to choose. */
  const K={id:null,i:1,t:0,D:.12,Tf:.18,pl:new V3(),plYaw:0,step:false,pb:0,rb:.6,pf:1,rf:.8,pcf:0,kind:'pass',pw:.5,th:0,p0:new V3(),pitch0:0,yaw0:0,b0:new V3(),cb:new V3(),c:new V3(),bk:new V3(),low:new V3(),f:new V3(),mid:new V3(),dl:new V3(),last:new V3(),lastPitch:0,lastYaw:0,pc:0,yc:0,rel:false,off:false};
  function kickStart(s,k){const sp=m.speed,th=wrap((k.yaw==null?m.yaw:k.yaw)-m.yaw),kind=k.kind||'pass',L=m.feet[0],Rr=m.feet[1];let i;
    if(kind==='throw'||kind==='throwin'){Object.assign(K,{id:k.id,i:m.kickSide,t:0,D:Math.max(.02,k.dur||.02),kind,pw:clamp(k.power==null?.5:k.power,0,1),th,rel:false,off:false,step:false});K.dl.set(Math.sin(th),0,Math.cos(th));if(BL.on)K.b0.copy(BL.l);else K.b0.set(0,1.05,.28);return}
    /* which foot: the one he is not about to stand on. A foot in the air comes down beside the ball and the other swings */
    if(L.down!==Rr.down)i=L.down?0:1;else if(!L.down)i=L.u>Rr.u?1:0;else if(sp>1)i=L.pz<Rr.pz?0:1;else i=kind==='pass'&&Math.abs(th)>.7&&Math.abs(th)<2.5?(th>0?1:0):m.kickSide;
    const f=m.feet[i],o=m.feet[1-i],sg=i?-1:1,pw=clamp(k.power==null?.5:k.power,0,1),D=Math.max(.02,k.dur||.02),amp=.45+.55*sat(D/.15),same=th*sg>.6;
    Object.assign(K,{id:k.id,i,t:0,D,kind,pw,th,rel:false,off:false,pitch0:f.pitch,yaw0:R.foot[i].yaw,step:false});K.p0.copy(R.foot[i].p);K.dl.set(Math.sin(th),0,Math.cos(th));
    if(BL.on)K.b0.copy(BL.l);else K.b0.set(sg*.085,BALL_R,.36);
    const dl=K.dl;   /* pb, rb: how far back the leg is drawn (radians from straight down) and how folded (hip to ankle, metres); pf, rf: where it follows through to */
    if(kind==='punt'){K.cb.set(sg*.09,.56,.50);K.c.copy(K.cb).addScaledVector(dl,-.10);K.c.y-=.13;K.pc=.95;K.pcf=.95;K.yc=th+sg*.12;K.pb=-.85*amp;K.rb=.56;K.pf=1.75;K.rf=.81;K.Tf=.15}
    else if(kind==='pass'){K.cb.set(sg*.07,BALL_R,.38);K.c.copy(K.cb).addScaledVector(dl,same?-.13:-.145);K.c.y=.10;K.pc=-.05;K.pcf=.1;K.yc=same?th-sg*.95:th+sg*1.25;K.pb=-(.32+.28*pw)*amp;K.rb=.70-.08*pw;K.pf=.55+.2*pw;K.rf=.80;K.Tf=.11}   // the inside of the foot, or its outside when the pass goes to his own side
    else if(kind==='lob'){K.cb.set(sg*.10,BALL_R,.40);K.c.copy(K.cb).addScaledVector(dl,-.19);K.c.y=.12;K.pc=.20;K.pcf=.1;K.yc=th+sg*.2;K.pb=-.75*amp;K.rb=.58;K.pf=.95;K.rf=.78;K.Tf=.13}
    else{K.cb.set(sg*.10,BALL_R,.40);K.c.copy(K.cb).addScaledVector(dl,-.17);K.c.y=.15;K.pc=.45;K.pcf=.75;K.yc=th+sg*.2;K.pb=-(.62+.42*pw)*amp;K.rb=.60-.10*pw;K.pf=.80+.55*pw;K.rf=.81;K.Tf=.12}
    /* the foot he stands on: beside the ball and a little behind it, there a moment before the other arrives */
    K.pl.set(-sg*.15+K.cb.x*.3,0,K.cb.z-.11);K.plYaw=th*.5;
    /* a kick is the last word on both feet. Whatever else had one gives it up here: a first touch, a tackle, and above all an
       earlier kick that is still following through (a rebound struck again, a one-two) — its foot used to be left waiting in
       the air for ever, owned by a kick that no longer existed, and the leg pointed at that spot from wherever he then ran */
    TK.on=false;TC.on=false;FT[0].on=FT[1].on=false;
    if(o.busy){o.busy=false;o.down=false;o.lx=o.x;o.lz=o.z;o.lyaw=m.yaw;o.t=0;o.T=.12;o.skip=true}
    f.busy=true;f.down=false;f.hold=false;f.tgt=null;
    if(!o.down){o.T=o.t+Math.max(.035,D-.05);o.tgt={x:0,z:0,yaw:m.yaw+K.plYaw};K.step=true}
    else if(sp<1&&D>=.1&&kind!=='punt'){lift(o,Math.max(.06,D*.6));o.tgt={x:0,z:0,yaw:m.yaw+K.plYaw};K.pl.z=Math.min(K.pl.z,.24);K.step=true}
    o.hold=true;if(K.step)kickPlant(o,D)}
  /* where the standing foot is to come down: beside where the ball will be when it is struck */
  function kickPlant(o,left){const c=Math.cos(m.yaw),sn=Math.sin(m.yaw),px=m.x+m.vx*left,pz=m.z+m.vz*left;o.tgt.x=px+K.pl.x*c+K.pl.z*sn;o.tgt.z=pz-K.pl.x*sn+K.pl.z*c}
  function kickLayer(s,dt){const k=s.kick;if(k&&k.id!==K.id&&k.id!==K.was&&(!k.fire||k.t<k.dur+.04))kickStart(s,k);if(K.id==null)return;if(K.kind==='throw'){throwLayer(s,dt,k);return}if(K.kind==='throwin'){throwInLayer(s,dt,k);return}
    const live=k&&k.id===K.id,i=K.i,sg=i?-1:1,F=R.foot[i],f=m.feet[i],o=m.feet[1-i],D=K.D,Tf=K.Tf;
    if(K.t<D&&!K.off){if(!live){K.off=true;K.t=D+Tf}else K.t=k.fire?D:Math.min(k.t,D-1e-4)}else K.t+=dt;   /* the frame the ball goes is the frame the foot is at it; called off (he lost the ball in his backswing), the leg comes down */
    const t=K.t,u=sat(t/D),amp=(.5+.5*K.pw)*(K.kind==='pass'?.6:1);
    if(t>=D+.03)o.hold=false;if(K.step&&!o.down&&o.tgt&&t<D)kickPlant(o,D-t);
    if(t<D+Tf&&!K.off){ /* the foot's own path: an arc about the hip. Drawn back with the knee folded, through the ball with the
         knee opening (it is still bent when the foot meets the ball, as a real one is), and straight only in the follow-through */
      const hx=R.hp.x+sg*DIM.hipX,hy=R.hp.y-(DIM.stand-DIM.hipY),hz=R.hp.z,dl=K.dl,cz=(K.c.x-hx)*dl.x+(K.c.z-hz)*dl.z,cy=K.c.y-hy,rc=Math.hypot(cz,cy),pc=Math.atan2(cz,-cy);
      const lx=(K.c.x-hx)-cz*dl.x,lz=(K.c.z-hz)-cz*dl.z,pol=(ph,r)=>F.p.set(hx+lx+dl.x*r*Math.sin(ph),hy-r*Math.cos(ph),hz+lz+dl.z*r*Math.sin(ph));
      if(t<D){if(u<.5){pol(K.pb,K.rb);v2.copy(F.p);F.p.lerpVectors(K.p0,v2,smooth(u/.5))}else{const e=Math.pow((u-.5)/.5,1.7);pol(lerp(K.pb,pc,e),lerp(K.rb,rc,Math.pow(e,.7)))}
        F.pitch=lerp(K.pitch0,K.pc,smooth(u))+.55*Math.sin(PI*u)*(K.kind==='pass'?.2:1);F.yaw=lerp(K.yaw0,K.yc,smooth(u*1.6))}
      else{const x=(t-D)/Tf,e=1-Math.pow(1-x,1.7);pol(lerp(pc,K.pf,e),lerp(rc,K.rf,sat(x*2.4)));F.pitch=lerp(K.pc,K.pcf,e);F.yaw=K.yc}
      F.ground=false;F.pole.set(Math.sin(F.yaw)*.55+K.dl.x*.45+sg*.1,0,Math.cos(F.yaw)*.55+K.dl.z*.45+.3).normalize();K.last.copy(F.p);K.lastPitch=F.pitch;K.lastYaw=F.yaw;
      gWorld(v1,F.p);f.x=v1.x;f.z=v1.z;f.y=Math.max(0,F.p.y-DIM.ankle);f.yaw=m.yaw;f.pitch=F.pitch;f.u=.5}
    else{ /* the leg is given back to the stride: it comes down where a foot is wanted next */
      if(!K.rel){K.rel=true;K.rt=0;f.busy=false;f.down=false;f.lx=f.x;f.lz=f.z;f.lyaw=m.yaw;f.t=0;f.T=.17;f.skip=true;o.hold=false;K.was=K.id}
      K.rt+=dt;const w=smooth(K.rt/.17);ankleOf(F,F.pitch,v1);F.p.lerpVectors(K.last,v1,w);F.pitch=lerp(K.lastPitch,F.pitch,w);F.yaw=lerp(K.lastYaw,F.yaw,w);F.ground=false;if(w>=1){F.ground=true;K.id=null;return}}
    /* the rest of him: the hip of the kicking leg goes back and comes through, the shoulders against it, the arm of the standing side out and then across */
    const bk=t<D?Math.sin(PI*u):0,ft=t<D?smooth((u-.55)/.45):1-smooth((t-D)/(Tf+.22)),env=t<D?smooth(u/.35):1-smooth((t-D-Tf*.4)/.3),up=K.kind==='lob'||K.kind==='punt';
    R.hy+=sg*(.30*bk-.26*ft)*amp;R.hx+=(-.07*bk+(up?-.15:.10)*ft)*amp;R.hz+=sg*.09*env*amp;R.hp.y-=.035*env*amp;R.hp.x-=sg*.03*env;R.hp.z+=.08*env;
    R.sy+=-sg*(.34*bk-.30*ft)*amp;R.sx+=(.16*ft-.05*bk)*amp*(up?-.4:1);R.nx+=.12*env*(t<D+.06?1:0);
    const P=R.arm[1-i],Q=R.arm[i];P.ab+=(.75*bk+.45*ft)*amp;P.sig+=(-.55*bk+.75*ft)*amp;P.el=lerp(P.el,.55,env);Q.ab+=.45*env*amp;Q.sig+=(.40*bk-.55*ft)*amp;Q.el=lerp(Q.el,.5,env);
    /* and the ball, which waits for the foot where the foot will be */
    if(t<D&&s.has){BL.l.lerpVectors(K.b0,K.cb,smooth(u/.6));BL.x=BL.l.x;BL.z=BL.l.z;BL.q=1;toWorld(m.ball,BL.l);m.ballOn=true}}

  /* ================= what else a man does ================= */
  const hand=(i,x,y,z,w,px,py,pz)=>{const A=R.arm[i];A.tg.set(x,y,z);A.pole.set(px,py,pz);A.ik=w};
  const armTo=(i,ab,sig,el,w)=>{const A=R.arm[i];A.ab=lerp(A.ab,ab,w);A.sig=lerp(A.sig,sig,w);A.el=lerp(A.el,el,w)};
  /* a foot taken out of the stride and put where something asks for it; give(i) hands it back */
  const FT=[{on:false,rel:0,last:new V3(),lp:0,ly:0},{on:false,rel:0,last:new V3(),lp:0,ly:0}];
  function take(i,p,pitch,yaw,air){const F=R.foot[i],f=m.feet[i],t=FT[i];t.on=true;t.rel=0;F.p.copy(p);F.pitch=pitch;F.yaw=yaw;F.ground=false;F.air=!!air;F.pole.set(Math.sin(yaw)*.8+f.side*.12,0,Math.cos(yaw)*.8+.4).normalize();
    t.last.copy(p);t.lp=pitch;t.ly=yaw;f.busy=true;f.down=false;f.tgt=null;gWorld(v1,p);f.x=v1.x;f.z=v1.z;f.y=Math.max(0,p.y-DIM.ankle);f.yaw=m.yaw;f.pitch=pitch;f.u=.5}
  function give(i,dt,T){const t=FT[i],F=R.foot[i],f=m.feet[i];if(!t.on)return;if(K.id!=null&&K.i===i){t.on=false;return}   /* a kick has taken that foot meanwhile: it is the kick's to give back */
    if(t.rel===0){f.busy=false;f.down=false;f.lx=f.x;f.lz=f.z;f.lyaw=m.yaw;f.t=0;f.T=T||.16;f.skip=true}
    t.rel+=dt;const w=smooth(t.rel/(T||.16));ankleOf(F,F.pitch,v1);F.p.lerpVectors(t.last,v1,w);F.pitch=lerp(t.lp,F.pitch,w);F.yaw=lerp(t.ly,F.yaw,w);F.ground=false;F.air=false;if(w>=1){F.ground=true;t.on=false}}

  /* ---- a first touch: a ball that comes to him along the ground is met by the foot of that side, which gives with it, instead
     of arriving at a man who has not moved a toe. Only when he is not in full stride: at a run he takes it as he goes */
  const TC={on:false,i:0,p0:new V3(),d:new V3()};
  function touchLayer(s,dt){const fr=BL.from;
    if(fr&&!s.hold&&!s.over&&K.id==null&&!TK.on&&!DV.on&&!FL.on&&fr.y<.4&&m.speed<4.2&&(TC.on||!FT[fr.x>=0?0:1].on)){
      if(!TC.on){TC.on=true;TC.i=fr.x>=0?0:1;TC.p0.copy(R.foot[TC.i].p);TC.d.set(BL.x-fr.x,0,BL.z-fr.z);if(TC.d.lengthSq()<1e-4)TC.d.set(0,0,-1);TC.d.normalize()}
      m.feet[1-TC.i].hold=m.speed<1.3;                                       // the other foot stays where it is only if he is standing
      const i=TC.i,sg=i?-1:1,w=smooth(BL.ft/BL.fT),e=Math.pow(Math.sin(PI*w),.7);v2.copy(BL.l).addScaledVector(TC.d,.15);v2.y=.105;v3.lerpVectors(TC.p0,v2,e);take(i,v3,-.06*e,sg*.75*e);return}
    if(TC.on){m.feet[1-TC.i].hold=false;give(TC.i,dt,.13);if(!FT[TC.i].on)TC.on=false}}

  /* ---- robbed: the ball is gone from his feet and he is still going where he was. A lurch, arms out, and his legs catch him */
  function hitLayer(s){if(!(s.hit>=0))return;const e=Math.pow(Math.sin(PI*sat(s.hit/.45)),.8);R.hx+=.30*e;R.sx+=.20*e;R.nx+=.14*e;R.hp.y-=.05*e;armTo(0,.75,-.25,.45,e);armTo(1,.6,.3,.5,e)}

  /* ---- a tackle: a foot goes to the ball. A poke from where he stands, or (the coach's button) a lunge that takes him down to it */
  const TK={on:false,i:0,t:0,kt:9,lunge:false,p0:new V3(),q0:new V3(),to:new V3(),yaw:0,d:0};
  function tackleLayer(s,dt){const k=s.tackle,again=TK.on&&k&&k.t<TK.kt-.05;TK.kt=k?k.t:9;   /* (a second tackle on the heels of the first begins where the first left him: it used to go through the first one's motions again, toward where the ball had been) */
    if(k&&(!TK.on||again)&&k.t<.1&&K.id==null&&!DV.on&&!FL.on){const b=s.ball;TK.on=true;TK.lunge=!!k.lunge;
      if(b)toLocal(v1,b.x,b.y,b.z);else v1.set(0,0,.7);v1.y=0;const d=hyp(v1.x,v1.z)||1,reach=TK.lunge?1.25:.8,dd=Math.min(d,reach);TK.yaw=Math.atan2(v1.x,v1.z);
      TK.i=Math.abs(v1.x)>.12?(v1.x>0?0:1):(m.feet[0].pz>=m.feet[1].pz?0:1);TK.to.set(v1.x/d*(dd-.13),TK.lunge?.07:.10,v1.z/d*(dd-.13));TK.p0.copy(R.foot[TK.i].p);TK.q0.copy(R.foot[1-TK.i].p);TK.d=dd}
    if(!TK.on)return;const t=k?k.t:.45,i=TK.i,sg=i?-1:1,L=TK.lunge,T=L?.45:.32,up=L?.15:.12;
    if(t>=T||!k){m.feet[1-i].hold=false;give(i,dt,.14);if(L)give(1-i,dt,.2);if(!FT[i].on&&!(L&&FT[1-i].on)){TK.on=false}return}
    const e=t<up?smooth(t/up):1-smooth((t-(L?.27:.14))/(T-(L?.27:.14))),c=Math.cos(TK.yaw),sn=Math.sin(TK.yaw);
    v2.lerpVectors(TK.p0,TK.to,smooth(t/up));if(t>up)v2.lerpVectors(TK.to,TK.p0,(1-e)*.6);v2.y=Math.max(v2.y,TK.to.y)+.10*Math.sin(PI*sat(t/up))*(t<up?1:0);
    take(i,v2,L?-.35:-.1,TK.yaw+sg*.15);
    /* the other leg: a poke is made off it, and it stays where it is only while he stands (at a run it goes on striding);
       in a lunge it trails, laid back along the grass behind him */
    if(L){v3.set(-sg*.13-sn*.42,.085,-c*.42);v2.lerpVectors(TK.q0,v3,e);take(1-i,v2,.95*e,TK.yaw*.4)}else m.feet[1-i].hold=m.speed<1.3;
    const dl=L?.36*TK.d:.10;R.hp.x+=sn*dl*e;R.hp.z+=c*dl*e;R.hp.y-=(L?.30:.06)*e;R.hx+=(L?.20:.12)*e;R.sx+=(L?.22:.08)*e;R.hy+=TK.yaw*.35*e;armTo(1-i,.9,.3,.4,e*(L?1:.6));armTo(i,.7,-.4,.5,e*(L?1:.6))}

  /* ---- a goalkeeper: on his toes with his hands ready; the ball in his hands; a dive */
  const DV={on:false,armed:true,t:0,sd:1,h:0,rho:0,top:0,down:false,up:0};
  /* his body first (ready, bent to a ball he is gathering, or diving), because where he holds the ball follows from where his chest is */
  function keeperLayer(s,dt){const c=smooth(sat((m.crouch-.3)/.35));
    if(c>0&&!s.hold){armTo(0,.42,.55,1.15,c);armTo(1,.42,.55,1.15,c)}
    if(BL.hold>.01&&s.has&&K.id==null){const w=smooth(BL.hold),by=BL.l.y,bend=clamp((.95-by)*.95,0,1.15)*w;R.sx+=bend*.62;R.hx+=bend*.38;R.hp.y-=clamp((.5-by)*.8,0,.42)*w;R.hp.z-=bend*.10;R.nx-=bend*.3}
    const d=s.dive;if(!d||d.a<.03)DV.armed=true;if(d&&d.a>.03&&!DV.on&&DV.armed){DV.on=true;DV.armed=false;DV.t=0;DV.down=false;DV.up=0;   /* which side is the dive, as he stands: across the goal is along the world's z */
      const c0=Math.cos(m.yaw),s0=Math.sin(m.yaw),lx=-(d.dir||1)*s0;DV.sd=lx>=0?1:-1;if(Math.abs(lx)<.2)DV.sd=d.dir>0?1:-1;DV.h=d.h||0;
      DV.rho=lerp(1.32,.82,sat((DV.h-.35)/1.6));DV.top=clamp(DV.h-1.18*Math.cos(DV.rho)+.02,.30,1.38);for(const f of m.feet)f.hold=true}
    if(!DV.on)return;DV.t+=dt;const a=d?d.a:0,sd=DV.sd,t=DV.t;
    if(!d||(a<.5&&t>.5)){DV.up+=dt}                                   // the shot is over: he gets up
    const upT=.55,g=DV.up>0?1-smooth(DV.up/upT):1,launch=smooth(t/.2),land=smooth((t-.52)/.22);if(land>0)DV.down=true;
    const rho=lerp(DV.rho,1.44,land)*launch*g,hy=lerp(lerp(DIM.hipY-.10,DV.top,smooth((t-.06)/.26)),.24,land),w=launch*g;
    R.hz=lerp(R.hz,-sd*rho,w);R.hp.x+=sd*(.30+.22*launch)*w;R.hp.y=lerp(R.hp.y,hy+(DIM.stand-DIM.hipY),w);R.hx=lerp(R.hx,.10,w);R.sz+=-sd*.18*w;R.sx=lerp(R.sx,.05,w);R.hy=lerp(R.hy,0,w);R.sy=lerp(R.sy,0,w);R.fit=w<.15;
    /* the legs: they push, then trail. Kept in the frame of the pelvis, which is what is flying */
    eu.set(R.hx,R.hy,R.hz);q3.setFromEuler(eu);
    for(let i=0;i<2;i++){const lo=(i?-1:1)===sd,off=lo?v2.set(sd*.06,-.60,.20):v2.set(-sd*.10,-.80,-.06);v3.copy(O_HIP[i]).add(off).applyQuaternion(q3).add(R.hp);const air=sat((t-(lo?.12:.03))/.12)*g;   /* he pushes off the foot of the side he goes to; the other has left the ground by then (kept down, it was dragged a hand's breadth as he tipped) */
      if(air>0){const F=R.foot[i];ankleOf(F,F.pitch,v1);v1.lerp(v3,air);take(i,v1,.5*air,0,true)}}
    /* the hands go to the ball when it is within their reach, and to where it is coming until then */
    spineFK();const b=s.ball;for(let i=0;i<2;i++){const sdh=i?-1:1;sh.copy(O_SH[i]).applyQuaternion(chestQ).add(chestP);
      if(BL.hold>.3&&s.has){continue}
      let tx,ty,tz;if(b){toLocal(v1,b.x,b.y,b.z);tx=v1.x;ty=v1.y;tz=v1.z}else{tx=sd*1.3;ty=DV.h;tz=.25}
      if(!b||hyp(tx-sh.x,ty-sh.y,tz-sh.z)>ARMLEN+.22||DV.down){tx=sh.x+sd*.62*Math.sin(rho+.25);ty=sh.y+.62*Math.cos(rho+.25)*(DV.down?.3:1);tz=sh.z+.22}
      hand(i,tx-sdh*.07*Math.cos(rho),ty+sdh*sd*.07*Math.sin(rho),tz,w,sd*.2,-.3,-1)}
    /* up again: each foot steps from where getting up left it to where he stands (they used to be put there in one frame, a
       hand's breadth away, and a keeper's feet snapped under him at the end of every save) */
    if(DV.up>=upT){DV.on=false;R.fit=true;for(let i=0;i<2;i++){const f=m.feet[i];f.hold=false;FT[i].on=false;f.busy=false;f.down=false;f.lx=f.x;f.lz=f.z;f.lyaw=f.yaw;f.t=0;f.T=i?.2:.13;f.skip=true}}}

  /* both hands on the ball he holds */
  function holdLayer(s){if(BL.over>.01&&s.has&&K.id==null){const w=smooth(BL.over);for(let i=0;i<2;i++){const sd=i?-1:1;hand(i,BL.l.x+sd*(BALL_R+.01),BL.l.y-.035,BL.l.z-.01,w,sd*.85,-.25,.55)}return}
    if(BL.hold>.01&&s.has&&K.id==null){const w=smooth(BL.hold);for(let i=0;i<2;i++){const sd=i?-1:1;hand(i,BL.l.x+sd*(BALL_R+.015),BL.l.y-.02,BL.l.z-.03,w,sd*.7,-1,-.25)}}}

  /* ---- a goal: the man who scored, the men who are glad of it, the men who are not */
  function moodLayer(s,dt){const t=s.celebrate;
    if(t>=0){const w=smooth(t/.28),kind=s.celRun&&idh%4===1?0:idh%4,beat=Math.sin(t*9);   /* (nobody jumps on the spot while he is still running: his arms are wide until he has slowed) */
      if(kind===0){const sw=Math.sin(t*3.1);armTo(0,2.05+.08*sw,-.05,.38,w);armTo(1,2.05-.08*sw,-.05,.38,w);R.hx-=.10*w;R.sx-=.16*w;R.sz+=.05*sw*w;R.nx-=.28*w}        // arms wide and up, chest out
      else if(kind===1){const ph=(t%.56)/.56,j=t>.25?.20*4*ph*(1-ph):0;armTo(0,2.75,0,.25+.2*beat,w);armTo(1,2.75,0,.25-.2*beat,w);for(const F of R.foot)if(F.ground){F.gy+=j;F.pitch=Math.max(F.pitch,j*2.2)}R.hp.y+=j-.05*w*(1-4*ph*(1-ph));R.nx-=.2*w}   // both arms up, jumping
      else if(kind===2){armTo(m.kickSide,2.95,0,.05,w);armTo(1-m.kickSide,.5,-.2,.5,w);R.nx-=.35*w;R.sx-=.08*w;R.hz+=(m.kickSide?1:-1)*.05*w}   // one arm to the sky
      else{const sw=Math.sin(t*2.2);armTo(0,.92+.06*sw,.12,.34,w);armTo(1,.92-.06*sw,.12,.34,w);R.hx-=.07*w;R.sx-=.17*w;R.sy+=.12*sw*w;R.nx-=.24*w}           // arms open and low, chest out, turning to the stand
      return}
    const md=s.mood||0;m.mood=damp(m.mood||0,md,5,dt>0?dt:1);const u=m.mood;
    if(u>.02){const beat=Math.sin(m.time*7+m.seed*9);armTo(0,2.5,0,.35+.15*beat,u);armTo(1,2.5,0,.35-.15*beat,u);R.nx-=.15*u}                  // arms up
    else if(u<-.02){const v=-u,hy=R.hp.y-(DIM.stand-DIM.hipY)+.085;hand(0,R.hp.x+.185,hy,R.hp.z+.03,v,1,.1,-.75);hand(1,R.hp.x-.185,hy,R.hp.z+.03,v,-1,.1,-.75);R.nx+=.32*v;R.sx+=.10*v}}                    // hands on hips, head down

  /* a keeper rolls the ball out to a man near him: down on one knee's worth, the arm of his kicking side back and through, the
     ball leaving his hand low. The simulation calls it a pass like any other; only the picture knows it was his hand. */
  function throwLayer(s,dt,k){const live=k&&k.id===K.id,D=K.D,i=K.i,sg=i?-1:1,dl=K.dl;
    if(K.t<D&&!K.off){if(!live){K.off=true;K.t=D+.3}else K.t=k.fire?D:Math.min(k.t,D-1e-4)}else K.t+=dt;
    const t=K.t,u=sat(t/D),env=t<D?smooth(u/.4):1-smooth((t-D)/.32);if(t>D+.34){K.was=K.id;K.id=null;return}
    R.hp.y-=.20*env;R.hx+=.30*env;R.sx+=.25*env;R.hy+=sg*(.25*Math.sin(PI*u)-(t>=D?.2:0)*env);R.fit=true;
    /* the hand: from where he holds the ball, back beside his hip, and through low along the way it is going */
    const bx=sg*.26-dl.x*.30,bz=-dl.z*.30,fx=sg*.20+dl.x*.52,fz=dl.z*.52;
    if(t<D){if(u<.5)v2.set(lerp(K.b0.x,bx,smooth(u/.5)),lerp(K.b0.y,.72,smooth(u/.5)),lerp(K.b0.z,bz,smooth(u/.5)));else{const e=Math.pow((u-.5)/.5,1.6);v2.set(lerp(bx,fx,e),lerp(.72,.34,e)+.10*Math.sin(PI*e)*-1,lerp(bz,fz,e))}}
    else{const x=sat((t-D)/.2),e=1-(1-x)*(1-x);v2.set(fx+dl.x*.25*e,.34+.75*e,fz+dl.z*.25*e)}
    hand(i,v2.x,v2.y,v2.z,env,sg*.5,-.6,-.6);armTo(1-i,.75,-.35,.5,env);
    if(t<D&&s.has){BL.l.set(v2.x-sg*.02,Math.max(BALL_R,v2.y-BALL_R*.6),v2.z+.03);BL.x=BL.l.x;BL.z=BL.l.z;toWorld(m.ball,BL.l);m.ballOn=true}}

  /* ---- a throw-in: both hands, from behind the head and over it, both feet on the ground. The ball leaves his hands in the
     frame the simulation lets it go, like a kick leaves a foot */
  function throwInLayer(s,dt,k){const live=k&&k.id===K.id,D=K.D,dl=K.dl;
    if(K.t<D&&!K.off){if(!live){K.off=true;K.t=D+.3}else K.t=k.fire?D:Math.min(k.t,D-1e-4)}else K.t+=dt;
    const t=K.t,u=sat(t/D),env=t<D?1:1-smooth((t-D)/.34);if(t>D+.36){K.was=K.id;K.id=null;return}
    const back=t<D?Math.sin(PI*sat(u/.62)*.5)*(u<.62?1:1-smooth((u-.62)/.38)):0,thr=t<D?smooth((u-.58)/.42):1,fol=t<D?0:smooth((t-D)/.2);
    for(const f of m.feet)f.hold=t<D+.1;
    R.sx+=(-.30*back+.30*thr*env+.12*fol*env);R.hx+=(-.10*back+.10*thr*env);R.hp.z+=(-.05*back+.07*thr*env);R.nx+=.12*back;R.fit=true;
    /* the ball's path in his frame: back behind his head, over it, and away in front at the height he lets it go */
    const by=OVER.y-.10*back+.02*thr,bz=OVER.z-.24*back+(.30+.10*K.pw)*thr;v2.set(dl.x*bz*.25,by,bz);
    if(t>=D){v2.set(dl.x*.2,lerp(OVER.y,1.42,fol),lerp(.42,.70,fol))}
    for(let i=0;i<2;i++){const sd=i?-1:1;hand(i,v2.x+sd*(BALL_R+.01)*(1+.6*fol),v2.y-.035,v2.z-.01,env,sd*.85,-.25,.55)}
    if(t<D&&s.has){BL.l.copy(v2);BL.x=BL.l.x;BL.z=BL.l.z;toWorld(m.ball,BL.l);m.ballOn=true}}

  /* ---- brought down: he goes over onto his side, lies a moment and gets up. (The simulation keeps him out of the play for as
     long; where his feet were when it began is where he pushes up from.) */
  const FL={on:false,t:0,sd:1,up:0,T:1.5};
  function fallLayer(s,dt){const d=s.down;
    if(d&&!FL.on&&!DV.on&&d.t<.3){FL.on=true;FL.t=d.t;FL.up=0;FL.T=d.T||1.5;FL.sd=d.side||((idh>>3)&1?1:-1);K.id=null;TK.on=false;TC.on=false;FT[0].on=FT[1].on=false;for(const f of m.feet){f.hold=true;f.busy=false}}
    if(!FL.on)return;FL.t+=dt;const t=FL.t,sd=FL.sd,upT=.62;if(!d||t>FL.T-upT)FL.up+=dt;
    const g=FL.up>0?1-smooth(FL.up/upT):1,launch=smooth(t/.24),land=smooth((t-.13)/.27),rho=lerp(.5,1.36,land)*launch*g,hy=lerp(DIM.hipY-.14,.25,land),w=launch*g;
    R.hz=lerp(R.hz,-sd*rho,w);R.hp.x+=sd*(.20+.20*launch)*w;R.hp.z+=.26*land*g;R.hp.y=lerp(R.hp.y,hy+(DIM.stand-DIM.hipY),w);R.hx=lerp(R.hx,.30,w);R.sz+=-sd*.14*w;R.sx=lerp(R.sx,.16,w);R.hy=lerp(R.hy,sd*.22,w);R.sy=lerp(R.sy,0,w);R.nx-=.22*land*g;R.fit=w<.15;
    eu.set(R.hx,R.hy,R.hz);q3.setFromEuler(eu);
    for(let i=0;i<2;i++){const lo=(i?-1:1)===sd,off=lo?v2.set(sd*.05,-.62,.24):v2.set(-sd*.08,-.72,-.16);v3.copy(O_HIP[i]).add(off).applyQuaternion(q3).add(R.hp);const air=sat((t-(lo?.10:.02))/.14)*g;
      if(air>0){const F=R.foot[i];ankleOf(F,F.pitch,v1);v1.lerp(v3,air);take(i,v1,.45*air,0,true)}}
    /* the arm of the side he lands on goes out to the grass, the other across him */
    const li=sd>0?0:1;hand(li,R.hp.x+sd*.40,.09,R.hp.z+.40,w*.9,sd*.3,-.2,-1);hand(1-li,R.hp.x+sd*.10,.26+.3*(1-land),R.hp.z+.46,w*.8,-sd*.5,-.4,-.6);
    if(FL.up>=upT){FL.on=false;R.fit=true;for(let i=0;i<2;i++){const f=m.feet[i];f.hold=false;FT[i].on=false;f.busy=false;f.down=false;f.lx=f.x;f.lz=f.z;f.lyaw=f.yaw;f.t=0;f.T=i?.2:.13;f.skip=true}}}

  /* ---- in a wall: hands together in front of him, and up off the grass as the kick is struck */
  function wallLayer(s,dt){const wl=s.wall;m.wallW=damp(m.wallW||0,wl?1:0,8,dt>0?dt:1);const w=m.wallW;if(w<.02||FL.on||DV.on)return;
    const hy=R.hp.y-(DIM.stand-DIM.hipY)-.03;hand(0,.045,hy,R.hp.z+.16,w,1,-.2,-.5);hand(1,-.045,hy,R.hp.z+.16,w,-1,-.2,-.5);R.sx+=.04*w;
    const t=wl?wl.t:-1;if(t>=0&&t<.8){const j=.27*Math.sin(PI*sat((t-.08)/.52));if(j>0){for(const F of R.foot)if(F.ground){F.gy+=j;F.pitch=Math.max(F.pitch,Math.min(.9,j*3.2))}R.hp.y+=j;R.nx-=.12*sat(j*5)}}}

  /* ---- a referee's arm, an assistant's flag. s.sig: {kind: 'up' (straight up: an indirect free kick, offside, a card) |
     'point' (lx,ly,lz: the way, in his own frame) | 'adv' (both arms out in front: play on), arm: 0 left, 1 right} */
  function signalLayer(s,dt){const g=s.sig,k=dt>0?dt:1;m.sigW=damp(m.sigW||0,g?1:0,g?11:6,k);if(g){const q=m.sigK||(m.sigK={});q.kind=g.kind;q.arm=g.arm|0;q.lx=g.lx||0;q.ly=g.ly||0;q.lz=g.lz==null?1:g.lz}const q=m.sigK,w=m.sigW;if(!q||w<.02)return;
    if(q.kind==='up'){armTo(q.arm,3.0,0,.03,w);R.sz+=(q.arm?1:-1)*.03*w}
    else{spineFK();const n=hyp(q.lx,q.ly,q.lz)||1,L=ARMLEN*.97;
      for(let i=0;i<2;i++){if(q.kind==='point'&&i!==q.arm)continue;const sd=i?-1:1;sh.copy(O_SH[i]).applyQuaternion(chestQ).add(chestP);
        if(q.kind==='adv')hand(i,sh.x+sd*.05,sh.y+.22*L,sh.z+.96*L,w,sd,-.6,0);else hand(i,sh.x+q.lx/n*L,sh.y+q.ly/n*L,sh.z+q.lz/n*L,w,sd*.4,-1,0)}}
    R.nx-=.04*w}

  /* s: {x,z,yaw, vx,vz (optional: taken from the positions when absent), look:{x,y,z} in the world or null, crouch 0..1,
     has (the ball is his), from (where the ball was when it became his), hold (it is in his hands), ball (where the ball is drawn),
     kick:{id,t,dur,kind,power,yaw,fire}, tackle:{t,ok,lunge}, hit (seconds since he was robbed, or -1),
     dive:{a,dir,h}, celebrate (seconds, or -1), mood (1 glad, -1 not), over (the ball is held over his head, for a throw-in),
     down:{t,T,side} (brought down t seconds ago, for T), wall:{t} (in a wall; t seconds since the kick was struck, or -1),
     sig (a referee's arm, see signalLayer)}; dt in seconds */
  /* a step is never backwards: a clock that runs back for a frame (the first frame of a page can) would leave numbers here that are
     not numbers, and a man who is not a number is not drawn at all */
  m.update=(s,dt)=>{if(!(dt>0))dt=0;root(s,dt);stepFeet(s,dt);gaitPose(s,dt);keeperLayer(s,dt);fallLayer(s,dt);ballLayer(s,dt);kickLayer(s,dt);touchLayer(s,dt);tackleLayer(s,dt);hitLayer(s);wallLayer(s,dt);holdLayer(s);moodLayer(s,dt);signalLayer(s,dt);if(m.layer)m.layer(s,dt,R);solve()};
  /* whatever he was in the middle of is over (he has been put somewhere else) */
  m.clear=()=>{K.id=null;K.was=null;TK.on=false;DV.on=false;DV.armed=true;FL.on=false;TC.on=false;FT[0].on=FT[1].on=false;BL.on=false;BL.from=null;BL.hold=0;BL.over=0;R.fit=true;for(const F of R.foot){F.ground=true;F.air=false}};
  m.kicking=()=>K.id!=null;m.K=K;m.BL=BL;m.DV=DV;m.TK=TK;m.FL=FL;
  return m}

/* ================= the match, said to the picture =================
   What the simulation knows about a man, turned into what this model is told (the `s` of update). It is the one place the two
   are joined, and it is here rather than in the view so that a match played with nobody watching (tests/play-motion.test.js)
   moves its men exactly as the view does: the first version of this lived in the view, the tests fed the model by hand, and a
   foot that a real match left behind (a ball lost in the middle of a first touch) was found by looking at a picture.
   a: what is kept for him between frames, {st, had, from, …}. c: {ball: the simulation's, own: who has it, live, scorer,
   goalT, drawn: the ball as it is drawn {x,y,z}, free: nobody had the ball a frame ago, cam: where the camera is when it has
   come down to a scorer, or null}. */
const KIND={pass:'pass',lob:'lob',shot:'shot',punt:'punt',throw:'throw',throwin:'throwin'};
export function drive(p,a,c){const st=a.st,b=c.ball,own=c.own,has=own===p,ownTeam=own?own.team:-1,dx=b.x-p.x,dz=b.y-p.y,d2=dx*dx+dz*dz;
  /* which way he faces. The simulation turns a man the way he runs; a keeper who shuffles across his goal and a defender who
     backs off in front of the man with the ball watch the ball while they do it, which is half of what makes them look like
     a keeper and a defender. (For a man without the ball the way he faces changes nothing in the match.) */
  let face=p.face,jockey=false;if(!has&&c.live&&!p.celeb){if(p.gk){if(!p.dive&&p.spd<4.2&&d2<3600)face=Math.atan2(dz,dx)}else if(ownTeam>=0&&ownTeam!==p.team&&d2<121&&p.spd<3.4&&!p.stun){face=Math.atan2(dz,dx);jockey=true}}
  st.x=p.x;st.z=p.y;st.vx=p.vx;st.vz=p.vy;st.yaw=p.celeb>0&&c.goalT>.25&&c.cam?Math.atan2(c.cam.x-p.x,c.cam.z-p.y):PI/2-face;   /* a scorer turns to the camera that has come down to him */
  st.has=has;st.carry=has&&!p.gk;st.from=has&&!a.had&&c.free?a.from:null;a.had=has;   /* a ball that was free a moment ago came to him; one he took off somebody did not */
  if(d2>2025||has||!c.drawn){st.look=null}else{const L=a.look||(a.look={x:0,y:0,z:0});L.x=c.drawn.x;L.y=c.drawn.y;L.z=c.drawn.z;st.look=L}st.lookDown=has?.16:0;
  st.crouch=p.gk?(has?.1:c.live&&d2<1160?.7:.2):jockey?.42:0;
  const w=p.wind;if(w){const k=a.kick||(a.kick={});k.id=p.kid;k.dur=w.dur;k.kind=KIND[w.kind]||'pass';k.power=w.power;k.yaw=PI/2-w.dir;k.t=w.t;k.fire=false;st.kick=k}
  else if(p.kickT>0&&a.kick&&a.kick.id===p.kid){a.kick.t=a.kick.dur+(.34-p.kickT);a.kick.fire=true;st.kick=a.kick}else st.kick=null;
  st.tackle=p.tk>0?(a.tk||(a.tk={})):null;if(st.tackle){st.tackle.t=.45-p.tk;st.tackle.ok=p.tkOk;st.tackle.lunge=p.tkLunge}
  st.hit=p.hit>0?.45-p.hit:-1;st.hold=p.gk&&has&&p.hold>0;
  st.dive=p.gk&&p.dive?(a.dv||(a.dv={})):null;if(st.dive){st.dive.a=Math.abs(p.dive);st.dive.dir=p.dive>0?1:-1;st.dive.h=p.diveZ||0;st.dive.wy=p.diveY}
  st.celebrate=p.celeb>0?c.goalT:-1;st.mood=c.scorer&&!p.celeb?(p.team===c.scorer.team?1:-1):0;st.ball=c.drawn||null;
  /* the laws: a throw-in in his hands, a man brought down, a man in a wall (which jumps when the kick is struck) */
  st.over=has&&p.rs==='throw';
  if(p.down>0){if(!a.dn){a.dn=true;a.fn=(a.fn||0)+1;a.fs=((p.pid|0)+a.fn)&1?1:-1}const d=a.dw||(a.dw={});d.t=1.5-p.down;d.T=1.5;d.side=a.fs;st.down=d}else{a.dn=false;st.down=null}
  if(p.wall){const w=a.wl||(a.wl={});w.t=c.fkT==null?-1:c.fkT;st.wall=w}else st.wall=null;
  /* A goal. In the match whoever scored stands where he scored until the kick-off; nobody ever did. In the picture he wheels
     away toward the camera that has come down to him, and the three of his side nearest him come after him and reach him as
     he slows. Like the ball at a man's feet this is the picture's own: the match knows nothing of it, and the kick-off puts
     everybody back where the match has them. */
  st.celRun=false;
  if(c.goalT>0&&c.scorer){const sc=c.scorer,T=c.goalT;let k=a.cel;
    if(p===sc){if(!k||T<k.t){const e=p.x>=0?1:-1,ux=-e*.865,uy=p.y>24?-.2:.502,n=Math.hypot(ux,uy);k=a.cel={x:p.x,y:p.y,ux:ux/n,uy:uy/n,v:Math.min(3,p.spd||0),t:T}}
      const dt=Math.min(.1,Math.max(0,T-k.t)),run=T<1.55;k.t=T;k.v+=((run?6.2:0)-k.v)*(1-Math.exp(-dt/(run?.25:.32)));k.x+=k.ux*k.v*dt;k.y+=k.uy*k.v*dt;
      st.x=k.x;st.z=k.y;st.vx=k.ux*k.v;st.vz=k.uy*k.v;st.yaw=k.v>1.2||!c.cam?PI/2-Math.atan2(k.uy,k.ux):Math.atan2(c.cam.x-k.x,c.cam.z-k.y);st.celRun=k.v>2.2;
      const P=c.party||(c.party={});P.x=k.x;P.y=k.y;P.ux=k.ux;P.uy=k.uy}
    else if(p.team===sc.team&&!p.gk&&c.S&&c.party&&!(p.down>0)){
      if(!k||T<k.t){const d0=Math.hypot(p.x-sc.x,p.y-sc.y);let rank=0;for(const q of c.S.players)if(q!==p&&q!==sc&&q.team===sc.team&&!q.gk&&Math.hypot(q.x-sc.x,q.y-sc.y)<d0)rank++;const e=sc.x>=0?1:-1,qx=-e*.865,qy=sc.y>24?-.2:.502;k=a.cel={x:p.x,y:p.y,vx:p.vx||0,vy:p.vy||0,t:T,rank,go:rank<3&&d0<40,side:-qy*(p.x-sc.x)+qx*(p.y-sc.y)>=0?1:-1}}   /* (he comes to the side of the scorer he is already on, so nobody crosses in front of the man the camera is on) */
      const dt=Math.min(.1,Math.max(0,T-k.t));k.t=T;
      if(k.go){const P=c.party,side=k.side,back=.35+.55*k.rank,wd=1.05-.1*k.rank,tx=P.x-P.ux*back-P.uy*side*wd,ty=P.y-P.uy*back+P.ux*side*wd,dx=tx-k.x,dy=ty-k.y,d=Math.hypot(dx,dy),sp=T<.3+.14*k.rank||d<.2?0:Math.min(6.7,d*2.6),wx=d>1e-3?dx/d*sp:0,wy=d>1e-3?dy/d*sp:0,ax=wx-k.vx,ay=wy-k.vy,am=Math.hypot(ax,ay),mx=10*dt;
        if(am>mx){k.vx+=ax/am*mx;k.vy+=ay/am*mx}else{k.vx=wx;k.vy=wy}k.x+=k.vx*dt;k.y+=k.vy*dt;st.x=k.x;st.z=k.y;st.vx=k.vx;st.vz=k.vy;st.yaw=Math.hypot(k.vx,k.vy)>1?PI/2-Math.atan2(k.vy,k.vx):Math.atan2(P.x-k.x,P.y-k.y)}}}
  else if(a.cel)a.cel=null;
  st.sig=null;return st}
/* the referee and his assistants: where they are and what their arms say. r: S.ref or one of S.ar; kind 'ref' | 'ar'.
   c: {ball: the ball as drawn, S: the match} */
export function driveRef(r,a,c,kind){const st=a.st,S=c.S,yaw=PI/2-r.face,cs=Math.cos(yaw),sn=Math.sin(yaw);
  st.x=r.x;st.z=r.y;st.vx=r.vx||0;st.vz=r.vy||0;st.yaw=yaw;st.has=false;st.carry=false;st.from=null;st.crouch=0;st.kick=null;st.tackle=null;st.hit=-1;st.hold=false;st.dive=null;st.celebrate=-1;st.mood=0;st.over=false;st.down=null;st.wall=null;st.ball=null;st.look=c.drawn||null;st.lookDown=0;
  const loc=(wx,wz,ly,g)=>{g.lx=wx*cs-wz*sn;g.lz=wx*sn+wz*cs;g.ly=ly;g.kind='point';g.arm=g.lx>=0?0:1;return g},g=a.sg||(a.sg={});let on=false;
  if(kind==='ref'){const d=S.dead,team=r.sigTeam||0,dir=team===0?1:-1;a.card=null;
    if(r.card&&r.card.up!=null&&r.card.up>.12){g.kind='up';g.arm=1;on=true;a.card=r.card.kind}
    else if(r.sig==='adv'){g.kind='adv';g.arm=0;on=true}
    else if(r.sig==='ind'){g.kind='up';g.arm=0;on=true}
    else if(r.sig==='pen'){const sx=dir*(52.5-11)-r.x,sz=-r.y,n=Math.hypot(sx,sz)||1;loc(sx/n,sz/n,-.42,g);on=true}
    else if(r.sig==='fk'){loc(dir,0,.12,g);on=true}}
  else{a.flag=r.flag>0?r.flagKind:null;if(r.flag>0){const k=r.flagKind,dx=r.flagDir||1;on=true;
      if(k==='off'){if(r.flagT!=null&&r.flagT<1.1){g.kind='up';g.arm=1}else{loc(0,r.y<0?1:-1,.05,g);g.arm=1}}
      else if(k==='throw'){loc(dx,0,.55,g);g.arm=1}else if(k==='corner'){loc(dx,0,-.5,g);g.arm=1}else{loc(dx*.3,r.y<0?1:-1,.02,g);g.arm=1}}}
  st.sig=on?g:null;return st}
/* a man who was sent off: he walks to the nearer touchline with his head down, and is gone. g: {pid,team,x,y,t} of S.gone */
export function driveGone(g,a,now){const st=a.st,tt=Math.max(0,now-g.t),ty=(g.y>=0?1:-1)*37.8,L=Math.abs(ty-g.y),v=1.75,d=Math.min(L,v*Math.max(0,tt-.4)),sg=Math.sign(ty-g.y)||1,mv=d<L&&tt>.4;
  st.x=g.x;st.z=g.y+sg*d;st.vx=0;st.vz=mv?sg*v:0;st.yaw=sg>0?0:PI;st.has=false;st.carry=false;st.from=null;st.crouch=0;st.kick=null;st.tackle=null;st.hit=-1;st.hold=false;st.dive=null;st.celebrate=-1;st.mood=0;st.over=false;st.down=null;st.wall=null;st.sig=null;st.ball=null;st.look=null;st.lookDown=.3;
  a.goneDone=d>=L;return st}

