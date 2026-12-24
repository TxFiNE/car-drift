import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
export class Loader{
  constructor(){
    this.manager=new THREE.LoadingManager();
    this.gltf=new GLTFLoader(this.manager);
    const draco=new DRACOLoader();
    draco.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.165.0/examples/jsm/libs/draco/');
    this.gltf.setDRACOLoader(draco);
    this.bytes={map:{loaded:0,total:0},car:{loaded:0,total:0}};
  }
  loadOne(key,url,onProgress){
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(new Error(`${url} — timed out after 120 s. Check the file exists and is committed.`)),120000);
      this.gltf.load(url,
        g=>{clearTimeout(timer);resolve(g);},
        ev=>{this.bytes[key]={loaded:ev.loaded,total:ev.total||0};onProgress(key,ev);},
        err=>{clearTimeout(timer);reject(new Error(`${url} — ${err?.message||'failed to load'}. Verify exact lowercase path and that the file is in the repository.`));}
      );
    });
  }
  async loadAll(onProgress){
    const map=await this.loadOne('map','./assets/models/map.glb',onProgress);
    const car=await this.loadOne('car','./assets/models/car.glb',onProgress);
    return{map,car};
  }
  progress(){
    const b=this.bytes;let loaded=0,total=0,known=true;
    for(const k of['map','car']){loaded+=b[k].loaded;total+=b[k].total;if(!b[k].total)known=false;}
    return known&&total>0?loaded/total:null;
  }
}