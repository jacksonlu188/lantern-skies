// Synthesised audio: engine hum, wind, chimes, and a pentatonic music loop.
// Zero audio files; everything is WebAudio oscillators + filtered noise.
export class AudioEngine {
  constructor(){ this.ctx=null; this.sound=true; this.music=true; this.started=false; this.step=0; }
  init(){
    if(this.ctx) { if(this.ctx.state==='suspended') this.ctx.resume(); return; }
    const AC=window.AudioContext||window.webkitAudioContext; if(!AC) return;
    const ctx=this.ctx=new AC();
    this.master=ctx.createGain(); this.master.gain.value=0.9; this.master.connect(ctx.destination);
    // Engine: two detuned saws through a lowpass, pitch follows throttle.
    this.engGain=ctx.createGain(); this.engGain.gain.value=0;
    const filt=ctx.createBiquadFilter(); filt.type='lowpass'; filt.frequency.value=520;
    this.engOsc=ctx.createOscillator(); this.engOsc.type='sawtooth'; this.engOsc.frequency.value=62;
    this.engOsc2=ctx.createOscillator(); this.engOsc2.type='triangle'; this.engOsc2.frequency.value=124;
    const g2=ctx.createGain(); g2.gain.value=0.5;
    this.engOsc.connect(filt); this.engOsc2.connect(g2); g2.connect(filt);
    filt.connect(this.engGain); this.engGain.connect(this.master);
    this.engOsc.start(); this.engOsc2.start(); this.engFilter=filt;
    // Wind: looping noise buffer through bandpass.
    const len=ctx.sampleRate*2, buf=ctx.createBuffer(1,len,ctx.sampleRate), d=buf.getChannelData(0);
    let last=0; for(let i=0;i<len;i++){ const w=Math.random()*2-1; last=(last+0.02*w)/1.02; d[i]=last*3.2; }
    this.windSrc=ctx.createBufferSource(); this.windSrc.buffer=buf; this.windSrc.loop=true;
    this.windFilt=ctx.createBiquadFilter(); this.windFilt.type='bandpass'; this.windFilt.frequency.value=640; this.windFilt.Q.value=0.6;
    this.windGain=ctx.createGain(); this.windGain.gain.value=0;
    this.windSrc.connect(this.windFilt); this.windFilt.connect(this.windGain); this.windGain.connect(this.master);
    this.windSrc.start();
    this.musicTimer=setInterval(()=>this.musicTick(), 460);
    this.started=true;
  }
  setFlight(throttle, speed, airborne){
    if(!this.ctx) return; const t=this.ctx.currentTime;
    const eg=this.sound&&airborne? 0.028+throttle*0.075 : (this.sound? throttle*0.05:0);
    this.engGain.gain.setTargetAtTime(eg,t,0.12);
    this.engOsc.frequency.setTargetAtTime(52+throttle*86+speed*0.22,t,0.15);
    this.engOsc2.frequency.setTargetAtTime(104+throttle*172+speed*0.44,t,0.15);
    this.engFilter.frequency.setTargetAtTime(380+throttle*900,t,0.2);
    this.windGain.gain.setTargetAtTime(this.sound? Math.min(0.16,speed*0.0022):0,t,0.25);
    this.windFilt.frequency.setTargetAtTime(420+speed*13,t,0.3);
  }
  tone(freq,dur=0.22,type='sine',vol=0.16,when=0,slide=0){
    if(!this.ctx||!this.sound) return; const ctx=this.ctx,t=ctx.currentTime+when;
    const o=ctx.createOscillator(),g=ctx.createGain();
    o.type=type; o.frequency.setValueAtTime(freq,t);
    if(slide) o.frequency.exponentialRampToValueAtTime(Math.max(30,freq+slide),t+dur);
    g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(vol,t+0.015);
    g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t+dur+0.05);
  }
  noise(dur=0.3,vol=0.2,freq=900,when=0){
    if(!this.ctx||!this.sound) return; const ctx=this.ctx,t=ctx.currentTime+when;
    const len=Math.floor(ctx.sampleRate*dur), buf=ctx.createBuffer(1,len,ctx.sampleRate), d=buf.getChannelData(0);
    for(let i=0;i<len;i++) d[i]=(Math.random()*2-1)*(1-i/len);
    const s=ctx.createBufferSource(); s.buffer=buf;
    const f=ctx.createBiquadFilter(); f.type='lowpass'; f.frequency.value=freq;
    const g=ctx.createGain(); g.gain.value=vol;
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t);
  }
  chime(perfect){ [880,1174.7,1568].forEach((f,i)=>this.tone(f,0.5,'sine',0.14,i*0.07));
    if(perfect) this.tone(2093,0.7,'sine',0.15,0.22); }
  stamp(){ this.tone(1568,0.18,'triangle',0.13); this.tone(2093,0.3,'triangle',0.11,0.06); }
  thud(hard){ this.noise(hard?0.5:0.25,hard?0.4:0.2,hard?420:700); this.tone(72,0.35,'sine',0.3,0,-30); }
  splash(){ this.noise(0.7,0.32,1400); }
  warn(){ this.tone(740,0.14,'square',0.05); this.tone(740,0.14,'square',0.05,0.18); }
  fanfare(){ [523.3,659.3,784,1046.5,784,1046.5].forEach((f,i)=>this.tone(f,0.55,'triangle',0.16,i*0.13)); }
  click(){ this.tone(1180,0.06,'triangle',0.07); }
  dropWhistle(){ this.tone(1400,0.8,'sine',0.06,0,-900); }
  thunder(){ this.noise(1.4,0.28,220); this.noise(0.5,0.16,900,0.05); }
  musicTick(){
    if(!this.ctx||!this.music||!this.sound) return;
    // Gentle pentatonic pluck + occasional pad root. Sparse on purpose.
    const scale=[261.6,293.7,329.6,392,440,523.3,587.3,659.3];
    const pattern=[0,-1,2,-1,4,-1,3,2, 0,-1,2,4,-1,5,4,2, 1,-1,3,-1,4,-1,2,1, 0,-1,-1,2,-1,-1,-1,-1];
    const n=pattern[this.step%pattern.length]; this.step++;
    if(n>=0) this.tone(scale[n],1.1,'triangle',0.045);
    if(this.step%16===1){ this.tone(130.8,3.4,'sine',0.035); this.tone(196,3.4,'sine',0.025); }
  }
}
