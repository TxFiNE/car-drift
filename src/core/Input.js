import { $ } from './Utils.js';
const CONT_KEYS=new Set(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']);
export class Input{
  constructor(){
    this.keys=new Set();this.touch={left:new Set(),right:new Set(),accel:new Set(),brake:new Set(),hb:new Set()};
    this.actions=new Map();this.playing=false;this.override=null;this.gpPrev={};this.displayOnly=new URLSearchParams(location.search).get("nexusDisplayOnly")==="1";
    window.addEventListener("message",e=>{if(e.data?.type==="NEXUS_SET_DISPLAY_ONLY"){this.displayOnly=e.data.value!==false;if(this.displayOnly){this.keys.clear();Object.values(this.touch).forEach(s=>s.clear());$("touch")?.classList.add("hidden");}}});
    window.addEventListener('keydown',e=>{
      if(this.displayOnly)return;
      if(this.playing&&CONT_KEYS.has(e.code))e.preventDefault();
      if(e.repeat)return;this.keys.add(e.code);
      const map={KeyC:'camera',KeyL:'lights',KeyR:'reset',Escape:'pause',F3:'debug',KeyM:'mute',Enter:'confirm'};
      if(map[e.code])this.fire(map[e.code]);
    });
    window.addEventListener('keyup',e=>this.keys.delete(e.code));
    window.addEventListener('blur',()=>{this.keys.clear();Object.values(this.touch).forEach(s=>s.clear());this.fire('blur');});
    this.bindTouch();
  }
  on(name,fn){if(!this.actions.has(name))this.actions.set(name,[]);this.actions.get(name).push(fn);}
  fire(name){(this.actions.get(name)||[]).forEach(f=>f());}
  bindTouch(){
    const coarse=matchMedia('(pointer:coarse)').matches||'ontouchstart'in window;
    if(coarse)$('touch').classList.remove('hidden');
    document.querySelectorAll('#touch .tbtn[data-k]').forEach(btn=>{
      const key=btn.dataset.k,set=v=>e=>{
        e.preventDefault();
        if(v)btn.setPointerCapture?.(e.pointerId);
        if(v)this.touch[key].add(e.pointerId);else this.touch[key].delete(e.pointerId);
        btn.classList.toggle('held',this.touch[key].size>0);
      };
      btn.addEventListener('pointerdown',set(true));
      btn.addEventListener('pointerup',set(false));
      btn.addEventListener('pointercancel',set(false));
      btn.addEventListener('lostpointercapture',set(false));
      btn.addEventListener('contextmenu',e=>e.preventDefault());
    });
    $('t-cam').addEventListener('click',()=>this.fire('camera'));
    $('t-pause').addEventListener('click',()=>this.fire('pause'));
  }
  setExternalInput(input){if(!input){this.override=null;return;}const next={throttle:Math.max(0,Math.min(1,Number(input.throttle)||0)),brake:Math.max(0,Math.min(1,Number(input.brake)||0)),steer:Math.max(-1,Math.min(1,Number(input.steer)||0)),handbrake:!!input.handbrake};this.override=(next.throttle>0.001||next.brake>0.001||Math.abs(next.steer)>0.001||next.handbrake)?next:null;}
  poll(){
    if(this.displayOnly)return this.override||{throttle:0,brake:0,steer:0,handbrake:false};
    if(this.override)return this.override;
    const k=this.keys,t=this.touch;
    let throttle=(k.has('KeyW')||k.has('ArrowUp')||t.accel.size)?1:0;
    let brake=(k.has('KeyS')||k.has('ArrowDown')||t.brake.size)?1:0;
    let steer=((k.has('KeyA')||k.has('ArrowLeft')||t.left.size)?1:0)-((k.has('KeyD')||k.has('ArrowRight')||t.right.size)?1:0);
    let hb=k.has('Space')||t.hb.size>0;
    const gp=navigator.getGamepads?.()[0];
    if(gp){
      const ax=gp.axes[0]||0;if(Math.abs(ax)>0.12)steer=-ax;
      const rt=gp.buttons[7]?.value||0,lt=gp.buttons[6]?.value||0;
      if(rt>0.05)throttle=rt;if(lt>0.05)brake=lt;
      if(gp.buttons[0]?.pressed)hb=true;
      const edge=(i,name)=>{const p=!!gp.buttons[i]?.pressed;if(p&&!this.gpPrev[i])this.fire(name);this.gpPrev[i]=p;};
      edge(3,'camera');edge(1,'reset');edge(9,'pause');edge(2,'lights');
    }
    return{throttle,brake,steer,handbrake:hb};
  }
}