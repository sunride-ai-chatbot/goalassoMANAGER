// Scripted moves for the lab page (body.html): each figure is a point that is told how fast to go, which way, and which way
// to face, with the acceleration of a player of the match (11 m/s²). The motion engine sees exactly what it sees in a match:
// a position, a velocity and a facing.
import {createMotion} from './motion.js';
const PI=Math.PI,wrap=a=>{a=(a+PI)%(2*PI);if(a<0)a+=2*PI;return a-PI};
/* a script returns, for a time, {v: speed, dir: the way he goes (radians, 0 = +x, toward +z positive), face: the way he faces
   (the same convention; null = the way he goes), plus anything the motion engine takes (crouch, carry, look…)} */
export const SCRIPTS={
  stand:()=>({v:0,dir:0}),
  walk:(t,o)=>({v:sp(o,1.5),dir:0}),
  jog:(t,o)=>({v:sp(o,3.4),dir:0}),
  run:(t,o)=>({v:sp(o,5.5),dir:0}),
  sprint:(t,o)=>({v:sp(o,7.6),dir:0}),
  strafe:(t,o)=>({v:sp(o,2.0),dir:0,face:PI/2}),
  back:(t,o)=>({v:sp(o,2.0),dir:0,face:PI}),
  circle:(t,o)=>({v:sp(o,4.5),dir:t*sp(o,4.5)/5}),
  stopgo:(t,o)=>({v:(t%3.4)<2?(sp(o,6.5)):0,dir:0}),
  turn:t=>({v:0,dir:0,face:Math.floor(t/1.4)*PI/2}),
  zig:(t,o)=>({v:sp(o,5),dir:(Math.floor(t/1.3)%2?-1:1)*.9}),
  shuffle:(t,o)=>({v:sp(o,2.2),dir:(Math.floor(t/1.2)%2?PI:0),face:PI/2,crouch:.8}),
  ready:()=>({v:0,dir:0,crouch:.8}),
  dribble:(t,o)=>({v:sp(o,4.2),dir:Math.sin(t*.9)*.5,ball:true}),
  /* a man with the ball who kicks it every couple of seconds: o.kind is the kick, o.every the seconds between, o.wind the wind-up */
  kick:(t,o)=>({v:o.speed==null?3.4:o.speed,dir:0,ball:true,kicks:true}),
  /* the rest are told what happens to them by acts(), below */
  tackle:(t,o)=>({v:o.speed==null?0:o.speed,dir:0,act:'tackle'}),
  hit:(t,o)=>({v:(t%2.4)<1.2?(o.speed==null?5:o.speed):0,dir:0,act:'hit'}),
  keeper:()=>({v:0,dir:0,act:'keeper',crouch:.7}),
  receive:(t,o)=>({v:o.speed==null?0:o.speed,dir:0,act:'receive'}),
  celebrate:()=>({v:0,dir:0,act:'celebrate'}),
  glad:()=>({v:0,dir:0,mood:1}),sorry:()=>({v:0,dir:0,mood:-1}),
  /* the laws: a man brought down as he runs, a throw-in, a wall that jumps, a referee's arm and an assistant's flag */
  fall:(t,o)=>({v:(t%3.2)<1.1?(o.speed==null?5.5:o.speed):0,dir:0,act:'fall'}),
  throwin:()=>({v:0,dir:0,ball:true,kicks:true,throwin:true}),
  wall:()=>({v:0,dir:0,act:'wall'}),
  ref:()=>({v:0,dir:0,act:'ref'}),
  flag:(t,o)=>({v:o.speed==null?0:o.speed,dir:0,face:PI/2,act:'flag'})};
