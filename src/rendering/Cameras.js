import * as THREE from 'three';
import { clamp, damp } from '../core/Utils.js';

export const CAMERA_MODES=['chase','cockpit','hood','bumper','orbit'];
export const CAMERA_NAMES={chase:'CHASE',cockpit:'COCKPIT',hood:'HOOD',bumper:'BUMPER',orbit:'FREE ORBIT'};
const DEFAULTS={
  chase:{yaw:0,pitch:13,distance:7.5,height:0,look:1.0},
  // Interior views aim slightly down the road; distance controls aim direction, not camera offset.
  cockpit:{yaw:0,pitch:-2.5,distance:42,height:0,look:-0.02},
  hood:{yaw:0,pitch:-3.5,distance:58,height:0,look:-0.08},
  bumper:{yaw:0,pitch:-2.2,distance:72,height:0,look:-0.10},
  orbit:{yaw:35,pitch:20,distance:9,height:0,look:0.8}
};
const _p=new THREE.Vector3(),_target=new THREE.Vector3(),_forward=new THREE.Vector3(),_right=new THREE.Vector3(),_up=new THREE.Vector3(0,1,0);
const rad=v=>v*Math.PI/180;
export class CameraRig{
  constructor(camera,canvas,collision,settings){
    this.cam=camera;this.col=collision;this.settings=settings;
    this.mode='chase';this.pos=new THREE.Vector3(0,6,-10);this.look=new THREE.Vector3();
    this.fov=settings.fov;this.shake=0;
    this.config=settings.cameraModes||=structuredClone(DEFAULTS);
    for(const mode of CAMERA_MODES)this.config[mode]={...DEFAULTS[mode],...(this.config[mode]||{})};
    this.orbit={drag:false,px:0,py:0};
    canvas.addEventListener('pointerdown',e=>{
      if(this.mode!=='orbit')return;
      this.orbit.drag=true;this.orbit.px=e.clientX;this.orbit.py=e.clientY;
      canvas.setPointerCapture?.(e.pointerId);
    });
    canvas.addEventListener('pointermove',e=>{
      if(!this.orbit.drag)return;
      const c=this.config.orbit;
      c.yaw-= (e.clientX-this.orbit.px)*0.25;
      c.pitch=clamp(c.pitch+(e.clientY-this.orbit.py)*0.2,-5,80);
      this.orbit.px=e.clientX;this.orbit.py=e.clientY;
    });
    const end=()=>this.orbit.drag=false;
    canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);
    canvas.addEventListener('wheel',e=>{
      if(this.mode!=='orbit')return;
      e.preventDefault();this.config.orbit.distance=clamp(this.config.orbit.distance+Math.sign(e.deltaY)*0.5,2,45);
    },{passive:false});
  }
  getConfig(mode=this.mode){return this.config[mode]||this.config.chase;}
  setMode(mode){if(CAMERA_MODES.includes(mode))this.mode=mode;return CAMERA_NAMES[this.mode];}
  cycle(){const i=CAMERA_MODES.indexOf(this.mode);return this.setMode(CAMERA_MODES[(i+1)%CAMERA_MODES.length]);}
  addShake(v){this.shake=Math.min(1,this.shake+v);}
  setConfig(mode,key,value){if(!this.config[mode]||!(key in this.config[mode]))return;this.config[mode][key]=value;}
  menuIdle(dt,focus){
    const c=this.getConfig('orbit');
    c.yaw+=dt*7;
    this.updateOrbit(dt,focus,c);
    this.apply(dt);
  }
  updateOrbit(dt,focus,c){
    const yaw=rad(c.yaw),pitch=rad(c.pitch),dist=c.distance;
    _p.set(focus.x+Math.sin(yaw)*Math.cos(pitch)*dist,
      focus.y+Math.sin(pitch)*dist+1+c.height,
      focus.z+Math.cos(yaw)*Math.cos(pitch)*dist);
    this.pos.lerp(_p,1-Math.exp(-9*dt));
    this.look.lerp(_target.copy(focus).add(_up.clone().multiplyScalar(c.look)),1-Math.exp(-10*dt));
  }
  update(dt,vehicle,dims,tuning,input){
    const c=this.getConfig(),base=vehicle.pos;
    const yaw=rad(vehicle.yaw+c.yaw),pitch=rad(c.pitch);
    _forward.set(Math.sin(yaw),0,Math.cos(yaw));
    _right.set(Math.cos(yaw),0,-Math.sin(yaw));
    if(this.mode==='orbit'){
      const focus=_target.copy(base).add(_up.clone().multiplyScalar(c.look));
      this.updateOrbit(dt,focus,c);
    }else if(this.mode==='chase'){
      _p.copy(base).addScaledVector(_forward,-c.distance*Math.cos(pitch));
      _p.y+=c.height+c.distance*Math.sin(pitch)+0.4;
      const dir=_p.clone().sub(base).normalize();
      const hit=this.col.raycast(base,dir,base.distanceTo(_p));
      if(hit)_p.copy(base).addScaledVector(dir,Math.max(1.2,hit.dist-0.4));
      this.pos.lerp(_p,1-Math.exp(-7*dt));
      _target.copy(base).addScaledVector(_forward,4).add(_up.clone().multiplyScalar(c.look));
      this.look.lerp(_target,1-Math.exp(-9*dt));
    }else{
      // Camera mounts are measured from the normalized car bounds (front is +Z).
      // Cockpit: eye point inside the cabin. Hood: above the bonnet. Bumper: just ahead of the front fascia.
      const off=this.mode==='cockpit'
        ?[-dims.width*0.08,dims.height*0.68,dims.length*0.035]
        :this.mode==='hood'
          ?[0,dims.height*0.66,dims.length*0.34]
          :[0,dims.height*0.30,dims.length*0.5+0.18];
      const carForward=_forward.set(Math.sin(vehicle.yaw),0,Math.cos(vehicle.yaw));
      _p.copy(base)
        .addScaledVector(_right,off[0])
        .add(_up.clone().multiplyScalar(off[1]+c.height))
        .addScaledVector(carForward,off[2]);
      this.pos.lerp(_p,1-Math.exp(-18*dt));
      const aimYaw=rad(vehicle.yaw+c.yaw),aimPitch=rad(c.pitch);
      _forward.set(
        Math.sin(aimYaw)*Math.cos(aimPitch),
        Math.sin(aimPitch),
        Math.cos(aimYaw)*Math.cos(aimPitch)
      );
      _target.copy(this.pos).addScaledVector(_forward,c.distance).add(_up.clone().multiplyScalar(c.look));
      this.look.lerp(_target,1-Math.exp(-18*dt));
    }
    const kick=clamp(vehicle.speed/60,0,1)*10;
    this.fov=damp(this.fov,this.settings.fov+kick,5,dt);
    this.shake=Math.max(0,this.shake-dt*2.2);
    this.apply(dt);
  }
  apply(){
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