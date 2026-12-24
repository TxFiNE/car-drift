import * as THREE from 'three';
const _v=new THREE.Vector3();
export class CollisionWorld{
  constructor(){this.tris=null;this.grid=new Map();this.big=[];this.cell=6;this.count=0;this.stamp=null;this.stampId=0;}
  build(root){
    root.updateMatrixWorld(true);
    const verts=[];
    root.traverse(o=>{
      if(!o.isMesh||!o.geometry?.attributes?.position)return;
      if(o.userData.noCollision)return;
      const pos=o.geometry.attributes.position,idx=o.geometry.index,m=o.matrixWorld;
      const push=i=>{_v.fromBufferAttribute(pos,i).applyMatrix4(m);verts.push(_v.x,_v.y,_v.z);};
      if(idx){for(let i=0;i<idx.count;i+=3){push(idx.getX(i));push(idx.getX(i+1));push(idx.getX(i+2));}}
      else{for(let i=0;i<pos.count;i+=3){push(i);push(i+1);push(i+2);}}
    });
    this.tris=new Float32Array(verts);
    this.count=this.tris.length/9;
    this.cell=Math.max(4,Math.min(24,Math.cbrt(this.count)*0.35));
    this.stamp=new Uint32Array(this.count);
    const cs=this.cell;
    for(let t=0;t<this.count;t++){
      const o=t*9;
      let minX=1e9,minY=1e9,minZ=1e9,maxX=-1e9,maxY=-1e9,maxZ=-1e9;
      for(let v=0;v<3;v++){const x=this.tris[o+v*3],y=this.tris[o+v*3+1],z=this.tris[o+v*3+2];
        if(x<minX)minX=x;if(x>maxX)maxX=x;if(y<minY)minY=y;if(y>maxY)maxY=y;if(z<minZ)minZ=z;if(z>maxZ)maxZ=z;}
      const ix0=Math.floor(minX/cs),ix1=Math.floor(maxX/cs),iy0=Math.floor(minY/cs),iy1=Math.floor(maxY/cs),iz0=Math.floor(minZ/cs),iz1=Math.floor(maxZ/cs);
      if((ix1-ix0)>10||(iy1-iy0)>10||(iz1-iz0)>10){this.big.push(t);continue;}
      for(let ix=ix0;ix<=ix1;ix++)for(let iy=iy0;iy<=iy1;iy++)for(let iz=iz0;iz<=iz1;iz++){
        const key=ix+','+iy+','+iz;let arr=this.grid.get(key);if(!arr){arr=[];this.grid.set(key,arr);}arr.push(t);
      }
    }
    return this.count;
  }
  triHit(t,ox,oy,oz,dx,dy,dz,best){
    const o=t*9,T=this.tris;
    const ax=T[o],ay=T[o+1],az=T[o+2];
    const e1x=T[o+3]-ax,e1y=T[o+4]-ay,e1z=T[o+5]-az;
    const e2x=T[o+6]-ax,e2y=T[o+7]-ay,e2z=T[o+8]-az;
    const px=dy*e2z-dz*e2y,py=dz*e2x-dx*e2z,pz=dx*e2y-dy*e2x;
    const det=e1x*px+e1y*py+e1z*pz;
    if(det>-1e-10&&det<1e-10)return best;
    const inv=1/det,tx=ox-ax,ty=oy-ay,tz=oz-az;
    const u=(tx*px+ty*py+tz*pz)*inv;if(u<0||u>1)return best;
    const qx=ty*e1z-tz*e1y,qy=tz*e1x-tx*e1z,qz=tx*e1y-ty*e1x;
    const v=(dx*qx+dy*qy+dz*qz)*inv;if(v<0||u+v>1)return best;
    const dist=(e2x*qx+e2y*qy+e2z*qz)*inv;
    if(dist<1e-4||dist>=best)return best;
    return dist;
  }
  raycast(origin,dir,maxDist){
    if(!this.tris)return null;
    const ox=origin.x,oy=origin.y,oz=origin.z,dx=dir.x,dy=dir.y,dz=dir.z;
    const cs=this.cell;this.stampId++;
    let best=maxDist,hitTri=-1;
    for(const t of this.big){const d=this.triHit(t,ox,oy,oz,dx,dy,dz,best);if(d<best){best=d;hitTri=t;}}
    let ix=Math.floor(ox/cs),iy=Math.floor(oy/cs),iz=Math.floor(oz/cs);
    const sx=dx>0?1:-1,sy=dy>0?1:-1,sz=dz>0?1:-1;
    const tdx=Math.abs(dx)>1e-9?cs/Math.abs(dx):Infinity;
    const tdy=Math.abs(dy)>1e-9?cs/Math.abs(dy):Infinity;
    const tdz=Math.abs(dz)>1e-9?cs/Math.abs(dz):Infinity;
    let tmx=tdx===Infinity?Infinity:((ix+(sx>0?1:0))*cs-ox)/dx;
    let tmy=tdy===Infinity?Infinity:((iy+(sy>0?1:0))*cs-oy)/dy;
    let tmz=tdz===Infinity?Infinity:((iz+(sz>0?1:0))*cs-oz)/dz;
    let travelled=0,guard=0;
    while(travelled<=best&&guard++<64){
      const arr=this.grid.get(ix+','+iy+','+iz);
      if(arr)for(const t of arr){
        if(this.stamp[t]===this.stampId)continue;this.stamp[t]=this.stampId;
        const d=this.triHit(t,ox,oy,oz,dx,dy,dz,best);if(d<best){best=d;hitTri=t;}
      }
      if(tmx<tmy&&tmx<tmz){travelled=tmx;ix+=sx;tmx+=tdx;}
      else if(tmy<tmz){travelled=tmy;iy+=sy;tmy+=tdy;}
      else{travelled=tmz;iz+=sz;tmz+=tdz;}
    }
    if(hitTri<0)return null;
    const o=hitTri*9,T=this.tris;
    const e1=new THREE.Vector3(T[o+3]-T[o],T[o+4]-T[o+1],T[o+5]-T[o+2]);
    const e2=new THREE.Vector3(T[o+6]-T[o],T[o+7]-T[o+1],T[o+8]-T[o+2]);
    const n=e1.cross(e2).normalize();
    if(n.dot(dir)>0)n.negate();
    return{dist:best,point:new THREE.Vector3(ox+dx*best,oy+dy*best,oz+dz*best),normal:n};
  }
  heightAt(x,z,fromY=500,maxDrop=1200){
    const h=this.raycast(new THREE.Vector3(x,fromY,z),new THREE.Vector3(0,-1,0),maxDrop);
    return h?h.point.y:null;
  }
}