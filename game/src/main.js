// Lantern Skies · 灯屿信使 — game logic, flight model, missions, menus, HUD.
import { MISSIONS, SKINS, UPGRADES, ACHIEVEMENTS, PLACES, RUNWAYS, TIMES } from './data.js';
import { terrainHeight, buildScenery, makeClouds, makeBalloons, makeBirds, mulberry, clamp, lerp, THERMALS } from './world.js';
import { Renderer, makeMinimap } from './render.js';
import { AudioEngine } from './audio.js';

const $=id=>document.getElementById(id);
const canvas=$('game'), renderer=new Renderer(canvas), audio=new AudioEngine();
const minimap=makeMinimap(440);

// ---------------- profile / save ----------------
const SAVE_KEY='lantern-skies-v1';
let profile={
  stamps:120, unlocked:0, stars:{}, best:{}, skin:'teal', skinsOwned:['teal'],
  upgrades:{engine:0,wing:0,hull:0,tank:0,magnet:0}, achievements:[],
  stats:{rings:0,stampsTotal:0,distance:0,flights:0,landings:0},
  settings:{sound:true,music:true,invert:false,mouse:false,quality:'high',shake:true},
};
try{ const raw=localStorage.getItem(SAVE_KEY); if(raw) profile={...profile,...JSON.parse(raw),
  settings:{...profile.settings,...(JSON.parse(raw).settings||{})},
  stats:{...profile.stats,...(JSON.parse(raw).stats||{})},
  upgrades:{...profile.upgrades,...(JSON.parse(raw).upgrades||{})}}; }catch(e){/* fresh profile */}
function save(){ try{ localStorage.setItem(SAVE_KEY,JSON.stringify(profile)); }catch(e){} }
audio.sound=profile.settings.sound; audio.music=profile.settings.music;
renderer.quality=profile.settings.quality;
const skin=()=>SKINS.find(s=>s.id===profile.skin)||SKINS[0];
const up=id=>profile.upgrades[id]||0;

// ---------------- game state ----------------
const G={
  screen:'menu', mode:'free', mission:null, t:0, timeOfDay:'dusk', weather:'clear',
  wind:4, windDir:0.8, windVec:{x:0,z:0}, gust:0,
  plane:{x:0,y:120,z:0,heading:0,pitch:0,roll:0,speed:40,throttle:0.6,gear:0,flaps:0,onGround:false,vspeed:0},
  camMode:'chase', orbitAngle:0, shake:0, flash:0, frozen:false, paused:false,
  scenery:buildScenery(), clouds:makeClouds(), balloons:makeBalloons(), birds:makeBirds(),
  rings:[], pickups:[], parcels:[], particles:[], target:null, beacon:null,
  steps:[], stepIdx:0, collectGot:0, score:0, combo:0, comboTimer:0, timer:0, par:0,
  fuel:100, fuelMax:100, hull:100, hullMax:100, cargo:0, skin:skin(),
  stats:{rings:0,perfect:0,stamps:0,landings:0,bestLanding:'',thermalGain:0,drops:0},
  thermalTime:0, skimTime:0, warnCooldown:0, ended:false, seed:1,
};
window.__game={G,profile,startMission,startFree,startRace,startDaily,startStorm,finishFlight};

const keys=new Set(); let mouse={x:0,y:0,down:false};
addEventListener('resize',()=>renderer.resize());
addEventListener('keydown',e=>{
  audio.init();
  const k=e.key.toLowerCase();
  if([' ','arrowup','arrowdown','arrowleft','arrowright'].includes(k)) e.preventDefault();
  keys.add(k);
  if(G.screen!=='flight') return;
  if(k==='c'){ G.camMode=G.camMode==='chase'?'cockpit':G.camMode==='cockpit'?'orbit':'chase';
    toast(G.camMode==='chase'?'Chase view':G.camMode==='cockpit'?'Cockpit view':'Orbit view','C to change camera'); }
  if(k==='g'){ G.plane.gearTarget=G.plane.gearTarget>0.5?0:1; audio.click();
    toast(G.plane.gearTarget?'Gear down':'Gear up',''); }
  if(k==='f'){ G.plane.flaps=G.plane.flaps?0:1; toast(G.plane.flaps?'Flaps down — slower, liftier':'Flaps up',''); }
  if(k==='x') dropCargo();
  if(k==='r'&&!G.ended) restartFlight();
  if(k==='p'||k==='escape') togglePause();
  if(k==='m'){ audio.sound=!audio.sound; profile.settings.sound=audio.sound; save();
    toast(audio.sound?'Sound on':'Sound off',''); }
});
addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
canvas.addEventListener('pointermove',e=>{ mouse.x=(e.clientX/innerWidth-0.5)*2; mouse.y=(e.clientY/innerHeight-0.5)*2; });
canvas.addEventListener('pointerdown',()=>{ audio.init(); mouse.down=true; });
addEventListener('pointerup',()=>mouse.down=false);
document.querySelectorAll('#touch button').forEach(b=>{
  const k=b.dataset.k;
  const on=e=>{ e.preventDefault(); audio.init(); keys.add('touch-'+k); };
  const off=()=>keys.delete('touch-'+k);
  b.addEventListener('pointerdown',on); b.addEventListener('pointerup',off); b.addEventListener('pointerleave',off);
});

