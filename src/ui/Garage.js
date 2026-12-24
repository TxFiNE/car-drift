import { $ } from '../core/Utils.js';
const SWATCHES=['#c8102e','#ff2d3f','#ff7a1a','#ffb020','#f2f4f8','#0c0f16','#1f6bff','#37d6ff','#5dff8a','#ff3d8e','#7a3cff','#8b96ad','#274a33','#5b3a24','#9aa7b8','#d4af37'];
const CAM_KEYS=['yaw','pitch','distance','height','look'];
export class Garage{
  constructor(game){
    this.game=game;const wrap=$('paint-swatches');
    SWATCHES.forEach(c=>{const b=document.createElement('button');b.className='swatch';b.style.background=c;b.title=c;b.addEventListener('click',()=>{game.tuning.paint=c;$('paint-custom').value=c;this.applyPaint();this.markSwatch(c);game.audio.click();});wrap.appendChild(b);});
    $('paint-custom').addEventListener('input',e=>{game.tuning.paint=e.target.value;this.applyPaint();this.markSwatch(null);});
    this.bind('g-metal','metal',v=>v.toFixed(2),()=>this.applyPaint());
    this.bind('g-power','power',v=>v+' hp');
    this.bind('g-topspeed','topSpeed',v=>v+' km/h',()=>game.hud.setMaxSpeed(game.tuning.topSpeed));
    this.bind('g-grip','grip',v=>v.toFixed(2));this.bind('g-steer','steerSens',v=>v.toFixed(2));
    this.bind('g-stiff','suspStiff',v=>v.toFixed(2));this.bind('g-ride','rideHeight',v=>v.toFixed(2)+' m');
    this.bind('g-camdist','camDist',v=>v.toFixed(1)+' m',()=>{game.rig.setConfig('chase','distance',game.tuning.camDist);game.saveSettings();});
    this.bind('g-scale','carScale',v=>'×'+v.toFixed(2),()=>this.refit());
    this.bind('g-spawnh','spawnH',v=>'+'+v.toFixed(1)+' m');
    $('g-flip').addEventListener('change',e=>{game.tuning.flipForward=e.target.checked;this.refit();});
    $('g-reset').addEventListener('click',()=>{game.resetTuning();this.sync();this.refit();game.hud.toast('Tuning reset');});
    $('g-close').addEventListener('click',()=>game.closePanels());
    this.bindCamera();
  }
  bind(id,key,fmt,extra){
    const el=$(id),label=document.querySelector(`[data-for="${id}"]`);
    el.addEventListener('input',()=>{this.game.tuning[key]=parseFloat(el.value);if(label)label.textContent=fmt(this.game.tuning[key]);extra?.();this.game.saveTuning();});
    el._fmt=fmt;el._label=label;el._key=key;
  }
  bindCamera(){
    $('cam-mode').addEventListener('change',e=>{this.game.rig.setMode(e.target.value);this.syncCamera();this.game.saveSettings();});
    CAM_KEYS.forEach(key=>{
      const el=$('cam-'+key),label=$('cam-'+key+'-value');
      el.addEventListener('input',()=>{const mode=$('cam-mode').value,v=parseFloat(el.value);this.game.rig.setConfig(mode,key,v);label.textContent=this.formatCamera(key,v);if(mode==='chase'&&key==='distance')this.game.tuning.camDist=v;this.game.saveSettings();this.game.saveTuning();});
      el._key=key;el._label=label;
    });
    document.querySelectorAll('[data-cam-adjust]').forEach(btn=>btn.addEventListener('click',()=>{
      const key=btn.dataset.camAdjust,el=$('cam-'+key),step=parseFloat(btn.dataset.step||el.step||'0.1');
      el.value=String(Math.min(parseFloat(el.max),Math.max(parseFloat(el.min),parseFloat(el.value)+(btn.dataset.dir==='down'?-step:step))));
      el.dispatchEvent(new Event('input',{bubbles:true}));
    }));
    $('cam-reset').addEventListener('click',()=>{
      const mode=$('cam-mode').value;
      const defaults={chase:{yaw:0,pitch:13,distance:7.5,height:0,look:1},cockpit:{yaw:0,pitch:2,distance:18,height:0,look:.25},hood:{yaw:0,pitch:3,distance:22,height:0,look:.55},bumper:{yaw:0,pitch:1,distance:24,height:0,look:.3},orbit:{yaw:35,pitch:20,distance:9,height:0,look:.8}};
      Object.entries(defaults[mode]).forEach(([k,v])=>this.game.rig.setConfig(mode,k,v));
      this.syncCamera();this.game.saveSettings();
    });
  }
  formatCamera(key,v){return key==='yaw'||key==='pitch'?v.toFixed(1)+'°':v.toFixed(2)+(key==='distance'||key==='height'?' m':' m');}
  syncCamera(){
    const mode=$('cam-mode').value,c=this.game.rig.getConfig(mode);
    CAM_KEYS.forEach(key=>{const el=$('cam-'+key);el.value=c[key];$('cam-'+key+'-value').textContent=this.formatCamera(key,c[key]);});
  }
  applyPaint(){this.game.car.setPaint(this.game.tuning.paint,this.game.tuning.metal);this.game.saveTuning();}
  markSwatch(c){document.querySelectorAll('.swatch').forEach(s=>s.classList.toggle('sel',s.title===c));}
  refit(){
    this.game.car.applyTuning();
    this.game.vehicle.setDims({...this.game.car.dims,wheelbase:this.game.car.dims.length*.62,track:this.game.car.dims.width*.84,radius:Math.min(.45,Math.max(.25,this.game.car.dims.height*.28)),rideProbe:2.5});
    $('g-info').textContent=this.game.car.info();this.game.saveTuning();
  }
  sync(){
    const t=this.game.tuning;
    ['g-metal','g-power','g-topspeed','g-grip','g-steer','g-stiff','g-ride','g-camdist','g-scale','g-spawnh'].forEach(id=>{const el=$(id);el.value=t[el._key];if(el._label)el._label.textContent=el._fmt(t[el._key]);});
    $('g-flip').checked=t.flipForward;$('paint-custom').value=t.paint;this.markSwatch(t.paint);$('g-info').textContent=this.game.car.info();
    $('cam-mode').value=this.game.rig.mode;this.syncCamera();
  }
  open(){this.sync();$('garage').classList.remove('hidden');}
  close(){$('garage').classList.add('hidden');}
}