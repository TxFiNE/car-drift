import { clamp } from '../core/Utils.js';
export class Drift{
  constructor(game){this.game=game;this.name='DRIFT';}
  enter(){
    const g=this.game;
    g.vehicle.setSpawn(g.spawn.pos,g.spawn.yaw);g.vehicle.reset();
    this.chain=0;this.mult=1;this.bank=0;this.driftTime=0;this.cool=0;this.best=0;this.longest=0;this.current=0;
    g.hud.setMode('drift');
    g.hud.toast('DRIFT — SPACE to initiate, counter-steer to hold, exit clean to bank');
    this._onHit=imp=>{if(imp>5&&this.chain>0){this.chain=0;this.mult=1;this.driftTime=0;g.hud.toast('CHAIN LOST — impact');}};
    g.vehicle.onCollision=this._onHit;
  }
  exit(){this.game.vehicle.onCollision=null;this.game.records.driftBest=Math.max(this.game.records.driftBest||0,Math.round(this.best));this.game.saveRecords();}
  update(dt){
    const v=this.game.vehicle;
    if(v.drifting){
      this.driftTime+=dt;this.current+=dt;this.cool=0.7;
      this.mult=clamp(1+Math.floor(this.driftTime/1.5)*0.5,1,5);
      this.chain+=v.speed*Math.abs(v.slip)*dt*22;
      this.best=Math.max(this.best,this.chain*this.mult);
      this.longest=Math.max(this.longest,this.current);
    }else if(this.cool>0){
      this.cool-=dt;
      if(this.cool<=0&&this.chain>0){
        this.bank+=Math.round(this.chain*this.mult);
        this.game.hud.toast(`BANKED +${Math.round(this.chain*this.mult)}`);
        this.game.audio.beep(true);
        this.chain=0;this.mult=1;this.driftTime=0;this.current=0;
      }
    }
    return{chain:this.chain,mult:this.mult,bank:this.bank,live:v.drifting,best:this.best};
  }
}