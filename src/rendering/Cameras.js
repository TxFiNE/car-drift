import * as THREE from 'three';
import { clamp, damp } from '../core/Utils.js';
const MODES=['chase','cockpit','hood','bumper','orbit'];
const NAMES={chase:'CHASE',cockpit:'COCKPIT',hood:'HOOD',bumper:'BUMPER',orbit:'FREE ORBIT'};
const _p=new THREE.Vector3(),_t=new THREE.Vector3(),_d=new THREE.Vector3();
export class CameraRig{
  constructor(camera,canvas,collision,settings){
    this.cam=camera;this.col=collision;this.settings=settings;
    this.mode='chase';this.pos=new THREE.Vector3(0,6,-10);this.look=new THREE.Vector3();
    this.fov=settings.fov;this.shake=0;
    this.orbit={yaw:0.6,pitch:0.35,dist:9,tyaw:0.6,tpitch:0.35,tdist:9,drag:false,px:0,py:0,idle:0};
    canvas.addEventListener('pointerdown',e=>{if(this.mode!=='orbit')return;this.orbit.drag=true;this.orbit.px=e.clientX;this.orbit.py=e.clientY;canvas.setPointerCapture(e.pointerId);});
    canvas.addEventListener('pointermove',e=>{
      if(!this.orbit.drag)return;
      this.orbit.tyaw-=(e.clientX-this.orbit.px)*0.006;
      this.orbit.tpitch=clamp(this.orbit.tpitch+(e.clientY-this.orbit.py)*0.005,0.05,1.4);
      this.orbit.px=e.clientX;this.orbit.py=e.clientY;this.orbit.idle=0;
    });
    const end=()=>this.orbit.drag=false;
    canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);
    canvas.addEventListener('wheel',e=>{if(this.mode!=='orbit')return;e.preventDefault();this.orbit.tdist=clamp(this.orbit.tdist*(1+Math.sign(e.deltaY)*0.12),3,40);},{passive:false});
  }
  cycle(){this.mode=MODES[(MODES.indexOf(this.mode)+1)%MODES.length];return NAMES[this.mode];}
  setMode(m){this.mode=m;}
  addShake(v){this.shake=Math.min(1,this.shake+v);}
  menuIdle(dt,focus){
    this.orbit.idle+=dt;
    this.orbit.tyaw+=dt*0.12;
    this.orbit.tpitch=0.3+Math.sin(this.orbit.idle*0.3)*0.08;
    this.orbit.tdist=8.5;
    this.updateOrbit(dt,focus);
    this.apply(dt);
  }
  updateOrbit(dt,focus){
    const o=this.orbit;
    o.yaw=damp(o.yaw,o.tyaw,8,dt);o.pitch=damp(o.pitch,o.tpitch,8,dt);o.dist=damp(o.dist,o.tdist,8,dt);
    _p.set(focus.x+Math.sin(o.yaw)*Math.cos(o.pitch)*o.dist,focus.y+Math.sin(o.pitch)*o.dist+1,focus.z+Math.cos(o.yaw)*Math.cos(o.pitch)*o.dist);
    this.pos.copy(_p);this.look.copy(focus).add(_t.set(0,0.8,0));
  }
  update(dt,vehicle,dims,tuning,input){
    const s=this.settings;
    const fwd=vehicle.forward(_d);
    const base=_t.copy(vehicle.pos);
    let k=6;
    if(this.mode==='chase'){
      const dist=tuning.camDist;
      _p.copy(base).addScaledVector(fwd,-dist).add(_t.set(0,dist*0.38+0.8,0));
      const dir=_p.clone().sub(base).normalize();
      const hit=this.col.raycast(base,dir,base.distanceTo(_p));
      if(hit)_p.copy(base).addScaledVector(dir,Math.max(1.2,hit.dist-0.4));
      this.pos.x=damp(this.pos.x,_p.x,k,dt);this.pos.y=damp(this.pos.y,_p.y,k,dt);this.pos.z=damp(this.pos.z,_p.z,k,dt);
      const lt=base.clone().addScaledVector(fwd,4).add(new THREE.Vector3(0,1,0));
      this.look.lerp(lt,1-Math.exp(-8*dt));
    }else if(this.mode==='orbit'){
      this.orbit.idle+=dt;
      if(!this.orbit.drag&&this.orbit.idle>4)this.orbit.tyaw+=dt*0.05;
      this.updateOrbit(dt,base);
    }else{
      const off=this.mode==='cockpit'?[-dims.width*0.18,dims.height*0.66,dims.length*0.04]
        :this.mode==='hood'?[0,dims.height*0.8,dims.length*0.26]
        :[0,dims.height*0.3,dims.length*0.52];
      const sy=Math.sin(vehicle.yaw),cy=Math.cos(vehicle.yaw);
      _p.set(base.x+off[0]*cy+off[2]*sy,vehicle.pos.y-tuning.rideHeight+off[1],base.z-off[0]*sy+off[2]*cy);
      this.pos.copy(_p);k=30;
      this.look.copy(base).addScaledVector(fwd,12).add(_t.set(0,this.mode==='bumper'?0.4:0.9,0));
    }
    const kick=clamp(vehicle.speed/60,0,1)*10;
    this.fov=damp(this.fov,s.fov+kick,5,dt);
    this.shake=Math.max(0,this.shake-dt*2.2);
    this.apply(dt);
  }
  apply(dt){
    this.cam.position.copy(this.pos);
    if(this.settings.shake&&this.shake>0){
      const a=this.shake*0.12;
      this.cam.position.x+=(Math.random()-0.5)*a;
      this.cam.position.y+=(Math.random()-0.5)*a;
    }
    this.cam.lookAt(this.look);
    if(Math.abs(this.cam.fov-this.fov)>0.05){this.cam.fov=this.fov;this.cam.updateProjectionMatrix();}
  }
}