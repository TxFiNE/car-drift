import * as THREE from 'three';
import { CollisionWorld } from '../physics/CollisionWorld.js';
export class Environment{
  constructor(gltf){
    this.root=new THREE.Group();
    this.model=gltf.scene;
    this.root.add(this.model);
    this.collision=new CollisionWorld();
    this.minimap=null;
    this.prepare();
  }
  prepare(){
    this.model.traverse(o=>{
      if(o.isMesh){
        o.castShadow=true;o.receiveShadow=true;o.frustumCulled=true;
        const mats=Array.isArray(o.material)?o.material:[o.material];
        for(const m of mats){if(m&&m.envMapIntensity!==undefined)m.envMapIntensity=0.7;}
      }
    });
    this.model.updateMatrixWorld(true);
    let box=new THREE.Box3().setFromObject(this.model);
    const size=box.getSize(new THREE.Vector3());
    const maxDim=Math.max(size.x,size.z)||1;
    let s=1;
    if(maxDim<30)s=600/maxDim;
    else if(maxDim>6000)s=2500/maxDim;
    this.autoScale=s;
    this.model.scale.setScalar(s);
    this.model.updateMatrixWorld(true);
    box=new THREE.Box3().setFromObject(this.model);
    const c=box.getCenter(new THREE.Vector3());
    this.model.position.set(-c.x,-box.min.y,-c.z);
    this.root.updateMatrixWorld(true);
    this.box=new THREE.Box3().setFromObject(this.root);
    this.triCount=this.collision.build(this.root);
  }
  findSpawn(extraH=0.4){
    const fromY=this.box.max.y+60;
    const candidates=[[0,0],[30,0],[-30,0],[0,30],[0,-30],[60,60],[-60,-60],[60,-60],[-60,60],[120,0],[0,120]];
    let best=null,bestScore=1e9;
    for(const[x,z]of candidates){
      const h=this.collision.heightAt(x,z,fromY);
      if(h==null)continue;
      let variance=0,ok=true;
      for(const[dx,dz]of[[2,0],[-2,0],[0,2],[0,-2]]){
        const hh=this.collision.heightAt(x+dx,z+dz,fromY);
        if(hh==null){ok=false;break;}
        variance+=Math.abs(hh-h);
      }
      if(!ok)continue;
      if(variance<bestScore){bestScore=variance;best=new THREE.Vector3(x,h+0.55+extraH,z);}
    }
    if(!best)best=new THREE.Vector3(0,this.box.max.y*0.2+2,0);
    return best;
  }
  bakeMinimap(renderer,scene,hidden){
    const size=512;
    const rt=new THREE.WebGLRenderTarget(size,size);
    const b=this.box;
    const pad=20;
    const cam=new THREE.OrthographicCamera(b.min.x-pad,b.max.x+pad,b.min.z-pad,b.max.z+pad,0.1,Math.max(500,b.max.y+200));
    cam.up.set(0,0,-1);
    cam.position.set((b.min.x+b.max.x)/2,b.max.y+100,(b.min.z+b.max.z)/2);
    cam.lookAt((b.min.x+b.max.x)/2,0,(b.min.z+b.max.z)/2);
    const vis=hidden.map(o=>o.visible);
    hidden.forEach(o=>o.visible=false);
    const prevShadow=renderer.shadowMap.enabled;renderer.shadowMap.enabled=false;
    renderer.setRenderTarget(rt);renderer.render(scene,cam);renderer.setRenderTarget(null);
    renderer.shadowMap.enabled=prevShadow;
    hidden.forEach((o,i)=>o.visible=vis[i]);
    const buf=new Uint8Array(size*size*4);
    renderer.readRenderTargetPixels(rt,0,0,size,size,buf);
    rt.dispose();
    const cv=document.createElement('canvas');cv.width=cv.height=size;
    const ctx=cv.getContext('2d'),img=ctx.createImageData(size,size);
    for(let y=0;y<size;y++){
      const src=(size-1-y)*size*4,dst=y*size*4;
      for(let x=0;x<size*4;x++)img.data[dst+x]=buf[src+x];
    }
    ctx.putImageData(img,0,0);
    this.minimap={canvas:cv,minX:b.min.x-pad,minZ:b.min.z-pad,sx:(b.max.x-b.min.x)+pad*2,sz:(b.max.z-b.min.z)+pad*2};
  }
  dispose(){this.model.traverse(o=>{if(o.isMesh){o.geometry.dispose();const ms=Array.isArray(o.material)?o.material:[o.material];ms.forEach(m=>m?.dispose?.());}});}
}