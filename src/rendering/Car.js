import * as THREE from 'three';
import { clamp, damp } from '../core/Utils.js';
const WHEEL_RE=/wheel|tire|tyre|rim/i, STEER_RE=/steering/i;
const SKIP_RE=/glass|window|windshield|tire|tyre|wheel|rim|chrome|light|lamp|interior|seat|dash/i;
export class Car{
  constructor(gltf,tuning){
    this.tuning=tuning;
    this.root=new THREE.Group();
    this.pivot=new THREE.Group();
    this.model=gltf.scene;
    this.root.add(this.pivot);this.pivot.add(this.model);
    this.wheels=[];this.steerNode=null;this.paintMats=[];this.lightMats={head:[],tail:[]};
    this.headOn=false;this.brakeVis=0;this.revVis=0;
    this.prepare();
  }
  prepare(){
    const m=this.model;
    m.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;
      if(o.material){o.material=o.material.clone();if(o.material.envMapIntensity===undefined)o.material.envMapIntensity=1;}}});
    this.normalize();
    this.detectParts();
    this.buildLights();
  }
  normalize(){
    const t=this.tuning;
    this.pivot.rotation.set(0,0,0);this.pivot.scale.setScalar(1);this.pivot.position.set(0,0,0);
    this.model.updateMatrixWorld(true);
    let box=new THREE.Box3().setFromObject(this.model);
    const size=box.getSize(new THREE.Vector3());
    const baseRot=size.x>size.z?-Math.PI/2:0;
    this.pivot.rotation.y=baseRot+(t.flipForward?Math.PI:0);
    const long=Math.max(size.x,size.z)||1;
    const scale=(4.4/long)*t.carScale;
    this.pivot.scale.setScalar(scale);
    this.pivot.updateMatrixWorld(true);
    box=new THREE.Box3().setFromObject(this.pivot);
    const c=box.getCenter(new THREE.Vector3());
    this.pivot.position.set(-c.x,-box.min.y,-c.z);
    this.pivot.updateMatrixWorld(true);
    box=new THREE.Box3().setFromObject(this.pivot);
    const s=box.getSize(new THREE.Vector3());
    this.dims={length:Math.max(1,s.z),width:Math.max(0.5,s.x),height:Math.max(0.5,s.y)};
  }
  applyTuning(){this.normalize();this.detectParts();this.setPaint(this.tuning.paint,this.tuning.metal);}
  detectParts(){
    this.wheels=[];this.steerNode=null;this.paintMats=[];this.lightMats={head:[],tail:[]};
    const candidates=[];
    this.model.traverse(o=>{
      const n=o.name||'';
      if(STEER_RE.test(n)&&!this.steerNode)this.steerNode=o;
      else if(WHEEL_RE.test(n)&&o!==this.model)candidates.push(o);
      if(/headlight|head_l|head_r|frontlight/i.test(n)&&o.isMesh)this.lightMats.head.push(o.material);
      if(/taillight|brakelight|tail_l|tail_r|rearlight/i.test(n)&&o.isMesh)this.lightMats.tail.push(o.material);
      if(o.isMesh&&o.material&&!SKIP_RE.test(n)&&!o.material.transparent){
        const b=new THREE.Box3().setFromObject(o),s=b.getSize(new THREE.Vector3());
        o.userData.paintScore=s.x*s.y+s.y*s.z+s.x*s.z;
        this.paintMats.push(o);
      }
    });
    const set=new Set(candidates);
    this.wheels=candidates.filter(w=>{let p=w.parent;while(p&&p!==this.model){if(set.has(p))return false;p=p.parent;}return true;}).slice(0,8);
    const q=new THREE.Quaternion();
    for(const w of this.wheels){
      w.userData.baseQ=w.quaternion.clone();
      const b=new THREE.Box3().setFromObject(w),s=b.getSize(new THREE.Vector3());
      const axis=s.x<=s.y&&s.x<=s.z?new THREE.Vector3(1,0,0):s.y<=s.z?new THREE.Vector3(0,1,0):new THREE.Vector3(0,0,1);
      w.getWorldQuaternion(q);
      w.userData.axle=axis.applyQuaternion(q.invert()).normalize();
      const wc=b.getCenter(new THREE.Vector3());
      this.pivot.worldToLocal(wc);
      w.userData.front=wc.z>0;
    }
    if(this.steerNode){
      this.steerNode.userData.baseQ=this.steerNode.quaternion.clone();
      const b=new THREE.Box3().setFromObject(this.steerNode),s=b.getSize(new THREE.Vector3());
      const axis=s.x<=s.y&&s.x<=s.z?new THREE.Vector3(1,0,0):s.y<=s.z?new THREE.Vector3(0,1,0):new THREE.Vector3(0,0,1);
      this.steerNode.getWorldQuaternion(q);
      this.steerNode.userData.axle=axis.applyQuaternion(q.invert()).normalize();
    }
    this.paintMats.sort((a,b)=>b.userData.paintScore-a.userData.paintScore);
    this.paintMats=this.paintMats.slice(0,4).map(o=>o.material);
    this.setPaint(this.tuning.paint,this.tuning.metal);
  }
  buildLights(){
    const d=this.dims;
    this.spots=[];
    for(const sx of[-1,1]){
      const sp=new THREE.SpotLight(0xfff2d8,0,45,0.55,0.45,1.4);
      sp.position.set(sx*d.width*0.34,d.height*0.42,d.length*0.5);
      sp.target.position.set(sx*d.width*0.2,0,d.length*0.5+18);
      this.root.add(sp,sp.target);this.spots.push(sp);
    }
    this.brakeLight=new THREE.PointLight(0xff2020,0,7,1.8);
    this.brakeLight.position.set(0,d.height*0.45,-d.length*0.52);this.root.add(this.brakeLight);
    this.revLight=new THREE.PointLight(0xffffff,0,6,1.8);
    this.revLight.position.set(0,d.height*0.35,-d.length*0.55);this.root.add(this.revLight);
  }
  setPaint(hex,metal){
    for(const m of this.paintMats){
      m.color.set(hex);
      m.metalness=clamp(metal,0,1);
      m.roughness=clamp(0.55-metal*0.45,0.06,0.6);
      m.needsUpdate=true;
    }
  }
  setHeadlights(on){this.headOn=on;}
  update(dt,vehicle,input){
    const t=this.tuning;
    this.root.position.set(vehicle.pos.x,vehicle.pos.y-t.rideHeight,vehicle.pos.z);
    this.root.rotation.order='YXZ';
    this.root.rotation.set(vehicle.pitch,vehicle.yaw,vehicle.roll);
    const qs=new THREE.Quaternion(),qy=new THREE.Quaternion(),Y=new THREE.Vector3(0,1,0);
    for(const w of this.wheels){
      qs.setFromAxisAngle(w.userData.axle,vehicle.wheelSpin);
      if(w.userData.front){qy.setFromAxisAngle(Y,vehicle.steer);w.quaternion.copy(qy).multiply(w.userData.baseQ).multiply(qs);}
      else w.quaternion.copy(w.userData.baseQ).multiply(qs);
    }
    if(this.steerNode){
      qs.setFromAxisAngle(this.steerNode.userData.axle,-vehicle.steer*2.4);
      this.steerNode.quaternion.copy(this.steerNode.userData.baseQ).multiply(qs);
    }
    const night=this.headOn;
    for(const sp of this.spots)sp.intensity=damp(sp.intensity,night?90:0,12,dt);
    for(const m of this.lightMats.head){m.emissive=m.emissive||new THREE.Color();m.emissive.setHex(0xfff2c0);m.emissiveIntensity=night?2.2:0.15;}
    const braking=input.brake>0&&vehicle.fwdSpeed>0.5||input.handbrake;
    this.brakeVis=damp(this.brakeVis,braking?1:0,14,dt);
    this.brakeLight.intensity=this.brakeVis*10+(night?1.5:0);
    for(const m of this.lightMats.tail){m.emissive=m.emissive||new THREE.Color();m.emissive.setHex(0xff1a1a);m.emissiveIntensity=this.brakeVis*2.5+(night?0.5:0.1);}
    this.revVis=damp(this.revVis,vehicle.gear===-1?1:0,12,dt);
    this.revLight.intensity=this.revVis*6;
  }
  info(){
    return`Model: car.glb (your asset)
Dimensions: ${this.dims.length.toFixed(2)} × ${this.dims.width.toFixed(2)} × ${this.dims.height.toFixed(2)} m
Wheel nodes: ${this.wheels.length}${this.wheels.length?'':' (spin animation unavailable)'}
Steering wheel: ${this.steerNode?'detected':'not found'}
Paint materials: ${this.paintMats.length}${this.paintMats.length?'':' (color change unavailable)'}`;
  }
  dispose(){
    this.model.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose?.();}});
  }
}