import { $ } from '../core/Utils.js';
const SWATCHES=['#c8102e','#ff2d3f','#ff7a1a','#ffb020','#f2f4f8','#0c0f16','#1f6bff','#37d6ff','#5dff8a','#ff3d8e','#7a3cff','#8b96ad','#274a33','#5b3a24','#9aa7b8','#d4af37'];
export class Garage{
  constructor(game){
    this.game=game;
    const wrap=$('paint-swatches');
    SWATCHES.forEach(c=>{
      const b=document.createElement('button');b.className='swatch';b.style.background=c;b.title=c;
      b.addEventListener('click',()=>{game.tuning.paint=c;$('paint-custom').value=c;this.applyPaint();this.markSwatch(c);game.audio.click();});
      wrap.appendChild(b);
    });
    $('paint-custom').addEventListener('input',e=>{game.tuning.paint=e.target.value;this.applyPaint();this.markSwatch(null);});
    this.bind('g-metal','metal',v=>v.toFixed(2),()=>this.applyPaint());
    this.bind('g-power','power',v=>v+' hp');
    this.bind('g-topspeed','topSpeed',v=>v+' km/h',()=>game.hud.setMaxSpeed(game.tuning.topSpeed));
    this.bind('g-grip','grip',v=>v.toFixed(2));
    this.bind('g-steer','steerSens',v=>v.toFixed(2));
    this.bind('g-stiff','suspStiff',v=>v.toFixed(2));
    this.bind('g-ride','rideHeight',v=>v.toFixed(2)+' m');
    this.bind('g-camdist','camDist',v=>v.toFixed(1)+' m');
    this.bind('g-scale','carScale',v=>'×'+v.toFixed(2),()=>this.refit());
    this.bind('g-spawnh','spawnH',v=>'+'+v.toFixed(1)+' m');
    $('g-flip').addEventListener('change',e=>{game.tuning.flipForward=e.target.checked;this.refit();});
    $('g-reset').addEventListener('click',()=>{game.resetTuning();this.sync();this.refit();game.hud.toast('Tuning reset');});
    $('g-close').addEventListener('click',()=>game.closePanels());
  }
  bind(id,key,fmt,extra){
    const el=$(id),label=document.querySelector(`[data-for="${id}"]`);
    el.addEventListener('input',()=>{
      this.game.tuning[key]=parseFloat(el.value);
      if(label)label.textContent=fmt(this.game.tuning[key]);
      extra?.();this.game.saveTuning();
    });
    el._fmt=fmt;el._label=label;el._key=key;
  }
  applyPaint(){this.game.car.setPaint(this.game.tuning.paint,this.game.tuning.metal);this.game.saveTuning();}
  markSwatch(c){document.querySelectorAll('.swatch').forEach(s=>s.classList.toggle('sel',s.title===c));}
  refit(){
    this.game.car.applyTuning();
    this.game.vehicle.setDims({...this.game.car.dims,wheelbase:this.game.car.dims.length*0.62,track:this.game.car.dims.width*0.84,radius:Math.min(0.45,Math.max(0.25,this.game.car.dims.height*0.28)),rideProbe:2.5});
    $('g-info').textContent=this.game.car.info();
    this.game.saveTuning();
  }
  sync(){
    const t=this.game.tuning;
    ['g-metal','g-power','g-topspeed','g-grip','g-steer','g-stiff','g-ride','g-camdist','g-scale','g-spawnh'].forEach(id=>{
      const el=$(id);el.value=t[el._key];if(el._label)el._label.textContent=el._fmt(t[el._key]);
    });
    $('g-flip').checked=t.flipForward;
    $('paint-custom').value=t.paint;
    this.markSwatch(t.paint);
    $('g-info').textContent=this.game.car.info();
  }
  open(){this.sync();$('garage').classList.remove('hidden');}
  close(){$('garage').classList.add('hidden');}
}