// World: analytic terrain (islands of Aurel Bay), seeded scenery, thermals.
import { PLACES, RUNWAYS } from './data.js';

export function mulberry(seed){ let a=seed>>>0; return ()=>{ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
export const clamp=(v,a,b)=>v<a?a:v>b?b:v;
export const lerp=(a,b,t)=>a+(b-a)*t;
export const dist2=(x1,z1,x2,z2)=>{ const dx=x1-x2,dz=z1-z2; return dx*dx+dz*dz; };

// Island bumps: [x, z, radius, height]
const ISLANDS = [
  [0,0,760,42],[1150,1500,520,95],[-1500,1100,880,120],[1650,-650,780,74],
  [-1250,-1450,950,300],[350,2550,620,150],[-2350,-250,560,48],[2450,1250,600,52],
  [-600,2100,520,70],[2100,2400,640,88],[-2600,1500,700,96],[700,-1900,760,66],
  [-300,-800,430,38],[2600,-1400,720,80],[-2900,-1700,800,110],[150,900,380,26],
];
function noise(x,z){
  return Math.sin(x*0.0041+z*0.0027)*14 + Math.sin(x*0.011-z*0.0073)*7
       + Math.sin((x+z)*0.021)*3.2 + Math.sin(x*0.047)*Math.sin(z*0.043)*1.6;
}
export function terrainHeight(x,z){
  let h=-26;
  for(const [ix,iz,r,ih] of ISLANDS){
    const d=Math.sqrt(dist2(x,z,ix,iz))/r;
    if(d<1.6){ const t=Math.max(0,1-d*d); h=Math.max(h, -8 + ih*t*t*(3-2*t) + noise(x,z)*t); }
  }
  // Flatten runway pads so take-off / landing ground is honest.
  for(const rw of RUNWAYS){
    const dx=x-rw.x, dz=z-rw.z;
    const along=dx*Math.sin(rw.heading)+dz*Math.cos(rw.heading);
    const side=dx*Math.cos(rw.heading)-dz*Math.sin(rw.heading);
    const ax=Math.abs(along)/(rw.len*0.72), sx=Math.abs(side)/(rw.wid*2.6);
    const m=Math.max(ax,sx);
    if(m<1.5){ const t=clamp((1.5-m)/0.9,0,1); h=lerp(h,rw.elev,t*t*(3-2*t)); }
  }
  return h;
}
export function isWater(x,z){ return terrainHeight(x,z)<0.5; }

// Seeded scenery, generated once. Types drawn as vector billboards / prisms.
export function buildScenery(){
  const rnd=mulberry(20261219);
  const items=[];
  for(let i=0;i<2600;i++){
    const x=(rnd()*2-1)*3400, z=(rnd()*2-1)*3400, h=terrainHeight(x,z);
    if(h<3||h>215) continue;
    if(RUNWAYS.some(rw=>dist2(x,z,rw.x,rw.z)<340*340)) continue;
    items.push({kind: h>90||rnd()<0.55?'pine':'tree', x, z, y:h, s:0.7+rnd()*0.9, hue:rnd()});
    if(items.length>900) break;
  }
  const clusters=[[1650,-650,26],[150,-260,16],[-1450,950,14],[1150,1380,8],[350,2420,12],[2450,1080,8]];
  for(const [cx,cz,n] of clusters){
    for(let i=0;i<n;i++){
      const x=cx+(rnd()*2-1)*300, z=cz+(rnd()*2-1)*300, h=terrainHeight(x,z);
      if(h<2.5) continue;
      if(RUNWAYS.some(rw=>dist2(x,z,rw.x,rw.z)<300*300)) continue;
      items.push({kind:'house',x,z,y:h,s:0.8+rnd()*0.7,rot:rnd()*Math.PI,hue:rnd()});
    }
  }
  for(let i=0;i<9;i++){
    const x=-1500+(rnd()*2-1)*520, z=1100+(rnd()*2-1)*520, h=terrainHeight(x,z);
    if(h>4) items.push({kind:'mill',x,z,y:h,s:1,phase:rnd()*6.28});
  }
  items.push({kind:'lighthouse',x:1150,z:1500,y:terrainHeight(1150,1500),s:1});
  items.push({kind:'shrine',x:350,z:2550,y:terrainHeight(350,2550),s:1});
  items.push({kind:'hangar',x:-95,z:-190,y:terrainHeight(-95,-190),s:1});
  items.push({kind:'tower',x:90,z:-230,y:terrainHeight(90,-230),s:1});
  for(let i=0;i<16;i++){
    const x=(rnd()*2-1)*3000, z=(rnd()*2-1)*3000;
    if(isWater(x,z)) items.push({kind:'boat',x,z,y:0,s:0.8+rnd()*0.8,rot:rnd()*6.28,hue:rnd()});
  }
  for(let i=0;i<70;i++){
    const x=(rnd()*2-1)*3400, z=(rnd()*2-1)*3400, h=terrainHeight(x,z);
    if(h>-14&&h<6) items.push({kind:'rock',x,z,y:Math.max(h,-2),s:0.6+rnd()*1.6,hue:rnd()});
  }
  return items;
}

export const THERMALS = [
  {x:-1250,z:-1450,r:190,strength:9},{x:-1500,z:1100,r:170,strength:7},
  {x:350,z:2550,r:160,strength:7},{x:1650,z:-650,r:150,strength:6},
  {x:1150,z:1500,r:150,strength:6},{x:0,z:900,r:140,strength:5},
];

export function makeClouds(seed=7){
  const rnd=mulberry(seed); const clouds=[];
  for(let i=0;i<90;i++) clouds.push({
    x:(rnd()*2-1)*4200, z:(rnd()*2-1)*4200, y:330+rnd()*260,
    s:120+rnd()*260, drift:2+rnd()*4, puffs:5+Math.floor(rnd()*5), seed:rnd()*100,
  });
  return clouds;
}
export function makeBalloons(){
  const rnd=mulberry(99); const out=[];
  for(let i=0;i<7;i++) out.push({x:(rnd()*2-1)*2600,z:(rnd()*2-1)*2600,y:240+rnd()*220,
    hue:rnd(),phase:rnd()*6.28,speed:3+rnd()*4,heading:rnd()*6.28});
  return out;
}
export function makeBirds(){
  const rnd=mulberry(55); const flocks=[];
  for(let i=0;i<6;i++) flocks.push({x:(rnd()*2-1)*2400,z:(rnd()*2-1)*2400,y:150+rnd()*180,
    heading:rnd()*6.28,speed:11+rnd()*6,n:7+Math.floor(rnd()*8),phase:rnd()*6.28});
  return flocks;
}
export { PLACES, RUNWAYS };
