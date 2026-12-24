import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { clamp, lerp } from '../core/Utils.js';
const SKY_VERT=`varying vec3 vDir;void main(){vDir=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`;
const SKY_FRAG=`
varying vec3 vDir;uniform vec3 uSunDir;uniform float uDay;uniform float uTime;
float hash(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,45.164)))*43758.5453);}
void main(){
  float h=clamp(vDir.y,0.0,1.0);
  vec3 dayTop=vec3(0.16,0.38,0.78),dayHor=vec3(0.72,0.82,0.92);
  vec3 nightTop=vec3(0.012,0.02,0.055),nightHor=vec3(0.05,0.07,0.13);
  vec3 duskHor=vec3(0.95,0.42,0.22);
  float dusk=smoothstep(0.0,0.35,uDay)*smoothstep(0.65,0.35,uDay);
  vec3 top=mix(nightTop,dayTop,uDay),hor=mix(nightHor,dayHor,uDay);
  hor=mix(hor,duskHor,dusk*0.8);
  vec3 col=mix(hor,top,pow(h,0.55));
  float sd=max(dot(vDir,normalize(uSunDir)),0.0);
  col+=vec3(1.0,0.85,0.6)*pow(sd,600.0)*3.0*uDay;
  col+=vec3(1.0,0.6,0.3)*pow(sd,8.0)*0.25*(uDay+dusk);
  float star=step(0.9985,hash(floor(vDir*400.0)))*(1.0-uDay);
  col+=vec3(star)*0.8*smoothstep(0.05,0.3,h);
  gl_FragColor=vec4(col,1.0);
}`;
export class GScene{
  constructor(container,settings){
    this.settings=settings;this.container=container;
    this.scene=new THREE.Scene();
    this.camera=new THREE.PerspectiveCamera(settings.fov,innerWidth/innerHeight,0.1,5000);
    this.timeOfDay=settings.timeOfDay;
    this.sunDir=new THREE.Vector3(0.4,0.8,0.3);
    this.buildRenderer(settings.aa);
    this.buildSky();
    this.buildLights();
    this.buildEnv();
    this.applySettings(settings);
    addEventListener('resize',()=>this.resize());
  }
  buildRenderer(aa){
    this.renderer=new THREE.WebGLRenderer({antialias:aa,powerPreference:'high-performance'});
    this.renderer.outputColorSpace=THREE.SRGBColorSpace;
    this.renderer.toneMapping=THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure=1.05;
    this.renderer.shadowMap.enabled=true;
    this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);
    this.resize();
  }
  setAA(aa){
    if(this.renderer.getContext().getContextAttributes().antialias===aa)return;
    const old=this.renderer;
    old.dispose();old.forceContextLoss?.();old.domElement.remove();
    this.buildRenderer(aa);
    this.buildEnv();
  }
  buildSky(){
    this.skyMat=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,
      uniforms:{uSunDir:{value:this.sunDir},uDay:{value:1},uTime:{value:0}},
      vertexShader:SKY_VERT,fragmentShader:SKY_FRAG});
    this.sky=new THREE.Mesh(new THREE.SphereGeometry(3800,32,16),this.skyMat);
    this.sky.frustumCulled=false;
    this.scene.add(this.sky);
    this.scene.fog=new THREE.FogExp2(0x8fa3b8,0.0016);
  }
  buildLights(){
    this.sun=new THREE.DirectionalLight(0xffffff,3);
    this.sun.castShadow=true;
    this.sun.shadow.mapSize.set(1024,1024);
    const sc=this.sun.shadow.camera;
    sc.left=-70;sc.right=70;sc.top=70;sc.bottom=-70;sc.near=10;sc.far=500;
    this.sun.shadow.bias=-0.0004;this.sun.shadow.normalBias=0.02;
    this.scene.add(this.sun,this.sun.target);
    this.hemi=new THREE.HemisphereLight(0x9db8d8,0x3a3226,0.5);
    this.scene.add(this.hemi);
  }
  buildEnv(){
    const pmrem=new THREE.PMREMGenerator(this.renderer);
    this.envTex=pmrem.fromScene(new RoomEnvironment(),0.04).texture;
    this.scene.environment=this.envTex;
    pmrem.dispose();
  }
  applySettings(s){
    this.settings=s;
    const caps={low:1,medium:1.25,high:1.5,ultra:2};
    const cap=caps[s.preset]||1.25;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,cap)*(s.res/100));
    this.resize();
    const shadowSizes={off:0,low:512,medium:1024,high:2048};
    if(s.shadows==='off'){this.renderer.shadowMap.enabled=false;this.sun.castShadow=false;}
    else{
      this.renderer.shadowMap.enabled=true;this.sun.castShadow=true;
      const sz=shadowSizes[s.shadows]||1024;
      if(this.sun.shadow.mapSize.x!==sz){this.sun.shadow.mapSize.set(sz,sz);this.sun.shadow.map?.dispose();this.sun.shadow.map=null;}
    }
    this.scene.fog.density=0.0002+s.fog*0.00004;
    this.camera.fov=s.fov;this.camera.updateProjectionMatrix();
    this.setAA(s.aa);
  }
  resize(){
    this.renderer.setSize(innerWidth,innerHeight);
    this.camera.aspect=innerWidth/innerHeight;
    this.camera.updateProjectionMatrix();
  }
  update(dt,focus){
    const s=this.settings;
    if(s.cycle>0){this.timeOfDay=(this.timeOfDay+dt*s.cycle*0.0006)%24;}
    const t=this.timeOfDay;
    const ang=((t-6)/12)*Math.PI;
    const elev=Math.sin(ang);
    const day=clamp(elev*1.6+0.12,0,1);
    this.sunDir.set(Math.cos(ang)*0.9,Math.max(elev,-0.25),0.35).normalize();
    this.skyMat.uniforms.uDay.value=day;
    this.skyMat.uniforms.uTime.value+=dt;
    const warm=clamp(1-elev*2.2,0,1);
    this.sun.color.setRGB(1,lerp(0.96,0.55,warm),lerp(0.9,0.3,warm));
    this.sun.intensity=day*3.2;
    this.hemi.intensity=0.12+day*0.5;
    this.scene.environmentIntensity=0.08+day*0.75;
    const fogDay=new THREE.Color(0x8fa3b8),fogNight=new THREE.Color(0x0a0e18);
    this.scene.fog.color.copy(fogNight).lerp(fogDay,day);
    if(focus){
      this.sun.position.copy(focus).addScaledVector(this.sunDir,220);
      this.sun.target.position.copy(focus);
      this.sky.position.copy(focus);
    }
    return{day,time:t};
  }
  render(){this.renderer.render(this.scene,this.camera);}
  stats(){const r=this.renderer.info.render;return{calls:r.calls,tris:r.triangles};}
}