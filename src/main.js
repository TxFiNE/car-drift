import { Game } from './core/Game.js';
import { runSelfTest } from './core/SelfTest.js';
import { $ } from './core/Utils.js';
function fatal(msg){
  $('loading').classList.add('hidden');
  $('fatal').classList.remove('hidden');
  $('fatal-msg').textContent=msg;
  $('fatal-retry').onclick=()=>location.reload();
}
const canvasTest=document.createElement('canvas');
if(!canvasTest.getContext('webgl2')&&!canvasTest.getContext('webgl')){
  fatal('WebGL is not available in this browser. Enable hardware acceleration in Chrome/Edge settings.');
}else{
  const game=new Game();
  window.RD=game;
  game.init().then(()=>{
    if(new URLSearchParams(location.search).has('selftest'))runSelfTest(game);
  }).catch(err=>{
    console.error(err);
    fatal(err.message||String(err));
  });
}