import * as THREE from 'three';
import { Loader } from './Loader.js';
import { Input } from './Input.js';
import { Vehicle } from '../physics/Vehicle.js';
import { GScene } from '../rendering/Scene.js';
import { Environment } from '../rendering/Environment.js';
import { Car } from '../rendering/Car.js';
import { CameraRig } from '../rendering/Cameras.js';
import { Effects } from '../rendering/Effects.js';
import { AudioManager } from '../audio/AudioManager.js';
import { HUD } from '../ui/HUD.js';
import { Menu } from '../ui/Menu.js';
import { Garage } from '../ui/Garage.js';
import { SettingsUI } from '../ui/Settings.js';
import { FreeRoam } from '../modes/FreeRoam.js';
import { Drift } from '../modes/Drift.js';
import { DragRace } from '../modes/DragRace.js';
import { $, loadJSON, saveJSON, clamp } from './Utils.js';

const PHYS_DT=1/120,MAX_STEPS=6;
const DEF_SETTINGS={preset:'medium',res:100,shadows:'medium',aa:true,fov:75,fog:35,particles:70,timeOfDay:13,cycle:20,shake:true,volume:80};
const DEF_TUNING={power:420,topSpeed:230,grip:1,steerSens:1,suspStiff:1,rideHeight:0.34,camDist:7.5,carScale:1,flipForward:false,spawnH:0.4,paint:'#c8102e',metal:0.85};