const sp=(o,d)=>o.speed==null?d:o.speed;
export function setup(lab,move,q){const n=lab.bodies.length,o={speed:q.has('speed')?+q.get('speed'):null},script=SCRIPTS[move]||SCRIPTS.stand,acc=+q.get('acc')||11;
  const ms=lab.bodies.map(b=>createMotion(b)),ps=lab.bodies.map((b,i)=>({x:0,z:(i-(n-1)/2)*1.4,vx:0,vz:0,face:0}));
  Object.assign(o,{kind:q.get('kind')||'shot',every:+q.get('every')||2.2,wind:+q.get('wind')||.14,power:q.has('power')?+q.get('power'):.8,turn:+q.get('aim')||0});if(q.has('speed'))o.speed=+q.get('speed');
  /* the ball of the lab: one, for the first figure. It is his while he has it (drawn where the motion says), and flies when kicked */
  const bs={has:false,id:0,w:-1,t0:0,x:0,y:.11,z:0,vx:0,vy:0,vz:0,since:9,from:null};lab.ballState=bs;
  lab.extra=(s,p,i,t,dt)=>{if(i||!s.ball){if(!i)lab.ball.visible=false;return}lab.ball.visible=true;const ph=t%o.every;
    if(!bs.has&&bs.since>o.every*.55){bs.has=true;s.from=null;bs.w=-1}                 // it is given back to him
    if(bs.has){s.has=true;s.carry=true;
      if(s.kicks&&bs.w<0&&ph>o.every*.55&&bs.id!==Math.floor(t/o.every)+1){bs.id=Math.floor(t/o.every)+1;bs.w=0}
      if(o.kind==='punt'||o.kind==='throw')s.hold=true;if(s.throwin)s.over=true;
      if(bs.w>=0){bs.w+=dt;s.kick={id:bs.id,t:bs.w,dur:o.wind,kind:o.kind,power:o.power,yaw:s.yaw+o.turn};
        if(bs.w>=o.wind){const a=p.face-o.turn,sp=o.kind==='throwin'?10:o.kind==='pass'||o.kind==='throw'?14:o.kind==='lob'?13:o.kind==='punt'?20:24;bs.has=false;bs.since=0;s.has=false;s.kick.fire=true;bs.x=p.x+Math.cos(p.face)*(o.kind==='throwin'?.3:.55);bs.z=p.z+Math.sin(p.face)*(o.kind==='throwin'?.3:.55);bs.y=o.kind==='throwin'?2.05:o.kind==='punt'||o.kind==='throw'?.6:.11;if(o.kind==='throwin')bs.vy=2.5;bs.vx=Math.cos(a)*sp+p.vx;bs.vz=Math.sin(a)*sp+p.vz;bs.vy=o.kind==='lob'?7:o.kind==='punt'?11:o.kind==='shot'?2.5:0}}}
    else{bs.since+=dt;bs.w+=dt;if(bs.since<.6)s.kick={id:bs.id,t:bs.w,dur:o.wind,kind:o.kind,power:o.power,yaw:s.yaw+o.turn,fire:true};
      bs.vy-=9.81*dt;bs.x+=bs.vx*dt;bs.z+=bs.vz*dt;bs.y+=bs.vy*dt;if(bs.y<.11){bs.y=.11;bs.vy=Math.abs(bs.vy)>1.5?-bs.vy*.5:0;bs.vx*=.985;bs.vz*=.985}}
    lab.after=()=>{const m=ms[0];if(bs.has&&m.ballOn)lab.ball.position.copy(m.ball);else lab.ball.position.set(bs.x,bs.y,bs.z)}};
  /* what the simulation would tell the picture, acted out: a tackle every couple of seconds at a ball that lies in front of him;
     a man robbed as he runs; a keeper who is shot at (side and height from the query: ?y=2.2&h=1.4), dives, and holds what he reaches */
  const kp={t:0,ball:null,dive:0,react:0,set:false,y:0,h:0,hold:0,n:0};lab.keep=kp;const act0=lab.extra;
  lab.extra=(s,p,i,t,dt)=>{if(!s.act){act0&&act0(s,p,i,t,dt);return}const ev=+q.get('every')||2.4,ph=t%ev;
    if(s.act==='tackle'){const bx=p.x+(+q.get('bx')||.85),bz=p.z+(+q.get('bz')||.25);if(!i){lab.ball.visible=true;lab.ball.position.set(bx,.11,bz)}s.ball={x:bx,y:.11,z:bz};s.look=s.ball;if(ph>1&&ph<1.45)s.tackle={t:ph-1,ok:true,lunge:q.has('lunge')}}
    else if(s.act==='hit'){s.hit=ph>.8&&ph<1.25?ph-.8:-1}
    else if(s.act==='fall'){const f=t%3.2;s.down=f>1.1&&f<2.6?{t:f-1.1,T:1.5,side:(Math.floor(t/3.2)+i)&1?1:-1}:null}
    else if(s.act==='wall'){const f=t%2.6;s.wall={t:f>1.2&&f<2.1?f-1.2:-1}}
    else if(s.act==='ref'){const k=Math.floor(t/1.8)%6,on=(t%1.8)>.25&&(t%1.8)<1.5,G=[{kind:'point',arm:0,lx:1,ly:.12,lz:0},{kind:'point',arm:1,lx:-1,ly:.12,lz:0},{kind:'adv',arm:0},{kind:'point',arm:1,lx:-.5,ly:-.42,lz:.8},{kind:'up',arm:0},{kind:'up',arm:1}][k];s.sig=on?G:null;if(lab.card)lab.card(i,on&&k===5?(i%2?'red':'yel'):null)}
    else if(s.act==='flag'){const k=Math.floor(t/1.8)%4,on=(t%1.8)>.25&&(t%1.8)<1.5,G=[{kind:'up',arm:1},{kind:'point',arm:1,lx:0,ly:.05,lz:1},{kind:'point',arm:1,lx:-1,ly:.55,lz:0},{kind:'point',arm:1,lx:-1,ly:-.5,lz:0}][k];s.sig=on?G:null}
    else if(s.act==='celebrate'){s.celebrate=Math.max(0,t-.5)}
    else if(s.act==='receive'&&!i){const R=lab.recv||(lab.recv={n:-1,has:false,x:0,z:0,vx:0,vz:0});lab.ball.visible=true;
      if(R.n!==Math.floor(t/ev)){R.n=Math.floor(t/ev);R.has=false;const side=q.has('side')?+q.get('side'):.35;R.x=p.x+9;R.z=p.z+side*9*.12;R.vx=-11;R.vz=-side*11*.12+side*.45}   // a pass along the ground, toward one of his feet
      if(!R.has){R.x+=(R.vx+p.vx)*dt*0+R.vx*dt;R.z+=R.vz*dt;if(Math.hypot(R.x-p.x,R.z-p.z)<.9){R.has=true;s.from={x:R.x,y:.11,z:R.z}}else{s.ball={x:R.x,y:.11,z:R.z};s.look=s.ball}}
      if(R.has){s.has=true;s.carry=true}
      lab.after=()=>{const m=ms[0];if(R.has&&m.ballOn)lab.ball.position.copy(m.ball);else lab.ball.position.set(R.x,.11,R.z)}}
    else if(s.act==='keeper'&&!i){const side=q.has('y')?+q.get('y'):2.2,hh=q.has('h')?+q.get('h'):.5,B=kp.ball;lab.ball.visible=true;
      if(ph<dt*1.5&&kp.n!==Math.floor(t/ev)){kp.n=Math.floor(t/ev);const T=.62,from={x:p.x+16,y:.11,z:p.z*0};kp.ball={x:from.x,y:from.y,z:from.z,vx:-16/T,vz:(side-0)/T,vy:(hh-.11+4.9*T*T)/T};kp.set=true;kp.react=.3;kp.y=side;kp.h=hh;kp.hold=0;kp.dive=0;p.x=0;p.z=0;p.vx=p.vz=0}
      if(B&&kp.hold<=0){B.vy-=9.81*dt;B.x+=B.vx*dt;B.y+=B.vy*dt;B.z+=B.vz*dt;if(B.y<.11){B.y=.11;B.vy=-B.vy*.5}
        if(Math.hypot(B.x-p.x,B.z-p.z)<(kp.dive?1.6:1.05)&&B.y<2.5&&B.vx<0){kp.hold=1.4;s.from={x:B.x,y:B.y,z:B.z}}}
      if(kp.set){kp.react-=dt;if(kp.react<=0&&kp.hold<=0){const dz=kp.y-p.z;p.dvz=Math.abs(dz)<.15?0:Math.sign(dz)*4;if(Math.abs(dz)>.9||kp.dive)kp.dive=(Math.sign(kp.dive)||Math.sign(dz))*Math.min(1,Math.abs(kp.dive)+dt*5)}else p.dvz=0;if(B&&B.x<p.x-2||kp.hold>0){kp.set=false;p.dvz=0}}
      else if(kp.dive)kp.dive=Math.abs(kp.dive)<.05?0:kp.dive*(1-Math.min(1,dt*3));
      p.vz+=Math.max(-16*dt,Math.min(16*dt,(p.dvz||0)-p.vz));p.z+=p.vz*dt;s.z=p.z;s.vz=p.vz;s.yaw=Math.PI/2;
      if(kp.hold>0){kp.hold-=dt;s.has=true;s.hold=true}else if(B){s.ball={x:B.x,y:B.y,z:B.z};s.look=s.ball}
      if(kp.dive)s.dive={a:Math.abs(kp.dive),dir:kp.dive>0?1:-1,h:kp.h};
      lab.after=()=>{const m=ms[0];if(kp.hold>0&&m.ballOn)lab.ball.position.copy(m.ball);else if(B)lab.ball.position.set(B.x,B.y,B.z)}}};
  const follow=q.get('follow')!=='0';lab.motions=ms;lab.pawns=ps;lab.script=script;lab.scriptName=move;
  lab.setMove=name=>{lab.script=SCRIPTS[name]||SCRIPTS.stand;lab.scriptName=name};
  return (dt,t)=>{let cx=0,cz=0;
    ps.forEach((p,i)=>{const c=lab.script(t+(q.has('stagger')?i*.37:0),o,i),dvx=Math.cos(c.dir)*c.v,dvz=Math.sin(c.dir)*c.v,ax=dvx-p.vx,az=dvz-p.vz,a=Math.hypot(ax,az),mx=acc*dt;
      if(a>mx){p.vx+=ax/a*mx;p.vz+=az/a*mx}else{p.vx=dvx;p.vz=dvz}p.x+=p.vx*dt;p.z+=p.vz*dt;
      const sp=Math.hypot(p.vx,p.vz),want=c.face!=null?c.face:sp>.7?Math.atan2(p.vz,p.vx):p.face,df=wrap(want-p.face);p.face+=Math.max(-10*dt,Math.min(10*dt,df));
      const s=Object.assign({},c,{x:p.x,z:p.z,vx:p.vx,vz:p.vz,yaw:PI/2-p.face});if(lab.ball.visible&&!s.look)s.look={x:lab.ball.position.x,y:lab.ball.position.y,z:lab.ball.position.z};
      if(lab.extra)lab.extra(s,p,i,t,dt);ms[i].update(s,dt);if(!i&&lab.after)lab.after();cx+=p.x;cz+=p.z});
    if(follow){lab.centre[0]=cx/n;lab.centre[2]=cz/n}}}
