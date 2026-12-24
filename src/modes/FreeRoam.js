export class FreeRoam{
  constructor(game){this.game=game;this.name='FREE ROAM';this.trip=0;this.topSpeed=0;}
  enter(){
    const g=this.game;
    g.vehicle.setSpawn(g.spawn.pos,g.spawn.yaw);
    g.vehicle.reset();
    g.hud.setMode('freeroam');
    g.hud.toast('FREE ROAM — explore your map');
  }
  exit(){}
  update(dt){
    const v=this.game.vehicle;
    this.trip+=v.speed*dt;
    this.topSpeed=Math.max(this.topSpeed,v.speed*3.6);
    return{trip:this.trip};
  }
}