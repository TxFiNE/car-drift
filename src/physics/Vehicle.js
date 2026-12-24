import * as THREE from 'three';
import { clamp, damp } from '../core/Utils.js';
const DOWN=new THREE.Vector3(0,-1,0);
const _o=new THREE.Vector3();
export class Vehicle{
  constructor(collision,tuning){
    this.col=collision;this.tuning=tuning;
    this.pos=new THREE.Vector3();this.vel=new THREE.Vector3();
    this.yaw=0;this.yawRate=0;this.steer=0;
    this.speed=0;this.fwdSpeed=0;this.latSpeed=0;this.slip=0;
    this.rpm=900;this.gear=0;this.shiftT=0;
    this.grounded=0;this.groundY=0;this.groundNormal=new THREE.Vector3(0,1,0);
    this.pitch=0;this.roll=0;this.wheelSpin=0;
    this.dims={length:4.4,width:1.9,height:1.35,wheelbase:2.7,track:1.6,radius:0.34,rideProbe:2.5};
    this.wheelContacts=[null,null,null,null];
    this.onCollision=null;this.onGear=null;
    this.spawn={pos:new THREE.Vector3(),yaw:0};
    this.lastInput={throttle:0,brake:0,steer:0,handbrake:false};
    this.collisionCooldown=0;
  }
  setDims(d){Object.assign(this.dims,d);}
  setSpawn(pos,yaw){this.spawn.pos.copy(pos);this.spawn.yaw=yaw;}
  reset(){
    this.pos.copy(this.spawn.pos);this.yaw=this.spawn.yaw;
    this.vel.set(0,0,0);this.yawRate=0;this.steer=0;this.speed=0;this.rpm=900;this.gear=0;
  }
  forward(out){return out.set(Math.sin(this.yaw),0,Math.cos(this.yaw));}
  right(out){return out.set(Math.cos(this.yaw),0,-Math.sin(this.yaw));}
  wheelWorld(i,out){
    const d=this.dims,hx=d.track/2,hz=d.wheelbase/2;
    const lx=[-hx,hx,-hx,hx][i],lz=[hz,hz,-hz,-hz][i];
    const s=Math.sin(this.yaw),c=Math.cos(this.yaw);
    return out.set(this.pos.x+lx*c+lz*s,this.pos.y,this.pos.z-lx*s+lz*c);
  }
  step(dt,input){
    const t=this.tuning,d=this.dims;
    this.lastInput=input;
    this.collisionCooldown=Math.max(0,this.collisionCooldown-dt);
    const kmh=this.speed*3.6;
    const sf=Math.max(0.22,1/(1+Math.pow(kmh/95,1.4)*0.9));
    this.steer=damp(this.steer,input.steer*0.55*t.steerSens*sf,10,dt);
    const s=Math.sin(this.yaw),c=Math.cos(this.yaw);
    let fS=this.vel.x*s+this.vel.z*c;
    let lS=this.vel.x*c-this.vel.z*s;
    let hits=0,sumY=0,nx=0,ny=0,nz=0,hF=0,hR=0,hL=0,hRt=0;
    for(let i=0;i<4;i++){
      this.wheelWorld(i,_o);_o.y+=0.4;
      const hit=this.col.raycast(_o,DOWN,d.rideProbe);
      this.wheelContacts[i]=hit;
      if(hit&&hit.dist<0.4+t.rideHeight+0.35){
        hits++;sumY+=hit.point.y;nx+=hit.normal.x;ny+=hit.normal.y;nz+=hit.normal.z;
        if(i<2)hF+=hit.point.y;else hR+=hit.point.y;
        if(i%2===0)hL+=hit.point.y;else hRt+=hit.point.y;
      }
    }
    this.grounded=hits;
    if(hits>0){
      this.groundY=sumY/hits;
      this.groundNormal.set(nx/hits,ny/hits,nz/hits).normalize();
      const err=t.rideHeight-(this.pos.y-this.groundY);
      this.vel.y+=(err*90*t.suspStiff-this.vel.y*12)*dt;
      const tp=-Math.atan2((hF-hR)/Math.max(1,hits/2),d.wheelbase);
      const tr=Math.atan2((hRt-hL)/Math.max(1,hits/2),d.track);
      this.pitch=damp(this.pitch,isFinite(tp)?tp:0,8,dt);
      this.roll=damp(this.roll,isFinite(tr)?tr:0,8,dt);
    }else{
      this.vel.y-=9.81*dt;
      this.pitch=damp(this.pitch,clamp(-this.vel.y*0.02,-0.3,0.3),2,dt);
      this.roll=damp(this.roll,0,2,dt);
    }
    const vmax=t.topSpeed/3.6;
    const accel=t.power*0.022;
    let a=0;
    if(input.throttle>0)a=input.throttle*accel*(1-clamp(fS/vmax,0,1))*(this.shiftT>0?0.35:1);
    if(input.brake>0){
      if(fS>0.6)a=-14*input.brake;
      else a=-5.5*input.brake*(1-clamp(-fS/12,0,1));
    }
    if(input.handbrake)a-=Math.sign(fS)*Math.min(6,Math.abs(fS)/dt*0.5);
    fS+=a*dt;
    fS-=(accel/(vmax*vmax))*fS*Math.abs(fS)*dt;
    const roll=Math.sign(fS)*Math.min(Math.abs(fS),0.35*dt);
    fS-=roll;
    if(!input.throttle&&!input.brake&&Math.abs(fS)<0.25)fS=0;
    const gripRate=(input.handbrake?1.5:7*t.grip)*(hits>0?1:0.05);
    lS*=Math.exp(-gripRate*dt);
    const yawT=clamp((fS/d.wheelbase)*Math.tan(this.steer),-2.4,2.4);
    const hbYaw=input.handbrake?this.steer*1.3*clamp(fS/15,0,1):0;
    this.yawRate=damp(this.yawRate,yawT+hbYaw,hits>0?7:0.8,dt);
    this.yaw+=this.yawRate*dt;
    const ns=Math.sin(this.yaw),nc=Math.cos(this.yaw);
    this.vel.x=ns*fS+nc*lS;this.vel.z=nc*fS-ns*lS;
    this.fwdSpeed=fS;this.latSpeed=lS;
    this.slip=Math.atan2(lS,Math.max(2,Math.abs(fS)));
    this.collide();
    this.pos.addScaledVector(this.vel,dt);
    if(hits>0&&this.pos.y<this.groundY+0.12)this.pos.y=this.groundY+0.12;
    this.speed=Math.hypot(this.vel.x,this.vel.z);
    this.wheelSpin+=fS/d.radius*dt;
    this.shiftT=Math.max(0,this.shiftT-dt);
    this.updateGearbox(fS,input,dt);
  }
  collide(){
    const d=this.dims;
    const dirs=[[Math.sin(this.yaw),Math.cos(this.yaw),d.length/2+0.25],
      [-Math.sin(this.yaw),-Math.cos(this.yaw),d.length/2+0.25],
      [Math.cos(this.yaw),-Math.sin(this.yaw),d.width/2+0.2],
      [-Math.cos(this.yaw),Math.sin(this.yaw),d.width/2+0.2]];
    for(let k=0;k<4;k++){
      const ang=this.yaw+Math.PI/4+k*Math.PI/2;
      dirs.push([Math.sin(ang),Math.cos(ang),Math.min(d.length,d.width)/2+0.2]);
    }
    _o.copy(this.pos);_o.y+=0.15;
    const dir=new THREE.Vector3();
    for(const[dx,dz,margin]of dirs){
      dir.set(dx,0,dz).normalize();
      const hit=this.col.raycast(_o,dir,margin+this.speed*0.02);
      if(hit&&hit.dist<margin){
        const n=hit.normal;
        this.pos.addScaledVector(n,margin-hit.dist);
        const vn=this.vel.dot(n);
        if(vn<0){
          this.vel.addScaledVector(n,-vn*1.15);
          const impact=-vn;
          if(impact>2.5&&this.collisionCooldown<=0){
            this.collisionCooldown=0.25;
            this.onCollision?.(impact,hit.point);
          }
        }
      }
    }
  }
  updateGearbox(fS,input,dt){
    const kmh=Math.abs(fS)*3.6;
    const bands=[0,18,34,55,82,115,155,205,400];
    let g=1;for(let i=1;i<bands.length-1;i++)if(kmh>=bands[i])g=i+1;
    g=Math.min(g,7);
    if(fS<-0.5){this.gear=-1;}
    else if(kmh<1.5&&!input.throttle){this.gear=0;}
    else{
      if(this.gear<1)this.gear=1;
      if(g!==this.gear&&this.gear>0){this.shiftT=0.16;this.onGear?.(g);}
      this.gear=g;
    }
    let target;
    if(this.gear<=0){target=900+input.throttle*3200;}
    else{
      const lo=bands[this.gear-1],hi=bands[this.gear];
      target=1100+clamp((kmh-lo)/(hi-lo),0,1)*5900+input.throttle*250;
    }
    this.rpm=damp(this.rpm,clamp(target,850,7600),6,dt);
  }
  get drifting(){return this.grounded>=2&&this.speed>7&&Math.abs(this.slip)>0.16;}
}