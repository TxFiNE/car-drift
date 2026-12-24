import { $, fmtTime } from '../core/Utils.js';
export class Menu{
  constructor(game){
    this.game=game;this.selectedMode='freeroam';
    document.querySelectorAll('.mode-card').forEach(card=>{
      card.addEventListener('click',()=>{
        document.querySelectorAll('.mode-card').forEach(c=>c.classList.remove('selected'));
        card.classList.add('selected');this.selectedMode=card.dataset.mode;game.audio.click();
      });
    });
    $('btn-play').addEventListener('click',()=>game.play(this.selectedMode));
    $('btn-garage').addEventListener('click',()=>game.openGarage('menu'));
    $('btn-settings').addEventListener('click',()=>game.openSettings('menu'));
    $('p-resume').addEventListener('click',()=>game.resume());
    $('p-restart').addEventListener('click',()=>game.restartMode());
    $('p-spawn').addEventListener('click',()=>game.setSpawnHere());
    $('p-garage').addEventListener('click',()=>game.openGarage('pause'));
    $('p-settings').addEventListener('click',()=>game.openSettings('pause'));
    $('p-quit').addEventListener('click',()=>game.quitToMenu());
    $('r-restart').addEventListener('click',()=>game.restartMode());
    $('r-free').addEventListener('click',()=>{$('results').classList.add('hidden');game.play('freeroam');});
    $('r-menu').addEventListener('click',()=>game.quitToMenu());
    $('fatal-retry').addEventListener('click',()=>location.reload());
    $('drag-distance').addEventListener('change',()=>this.refreshRecords());
    this.tips=['Tip: SPACE breaks rear traction — counter-steer with A/D to hold the slide.',
      'Tip: press C to cycle chase → cockpit → hood → bumper → free orbit.',
      'Tip: drag with the mouse in FREE ORBIT camera; scroll to zoom.',
      'Tip: set a new spawn point anywhere via Pause → SET SPAWN HERE.',
      'Tip: lower RESOLUTION SCALE in Settings for smoother FPS on Intel UHD.'];
    this.tipI=0;
    this.tipTimer=setInterval(()=>{$('load-tip').textContent=this.tips[this.tipI++%this.tips.length];},3200);
    $('load-tip').textContent=this.tips[0];
  }
  dragDistance(){return $('drag-distance').value;}
  loadProgress(pct,status){
    if(pct!=null)$('load-bar').style.width=Math.round(pct*100)+'%';
    if(status)$('load-status').textContent=status;
  }
  loadDone(){
    clearInterval(this.tipTimer);
    $('loading').classList.add('hidden');
    $('topbar').classList.remove('hidden');
    this.showMenu();
  }
  fatal(msg){
    clearInterval(this.tipTimer);
    $('loading').classList.add('hidden');
    $('fatal').classList.remove('hidden');
    $('fatal-msg').textContent=msg;
  }
  showMenu(){
    $('menu').classList.remove('hidden');
    $('pause').classList.add('hidden');
    $('results').classList.add('hidden');
    this.refreshRecords();
  }
  hideMenu(){$('menu').classList.add('hidden');}
  refreshRecords(){
    const r=this.game.records;
    $('rec-drift').textContent='BEST CHAIN '+(r.driftBest||0).toLocaleString();
    const best=r.drag[this.dragDistance()];
    $('rec-drag').textContent='BEST '+(best?fmtTime(best):'—');
    $('rec-free').textContent='TRIP '+((r.totalTrip||0)/1000).toFixed(1)+' km';
  }
  showPause(on){$('pause').classList.toggle('hidden',!on);}
  showResults(d){
    $('results').classList.remove('hidden');
    $('res-title').textContent=d.time!=null?`${d.distance} m — COMPLETE`:'RUN FAILED';
    $('res-time').textContent=fmtTime(d.time);
    $('res-react').textContent=d.react!=null?d.react.toFixed(3)+' s':'—';
    $('res-trap').textContent=Math.round(d.trap)+' km/h';
    $('res-best').textContent=fmtTime(d.best);
    $('res-new').classList.toggle('hidden',!d.isNew);
    this.game.state='results';
  }
  hideResults(){$('results').classList.add('hidden');}
}