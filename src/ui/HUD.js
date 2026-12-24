import { $, arcPath, polar, clamp, kmh } from '../core/Utils.js';
const A0=-120,A1=120;
export class HUD{
  constructor(){
    this.el={speed:$('speed-num'),gear:$('gear'),needle:$('needle'),rpm:$('rpm-arc'),
      mode:$('hud-mode'),clock:$('hud-clock'),trip:$('hud-trip'),toast:$('toast'),vig:$('vignette'),
      drift:$('drift-panel'),chain:$('drift-chain'),mult:$('drift-mult'),bank:$('drift-bank'),tag:$('drift-tag'),
      race:$('race-panel'),timer:$('race-timer'),rspeed:$('race-speed'),react:$('race-react'),rmsg:$('race-msg'),
      lights:[...document.querySelectorAll('#stage-lights i')],debug:$('debug')};
    this.mm=$('minimap').getContext('2d');
    this.maxSpeed=260;this.toastT=null;this.vigT=0;
    this.buildTicks();
    $('speedo-bg').setAttribute('d',arcPath(100,100,86,A0,A1));
  }
  buildTicks(){
    const g=$('ticks');g.innerHTML='';
    for(let v=0;v<=this.maxSpeed;v+=20){
      const a=A0+(v/this.maxSpeed)*(A1-A0);
      const[x0,y0]=polar(100,100,78,a),[x1,y1]=polar(100,100,86,a);
      const l=document.createElementNS('http://www.w3.org/2000/svg','line');
      l.setAttribute('x1',x0);l.setAttribute('y1',y0);l.setAttribute('x2',x1);l.setAttribute('y2',y1);g.appendChild(l);
      if(v%40===0){
        const[tx,ty]=polar(100,100,66,a);
        const t=document.createElementNS('http://www.w3.org/2000/svg','text');
        t.setAttribute('x',tx);t.setAttribute('y',ty+3);t.setAttribute('text-anchor','middle');t.textContent=v;g.appendChild(t);
      }
    }
  }
  setMaxSpeed(v){this.maxSpeed=Math.ceil(v/20)*20;this.buildTicks();}
  show(on){$('hud').classList.toggle('hidden',!on);}
  setMode(mode){
    this.el.mode.textContent={freeroam:'FREE ROAM',drift:'DRIFT',drag:'DRAG RACE'}[mode];
    this.el.drift.classList.toggle('hidden',mode!=='drift');
    this.el.race.classList.toggle('hidden',mode!=='drag');
  }
  toast(msg){
    this.el.toast.textContent=msg;this.el.toast.classList.add('show');
    clearTimeout(this.toastT);this.toastT=setTimeout(()=>this.el.toast.classList.remove('show'),2600);
  }
  flash(){this.vigT=0.35;}
  stageLights(n,go){this.el.lights.forEach((l,i)=>{l.className=go?'go':i<n?'lit':'';});}
  raceMessage(m){this.el.rmsg.textContent=m;}
  update(v,tuning,time,modeData,dt){
    const spd=Math.round(kmh(v.speed));
    this.el.speed.textContent=spd;
    const a=A0+clamp(spd/this.maxSpeed,0,1)*(A1-A0);
    this.el.needle.setAttribute('transform',`rotate(${a} 100 100)`);
    const rn=clamp(v.rpm/7600,0,1);
    this.el.rpm.setAttribute('d',arcPath(100,100,94,A0,A0+rn*(A1-A0)));
    this.el.rpm.classList.toggle('redline',v.rpm>6800);
    this.el.gear.textContent=v.gear===-1?'R':v.gear===0?'N':String(v.gear);
    this.el.gear.classList.toggle('rev',v.gear===-1);
    const h=Math.floor(time),m=Math.floor((time-h)*60);
    this.el.clock.textContent=`${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
    if(modeData?.trip!=null)this.el.trip.textContent=`TRIP ${(modeData.trip/1000).toFixed(2)} km`;
    if(modeData?.chain!=null){
      this.el.chain.textContent=Math.round(modeData.chain).toLocaleString();
      this.el.mult.textContent='×'+modeData.mult.toFixed(1);
      this.el.bank.textContent=Math.round(modeData.bank).toLocaleString();
      this.el.tag.classList.toggle('live',modeData.live);
    }
    if(modeData?.timer!=null){
      this.el.timer.textContent=modeData.timer.toFixed(3);
      this.el.rspeed.textContent=Math.round(modeData.trap)+' km/h';
      this.el.react.textContent='RT '+(modeData.react!=null?modeData.react.toFixed(3):'—');
    }
    if(this.vigT>0){this.vigT-=dt;this.el.vig.style.boxShadow=`inset 0 0 180px rgba(200,16,46,${clamp(this.vigT*1.6,0,0.6)})`;}
    else this.el.vig.style.boxShadow='inset 0 0 180px rgba(200,16,46,0)';
  }
  minimap(env,v){
    if(!env.minimap)return;
    const ctx=this.mm,W=150,c=W/2;
    ctx.clearRect(0,0,W,W);
    ctx.save();
    ctx.beginPath();ctx.arc(c,c,c-2,0,Math.PI*2);ctx.clip();
    ctx.fillStyle='rgba(7,9,15,0.85)';ctx.fillRect(0,0,W,W);
    const m=env.minimap,ppm=0.5;
    const k=ppm*m.sx/512;
    const u=(v.pos.x-m.minX)/m.sx*512,w=(v.pos.z-m.minZ)/m.sz*512;
    ctx.translate(c,c);ctx.rotate(v.yaw-Math.PI);
    ctx.drawImage(m.canvas,-u*k,-w*k,512*k,512*(ppm*m.sz/512));
    ctx.restore();
    ctx.save();ctx.translate(c,c);
    ctx.fillStyle='#ff2d3f';ctx.strokeStyle='#fff';ctx.lineWidth=1.5;
    ctx.beginPath();ctx.moveTo(0,-7);ctx.lineTo(-5,6);ctx.lineTo(0,3);ctx.lineTo(5,6);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.restore();
    const na=v.yaw-Math.PI*1.5;
    ctx.fillStyle='#37d6ff';ctx.font='bold 10px monospace';ctx.textAlign='center';
    ctx.fillText('N',c+Math.cos(na)*(c-12),c+Math.sin(na)*(c-12)+3);
  }
  debug(v,fps,stats,physHz){
    const d=this.el.debug;
    if(d.classList.contains('hidden'))return;
    d.textContent=
`FPS        ${fps.toFixed(0)}   physics ${physHz} Hz
draw calls ${stats.calls}   tris ${(stats.tris/1000).toFixed(0)}k
speed      ${(v.speed*3.6).toFixed(1)} km/h  (${v.speed.toFixed(2)} m/s)
position   ${v.pos.x.toFixed(2)}, ${v.pos.y.toFixed(2)}, ${v.pos.z.toFixed(2)}
yaw        ${(v.yaw*180/Math.PI).toFixed(1)}°   yawRate ${v.yawRate.toFixed(2)}
gear       ${v.gear===-1?'R':v.gear===0?'N':v.gear}   rpm ${v.rpm.toFixed(0)}
ground     ${v.grounded}/4 wheels   groundY ${v.groundY.toFixed(2)}
slip       ${(v.slip*180/Math.PI).toFixed(1)}°   drifting ${v.drifting}
steer      ${v.steer.toFixed(3)}   input ${JSON.stringify(v.lastInput)}
physics    FIXED-STEP 120 Hz · raycast vehicle · ACTIVE`;
  }
}