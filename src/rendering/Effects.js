import * as THREE from 'three';
import { rand } from '../core/Utils.js';
const SMOKE_MAX=220,SKID_MAX=900;
export class Effects{
  constructor(scene){
    this.scene=scene;this.quality=0.7;
    this.group=new THREE.Group();scene.add(this.group);
    this.sPos=new Float32Array(SMOKE_MAX*3);this.sSize=new Float32Array(SMOKE_MAX);this.sAlpha=new Float32Array(SMOKE_MAX);
    this.sVel=new Float32Array(SMOKE_MAX*3);this.sLife=new Float32Array(SMOKE_MAX);this.sHead=0;
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.BufferAttribute(this.sPos,3));
    g.setAttribute('aSize',new THREE.BufferAttribute(this.sSize,1));
    g.setAttribute('aAlpha',new THREE.BufferAttribute(this.sAlpha,1));
    const mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,
      uniforms:{uColor:{value:new THREE.Color(0xb9bec9)}},
      vertexShader:`attribute float aSize;attribute float aAlpha;varying float vA;void main(){vA=aAlpha;vec4 mv=modelViewMatrix*vec4(position,1.0);gl_PointSize=aSize*(180.0/-mv.z);gl_Position=projectionMatrix*mv;}`,
      fragmentShader:`uniform vec3 uColor;varying float vA;void main(){float d=length(gl_PointCoord-0.5);float a=smoothstep(0.5,0.1,d)*vA;if(a<0.01)discard;gl_FragColor=vec4(uColor,a);}`});
    this.smoke=new THREE.Points(g,mat);this.smoke.frustumCulled=false;this.group.add(this.smoke);
    const sg=new THREE.PlaneGeometry(0.24,0.6);sg.rotateX(-Math.PI/2);
    const sm=new THREE.MeshBasicMaterial({color:0x0a0a0c,transparent:true,opacity:0.55,depthWrite:false});
    this.skids=new THREE.InstancedMesh(sg,sm,SKID_MAX);
    this.skids.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.skids.count=0;this.skids.frustumCulled=false;this.group.add(this.skids);
    this.skidHead=0;this._m=new THREE.Matrix4();this._q=new THREE.Quaternion();this._s=new THREE.Vector3(1,1,1);
    this._up=new THREE.Vector3(0,1,0);
  }
  setQuality(q){this.quality=q;}
  emitSmoke(p,vel,amount){
    const n=Math.round(amount*this.quality);
    for(let i=0;i<n;i++){
      const j=this.sHead;this.sHead=(this.sHead+1)%SMOKE_MAX;
      this.sPos[j*3]=p.x+rand(-0.2,0.2);this.sPos[j*3+1]=p.y+0.15;this.sPos[j*3+2]=p.z+rand(-0.2,0.2);
      this.sVel[j*3]=vel.x*0.25+rand(-0.5,0.5);this.sVel[j*3+1]=rand(0.8,1.8);this.sVel[j*3+2]=vel.z*0.25+rand(-0.5,0.5);
      this.sLife[j]=rand(0.6,1.2);this.sSize[j]=rand(0.6,1.2);this.sAlpha[j]=0.5;
    }
  }
  emitSkid(p,dir,groundY){
    if(this.quality<=0)return;
    const j=this.skidHead;this.skidHead=(this.skidHead+1)%SKID_MAX;
    this.skids.count=Math.min(SKID_MAX,this.skids.count+1);
    this._q.setFromAxisAngle(this._up,Math.atan2(dir.x,dir.z));
    this._m.compose(new THREE.Vector3(p.x,groundY+0.025,p.z),this._q,this._s);
    this.skids.setMatrixAt(j,this._m);
    this.skids.instanceMatrix.needsUpdate=true;
  }
  update(dt){
    for(let j=0;j<SMOKE_MAX;j++){
      if(this.sLife[j]<=0){this.sAlpha[j]=0;continue;}
      this.sLife[j]-=dt;
      this.sPos[j*3]+=this.sVel[j*3]*dt;this.sPos[j*3+1]+=this.sVel[j*3+1]*dt;this.sPos[j*3+2]+=this.sVel[j*3+2]*dt;
      this.sSize[j]+=dt*2.2;
      this.sAlpha[j]=Math.max(0,this.sLife[j]*0.45);
    }
    this.smoke.geometry.attributes.position.needsUpdate=true;
    this.smoke.geometry.attributes.aSize.needsUpdate=true;
    this.smoke.geometry.attributes.aAlpha.needsUpdate=true;
  }
  clearSkids(){this.skids.count=0;this.skidHead=0;}
  dispose(){
    this.smoke.geometry.dispose();this.smoke.material.dispose();
    this.skids.geometry.dispose();this.skids.material.dispose();
    this.scene.remove(this.group);
  }
}