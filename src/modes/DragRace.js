import * as THREE from 'three';
import { clamp } from '../core/Utils.js';
export class DragRace{
  constructor(game){this.game=game;this.name='DRAG RACE';}
  enter(){
    const g=this.game;
    this.distance=parseInt(g.menu.dragDistance(),10)||402;
    this.dir=new THREE.Vector3(Math.sin(g.spawn.yaw),0,Math.cos(g.spawn.yaw));
    this.start=g.spawn.pos.clone();
    this.finish=this.start.clone().addScaledVector(this.dir,this.distance);
    this.buildGates();
    this.stage();
    g.hud.setMode('drag');
    this._onHit=null;
  }
  stage(){
    const g=this.game;
    const behind=this.start.clone().addScaledVector(this.dir,-7);
    behind.y=g.spawn.pos.y;
    g.vehicle.setSpawn(behind,g.spawn.yaw);
    g.vehicle.reset();
    this.phase='countdown';this.t=3.6;this.goAt=0;this.react=null;this.elapsed=0;this.trap=0;this.lit=0;
    g.hud.raceMessage('STAGED');
    g.hud.stageLights(0,false);
  }
  buildGates(){
    this.gates=new THREE.Group();
    const mk=(pos,label,color)=>{
      const grp=new THREE.Group();
      const pyGeo=new THREE.CylinderGeometry(0.25,0.25,6,8);
      const pyMat=new THREE.MeshStandardMaterial({color:0x11131c,emissive:color,emissiveIntensity:1.4});
      for(const s of[-1,1]){
        const p=new THREE.Mesh(pyGeo,pyMat);
        p.position.set(s*5,3,0);grp.add(p);
      }
      const cv=document.createElement('canvas');cv.width=256;cv.height=64;
      const cx=cv.getContext('2d');
      cx.fillStyle='#0b0d14';cx.fillRect(0,0,256,64);
      cx.fillStyle='#'+new THREE.Color(color).getHexString();
      cx.font='bold 40px sans-serif';cx.textAlign='center';cx.textBaseline='middle';
      cx.fillText(label,128,34);
      const tex=new THREE.CanvasTexture(cv);tex.colorSpace=THREE.SRGBColorSpace;
      const banner=new THREE.Mesh(new THREE.PlaneGeometry(10,2.2),new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide,transparent:true}));
      banner.position.y=5.4;grp.add(banner);
      const line=new THREE.Mesh(new THREE.PlaneGeometry(10,0.7),new THREE.MeshBasicMaterial({color,transparent:true,opacity:0.85}));
      line.rotation.x=-Math.PI/2;line.position.y=0.03;grp.add(line);
      grp.position.copy(pos);
      grp.rotation.y=Math.atan2(this.dir.x,this.dir.z);
      grp.userData.noCollision=true;
      grp.traverse(o=>o.userData.noCollision=true);
      this.gates.add(grp);
    };
    mk(this.start,'START',0xffb020);
    mk(this.finish,'FINISH',0xff2d3f);
    this.game.gscene.scene.add(this.gates);
  }
  exit(){
    if(this.gates){
      this.gates.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.map?.dispose();o.material.dispose();}});
      this.game.gscene.scene.remove(this.gates);this.gates=null;
    }
  }
  progress(){return this.game.vehicle.pos.clone().sub(this.start).dot(this.dir);}
  update(dt){
    const g=this.game,v=g.vehicle,inp=v.lastInput;
    if(this.phase==='countdown'){
      this.t-=dt;
      const stage=Math.ceil(clamp(3-this.t,0,3));
      if(stage>this.lit){this.lit=stage;g.hud.stageLights(stage,false);g.audio.beep(false);}
      if(this.progress()>0.5&&this.t>0){
        this.phase='false';this.t=1.6;g.hud.raceMessage('FALSE START');g.audio.burst(220,0.4,0.3,'square');
      }else if(this.t<=0){
        this.phase='racing';this.goAt=performance.now();this.elapsed=0;
        g.hud.stageLights(3,true);g.hud.raceMessage('GO!');g.audio.beep(true);
      }
    }else if(this.phase==='false'){
      this.t-=dt;if(this.t<=0)this.stage();
    }else if(this.phase==='racing'){
      this.elapsed=(performance.now()-this.goAt)/1000;
      if(this.react==null&&inp.throttle>0.1)this.react=(performance.now()-this.goAt)/1000;
      this.trap=v.speed*3.6;
      if(this.progress()>=this.distance)this.complete();
      if(this.elapsed>90){g.hud.raceMessage('TIMED OUT');this.phase='done';g.menu.showResults({time:null,react:this.react,trap:0,best:null,distance:this.distance,isNew:false});}
    }
    return{phase:this.phase,timer:this.elapsed,react:this.react,trap:this.trap};
  }
  complete(){
    this.phase='done';
    const g=this.game,time=this.elapsed;
    const key=String(this.distance);
    const prev=g.records.drag[key];
    const isNew=prev==null||time<prev;
    if(isNew){g.records.drag[key]=time;g.saveRecords();}
    g.hud.raceMessage('FINISH');
    g.audio.beep(true);
    g.menu.showResults({time,react:this.react,trap:this.trap,best:g.records.drag[key],distance:this.distance,isNew});
  }
}