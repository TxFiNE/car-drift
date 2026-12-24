import { $ } from '../core/Utils.js';
export const PRESETS={
  low:{res:70,shadows:'off',aa:false,particles:40},
  medium:{res:100,shadows:'medium',aa:true,particles:70},
  high:{res:100,shadows:'high',aa:true,particles:100},
  ultra:{res:125,shadows:'high',aa:true,particles:100},
};
export class SettingsUI{
  constructor(game){
    this.game=game;
    $('s-preset').addEventListener('change',e=>{
      const p=PRESETS[e.target.value];
      Object.assign(game.settings,{preset:e.target.value,...p});
      this.sync();this.apply();
    });
    this.bind('s-res','res',v=>v+'%');
    this.bind('s-fov','fov',v=>v+'°');
    this.bind('s-fog','fog',v=>v+'%');
    this.bind('s-particles','particles',v=>v+'%');
    this.bind('s-time','timeOfDay',v=>{const h=Math.floor(v),m=Math.floor((v-h)*60);return`${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;},()=>{game.gscene.timeOfDay=game.settings.timeOfDay;});
    this.bind('s-cycle','cycle',v=>v===0?'off':v+'%');
    this.bind('s-volume','volume',v=>v+'%',()=>game.audio.setVolume(game.settings.volume/100));
    $('s-shadows').addEventListener('change',e=>{game.settings.shadows=e.target.value;this.apply();});
    $('s-aa').addEventListener('change',e=>{game.settings.aa=e.target.checked;this.apply();});
    $('s-shake').addEventListener('change',e=>{game.settings.shake=e.target.checked;this.save();});
    $('s-debug').addEventListener('change',e=>{game.setDebug(e.target.checked);});
    $('s-reset').addEventListener('click',()=>{game.resetSettings();this.sync();this.apply();game.hud.toast('Settings reset');});
    $('s-close').addEventListener('click',()=>game.closePanels());
  }
  bind(id,key,fmt,extra){
    const el=$(id),label=document.querySelector(`[data-for="${id}"]`);
    el.addEventListener('input',()=>{
      this.game.settings[key]=parseFloat(el.value);
      if(label)label.textContent=fmt(this.game.settings[key]);
      extra?.();this.apply();
    });
    el._fmt=fmt;el._label=label;el._key=key;
  }
  save(){this.game.saveSettings();}
  sync(){
    const s=this.game.settings;
    $('s-preset').value=s.preset;
    ['s-res','s-fov','s-fog','s-particles','s-time','s-cycle','s-volume'].forEach(id=>{
      const el=$(id);el.value=s[el._key];if(el._label)el._label.textContent=el._fmt(s[el._key]);
    });
    $('s-shadows').value=s.shadows;$('s-aa').checked=s.aa;$('s-shake').checked=s.shake;
    $('s-debug').checked=!$('debug').classList.contains('hidden');
  }
  apply(){this.game.applySettings();this.game.saveSettings();}
  open(){this.sync();$('settings').classList.remove('hidden');}
  close(){$('settings').classList.add('hidden');}
}