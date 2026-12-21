// The flat picture of the match you play: the pitch from above on a canvas. It is what a phone without a graphics chip
// gets, what the 3D view falls back to when it cannot keep up, and what the match is developed against.
import {PITCH} from './sim.js';
const {HX,HY,GY,BOXX,BOXY}=PITCH;
/* a light shirt takes a dark number and a dark nose, a dark one a white: on a white kit a white number was a blank disc */
const light=h=>{h=String(h||'').replace('#','');if(h.length===3)h=h.replace(/./g,'$&$&');if(!/^[0-9a-f]{6}$/i.test(h))return false;const n=parseInt(h,16);return .299*(n>>16)+.587*((n>>8)&255)+.114*(n&255)>150};
export function createView2D(stage,teams){
  const cv=document.createElement('canvas');cv.className='pl-canvas';stage.append(cv);const c=cv.getContext('2d');let W=0,H=0,dpr=1,cx=0,cy=0,sc=8,disposed=false;
  function resize(){W=stage.clientWidth||800;H=stage.clientHeight||400;dpr=Math.min(2,window.devicePixelRatio||1);cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);cv.style.width=W+'px';cv.style.height=H+'px';sc=Math.max(W/84,H/58)}
  const X=x=>(x-cx)*sc+W/2,Y=y=>(y-cy)*sc+H/2;
  function line(x1,y1,x2,y2){c.beginPath();c.moveTo(X(x1),Y(y1));c.lineTo(X(x2),Y(y2));c.stroke()}
  function rect(x,y,w,h){c.strokeRect(X(x),Y(y),w*sc,h*sc)}
  function draw(S){if(disposed)return;if(!W)resize();const b=S.ball,vw=W/sc/2,vh=H/sc/2;
    const tx=clamp(b.x,-HX-4+vw,HX+4-vw),ty=clamp(b.y*.8,-HY-3+vh,HY+3-vh);cx+=((vw>=HX+4?0:tx)-cx)*.12;cy+=((vh>=HY+3?0:ty)-cy)*.12;
    c.setTransform(dpr,0,0,dpr,0,0);c.fillStyle='#0b2a1c';c.fillRect(0,0,W,H);
    for(let i=-6;i<6;i++){c.fillStyle=i%2?'#17633a':'#1a6c40';c.fillRect(X(i*HX/6),Y(-HY),HX/6*sc+1,HY*2*sc)}
    c.strokeStyle='rgba(255,255,255,.75)';c.lineWidth=Math.max(1.5,sc*.14);rect(-HX,-HY,HX*2,HY*2);line(0,-HY,0,HY);c.beginPath();c.arc(X(0),Y(0),9.15*sc,0,7);c.stroke();
    for(const s of [-1,1]){rect(s>0?HX-BOXX:-HX,-BOXY,BOXX,BOXY*2);rect(s>0?HX-5.5:-HX,-9.16,5.5,18.32);c.fillStyle='rgba(255,255,255,.9)';c.fillRect(X(s*HX)-(s<0?sc*1.6:0),Y(-GY),sc*1.6,GY*2*sc);c.strokeStyle='rgba(255,255,255,.75)'}
    /* the referee and his assistants (a flag that is up is drawn up), and whoever is walking off */
    if(S.ref){const r=Math.max(5,sc*.8),o=[[S.ref,null],[S.ar[0],S.ar[0].flag>0],[S.ar[1],S.ar[1].flag>0]];for(const [q,fl] of o){const x=X(q.x),y=Y(q.y);c.fillStyle='#17181c';c.strokeStyle='#f2d22e';c.lineWidth=2;c.beginPath();c.arc(x,y,r,0,7);c.fill();c.stroke();if(fl){c.fillStyle='#ffd21e';c.fillRect(x+r*.4,y-r*2.2,r*1.1,r*.9);c.strokeStyle='#222';c.beginPath();c.moveTo(x+r*.4,y-r*2.2);c.lineTo(x+r*.4,y-r*.2);c.stroke()}}
      const k=S.ref.card;if(k&&k.up!=null){c.fillStyle=k.kind==='red'?'#e5252a':'#ffd21e';c.fillRect(X(S.ref.x)+r*.5,Y(S.ref.y)-r*2.6,r*.9,r*1.25)}}
    if(S.gone)for(const g of S.gone){const tt=S.t-g.t;if(tt>8)continue;const t=teams[g.team],y=g.y+(g.y>=0?1:-1)*Math.max(0,tt-.4)*1.75;c.globalAlpha=Math.max(0,1-tt/8);c.fillStyle=t.kit;c.beginPath();c.arc(X(g.x),Y(y),Math.max(6,sc*.95),0,7);c.fill();c.globalAlpha=1}
    const ps=[...S.players].sort((p,q)=>p.y-q.y);
    for(const p of ps){const t=teams[p.team],x=X(p.x),y=Y(p.y),r=Math.max(6,sc*.95);
      c.fillStyle='rgba(0,0,0,.28)';c.beginPath();c.ellipse(x+1,y+r*.55,r*.95,r*.5,0,0,7);c.fill();
      if(p.idx===S.ctrl){c.strokeStyle='#00FF9D';c.lineWidth=3;c.beginPath();c.arc(x,y,r+5,0,7);c.stroke()}
      c.fillStyle=p.gk?(t.gkKit||'#f2c230'):t.kit;c.strokeStyle=t.trim||'#fff';c.lineWidth=2;c.beginPath();if(p.down>.3)c.ellipse(x,y,r*1.35,r*.7,p.face,0,7);else c.arc(x,y,r,0,7);c.fill();c.stroke();   /* a man on the ground is drawn lying */
      c.strokeStyle=light(p.gk?(t.gkKit||'#f2c230'):t.kit)?'rgba(10,18,40,.85)':'rgba(255,255,255,.9)';c.lineWidth=2;c.beginPath();c.moveTo(x,y);c.lineTo(x+Math.cos(p.face)*r*1.25,y+Math.sin(p.face)*r*1.25);c.stroke();
      if(sc>7.5){c.fillStyle=t.ink||(light(p.gk?(t.gkKit||'#f2c230'):t.kit)?'#0a1228':'#fff');c.font=`800 ${Math.round(r*1.05)}px Heebo,Arial`;c.textAlign='center';c.textBaseline='middle';c.fillText(String(p.number),x,y+.5)}}
    const bx=X(b.x),by=Y(b.y),br=Math.max(3.5,sc*.36)*(1+b.z*.12);c.fillStyle='rgba(0,0,0,.35)';c.beginPath();c.ellipse(bx+b.z*sc*.35,by+b.z*sc*.35+2,br,br*.6,0,0,7);c.fill();
    c.fillStyle='#fff';c.strokeStyle='#111';c.lineWidth=1.2;c.beginPath();c.arc(bx,by-b.z*sc*.5,br,0,7);c.fill();c.stroke()}
  const clamp=(v,a,b)=>v<a?a:v>b?b:v;
  return {kind:'2d',pen:false,draw,resize,dispose(){disposed=true;cv.remove()},point(x,y){return [X(x),Y(y)]},
    /* where a player is on the stage, for the name over the man the coach has */
    screen(p,low){return [X(p.x),low?Y(p.y)+Math.max(6,sc*.95)+6:Y(p.y)-Math.max(6,sc*.95)-8]}}
}