// ---------------- helpers ----------------
let toastTimer=null;
function toast(main,sub=''){
  const el=$('toast'); el.innerHTML=`${main}${sub?`<small>${sub}</small>`:''}`;
  el.style.opacity=1; clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>el.style.opacity=0,2600);
  $('status').textContent=main+' '+sub;
}
function unlock(id){
  if(profile.achievements.includes(id)) return;
  profile.achievements.push(id); save();
  const a=ACHIEVEMENTS.find(x=>x.id===id);
  if(a) setTimeout(()=>toast('🏆 '+a.name,a.desc),900);
}
function addScore(base,label){
  const mult=1+Math.min(G.combo,8)*0.5;
  const pts=Math.round(base*mult);
  G.score+=pts; G.combo++; G.comboTimer=14;
  if(G.combo>=8) unlock('combo');
  if(label) toast(`+${pts} ${label}`,mult>1?`combo ×${mult.toFixed(1)}`:'');
  return pts;
}
function burst(x,y,z,col,n=26,spread=14){
  for(let i=0;i<n;i++) G.particles.push({x,y,z,
    vx:(Math.random()-0.5)*spread,vy:(Math.random()-0.3)*spread*0.7,vz:(Math.random()-0.5)*spread,
    life:0,maxLife:0.9+Math.random()*0.9,col,size:0.55+Math.random()*0.8});
}
function fmtTime(s){ s=Math.max(0,Math.floor(s)); return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`; }
function headingDeg(){ return ((G.plane.heading*180/Math.PI)%360+360)%360; }
function compassPt(d){ return ['N','NE','E','SE','S','SW','W','NW'][Math.round(d/45)%8]; }

// ---------------- flight setup ----------------
function resetPlane(airborne,tx=0,tz=900){
  const p=G.plane, rw=RUNWAYS[0];
  G.fuelMax=100*(1+up('tank')*0.4); G.fuel=G.fuelMax;
  G.hullMax=100+up('hull')*35; G.hull=G.hullMax;
  G.skin=skin(); G.score=0; G.combo=0; G.comboTimer=0; G.timer=0; G.ended=false; G.paused=false;
  G.parcels=[]; G.particles=[]; G.collectGot=0; G.thermalTime=0;
  G.stats={rings:0,perfect:0,stamps:0,landings:0,bestLanding:'',thermalGain:0,drops:0};
  if(airborne){
    p.x=tx; p.z=tz-520; p.y=Math.max(terrainHeight(tx,tz)+150,190);
    p.heading=Math.atan2(tx-p.x,tz-p.z); p.pitch=0; p.roll=0; p.speed=46; p.throttle=0.68;
    p.gear=0; p.gearTarget=0; p.onGround=false;
  } else {
    p.x=rw.x; p.z=rw.z-rw.len/2+46; p.y=rw.elev+2.2; p.heading=rw.heading;
    p.pitch=0; p.roll=0; p.speed=0; p.throttle=0; p.gear=1; p.gearTarget=1; p.onGround=true;
  }
  p.flaps=0; p.vspeed=0; G.camMode='chase';
  profile.stats.flights++; save();
}
function makePickups(seed,routePoints){
  const rnd=mulberry(seed); G.pickups=[];
  // Stamp arcs along the route so collecting feels like flying, not hunting.
  for(let i=0;i<routePoints.length-1;i++){
    const a=routePoints[i], b=routePoints[i+1];
    for(let k=1;k<=4;k++){ const t=k/5;
      G.pickups.push({kind:'stamp',x:lerp(a[0],b[0],t)+(rnd()-0.5)*90,
        y:lerp(a[1],b[1],t)+(rnd()-0.5)*36,z:lerp(a[2],b[2],t)+(rnd()-0.5)*90,
        taken:false,phase:rnd()*6.28}); }
  }
  for(let i=0;i<26;i++){
    const x=(rnd()*2-1)*2900,z=(rnd()*2-1)*2900;
    G.pickups.push({kind:'stamp',x,y:Math.max(terrainHeight(x,z)+70,120+rnd()*220),z,taken:false,phase:rnd()*6.28});
  }
  for(const pl of PLACES) G.pickups.push({kind:'oil',x:pl.x+(rnd()-0.5)*240,
    y:Math.max(terrainHeight(pl.x,pl.z)+85,150),z:pl.z+(rnd()-0.5)*240,taken:false,phase:rnd()*6.28});
}
function setupSteps(steps){
  G.steps=steps; G.stepIdx=0; G.rings=[]; G.target=null; G.beacon=null;
  let prev=[G.plane.x,G.plane.y,G.plane.z];
  for(const st of steps){
    if(st.t==='ring'){
      const heading=Math.atan2(st.x-prev[0],st.z-prev[2]);
      G.rings.push({...st,heading,done:false,active:false,prevS:null});
      prev=[st.x,st.y,st.z];
    } else if(st.t==='drop'||st.t==='beacon'){ prev=[st.x,st.y||160,st.z]; }
  }
  G.cargo=steps.some(s=>s.t==='drop')?1:0;
  activateStep();
}
function currentStep(){ return G.steps[G.stepIdx]||null; }
function activateStep(){
  const st=currentStep();
  G.rings.forEach(r=>r.active=false);
  G.target=null; G.beacon=null;
  if(!st) return;
  if(st.t==='ring'){ const ring=G.rings.find(r=>!r.done&&r.x===st.x&&r.z===st.z&&r.y===st.y);
    if(ring){ ring.active=true; ring.prevS=null; } }
  if(st.t==='drop') G.target={x:st.x,z:st.z,r:st.r};
  if(st.t==='beacon') G.beacon={x:st.x,y:st.y,z:st.z,r:st.r};
  updateObjective();
}
function objectivePos(){
  const st=currentStep(); if(!st) return null;
  if(st.t==='ring'||st.t==='beacon') return [st.x,st.y,st.z];
  if(st.t==='drop') return [st.x,terrainHeight(st.x,st.z)+24,st.z];
  if(st.t==='land'){ const rw=RUNWAYS.find(r=>r.id===st.runway); return [rw.x,rw.elev+18,rw.z]; }
  if(st.t==='collect'){ const s=G.pickups.find(p=>p.kind==='stamp'&&!p.taken);
    return s?[s.x,s.y,s.z]:null; }
  return null;
}
function updateObjective(){
  const st=currentStep();
  if(G.mode==='free'){ $('objLabel').textContent='Free Flight · explore Aurel Bay';
    $('objSub').textContent='Land anywhere to refuel · Esc for menu'; return; }
  if(G.mode==='storm'){ $('objLabel').textContent='Storm Endless · survive the squall';
    $('objSub').textContent='Chase oil & stamps · wind rises every minute'; return; }
  if(!st){ $('objLabel').textContent='Route complete'; $('objSub').textContent=''; return; }
  $('objLabel').textContent=`${G.stepIdx+1}/${G.steps.length} · ${st.label}`;
  const pos=objectivePos();
  $('objSub').textContent=pos?`◆ ${Math.round(Math.hypot(pos[0]-G.plane.x,pos[2]-G.plane.z))} m`:
    st.t==='collect'?`${G.collectGot}/${st.n} stamps`:st.t==='altitude'?`now ${Math.round(G.plane.y)} m`:'';
}
function beginFlight(mode){
  G.mode=mode; G.screen='flight'; G.frozen=false;
  $('menu').classList.add('hidden'); $('overlay').classList.add('hidden');
  $('hud').classList.remove('hidden'); $('touch').classList.add('on');
  updateObjective();
}
function briefing(title,zh,brief,meta,onStart){
  $('overlaySheet').innerHTML=`
    <h2>${title} <span style="font-size:17px;color:#ffe9b0">${zh||''}</span></h2>
    <p style="font-size:16.5px;line-height:1.55">${brief}</p>
    <p style="color:#ffd98a">${meta}</p>
    <div class="keys">
      <span><kbd>Shift</kbd>/<kbd>Ctrl</kbd></span><span>Throttle up / down</span>
      <span><kbd>W</kbd><kbd>S</kbd> or <kbd>↑</kbd><kbd>↓</kbd></span><span>Climb / sink</span>
      <span><kbd>A</kbd><kbd>D</kbd> or <kbd>←</kbd><kbd>→</kbd></span><span>Bank &amp; turn</span>
      <span><kbd>G</kbd> gear · <kbd>F</kbd> flaps · <kbd>B</kbd> brake</span><span><kbd>X</kbd> drop parcel · <kbd>C</kbd> camera · <kbd>Esc</kbd> pause</span>
    </div>
    <div class="rowbtns" style="margin-top:16px">
      <button class="primary" id="briefStart" style="text-align:center">✦ Take off</button>
      <button id="briefBack" style="text-align:center">Back</button>
    </div>`;
  $('overlay').classList.remove('hidden');
  $('briefStart').onclick=()=>{ audio.init(); audio.click(); $('overlay').classList.add('hidden'); onStart(); };
  $('briefBack').onclick=()=>{ $('overlay').classList.add('hidden'); showMenu(); };
}
function startMission(i){
  const m=MISSIONS[i]; if(!m) return;
  G.mission=m; G.missionIdx=i; G.timeOfDay=m.time; G.weather=m.weather;
  G.wind=m.wind; G.windDir=0.8+i*0.37; G.par=m.par; G.seed=1000+i*77;
  briefing(m.name,m.zh,m.brief,
    `${TIMES[m.time].label} · ${m.weather} · wind ${m.wind} m/s · par ${fmtTime(m.par)} · reward ◈${m.reward} stamps`,()=>{
    resetPlane(false);
    const route=[[0,130,300],...m.steps.filter(s=>s.x!==undefined).map(s=>[s.x,s.y||180,s.z])];
    makePickups(G.seed,route);
    setupSteps(m.steps.map(s=>({...s})));
    beginFlight('campaign');
    toast(m.name,'Throttle up with Shift — rotate past 85 km/h');
  });
}
function startFree(time='dusk',weather='clear'){
  G.mission=null; G.timeOfDay=time; G.weather=weather;
  G.wind=weather==='storm'?15:weather==='breeze'?8:4; G.par=0; G.seed=4242;
  resetPlane(false); makePickups(G.seed,[[0,150,600],[900,220,1200],[1650,240,-650]]);
  setupSteps([]); beginFlight('free');
  toast('Free Flight','The whole bay is yours, courier');
}
function ringRoute(seed,n,spread=2300){
  const rnd=mulberry(seed); const pts=[]; let x=0,z=500;
  for(let i=0;i<n;i++){
    x=clamp(x+(rnd()*2-1)*1500,-spread,spread);
    z=clamp(z+(rnd()*2-1)*1500,-spread,spread+500);
    pts.push({t:'ring',x:Math.round(x),y:Math.round(150+rnd()*230),z:Math.round(z),
      r:27,label:`Ring ${i+1} of ${n}`});
  }
  return pts;
}
function startRace(){
  G.mission=null; G.timeOfDay='day'; G.weather='breeze'; G.wind=7; G.par=240; G.seed=777;
  const steps=ringRoute(G.seed,12);
  resetPlane(true,steps[0].x,steps[0].z);
  makePickups(G.seed,steps.map(s=>[s.x,s.y,s.z]));
  setupSteps(steps); beginFlight('race');
  toast('Ring Race','12 rings — clock is running');
}
function startDaily(){
  const d=new Date(); const seed=d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate();
  G.mission=null; G.timeOfDay=['dawn','day','dusk'][seed%3]; G.weather=seed%4===0?'breeze':'clear';
  G.wind=5+(seed%6); G.par=300; G.seed=seed;
  const steps=[...ringRoute(seed,8),
    {t:'drop',x:1650,z:-650,r:90,label:'Drop today’s parcel (X)'},
    {t:'land',runway:'port',label:'Land at Aurel Port'}];
  resetPlane(true,steps[0].x,steps[0].z);
  makePickups(seed,steps.filter(s=>s.x!==undefined).map(s=>[s.x,s.y||180,s.z]));
  setupSteps(steps); beginFlight('daily');
  toast('Daily Route',`${d.toISOString().slice(0,10)} · same sky for everyone`);
}
function startStorm(){
  G.mission=null; G.timeOfDay='dusk'; G.weather='storm'; G.wind=14; G.par=0; G.seed=31337;
  resetPlane(true,600,900);
  makePickups(G.seed,[[0,200,600],[900,240,1200],[-900,220,400]]);
  setupSteps([]); beginFlight('storm');
  toast('Storm Endless','Survive. The wind will not get kinder.');
}
function restartFlight(){
  if(G.mode==='campaign') startMission(G.missionIdx);
  else if(G.mode==='race') startRace();
  else if(G.mode==='daily') startDaily();
  else if(G.mode==='storm') startStorm();
  else startFree(G.timeOfDay,G.weather);
}

// ---------------- actions ----------------
function dropCargo(){
  if(G.screen!=='flight'||G.ended||G.plane.onGround) return;
  if(G.cargo<=0){ toast('No parcel aboard','Land on a runway to reload'); return; }
  const p=G.plane; G.cargo--;
  G.parcels.push({x:p.x,y:p.y-4,z:p.z,
    vx:Math.sin(p.heading)*p.speed*0.82,vy:-2,vz:Math.cos(p.heading)*p.speed*0.82,spin:0});
  audio.dropWhistle(); toast('Parcel away!','Watch the parachute…');
}
function completeStep(){
  G.stepIdx++;
  if(G.stepIdx>=G.steps.length){ finishFlight(true); return; }
  activateStep();
  const st=currentStep();
  toast('✓ Objective complete',st?st.label:'');
}
function finishFlight(success,reason=''){
  if(G.ended) return; G.ended=true;
  const m=G.mission;
  let stars=0, reward=0;
  if(success){
    audio.fanfare();
    if(G.mode==='campaign'&&m){
      stars=1+(G.timer<=m.par?1:0)+(G.hull>=G.hullMax*0.72?1:0);
      reward=m.reward+stars*25;
      profile.stars[m.id]=Math.max(profile.stars[m.id]||0,stars);
      profile.unlocked=Math.max(profile.unlocked,Math.min(MISSIONS.length-1,G.missionIdx+1));
      if(m.id==='m1') unlock('first'); if(m.id==='m6') unlock('night');
      if(m.id==='m7') unlock('storm'); if(m.id==='m8') unlock('tour');
    } else if(G.mode==='race'){ stars=G.timer<=G.par?3:G.timer<=G.par*1.4?2:1; reward=120+stars*40; unlock('race'); }
    else if(G.mode==='daily'){ stars=3; reward=180; unlock('daily'); }
    else if(G.mode==='storm'){ reward=Math.floor(G.timer/6)+G.stats.stamps*4; stars=G.timer>180?3:G.timer>90?2:1; }
    else reward=G.stats.stamps*3;
    profile.stamps+=reward;
    if(G.mode!=='free') profile.best[G.mode+(m?m.id:'')]=Math.max(profile.best[G.mode+(m?m.id:'')]||0,G.score);
    save();
  }
  const title=success?(G.mode==='storm'?'The squall lets you go':'Delivery complete! ✦'):'Flight over';
  $('overlaySheet').innerHTML=`
    <h2 style="text-align:center">${title}</h2>
    ${success&&stars?`<div class="bigStars">${'★'.repeat(stars)}${'☆'.repeat(3-stars)}</div>`:''}
    ${reason?`<p style="text-align:center;font-size:16.5px">${reason}</p>`:''}
    <div class="statGrid">
      <span>Score</span><b>${G.score}</b>
      <span>Time</span><b>${fmtTime(G.timer)}${G.par?` · par ${fmtTime(G.par)}`:''}</b>
      <span>Rings threaded</span><b>${G.stats.rings}${G.stats.perfect?` (${G.stats.perfect} dead centre)`:''}</b>
      <span>Stamps collected</span><b>${G.stats.stamps}</b>
      <span>Best landing</span><b>${G.stats.bestLanding||'—'}</b>
      <span>Hull remaining</span><b>${Math.max(0,Math.round(G.hull))} / ${G.hullMax}</b>
      ${success?`<span>Reward</span><b>◈ ${reward} stamps</b>`:''}
    </div>
    <div class="rowbtns">
      ${success&&G.mode==='campaign'&&G.missionIdx<MISSIONS.length-1?'<button class="primary" id="endNext">Next mission →</button>':''}
      <button id="endRetry">↻ Fly again</button>
      <button id="endMenu">Menu</button>
    </div>`;
  $('overlay').classList.remove('hidden');
  const next=$('endNext'); if(next) next.onclick=()=>startMission(G.missionIdx+1);
  $('endRetry').onclick=()=>{ $('overlay').classList.add('hidden'); restartFlight(); };
  $('endMenu').onclick=()=>showMenu();
}
function crash(reason){
  audio.thud(true); G.shake=profile.settings.shake?2.4:0;
  burst(G.plane.x,G.plane.y,G.plane.z,'#ffb37a',40,20);
  if(G.mode==='storm'){ finishFlight(true,reason+` You rode the squall for ${fmtTime(G.timer)}.`); }
  else finishFlight(false,reason);
}
function togglePause(){
  if(G.ended) return;
  G.paused=!G.paused;
  if(!G.paused){ $('overlay').classList.add('hidden'); return; }
  $('overlaySheet').innerHTML=`
    <h2>Paused · ${G.mission?G.mission.name:'Free sky'}</h2>
    <p>${currentStep()?currentStep().label:'Explore Aurel Bay'} · ${fmtTime(G.timer)} · score ${G.score}</p>
    <div class="keys">
      <span><kbd>Shift</kbd>/<kbd>Ctrl</kbd></span><span>Throttle</span>
      <span><kbd>W</kbd><kbd>S</kbd> <kbd>A</kbd><kbd>D</kbd></span><span>Climb/sink · bank</span>
      <span><kbd>G</kbd>/<kbd>F</kbd>/<kbd>B</kbd>/<kbd>X</kbd>/<kbd>C</kbd></span><span>Gear · flaps · brake · drop · camera</span>
    </div>
    <label class="set">Sound <input type="checkbox" id="pSound" ${audio.sound?'checked':''}></label>
    <label class="set">Music <input type="checkbox" id="pMusic" ${audio.music?'checked':''}></label>
    <div class="rowbtns" style="margin-top:12px">
      <button class="primary" id="pResume">Resume</button>
      <button id="pRestart">Restart</button>
      <button id="pMenu">Menu</button>
    </div>`;
  $('overlay').classList.remove('hidden');
  $('pResume').onclick=togglePause;
  $('pRestart').onclick=()=>{ G.paused=false; $('overlay').classList.add('hidden'); restartFlight(); };
  $('pMenu').onclick=()=>{ G.paused=false; showMenu(); };
  $('pSound').onchange=e=>{ audio.sound=e.target.checked; profile.settings.sound=audio.sound; save(); };
  $('pMusic').onchange=e=>{ audio.music=e.target.checked; profile.settings.music=audio.music; save(); };
}

// ---------------- simulation ----------------
function inputAxes(){
  let pitch=0,roll=0;
  if(keys.has('w')||keys.has('arrowup')||keys.has('touch-up')) pitch+=1;
  if(keys.has('s')||keys.has('arrowdown')||keys.has('touch-down')) pitch-=1;
  if(keys.has('a')||keys.has('arrowleft')||keys.has('touch-left')) roll-=1;
  if(keys.has('d')||keys.has('arrowright')||keys.has('touch-right')) roll+=1;
  if(profile.settings.invert) pitch=-pitch;
  if(profile.settings.mouse&&mouse.down){ roll+=clamp(mouse.x*1.6,-1,1); pitch+=clamp(-mouse.y*1.6,-1,1); }
  if(keys.has('q')) roll-=0.45;
  if(keys.has('e')) roll+=0.45;
  return {pitch:clamp(pitch,-1,1),roll:clamp(roll,-1,1)};
}
function runwayAt(x,z){
  for(const rw of RUNWAYS){
    const dx=x-rw.x,dz=z-rw.z;
    const along=dx*Math.sin(rw.heading)+dz*Math.cos(rw.heading);
    const side=dx*Math.cos(rw.heading)-dz*Math.sin(rw.heading);
    if(Math.abs(along)<=rw.len/2&&Math.abs(side)<=rw.wid/2+4) return rw;
  }
  return null;
}
function stepFlight(dt){
  const p=G.plane, inp=inputAxes();
  G.timer+=dt;
  if(G.comboTimer>0){ G.comboTimer-=dt; if(G.comboTimer<=0) G.combo=0; }
  // Throttle
  if(keys.has('shift')) p.throttle=clamp(p.throttle+dt*0.55,0,1);
  if(keys.has('control')) p.throttle=clamp(p.throttle-dt*0.55,0,1);
  if(keys.has('touch-thr')) p.throttle=clamp(p.throttle+dt*0.4,0,1);
  if(G.fuel<=0) p.throttle=0;
  p.gear=lerp(p.gear,p.gearTarget??1,clamp(dt*1.6,0,1));
  // Attitude
  const stallSpeed=21-up('wing')*1.6-(p.flaps?3.5:0);
  const authority=clamp(p.speed/34,0.25,1.15);
  if(!p.onGround){
    p.roll=lerp(p.roll,inp.roll*1.02,clamp(dt*3.4*authority,0,1));
    if(inp.roll===0) p.roll=lerp(p.roll,0,clamp(dt*1.5,0,1));
    p.pitch=lerp(p.pitch,inp.pitch*0.52,clamp(dt*2.6*authority,0,1));
    if(inp.pitch===0) p.pitch=lerp(p.pitch,-0.015,clamp(dt*0.9,0,1));
    p.heading+=Math.sin(p.roll)*0.62*authority*dt*(46/Math.max(24,p.speed))**0.35;
    if(p.speed<stallSpeed&&p.y>terrainHeight(p.x,p.z)+16){
      p.pitch=lerp(p.pitch,-0.34,clamp(dt*2.2,0,1));
      if(G.warnCooldown<=0){ audio.warn(); G.warnCooldown=1.6; }
      setWarning('⚠ STALL — nose down, add throttle');
    } else setWarning('');
  } else {
    p.roll=lerp(p.roll,0,clamp(dt*6,0,1));
    p.pitch=lerp(p.pitch,0,clamp(dt*6,0,1));
    if(p.speed>4) p.heading+=inp.roll*0.34*dt*clamp(p.speed/26,0,1);
  }
  G.warnCooldown-=dt;
  // Wind + gusts
  const gustAmp=G.weather==='storm'?7:G.weather==='breeze'?3.4:1.4;
  G.gust=Math.sin(G.t*0.9)*gustAmp*0.6+Math.sin(G.t*2.7+1.3)*gustAmp*0.4;
  const windNow=Math.max(0,G.wind+G.gust);
  G.windVec={x:Math.sin(G.windDir)*windNow,z:Math.cos(G.windDir)*windNow};
  // Speed dynamics
  const thrust=p.throttle*13.2*(1+up('engine')*0.12);
  const drag=0.0026*p.speed*p.speed+(p.flaps?1.5:0)+(p.gear>0.5?0.8:0);
  let accel=thrust-drag-9.4*Math.sin(p.pitch);
  if(p.onGround) accel-=1.1+(keys.has('b')?7.5:0);
  else if(keys.has('b')) accel-=6.5;
  p.speed=clamp(p.speed+accel*dt,0,86);
  // Vertical
  let lift=0;
  for(const th of THERMALS){
    const d=Math.hypot(p.x-th.x,p.z-th.z);
    if(d<th.r&&!p.onGround){ lift+=th.strength*(1-d/th.r);
      G.thermalTime+=dt; G.stats.thermalGain+=th.strength*(1-d/th.r)*dt;
      if(G.stats.thermalGain>60) unlock('thermal'); }
  }
  const sink=p.onGround?0:clamp((stallSpeed+4-p.speed)*0.30,0,10)+(p.flaps?-0.7:0.55);
  p.vspeed=p.onGround?0:Math.sin(p.pitch)*p.speed-sink+lift+(G.weather==='storm'?Math.sin(G.t*3.1)*2.6:0);
  const fx=Math.sin(p.heading),fz=Math.cos(p.heading);
  const horiz=Math.cos(p.pitch)*p.speed;
  p.x+=(fx*horiz+G.windVec.x*(p.onGround?0:0.55))*dt;
  p.z+=(fz*horiz+G.windVec.z*(p.onGround?0:0.55))*dt;
  p.y+=p.vspeed*dt;
  profile.stats.distance+=p.speed*dt;
  if(profile.stats.distance>50000) unlock('distance');
  if(p.y>600) unlock('high');
  // Chart edge
  const rad=Math.hypot(p.x,p.z);
  if(rad>3900){ setWarning('Edge of the chart — turn back, courier');
    p.heading+=Math.sin(Math.atan2(-p.x,-p.z)-p.heading)*dt*0.5; }
  // Fuel
  if(p.throttle>0.02) G.fuel=Math.max(0,G.fuel-(0.045+p.throttle*0.125)*dt);
  // Ground contact
  const groundY=Math.max(terrainHeight(p.x,p.z),0);
  const rw=runwayAt(p.x,p.z);
  if(p.onGround){
    p.y=(rw?rw.elev:groundY)+2.2;
    if(p.speed>23&&inp.pitch>0.15){ p.onGround=false; p.y+=1.5; p.pitch=0.18;
      toast('Airborne! ✦','Gear up with G when ready'); audio.chime(false); }
    else if(groundY<p.y-7&&p.speed>16){ p.onGround=false; } // rolled off a ledge
    if(p.speed<3&&rw){ // refuel, repair, reload
      G.fuel=Math.min(G.fuelMax,G.fuel+22*dt);
      G.hull=Math.min(G.hullMax,G.hull+9*dt);
      if(G.cargo===0&&G.steps.some(s=>s.t==='drop')) G.cargo=1;
    }
  } else if(p.y<=groundY+2.2){
    touchdown(groundY,rw);
    if(G.ended) return;
  }
  // Skim bonus
  if(!p.onGround&&groundY===0&&p.y<13&&p.speed>34){
    G.skimTime+=dt; if(G.skimTime>2.4){ unlock('skim'); addScore(90,'Wave skimming'); G.skimTime=-8; }
  } else if(G.skimTime>0) G.skimTime=Math.max(0,G.skimTime-dt);
  // Contrail + dust
  if(!p.onGround&&p.speed>30&&Math.random()<0.75){
    const rx=fz,rz=-fx;
    for(const dir of [-1,1]) G.particles.push({x:p.x+rx*dir*10,y:p.y+0.5,z:p.z+rz*dir*10,
      vx:-fx*4,vy:-0.4,vz:-fz*4,life:0,maxLife:1.5,col:'rgba(255,246,224,0.9)',size:0.85});
  }
  if(p.onGround&&p.speed>14&&Math.random()<0.6)
    G.particles.push({x:p.x-fx*6,y:p.y-1.6,z:p.z-fz*6,vx:-fx*6,vy:1.6,vz:-fz*6,
      life:0,maxLife:0.8,col:'rgba(216,196,160,0.9)',size:1.1});
  if(G.weather==='storm'&&Math.random()<dt*0.16){ G.flash=1; setTimeout(()=>audio.thunder(),240+Math.random()*500); }
  if(G.mode==='storm'){ G.wind=14+G.timer/55; G.score+=dt*2; }
  updateObjectives(dt);
  updatePickups(dt);
  updateParcels(dt);
  audio.setFlight(p.throttle,p.speed,!p.onGround);
}
function touchdown(groundY,rw){
  const p=G.plane;
  const vs=p.vspeed, water=groundY===0&&terrainHeight(p.x,p.z)<0.5;
  p.y=groundY+2.2;
  if(water){
    audio.splash(); burst(p.x,2,p.z,'#bfe9f5',44,17);
    if(p.speed<17&&vs>-5){ p.onGround=true; p.speed*=0.4;
      finishFlight(G.mode==='storm','A gentle ditching among the waves. The harbour boat tows you home.');
    } else crash('You hit the sea too hard. The lanterns bob, accusingly.');
    return;
  }
  const hard=vs<-10.5||(p.speed>64&&!rw)||(p.gear<0.5&&vs<-6.5);
  if(hard){ G.hull-=46+Math.abs(vs)*3; crash('A very hard arrival. The hangar cat is not impressed.'); return; }
  let grade,pts;
  if(vs>-2.2&&p.speed<40){ grade='Feather 🪶'; pts=260; unlock('smooth'); }
  else if(vs>-4.5){ grade='Smooth'; pts=170; }
  else if(vs>-7.5){ grade='Firm'; pts=90; }
  else { grade='Bouncy'; pts=35; G.hull-=14; }
  if(p.gear<0.5){ grade+=' (belly!)'; G.hull-=18; pts=Math.floor(pts/2); }
  if(!rw){ grade+=' · rough field'; G.hull-=10; }
  p.onGround=true; p.pitch=0; p.roll=0;
  G.stats.landings++; profile.stats.landings++;
  const rank={'Feather 🪶':4,'Smooth':3,'Firm':2,'Bouncy':1};
  if((rank[grade.split(' ')[0]]||0)>(rank[(G.stats.bestLanding||'').split(' ')[0]]||0)) G.stats.bestLanding=grade;
  audio.thud(vs<-7.5); if(profile.settings.shake) G.shake=Math.min(1.6,Math.abs(vs)*0.16);
  burst(p.x,p.y-1.5,p.z,'rgba(216,196,160,0.95)',22,11);
  addScore(pts,grade+' landing');
  if(G.hull<=0){ crash('The hull gives up. Time for oak, brass and apologies.'); return; }
  const st=currentStep();
  if(st&&st.t==='land'){
    if(rw&&rw.id===st.runway) toast('Touchdown at '+rw.name,'Slow to a stop to complete delivery');
    else toast('Down safe','…but the delivery strip is elsewhere');
  }
}
function updateObjectives(dt){
  const p=G.plane, st=currentStep();
  if(!st) return;
  if(st.t==='ring'){
    const ring=G.rings.find(r=>r.active); if(!ring) return;
    const nx=Math.sin(ring.heading),nz=Math.cos(ring.heading);
    const s=(p.x-ring.x)*nx+(p.z-ring.z)*nz;
    const d3=Math.hypot(p.x-ring.x,p.y-ring.y,p.z-ring.z);
    if(ring.prevS!==null&&Math.sign(s)!==Math.sign(ring.prevS)){
      const radial=Math.sqrt(Math.max(0,d3*d3-s*s));
      if(radial<ring.r){
        ring.done=true; ring.doneAt=G.t; ring.active=false;
        G.stats.rings++; profile.stats.rings++;
        if(profile.stats.rings>=10) unlock('rings10');
        if(profile.stats.rings>=50) unlock('rings50');
        const perfect=radial<Math.max(5,ring.r*0.2);
        if(perfect){ G.stats.perfect++; unlock('perfect'); }
        audio.chime(perfect);
        burst(ring.x,ring.y,ring.z,perfect?'#ffe9b0':'#ffc65c',perfect?44:28,16);
        addScore(perfect?320:190,perfect?'Dead centre!':'Ring threaded');
        completeStep(); return;
      }
    }
    ring.prevS=s;
  } else if(st.t==='beacon'){
    if(Math.hypot(p.x-st.x,p.y-st.y,p.z-st.z)<st.r){
      audio.chime(false); addScore(180,'Beacon reached'); completeStep(); }
  } else if(st.t==='altitude'){
    if(p.y>=st.y){ audio.chime(true); addScore(220,'The high post'); completeStep(); }
  } else if(st.t==='collect'){
    if(G.collectGot>=st.n){ audio.chime(false); addScore(200,'Stamp set complete'); completeStep(); }
  } else if(st.t==='land'){
    const rw=runwayAt(p.x,p.z);
    if(p.onGround&&rw&&rw.id===st.runway&&p.speed<8){
      addScore(240,'Delivery landed'); completeStep(); }
  }
  updateObjective();
}
function updatePickups(dt){
  const p=G.plane, magnetR=26+up('magnet')*26;
  for(const s of G.pickups){
    if(s.taken) continue;
    const d=Math.hypot(s.x-p.x,s.y-p.y,s.z-p.z);
    if(d<magnetR&&!p.onGround){ const pull=(1-d/magnetR)*46*dt;
      s.x+=(p.x-s.x)/Math.max(d,1)*pull; s.y+=(p.y-s.y)/Math.max(d,1)*pull; s.z+=(p.z-s.z)/Math.max(d,1)*pull; }
    if(d<11&&!p.onGround){
      s.taken=true;
      if(s.kind==='oil'){ G.fuel=Math.min(G.fuelMax,G.fuel+38); audio.stamp();
        toast('+38 lantern oil','The flame steadies'); burst(s.x,s.y,s.z,'#ffb37a',18,9); }
      else { G.stats.stamps++; G.collectGot++; profile.stats.stampsTotal++;
        if(profile.stats.stampsTotal>=40) unlock('stamps');
        audio.stamp(); addScore(60,'Stamp'); burst(s.x,s.y,s.z,'#ffd98a',16,9); }
      save();
    }
  }
}
function updateParcels(dt){
  for(const pc of G.parcels){
    pc.spin+=dt*1.4;
    pc.vy=Math.max(pc.vy-16*dt,-9.5);
    pc.vx=lerp(pc.vx,G.windVec.x,dt*0.7); pc.vz=lerp(pc.vz,G.windVec.z,dt*0.7);
    pc.x+=pc.vx*dt; pc.y+=pc.vy*dt; pc.z+=pc.vz*dt;
    const gy=Math.max(terrainHeight(pc.x,pc.z),0);
    if(pc.y<=gy+1){
      pc.landed=true;
      const st=currentStep();
      if(st&&st.t==='drop'){
        const d=Math.hypot(pc.x-st.x,pc.z-st.z);
        if(d<st.r){
          G.stats.drops++; unlock('drop'); if(d<15) unlock('bullseye');
          audio.chime(d<15); burst(pc.x,gy+4,pc.z,'#7ee787',34,13);
          addScore(d<15?420:300,d<15?'Bullseye drop!':'Parcel delivered');
          completeStep();
        } else { audio.thud(false);
          toast('Parcel missed by '+Math.round(d-st.r)+' m','Land on any runway to reload, then try again'); }
      } else { audio.thud(false); toast('Parcel down',''); }
    }
  }
  G.parcels=G.parcels.filter(pc=>!pc.landed);
}
let warningText='';
function setWarning(t){
  if(t===warningText) return; warningText=t;
  const el=$('warning'); el.textContent=t; el.classList.toggle('hidden',!t);
}

// ---------------- HUD ----------------
function updateHUD(){
  const p=G.plane;
  const hd=headingDeg();
  $('hdgVal').textContent=`${String(Math.round(hd)).padStart(3,'0')}° ${compassPt(hd)}`;
  $('hdgTape').textContent=[-45,0,45].map(o=>compassPt((hd+o+360)%360)).join(' · ');
  $('spdVal').textContent=Math.round(p.speed*3.6);
  $('altVal').textContent=Math.max(0,Math.round(p.y));
  $('vsVal').textContent=(p.vspeed>=0?'+':'')+p.vspeed.toFixed(1);
  $('thrVal').textContent=Math.round(p.throttle*100)+'%';
  $('gearVal').textContent=(p.gear>0.5?'DOWN':'UP')+(p.flaps?' · FLAP':'');
  $('windVal').textContent=Math.round(Math.hypot(G.windVec.x,G.windVec.z));
  $('instSpd').classList.toggle('warn',!p.onGround&&p.speed<25);
  $('instAlt').classList.toggle('warn',!p.onGround&&p.y-Math.max(terrainHeight(p.x,p.z),0)<26&&p.vspeed<-4);
  $('fuelBar').style.width=(G.fuel/G.fuelMax*100)+'%';
  $('fuelNum').textContent=Math.round(G.fuel);
  $('hullBar').style.width=clamp(G.hull/G.hullMax*100,0,100)+'%';
  $('hullNum').textContent=Math.max(0,Math.round(G.hull));
  $('cargoBar').style.width=(G.cargo?100:0)+'%';
  $('cargoNum').textContent=G.cargo?'1 parcel':'—';
  $('scoreVal').textContent=Math.floor(G.score);
  $('comboVal').textContent=G.combo>1?`combo ×${(1+Math.min(G.combo,8)*0.5).toFixed(1)}`:'';
  $('timerVal').textContent=fmtTime(G.timer)+(G.par?` / par ${fmtTime(G.par)}`:'');
  // Objective marker
  const pos=objectivePos(), marker=$('marker');
  if(pos&&G.screen==='flight'){
    const pr=renderer.project(pos[0],pos[1],pos[2]);
    const dist=Math.round(Math.hypot(pos[0]-p.x,pos[2]-p.z));
    let mx,my,arrow='◆';
    if(pr&&!pr.behind&&pr.x>50&&pr.x<innerWidth-50&&pr.y>60&&pr.y<innerHeight-60){ mx=pr.x; my=pr.y; }
    else {
      const ang=Math.atan2(pos[0]-p.x,pos[2]-p.z)-p.heading;
      const rel=Math.atan2(Math.sin(ang),Math.cos(ang));
      mx=innerWidth/2+Math.sin(rel)*innerWidth*0.40;
      my=innerHeight/2-Math.cos(rel)*innerHeight*0.34;
      arrow=rel>2.6||rel<-2.6?'▼':rel>0.5?'▶':rel<-0.5?'◀':'▲';
    }
    marker.classList.remove('hidden');
    marker.style.left=mx+'px'; marker.style.top=my+'px';
    marker.querySelector('.arrow').textContent=arrow;
    $('markerDist').textContent=dist+' m';
  } else marker.classList.add('hidden');
  drawMinimap();
}
let minimapTick=0;
function drawMinimap(){
  if(++minimapTick%6) return;
  const cv=$('minimap'),ctx=cv.getContext('2d'),S=cv.width;
  ctx.clearRect(0,0,S,S); ctx.drawImage(minimap.canvas,0,0,S,S);
  const scale=S/440;
  for(const pl of PLACES){ const [x,y]=minimap.toMap(pl.x,pl.z);
    ctx.fillStyle=pl.kind==='runway'?'#fff':'#ffd98a';
    ctx.beginPath(); ctx.arc(x*scale,y*scale,pl.kind==='runway'?3.4:2.6,0,7); ctx.fill(); }
  const pos=objectivePos();
  if(pos){ const [x,y]=minimap.toMap(pos[0],pos[2]);
    ctx.strokeStyle='#ffc65c'; ctx.lineWidth=2.4;
    ctx.beginPath(); ctx.arc(x*scale,y*scale,7+Math.sin(G.t*5)*2,0,7); ctx.stroke(); }
  const [px,py]=minimap.toMap(G.plane.x,G.plane.z);
  ctx.save(); ctx.translate(px*scale,py*scale); ctx.rotate(G.plane.heading);
  ctx.fillStyle='#fff'; ctx.strokeStyle='#c05a24'; ctx.lineWidth=1.6;
  ctx.beginPath(); ctx.moveTo(0,-8); ctx.lineTo(5.5,6); ctx.lineTo(0,3); ctx.lineTo(-5.5,6); ctx.closePath();
  ctx.fill(); ctx.stroke(); ctx.restore();
}

// ---------------- menus ----------------
function profileBar(){
  const totalStars=Object.values(profile.stars).reduce((a,b)=>a+b,0);
  $('profileBar').innerHTML=
    `<span>◈ <b>${profile.stamps}</b> stamps</span><span>★ <b>${totalStars}</b>/${MISSIONS.length*3}</span>`+
    `<span>🏆 <b>${profile.achievements.length}</b>/${ACHIEVEMENTS.length}</span>`+
    `<span>✈ <b>${Math.round(profile.stats.distance/1000)}</b> km flown</span>`;
}
function showMenu(page=''){
  G.screen='menu'; G.paused=false; G.ended=false;
  $('hud').classList.add('hidden'); $('touch').classList.remove('on');
  $('overlay').classList.add('hidden'); $('menu').classList.remove('hidden');
  $('menuBg').src=page==='hangar'?'art/hangar.jpg':'art/hero.jpg';
  profileBar(); renderPage(page);
  audio.setFlight(0,0,false);
}
function renderPage(page){
  const el=$('menuPage');
  if(!page){ el.innerHTML=''; return; }
  if(page==='campaign'){
    el.innerHTML='<h2>Campaign · 战役</h2><div class="list">'+MISSIONS.map((m,i)=>{
      const locked=i>profile.unlocked, st=profile.stars[m.id]||0;
      return `<div class="card ${locked?'locked':''}"><div>
        <h3>${i+1}. ${m.name} <span style="color:#ffd98a;font-size:14px">${m.zh}</span></h3>
        <p>${TIMES[m.time].label} · ${m.weather} · par ${fmtTime(m.par)} · ◈${m.reward}</p></div>
        <div style="text-align:right"><div class="stars">${'★'.repeat(st)}${'☆'.repeat(3-st)}</div>
        <button data-mission="${i}" ${locked?'disabled':''} style="margin-top:6px;text-align:center">${locked?'🔒 Locked':'Fly →'}</button></div></div>`;
    }).join('')+'</div>';
    el.querySelectorAll('[data-mission]').forEach(b=>b.onclick=()=>{ audio.init(); startMission(+b.dataset.mission); });
  }
  if(page==='free'){
    el.innerHTML=`<h2>Free Flight</h2>
      <label class="set">Hour <select id="freeTime">
        ${Object.entries(TIMES).map(([k,v])=>`<option value="${k}" ${k==='dusk'?'selected':''}>${v.label}</option>`).join('')}</select></label>
      <label class="set">Weather <select id="freeWeather">
        <option value="clear">Clear</option><option value="breeze">Breeze</option>
        <option value="rain">Rain</option><option value="storm">Storm</option><option value="snow">Snow</option></select></label>
      <button class="primary" id="freeStart" style="width:100%;text-align:center;margin-top:10px">✦ Take off from Aurel Port</button>`;
    $('freeStart').onclick=()=>startFree($('freeTime').value,$('freeWeather').value);
  }
  if(page==='hangar'){
    el.innerHTML='<h2>Hangar · 机库</h2><p style="margin:0 0 6px;color:#ffe9b0">The cat approves of every purchase. Probably.</p>'+
      '<div class="list">'+SKINS.map(s=>{
        const owned=profile.skinsOwned.includes(s.id), active=profile.skin===s.id;
        return `<div class="card"><div><h3><span style="display:inline-block;width:16px;height:16px;border-radius:4px;background:${s.wing};border:2px solid ${s.wing2};vertical-align:-2px"></span>
          ${s.name} <span style="color:#ffd98a;font-size:13px">${s.zh}</span></h3>
          <p>${owned?(active?'Currently flying':'In your hangar'):'◈ '+s.cost+' stamps'}</p></div>
          <button data-skin="${s.id}" ${active?'disabled':''} style="text-align:center">${active?'Flying':owned?'Select':'Buy'}</button></div>`;
      }).join('')+'</div><h2 style="margin-top:18px">Upgrades</h2><div class="list">'+
      UPGRADES.map(u=>{ const lv=up(u.id), cost=u.base*(lv+1), maxed=lv>=u.max;
        return `<div class="card"><div><h3>${u.name} <span style="color:#ffd98a;font-size:13px">${u.zh}</span>
          <span class="stars">${'●'.repeat(lv)}${'○'.repeat(u.max-lv)}</span></h3><p>${u.desc}</p></div>
          <button data-up="${u.id}" ${maxed?'disabled':''} style="text-align:center">${maxed?'Maxed':'◈ '+cost}</button></div>`;
      }).join('')+'</div>';
    el.querySelectorAll('[data-skin]').forEach(b=>b.onclick=()=>{
      const s=SKINS.find(x=>x.id===b.dataset.skin);
      if(!profile.skinsOwned.includes(s.id)){
        if(profile.stamps<s.cost){ toast('Not enough stamps','Fly missions to earn ◈'); return; }
        profile.stamps-=s.cost; profile.skinsOwned.push(s.id);
      }
      profile.skin=s.id; G.skin=skin(); save(); audio.init(); audio.chime(false);
      profileBar(); renderPage('hangar');
    });
    el.querySelectorAll('[data-up]').forEach(b=>b.onclick=()=>{
      const u=UPGRADES.find(x=>x.id===b.dataset.up), lv=up(u.id), cost=u.base*(lv+1);
      if(lv>=u.max||profile.stamps<cost){ toast('Not enough stamps','Fly missions to earn ◈'); return; }
      profile.stamps-=cost; profile.upgrades[u.id]=lv+1; save(); audio.init(); audio.chime(true);
      profileBar(); renderPage('hangar');
    });
  }
  if(page==='ach'){
    el.innerHTML='<h2>Achievements · 成就</h2><div class="list">'+ACHIEVEMENTS.map(a=>{
      const got=profile.achievements.includes(a.id);
      return `<div class="card ${got?'':'locked'}"><div><h3>${got?'🏆':'🔒'} ${a.name}</h3><p>${a.desc}</p></div></div>`;
    }).join('')+'</div>';
  }
  if(page==='codex'){
    el.innerHTML='<h2>Bay Guide · 灯屿指南</h2><div class="list">'+PLACES.map(pl=>`
      <div class="card"><div><h3>${pl.name} <span style="color:#ffd98a;font-size:13px">${pl.zh}</span></h3>
      <p>${pl.blurb}</p></div><div style="color:#ffd98a;white-space:nowrap">${Math.round(Math.hypot(pl.x,pl.z))} m</div></div>`).join('')+
      '<p style="color:#ffe9b0">Thermals rise over Pine Peak, the terraces, the shrine and the village — spiral motes mark them. Land on any strip to refuel, repair and reload parcels.</p></div>';
  }
  if(page==='help'){
    el.innerHTML=`<h2>How to fly</h2><div class="keys">
      <span><kbd>Shift</kbd>/<kbd>Ctrl</kbd></span><span>Throttle up / down</span>
      <span><kbd>W</kbd><kbd>S</kbd> or <kbd>↑</kbd><kbd>↓</kbd></span><span>Climb / sink (gentle!)</span>
      <span><kbd>A</kbd><kbd>D</kbd> or <kbd>←</kbd><kbd>→</kbd></span><span>Bank left / right to turn</span>
      <span><kbd>Q</kbd>/<kbd>E</kbd></span><span>Rudder nudge</span>
      <span><kbd>G</kbd> <kbd>F</kbd> <kbd>B</kbd></span><span>Gear · flaps · brake</span>
      <span><kbd>X</kbd></span><span>Drop parcel (lead the target — it drifts)</span>
      <span><kbd>C</kbd></span><span>Chase / cockpit / orbit camera</span>
      <span><kbd>R</kbd> <kbd>Esc</kbd> <kbd>M</kbd></span><span>Restart · pause · mute</span></div>
      <p style="line-height:1.55">Take off: full throttle, pull up past <b>85 km/h</b>. Land: gear down, flaps down,
      ~110 km/h, sink slower than 2 m/s for a Feather grade. Too slow and you stall — nose down, throttle up.
      Golden rings are threaded by flying through them; the ◆ marker and minimap always point at your objective.</p>`;
  }
  if(page==='settings'){
    const s=profile.settings;
    el.innerHTML=`<h2>Settings</h2>
      <label class="set">Sound effects <input type="checkbox" id="setSound" ${s.sound?'checked':''}></label>
      <label class="set">Music <input type="checkbox" id="setMusic" ${s.music?'checked':''}></label>
      <label class="set">Invert pitch (flight-sim style) <input type="checkbox" id="setInvert" ${s.invert?'checked':''}></label>
      <label class="set">Mouse steering (hold &amp; move) <input type="checkbox" id="setMouse" ${s.mouse?'checked':''}></label>
      <label class="set">Screen shake <input type="checkbox" id="setShake" ${s.shake?'checked':''}></label>
      <label class="set">Graphics quality <select id="setQuality">
        ${['high','med','low'].map(q=>`<option ${s.quality===q?'selected':''}>${q}</option>`).join('')}</select></label>
      <button id="setReset" style="margin-top:10px">Reset saved progress</button>`;
    const bind=(id,key,fn)=>{ $(id).onchange=e=>{ profile.settings[key]=e.target.checked; save(); fn&&fn(e.target.checked); }; };
    bind('setSound','sound',v=>audio.sound=v);
    bind('setMusic','music',v=>audio.music=v);
    bind('setInvert','invert'); bind('setMouse','mouse'); bind('setShake','shake');
    $('setQuality').onchange=e=>{ profile.settings.quality=e.target.value; renderer.quality=e.target.value; save(); };
    $('setReset').onclick=()=>{ localStorage.removeItem(SAVE_KEY); location.reload(); };
  }
}
$('btnCampaign').onclick=()=>{ audio.init(); audio.click(); renderPage('campaign'); };
$('btnFree').onclick=()=>{ audio.init(); renderPage('free'); };
$('btnRace').onclick=()=>{ audio.init(); startRace(); };
$('btnDaily').onclick=()=>{ audio.init(); startDaily(); };
$('btnStorm').onclick=()=>{ audio.init(); startStorm(); };
$('btnHangar').onclick=()=>{ audio.init(); showMenu('hangar'); };
$('btnAch').onclick=()=>renderPage('ach');
$('btnCodex').onclick=()=>renderPage('codex');
$('btnHelp').onclick=()=>renderPage('help');
$('btnSettings').onclick=()=>renderPage('settings');

// ---------------- ambient world + main loop ----------------
function stepAmbient(dt){
  for(const c of G.clouds){ c.x+=c.drift*dt; if(c.x>4400) c.x=-4400; }
  for(const b of G.balloons){
    b.x+=Math.sin(b.heading)*b.speed*dt; b.z+=Math.cos(b.heading)*b.speed*dt;
    if(Math.hypot(b.x,b.z)>3400) b.heading+=Math.PI;
    const d=Math.hypot(b.x-G.plane.x,b.y-G.plane.y,b.z-G.plane.z);
    if(G.screen==='flight'&&d<26&&!b.nearMissed){ b.nearMissed=true; addScore(120,'Balloon near-miss!'); }
    if(d>300) b.nearMissed=false;
  }
  for(const f of G.birds){
    f.x+=Math.sin(f.heading)*f.speed*dt; f.z+=Math.cos(f.heading)*f.speed*dt;
    if(Math.hypot(f.x,f.z)>3400) f.heading+=Math.PI*0.9;
  }
  for(const pt of G.particles){ pt.life+=dt; pt.x+=pt.vx*dt; pt.y+=pt.vy*dt; pt.z+=pt.vz*dt; pt.vy-=2.2*dt; }
  G.particles=G.particles.filter(pt=>pt.life<pt.maxLife);
  G.flash=Math.max(0,G.flash-dt*5);
  G.shake=Math.max(0,G.shake-dt*3.2);
  if(G.camMode==='orbit') G.orbitAngle+=dt*0.35;
}
let last=performance.now(), accumulator=0;
function frame(now){
  requestAnimationFrame(frame);
  let dt=Math.min(0.05,(now-last)/1000); last=now;
  G.t+=dt;
  stepAmbient(dt);
  if(G.screen==='flight'&&!G.paused&&!G.ended&&!G.frozen){
    accumulator+=dt;
    const step=1/60; let guard=0;
    while(accumulator>=step&&guard++<5){ stepFlight(step); accumulator-=step; if(G.ended) break; }
  }
  if(G.screen==='flight'||G.frozen){
    renderer.draw(G);
    updateHUD();
  } else {
    // Menu backdrop: slow cinematic drift over the bay behind the panel art.
    G.plane.x=Math.sin(G.t*0.021)*900; G.plane.z=Math.cos(G.t*0.021)*900+500;
    G.plane.y=260+Math.sin(G.t*0.13)*26;
    G.plane.heading=Math.atan2(Math.cos(G.t*0.021),-Math.sin(G.t*0.021));
    G.plane.roll=0.22; G.plane.pitch=0; G.plane.speed=44; G.plane.throttle=0.65; G.plane.gear=0;
    renderer.draw(G);
  }
}

// ---------------- screenshot staging (?shot=…) ----------------
function stageShot(name){
  const stage=(missionIdx,px,py,pz,heading,cam='chase',stepIdx=0)=>{
    const m=MISSIONS[missionIdx];
    G.mission=m; G.missionIdx=missionIdx; G.timeOfDay=m.time; G.weather=m.weather; G.wind=m.wind; G.par=m.par;
    resetPlane(true,px,pz);
    const p=G.plane; p.x=px; p.y=py; p.z=pz; p.heading=heading; p.roll=0.34; p.pitch=0.05;
    p.speed=52; p.throttle=0.78; p.gear=0; p.gearTarget=0;
    makePickups(1000+missionIdx*77,m.steps.filter(s=>s.x!==undefined).map(s=>[s.x,s.y||180,s.z]));
    setupSteps(m.steps.map(s=>({...s})));
    G.stepIdx=stepIdx; activateStep();
    G.score=1240; G.combo=4; G.timer=96; G.fuel=G.fuelMax*0.78; G.windVec={x:3,z:6}; G.cargo=1;
    beginFlight('campaign'); G.camMode=cam; G.frozen=true;
  };
  if(name==='dusk') stage(7,862,296,1222,0.80,'chase',1);
  else if(name==='cockpit') stage(3,1080,265,-60,2.25,'cockpit',2);
  else if(name==='night') stage(5,330,336,2260,0.07,'chase',2);
  else if(name==='storm') stage(6,980,290,-40,2.5,'chase',1);
  else if(name==='runway'){ stage(0,0,60,-420,0,'chase',0);
    const p=G.plane; p.y=RUNWAYS[0].elev+2.2; p.z=-190; p.speed=24; p.throttle=1; p.gear=1; p.roll=0; }
  else if(name==='hangar') showMenu('hangar');
  else if(name==='campaign') showMenu('campaign');
  else showMenu();
}
const shot=new URLSearchParams(location.search).get('shot');
if(shot) stageShot(shot); else showMenu();
requestAnimationFrame(frame);
