import { clamp } from '../core/Utils.js';
export class AudioManager{
  constructor(){this.ctx=null;this.muted=false;this.volume=0.8;}
  ensure(){
    if(this.ctx)return;
    const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
    this.ctx=new AC();
    this.master=this.ctx.createGain();this.master.gain.value=this.muted?0:this.volume;
    const comp=this.ctx.createDynamicsCompressor();
    this.master.connect(comp);comp.connect(this.ctx.destination);
    this.engGain=this.ctx.createGain();this.engGain.gain.value=0;
    this.engFilter=this.ctx.createBiquadFilter();this.engFilter.type='lowpass';this.engFilter.frequency.value=600;
    this.o1=this.ctx.createOscillator();this.o1.type='sawtooth';
    this.o2=this.ctx.createOscillator();this.o2.type='sawtooth';this.o2.detune.value=9;
    this.o3=this.ctx.createOscillator();this.o3.type='square';
    const g3=this.ctx.createGain();g3.gain.value=0.4;
    this.o1.connect(this.engFilter);this.o2.connect(this.engFilter);this.o3.connect(g3);g3.connect(this.engFilter);
    this.engFilter.connect(this.engGain);this.engGain.connect(this.master);
    this.o1.start();this.o2.start();this.o3.start();
    const len=this.ctx.sampleRate*2,buf=this.ctx.createBuffer(1,len,this.ctx.sampleRate),d=buf.getChannelData(0);
    for(let i=0;i<len;i++)d[i]=Math.random()*2-1;
    this.noiseBuf=buf;
    this.screech=this.ctx.createBufferSource();this.screech.buffer=buf;this.screech.loop=true;
    const bp=this.ctx.createBiquadFilter();bp.type='bandpass';bp.frequency.value=950;bp.Q.value=2.5;
    this.scGain=this.ctx.createGain();this.scGain.gain.value=0;
    this.screech.connect(bp);bp.connect(this.scGain);this.scGain.connect(this.master);this.screech.start();
    this.wind=this.ctx.createBufferSource();this.wind.buffer=buf;this.wind.loop=true;this.wind.playbackRate.value=0.5;
    const lp=this.ctx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=380;
    this.wGain=this.ctx.createGain();this.wGain.gain.value=0;
    this.wind.connect(lp);lp.connect(this.wGain);this.wGain.connect(this.master);this.wind.start();
  }
  resume(){this.ensure();this.ctx?.resume();}
  setMuted(m){this.muted=m;if(this.master)this.master.gain.setTargetAtTime(m?0:this.volume,this.ctx.currentTime,0.05);}
  setVolume(v){this.volume=v;if(this.master&&!this.muted)this.master.gain.setTargetAtTime(v,this.ctx.currentTime,0.05);}
  update(v,input,active){
    if(!this.ctx)return;
    const t=this.ctx.currentTime;
    const rn=clamp((v.rpm-850)/6800,0,1);
    const f=42+rn*150;
    this.o1.frequency.setTargetAtTime(f,t,0.03);
    this.o2.frequency.setTargetAtTime(f*1.5,t,0.03);
    this.o3.frequency.setTargetAtTime(f*0.5,t,0.03);
    this.engFilter.frequency.setTargetAtTime(320+rn*2400,t,0.05);
    const eg=active?0.05+input.throttle*0.13+rn*0.07:0;
    this.engGain.gain.setTargetAtTime(eg,t,0.08);
    const sg=active&&v.grounded?clamp((Math.abs(v.slip)-0.1)*2.2,0,0.5)*clamp(v.speed/12,0,1):0;
    this.scGain.gain.setTargetAtTime(sg,t,0.06);
    this.wGain.gain.setTargetAtTime(active?Math.pow(clamp(v.speed/60,0,1),2)*0.22:0,t,0.15);
  }
  burst(freq,dur,gain,type='sine'){
    if(!this.ctx)return;
    const t=this.ctx.currentTime,o=this.ctx.createOscillator(),g=this.ctx.createGain();
    o.type=type;o.frequency.value=freq;
    g.gain.setValueAtTime(gain,t);g.gain.exponentialRampToValueAtTime(0.001,t+dur);
    o.connect(g);g.connect(this.master);o.start(t);o.stop(t+dur);
  }
  collision(impact){
    if(!this.ctx)return;
    this.burst(55,0.3,clamp(impact/12,0.1,0.7),'sine');
    const t=this.ctx.currentTime,s=this.ctx.createBufferSource(),g=this.ctx.createGain(),f=this.ctx.createBiquadFilter();
    s.buffer=this.noiseBuf;f.type='lowpass';f.frequency.value=900;
    g.gain.setValueAtTime(clamp(impact/15,0.1,0.6),t);g.gain.exponentialRampToValueAtTime(0.001,t+0.25);
    s.connect(f);f.connect(g);g.connect(this.master);s.start(t);s.stop(t+0.3);
  }
  shift(){this.burst(180,0.08,0.12,'square');}
  click(){this.burst(1200,0.05,0.06,'square');}
  beep(final){this.burst(final?1320:880,final?0.5:0.15,0.2,'sine');}
}