export class Game{
  constructor(){
    this.settings=loadJSON('rd_settings_v1',DEF_SETTINGS);
    this.tuning=loadJSON('rd_tuning_v1',DEF_TUNING);
    this.records=loadJSON('rd_records_v1',{drag:{},driftBest:0,totalTrip:0});
    this.state='loading';
    this.mode=null;this.modeData=null;
    this.uiReturn='menu';
    this.acc=0;this.fps=60;this.fpsT=0;this.fpsFrames=0;this.physHz=120;
    this.headlights=false;
    this.clock=new THREE.Clock();
    this.spawn={pos:new THREE.Vector3(),yaw:0};
    this.networkPlayerId=null;this.networkPlayerName='Driver';this.networkActive=false;
    this.remoteDriverStates=new Map();this.remoteCars=new Map();this.networkSendTimer=0;
    this.remoteDrivers=new Map();
    this.boundNexusMessage=e=>this.handleNexusMessage(e);
    window.addEventListener('message',this.boundNexusMessage);
  }
  async init(){
    this.audio=new AudioManager();
    this.input=new Input();
    this.hud=new HUD();
    this.menu=new Menu(this);
    this.gscene=new GScene($('app'),this.settings);
    this.bindActions();
    this.menu.loadProgress(0.02,'Loading map.glb...');
    const loader=new Loader();
    const assets=await loader.loadAll((key,ev)=>{
      const p=loader.progress();
      const mb=(ev.loaded/1048576).toFixed(1);
      this.menu.loadProgress(p!=null?0.05+p*0.8:null,`${key}.glb - ${mb} MB${ev.total?' / '+(ev.total/1048576).toFixed(1)+' MB':''}`);
    });
    this.assets=assets;
    this.menu.loadProgress(0.88,'Preparing environment...');
    this.env=new Environment(assets.map);
    this.gscene.scene.add(this.env.root);
    this.menu.loadProgress(0.93,'Preparing vehicle...');
    this.car=new Car(assets.car,this.tuning);
    this.gscene.scene.add(this.car.root);
    this.vehicle=new Vehicle(this.env.collision,this.tuning);
    this.vehicle.setDims({...this.car.dims,wheelbase:this.car.dims.length*0.62,track:this.car.dims.width*0.84,radius:clamp(this.car.dims.height*0.28,0.25,0.45),rideProbe:2.5});
    this.spawn.pos.copy(this.env.findSpawn(this.tuning.spawnH));
    const saved=loadJSON('rd_spawn_v1',null);
    if(saved&&saved.sig===this.envSignature()){this.spawn.pos.fromArray(saved.pos);this.spawn.yaw=saved.yaw;}
    this.vehicle.setSpawn(this.spawn.pos,this.spawn.yaw);
    this.vehicle.reset();
    this.effects=new Effects(this.gscene.scene);
    this.rig=new CameraRig(this.gscene.camera,this.gscene.renderer.domElement,this.env.collision,this.settings);
    this.vehicle.onCollision=(imp)=>{this.audio.collision(imp);this.rig.addShake(clamp(imp/10,0.2,1));this.hud.flash();};
    this.vehicle.onGear=()=>this.audio.shift();
    this.menu.loadProgress(0.97,'Baking minimap...');
    this.env.bakeMinimap(this.gscene.renderer,this.gscene.scene,[this.car.root,this.effects.group]);
    this.rig.setConfig('chase','distance',this.tuning.camDist);
    this.garage=new Garage(this);
    this.settingsUI=new SettingsUI(this);
    this.applySettings();
    this.hud.setMaxSpeed(this.tuning.topSpeed);
    this.modes={freeroam:new FreeRoam(this),drift:new Drift(this),drag:new DragRace(this)};
    this.menu.loadProgress(1,'Ready');
    this.menu.loadDone();
    this.state='menu';
    this.clock.start();
    if(window.parent!==window)window.parent.postMessage({type:'NEXUS_DRIVE_READY',version:'1.0.0'},location.origin);
    this.loop=this.loop.bind(this);
    requestAnimationFrame(this.loop);
    window.parent?.postMessage({type:'NEXUS_DRIVE_READY',version:'1.1.0'},'*');
  }
  handleNexusMessage(event){
    if(window.parent!==window&&(event.source!==window.parent||event.origin!==location.origin))return;
    const data=event.data;
    if(!data||typeof data!=='object')return;
    if((data.type==='NEXUS_DRIVE_INPUT'||data.type==='NEXUS_DRIVE_CONTROLLER_INPUT')&&typeof data.clientId==='string'){
      const id=data.clientId.slice(0,64);
      const state=data.state||{};
      const clean={
        moveX:clamp(Number(state.moveX)||0,-1,1),
        moveY:clamp(Number(state.moveY)||0,-1,1),
        shoot:!!state.shoot,pass:!!state.pass,sprint:!!state.sprint,
        switchPlayer:!!state.switchPlayer
      };
      const driver=this.ensureRemoteDriver(id,String(data.name||'Driver').slice(0,18));
      if(driver)driver.input=clean;
      if(clean.switchPlayer&&!this.nexusCameraHeld)this.input?.fire('camera');
      this.nexusCameraHeld=clean.switchPlayer;
    }else if(data.type==='NEXUS_DRIVE_REMOVE'&&typeof data.clientId==='string'){
      this.removeRemoteDriver(data.clientId);
    }else if(data.type==='NEXUS_DRIVE_CLEAR'){
      for(const id of [...this.remoteDrivers.keys()])this.removeRemoteDriver(id);
    }
  }
  ensureRemoteDriver(id,name){
    if(this.remoteDrivers.has(id))return this.remoteDrivers.get(id);
    if(!this.assets||!this.env||!this.gscene)return null;
    const tune={...this.tuning};
    const car=new Car({scene:this.assets.car.scene.clone(true)},tune);
    this.gscene.scene.add(car.root);
    const vehicle=new Vehicle(this.env.collision,tune);
    vehicle.setDims({...car.dims,wheelbase:car.dims.length*.62,track:car.dims.width*.84,radius:clamp(car.dims.height*.28,.25,.45),rideProbe:2.5});
    const index=this.remoteDrivers.size,side=index%2===0?1:-1,row=Math.floor(index/2);
    const right=this.vehicle.right(new THREE.Vector3()),forward=this.vehicle.forward(new THREE.Vector3());
    const pos=this.spawn.pos.clone().addScaledVector(right,side*(3.8+row*1.8)).addScaledVector(forward,-row*5);
    vehicle.setSpawn(pos,this.spawn.yaw);vehicle.reset();
    const driver={id,name,car,vehicle,input:{moveX:0,moveY:0,shoot:false,pass:false,sprint:false}};
    this.remoteDrivers.set(id,driver);
    return driver;
  }
  removeRemoteDriver(id){
    const driver=this.remoteDrivers.get(id);if(!driver)return;
    this.gscene?.scene.remove(driver.car.root);
    this.remoteDrivers.delete(id);
  }
  stepRemoteDrivers(dt){
    for(const d of this.remoteDrivers.values()){
      const s=d.input;
      const input={
        steer:-s.moveX,
        throttle:clamp(Math.max(0,-s.moveY)*(s.sprint?1.18:1),0,1),
        brake:Math.max(clamp(s.moveY,0,1),s.pass?0.85:0),
        handbrake:s.shoot
      };
      d.vehicle.step(dt,input);
    }
  }
  updateRemoteCars(dt){
    for(const d of this.remoteDrivers.values()){
      d.car.update(dt,d.vehicle,{throttle:0,brake:0,steer:-d.input.moveX,handbrake:d.input.shoot});
    }
  }
  envSignature(){const b=this.env.box;return`${b.min.x.toFixed(0)}_${b.max.x.toFixed(0)}_${b.max.z.toFixed(0)}`;}
  bindActions(){
    const gesture=()=>this.audio.resume();
    addEventListener('pointerdown',gesture);addEventListener('keydown',gesture);
    this.input.on('camera',()=>{if(this.state==='playing'){const n=this.rig.cycle();this.hud.toast('CAMERA '+n);this.audio.click();}});
    this.input.on('lights',()=>{if(this.state==='playing'){this.headlights=!this.headlights;this.car.setHeadlights(this.headlights);this.hud.toast('HEADLIGHTS '+(this.headlights?'ON':'OFF'));}});
    this.input.on('reset',()=>{if(this.state==='playing'){this.vehicle.reset();this.hud.toast('VEHICLE RESET');}});
    this.input.on('pause',()=>{
      if(!$('garage').classList.contains('hidden')||!$('settings').classList.contains('hidden')){this.closePanels();return;}
      if(this.state==='playing')this.pause();
      else if(this.state==='paused')this.resume();
    });
    this.input.on('debug',()=>this.setDebug($('debug').classList.contains('hidden')));
    this.input.on('mute',()=>this.toggleMute());
    this.input.on('confirm',()=>{if(this.state==='menu')this.play(this.menu.selectedMode);});
    this.input.on('blur',()=>{if(this.state==='playing')this.pause();});
    $('btn-sound').addEventListener('click',()=>this.toggleMute());
    $('btn-debug').addEventListener('click',()=>this.setDebug($('debug').classList.contains('hidden')));
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&this.state==='playing')this.pause();});
    addEventListener('message',e=>{
      const d=e.data;if(!d||typeof d!=='object')return;
      if(d.type==='NEXUS_ROOM_INIT'){this.networkPlayerId=String(d.playerId||'driver');this.networkPlayerName=String(d.name||'Driver');this.networkActive=true;}
      if(d.type==='NEXUS_DRIVE_CONTROLLER_INPUT'&&d.state){const s=d.state;this.input.setExternalInput({steer:s.moveX,throttle:s.sprint?1:Math.max(0,-(Number(s.moveY)||0)),brake:s.pass?1:Math.max(0,Number(s.moveY)||0),handbrake:!!s.shoot});if(s.switchPlayer&&!this._driveCamHeld){this.input.fire('camera');}this._driveCamHeld=!!s.switchPlayer;}
      if(d.type==='NEXUS_DRIVE_CONTROLLER_CLEAR')this.input.setExternalInput(null);
      if(d.type==='NEXUS_REMOTE_DRIVERS')this.setRemoteDrivers(d.drivers||[]);
      if(d.type==='NEXUS_CLEAR_REMOTE_DRIVERS'){this.remoteDriverStates.clear();this.syncRemoteCars();}
    });
  }
  setRemoteDrivers(drivers){
    const now=Date.now();
    for(const d of drivers){
      if(!d||!d.playerId||d.playerId===this.networkPlayerId)continue;
      if(!Number.isFinite(d.x)||!Number.isFinite(d.y)||!Number.isFinite(d.z)||!Number.isFinite(d.yaw))continue;
      this.remoteDriverStates.set(d.playerId,{...d,updatedAt:now});
    }
    for(const [id,d] of this.remoteDriverStates)if(now-d.updatedAt>5000)this.remoteDriverStates.delete(id);
    this.syncRemoteCars();
  }
  syncRemoteCars(){
    if(!this.car||!this.gscene)return;
    const now=Date.now();
    for(const [id,d] of this.remoteDriverStates)if(now-d.updatedAt>5000)this.remoteDriverStates.delete(id);
    for(const [id,d] of this.remoteDriverStates){
      let visual=this.remoteCars.get(id);
      if(!visual){
        const root=new THREE.Group(),model=this.car.pivot.clone(true);
        model.traverse(o=>{
          if(!o.isMesh||!o.material)return;
          const make=m=>{const mat=m.clone();mat.transparent=true;mat.opacity=0.68;mat.depthWrite=false;return mat;};
          o.material=Array.isArray(o.material)?o.material.map(make):make(o.material);
          o.castShadow=false;o.receiveShadow=false;
        });
        root.add(model);this.gscene.scene.add(root);visual=root;this.remoteCars.set(id,root);
      }
      visual.position.set(d.x,d.y-this.tuning.rideHeight,d.z);
      visual.rotation.order='YXZ';visual.rotation.set(0,d.yaw,0);
    }
    for(const [id,visual] of this.remoteCars)if(!this.remoteDriverStates.has(id)){this.gscene.scene.remove(visual);this.remoteCars.delete(id);}
  }
  sendNetworkState(dt){
    if(!this.networkActive||this.state!=='playing')return;
    this.networkSendTimer+=dt;if(this.networkSendTimer<0.08)return;this.networkSendTimer=0;
    const v=this.vehicle;
    window.parent?.postMessage({type:'NEXUS_DRIVE_STATE',driver:{playerId:this.networkPlayerId,name:this.networkPlayerName,x:v.pos.x,y:v.pos.y,z:v.pos.z,yaw:v.yaw,speed:v.speed,mode:this.mode?.name||'FREE ROAM'}},'*');
  }
  toggleMute(){
    this.audio.resume();
    this.audio.setMuted(!this.audio.muted);
    const b=$('btn-sound');
    b.textContent=this.audio.muted?'SOUND OFF':'SOUND ON';
    b.classList.toggle('on',!this.audio.muted);
  }
  setDebug(on){
    $('debug').classList.toggle('hidden',!on);
    $('btn-debug').classList.toggle('active',on);
    $('s-debug').checked=on;
  }
  play(mode){
    this.audio.resume();this.audio.click();
    this.exitMode();
    this.menu.hideMenu();this.menu.hideResults();this.menu.showPause(false);
    this.mode=this.modes[mode];this.mode.enter();
    this.effects.clearSkids();
    this.rig.setMode('chase');
    this.state='playing';this.input.playing=true;
    this.hud.show(true);
    this.headlights=false;this.car.setHeadlights(false);
  }
  exitMode(){
    if(this.mode){
      if(this.mode.name==='FREE ROAM'){this.records.totalTrip=(this.records.totalTrip||0)+this.mode.trip;this.saveRecords();}
      this.mode.exit();this.mode=null;
    }
  }
  restartMode(){
    const name=this.mode?Object.keys(this.modes).find(k=>this.modes[k]===this.mode):'freeroam';
    this.menu.showPause(false);this.menu.hideResults();
    this.play(name);
  }
  pause(){this.state='paused';this.input.playing=false;this.menu.showPause(true);}
  resume(){this.state='playing';this.input.playing=true;this.menu.showPause(false);this.audio.click();}
  quitToMenu(){
    this.exitMode();
    this.state='menu';this.input.playing=false;
    this.hud.show(false);this.menu.showPause(false);this.menu.hideResults();
    this.closePanels();this.menu.showMenu();
    this.vehicle.reset();
  }
  setSpawnHere(){
    this.spawn.pos.copy(this.vehicle.pos);this.spawn.yaw=this.vehicle.yaw;
    this.vehicle.setSpawn(this.spawn.pos,this.spawn.yaw);
    saveJSON('rd_spawn_v1',{sig:this.envSignature(),pos:this.spawn.pos.toArray(),yaw:this.spawn.yaw});
    this.hud.toast('SPAWN POINT SAVED');this.audio.click();
  }
  openGarage(from){this.uiReturn=from;this.menu.showPause(false);if(from==='menu')this.menu.hideMenu();this.rig.setMode('orbit');this.garage.open();}
  openSettings(from){this.uiReturn=from;this.menu.showPause(false);if(from==='menu')this.menu.hideMenu();this.settingsUI.open();}
  closePanels(){
    this.garage.close();this.settingsUI.close();
    if(this.uiReturn==='pause'&&this.state==='paused')this.menu.showPause(true);
    else if(this.state==='menu'){this.menu.showMenu();this.rig.setMode('chase');}
  }
  applySettings(){
    this.gscene.applySettings(this.settings);
    this.effects?.setQuality(this.settings.particles/100);
    this.audio.setVolume(this.settings.volume/100);
    this.rig&&(this.rig.settings=this.settings);
  }
  saveSettings(){saveJSON('rd_settings_v1',this.settings);}
  saveTuning(){saveJSON('rd_tuning_v1',this.tuning);}
  saveRecords(){saveJSON('rd_records_v1',this.records);}
  resetSettings(){this.settings={...DEF_SETTINGS};this.gscene.timeOfDay=this.settings.timeOfDay;this.saveSettings();}
  resetTuning(){Object.assign(this.tuning,DEF_TUNING);this.saveTuning();this.hud.setMaxSpeed(this.tuning.topSpeed);}
  loop(){
    requestAnimationFrame(this.loop);
    const dt=Math.min(this.clock.getDelta(),0.1);
    this.fpsFrames++;this.fpsT+=dt;
    if(this.fpsT>=0.5){this.fps=this.fpsFrames/this.fpsT;this.fpsFrames=0;this.fpsT=0;$('fps-chip').textContent=this.fps.toFixed(0)+' FPS';}
    const playing=this.state==='playing';
    let modeData=null;
    if(playing){
      this.acc+=dt;let steps=0;
      const input=this.input.poll();
      while(this.acc>=PHYS_DT&&steps<MAX_STEPS){
        this.vehicle.step(PHYS_DT,input);
        this.stepRemoteDrivers(PHYS_DT);
        this.acc-=PHYS_DT;steps++;
      }
      if(steps===MAX_STEPS)this.acc=0;
      this.physHz=Math.round(steps/dt)||0;
      modeData=this.mode?.update(dt)||null;
      this.modeData=modeData;
      const v=this.vehicle;
      if(v.drifting){
        const dir=v.forward(new THREE.Vector3());
        for(const i of[2,3]){
          const c=v.wheelContacts[i];
          if(c){
            this.effects.emitSkid(c.point,dir,c.point.y);
            if(Math.random()<0.6)this.effects.emitSmoke(c.point,v.vel,2);
          }
        }
      }
      this.car.update(dt,v,input);
      this.updateRemoteCars(dt);
      this.rig.update(dt,v,this.car.dims,this.tuning,input);
      this.hud.update(v,this.tuning,this.gscene.timeOfDay,modeData,dt);
      this.hud.minimap(this.env,v);
      this.hud.debug(v,this.fps,this.gscene.stats(),this.physHz);
    }else if(this.state==='menu'||this.state==='results'){
      this.car.update(dt,this.vehicle,{throttle:0,brake:0,steer:0,handbrake:false});
      this.updateRemoteCars(dt);
      this.rig.menuIdle(dt,this.vehicle.pos);
    }
    this.syncRemoteCars();
    this.effects.update(dt);
    const env=this.gscene.update(dt,this.vehicle.pos);
    if(playing&&env.day<0.25&&!this.headlights){this.headlights=true;this.car.setHeadlights(true);}
    this.audio.update(this.vehicle,this.vehicle.lastInput,playing);
    this.gscene.render();
  }
}