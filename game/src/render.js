// Renderer: a small software 3D pipeline on Canvas2D — perspective-projected
// terrain mesh, billboard scenery, glowing rings, and a hand-drawn glider.
import { terrainHeight, clamp, lerp, THERMALS } from './world.js';
import { TIMES, RUNWAYS, PLACES } from './data.js';

function hexRgb(h){ return [parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)]; }
function mixc(a,b,t){ const A=hexRgb(a),B=hexRgb(b); return `rgb(${A.map((v,i)=>Math.round(lerp(v,B[i],t))).join(',')})`; }
function shadec(hex,f){ const A=hexRgb(hex); return `rgb(${A.map(v=>clamp(Math.round(v*f),0,255)).join(',')})`; }
function hash2(x,z){ const s=Math.sin(x*127.1+z*311.7)*43758.5453; return s-Math.floor(s); }

export class Renderer {
  constructor(canvas){
    this.cv=canvas; this.ctx=canvas.getContext('2d');
    this.W=1280; this.H=720; this.cam=null; this.quality='high';
    this.resize();
  }
  resize(){
    const dpr=Math.min(2,window.devicePixelRatio||1);
    this.W=window.innerWidth; this.H=window.innerHeight;
    this.cv.width=Math.floor(this.W*dpr); this.cv.height=Math.floor(this.H*dpr);
    this.ctx.setTransform(dpr,0,0,dpr,0,0);
    this.focal=this.H*1.05;
  }
  cameraFor(G){
    const p=G.plane;
    let yaw=p.heading, pitch=p.pitch*0.72, roll=p.roll*0.55, cx,cy,cz;
    const fx=Math.sin(p.heading), fz=Math.cos(p.heading);
    if(G.camMode==='cockpit'){
      cx=p.x+fx*2.2; cy=p.y+2.1; cz=p.z+fz*2.2; pitch=p.pitch; roll=p.roll*0.9;
    } else if(G.camMode==='orbit'){
      const a=G.orbitAngle; yaw=a+Math.PI; pitch=-0.16; roll=0;
      cx=p.x+Math.sin(a)*44; cy=p.y+15; cz=p.z+Math.cos(a)*44;
    } else { // chase
      const back=30+ p.speed*0.14;
      cx=p.x-fx*back; cz=p.z-fz*back;
      cy=p.y+9.5-p.pitch*10;
      const ground=terrainHeight(cx,cz)+3.2; if(cy<ground) cy=ground;
    }
    if(G.shake>0){ cx+=(Math.random()-0.5)*G.shake; cy+=(Math.random()-0.5)*G.shake; }
    const f=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
    let r=[f[2],0,-f[0]]; const rl=Math.hypot(r[0],r[2])||1; r=[r[0]/rl,0,r[2]/rl];
    // right should point east when facing north: f=(0,0,1) -> r=(1,0,0). r=[f2,0,-f0] gives (1,0,0). ✓
    let u=[f[1]*r[2]-f[2]*r[1], f[2]*r[0]-f[0]*r[2], f[0]*r[1]-f[1]*r[0]];
    const cr=Math.cos(roll), sr=Math.sin(roll);
    const r2=[r[0]*cr+u[0]*sr, r[1]*cr+u[1]*sr, r[2]*cr+u[2]*sr];
    const u2=[u[0]*cr-r[0]*sr, u[1]*cr-r[1]*sr, u[2]*cr-r[2]*sr];
    this.cam={x:cx,y:cy,z:cz,f,r:r2,u:u2,yaw,pitch};
    return this.cam;
  }
  project(x,y,z){
    const c=this.cam; if(!c) return null;
    const dx=x-c.x, dy=y-c.y, dz=z-c.z;
    const cz=dx*c.f[0]+dy*c.f[1]+dz*c.f[2];
    const cx=dx*c.r[0]+dy*c.r[1]+dz*c.r[2];
    const cy=dx*c.u[0]+dy*c.u[1]+dz*c.u[2];
    if(cz<1.2) return {behind:true, cz, cx, cy};
    return { x:this.W/2+cx/cz*this.focal, y:this.H/2-cy/cz*this.focal, cz, scale:this.focal/cz };
  }
  draw(G){
    const {ctx,W,H}=this; const pal=TIMES[G.timeOfDay]||TIMES.dusk;
    this.cameraFor(G);
    this.drawSky(G,pal);
    this.drawTerrain(G,pal);
    this.drawRunways(G,pal);
    this.drawObjectives(G,pal);
    this.drawScenery(G,pal);
    this.drawClouds(G,pal);
    this.drawParticles(G);
    if(G.camMode!=='cockpit') this.drawPlaneShadow(G), this.drawPlane(G);
    else this.drawCockpit(G,pal);
    this.drawWeather(G);
    // Vignette + speed lines
    const vg=ctx.createRadialGradient(W/2,H/2,H*0.42,W/2,H/2,H*0.95);
    vg.addColorStop(0,'rgba(0,0,0,0)'); vg.addColorStop(1,'rgba(8,10,26,0.34)');
    ctx.fillStyle=vg; ctx.fillRect(0,0,W,H);
    if(G.flash>0){ ctx.fillStyle=`rgba(235,240,255,${G.flash*0.55})`; ctx.fillRect(0,0,W,H); }
  }
  drawSky(G,pal){
    const {ctx,W,H}=this;
    const g=ctx.createLinearGradient(0,0,0,H);
    g.addColorStop(0,pal.sky[0]); g.addColorStop(0.42,pal.sky[1]);
    g.addColorStop(0.68,pal.sky[2]); g.addColorStop(0.82,pal.sky[3]); g.addColorStop(1,pal.sky[3]);
    ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
    const horizonY=H/2+Math.tan(this.cam.pitch)*this.focal;
    // Stars
    if(pal.stars>0){
      ctx.fillStyle='#ffffff';
      for(let i=0;i<170;i++){
        const sx=hash2(i,7)*W, sy=hash2(i,13)*H*0.62;
        const tw=0.4+0.6*Math.abs(Math.sin(G.t*1.3+i));
        ctx.globalAlpha=pal.stars*tw*0.9;
        const s=hash2(i,3)>0.92?2:1.2; ctx.fillRect(sx,sy,s,s);
      }
      ctx.globalAlpha=1;
    }
    // Sun / moon placed by heading so it tracks the world.
    const sunAz=2.25, sunEl=pal.sun;
    const rel=((sunAz-this.cam.yaw+Math.PI*3)%(Math.PI*2))-Math.PI;
    if(Math.abs(rel)<1.5){
      const sx=W/2+Math.tan(rel)*this.focal;
      const sy=horizonY-Math.tan(sunEl-this.cam.pitch)*this.focal;
      const R=G.timeOfDay==='night'?28:34;
      const glow=ctx.createRadialGradient(sx,sy,0,sx,sy,R*5.2);
      glow.addColorStop(0,pal.sunCol+'dd'); glow.addColorStop(0.25,pal.sunCol+'55'); glow.addColorStop(1,pal.sunCol+'00');
      ctx.fillStyle=glow; ctx.beginPath(); ctx.arc(sx,sy,R*5.2,0,7); ctx.fill();
      ctx.fillStyle=pal.sunCol; ctx.beginPath(); ctx.arc(sx,sy,R,0,7); ctx.fill();
      if(G.timeOfDay==='night'){ ctx.fillStyle=pal.sky[1]; ctx.beginPath(); ctx.arc(sx+R*0.45,sy-R*0.3,R*0.85,0,7); ctx.fill(); }
    }
    // Distant mountain silhouettes (two parallax layers keyed to heading).
    for(const [amp,base,col,seed] of [[64,6,mixc(pal.sky[1],pal.fog,0.35),3],[38,2,mixc(pal.sky[2],pal.fog,0.45),9]]){
      ctx.fillStyle=col; ctx.globalAlpha=0.42; ctx.beginPath(); ctx.moveTo(0,horizonY+base);
      for(let sx=0;sx<=W;sx+=24){
        const a=this.cam.yaw+(sx-W/2)/this.focal;
        const hgt=Math.abs(Math.sin(a*3.1+seed))*amp+Math.abs(Math.sin(a*7.7+seed*2))*amp*0.45;
        ctx.lineTo(sx,horizonY+base-hgt);
      }
      ctx.lineTo(W,horizonY+base); ctx.closePath(); ctx.fill(); ctx.globalAlpha=1;
    }
  }
  terrainColor(h,slope,cellHash,pal,dist,light=1){
    const stops=[[0.5,'#e8d9a8'],[3.5,'#b3bd72'],[14,'#84ad58'],[30,'#6da354'],[65,'#4c8550'],[115,'#40704e'],[170,'#6d7a5e'],[220,'#968b76'],[280,'#e9ede6']];
    let col=stops[stops.length-1][1];
    for(let i=0;i<stops.length-1;i++){
      if(h<=stops[i+1][0]){ const t=clamp((h-stops[i][0])/(stops[i+1][0]-stops[i][0]),0,1);
        col=mixc(stops[i][1],stops[i+1][1],t); break; }
    }
    if(slope>0.8&&h>8) col=mixc(col,'#7d7264',clamp((slope-0.8)*0.7,0,0.6));
    if(h>16&&h<95&&cellHash>0.86) col=mixc(col,'#c9b458',0.30);
    let rgb=col.match(/\d+/g).map(Number);
    const vary=(0.965+cellHash*0.06)*light;
    const fog=hexRgb(pal.fog), f=clamp((dist-700)/2400,0,0.82);
    const amb=pal.amb;
    return `rgb(${rgb.map((v,i)=>Math.round(lerp(v*vary*amb,fog[i],f))).join(',')})`;
  }
  drawTerrain(G,pal){
    const {ctx}=this; const p=G.plane;
    const step=this.quality==='high'?82:this.quality==='med'?115:165;
    const radius=this.quality==='high'?2700:2500;
    const n=Math.ceil(radius/step);
    const gx=Math.round(p.x/step)*step, gz=Math.round(p.z/step)*step;
    // Grid points
    const pts=[];
    for(let j=-n;j<=n;j++){ const row=[];
      for(let i=-n;i<=n;i++){
        const x=gx+i*step, z=gz+j*step, h=terrainHeight(x,z);
        row.push({x,z,h,pr:this.project(x,Math.max(h,0),z),prL:this.project(x,h,z)});
      } pts.push(row);
    }
    const quads=[];
    for(let j=0;j<pts.length-1;j++) for(let i=0;i<pts[j].length-1;i++){
      const a=pts[j][i],b=pts[j][i+1],c=pts[j+1][i+1],d=pts[j+1][i];
      const cx=(a.x+c.x)/2, cz=(a.z+c.z)/2;
      const dist=Math.hypot(cx-this.cam.x,cz-this.cam.z);
      if(dist>radius+step) continue;
      const corners=[a,b,c,d];
      if(corners.every(q=>!q.pr||q.pr.behind)) continue;
      quads.push({a,b,c,d,dist,cx,cz});
    }
    quads.sort((q1,q2)=>q2.dist-q1.dist);
    for(const q of quads){
      const hs=[q.a.h,q.b.h,q.c.h,q.d.h];
      const maxH=Math.max(...hs), minH=Math.min(...hs);
      const useWater=maxH<1.0;
      const corners=[q.a,q.b,q.c,q.d].map(pt=>useWater?pt.pr:pt.prL);
      if(corners.some(c=>!c||c.behind)) continue;
      ctx.beginPath();
      ctx.moveTo(corners[0].x,corners[0].y);
      for(let k=1;k<4;k++) ctx.lineTo(corners[k].x,corners[k].y);
      ctx.closePath();
      if(useWater){
        const shim=0.5+0.5*Math.sin(q.cx*0.02+q.cz*0.017+G.t*1.4+hash2(q.cx,q.cz)*6);
        let col=mixc('#17708c','#2fa3b8',shim*0.55);
        if(G.timeOfDay==='dusk') col=mixc(col,'#e88a5a',0.28);
        if(G.timeOfDay==='night') col=mixc(col,'#0d2242',0.62);
        if(G.timeOfDay==='dawn') col=mixc(col,'#f2b98a',0.18);
        const fog=hexRgb(pal.fog), f=clamp((q.dist-700)/2400,0,0.85);
        const rgb=col.match(/\d+/g).map(Number);
        ctx.fillStyle=`rgb(${rgb.map((v,i)=>Math.round(lerp(v,fog[i],f))).join(',')})`;
      } else {
        const slope=(maxH-minH)/step;
        const light=clamp(1+(terrainHeight(q.cx-55,q.cz)-terrainHeight(q.cx+55,q.cz))/110*0.55,0.82,1.18);
        ctx.fillStyle=this.terrainColor((maxH+minH)/2,slope,hash2(q.cx*0.13,q.cz*0.13),pal,q.dist,light);
      }
      ctx.fill();
    }
  }
  quadWorld(points,fill){
    const pr=points.map(([x,y,z])=>this.project(x,y,z));
    if(pr.some(p=>!p||p.behind)) return false;
    const {ctx}=this; ctx.beginPath(); ctx.moveTo(pr[0].x,pr[0].y);
    for(let i=1;i<pr.length;i++) ctx.lineTo(pr[i].x,pr[i].y);
    ctx.closePath(); ctx.fillStyle=fill; ctx.fill(); return true;
  }
  drawRunways(G,pal){
    const {ctx}=this;
    for(const rw of RUNWAYS){
      const dist=Math.hypot(rw.x-G.plane.x,rw.z-G.plane.z); if(dist>3400) continue;
      const fx=Math.sin(rw.heading), fz=Math.cos(rw.heading);
      const rx=fz, rz=-fx, hl=rw.len/2, hw=rw.wid/2, y=rw.elev+0.35;
      const P=(a,s)=>[rw.x+fx*a+rx*s, y, rw.z+fz*a+rz*s];
      for(let a=-hl;a<hl;a+=44)
        this.quadWorld([P(a,-hw),P(a+44,-hw),P(a+44,hw),P(a,hw)], G.timeOfDay==='night'?'#2c3444':'#4a4f57');
      // Centreline dashes
      for(let a=-hl+18;a<hl-18;a+=42)
        this.quadWorld([P(a,-1.1),P(a+20,-1.1),P(a+20,1.1),P(a,1.1)],'#f5efdc');
      // Threshold stripes
      for(const end of [-hl+8,hl-26]) for(let s=-hw+5;s<hw-4;s+=9)
        this.quadWorld([P(end,s),P(end+18,s),P(end+18,s+4.5),P(end,s+4.5)],'#ffffff');
      // PAPI glide-slope lights beside the threshold (white = on/above path, red = low)
      {
        const px=rw.x+fx*(-hl+30)+rx*(hw+9), pz=rw.z+fz*(-hl+30)+rz*(hw+9);
        const dx=G.plane.x-px, dz=G.plane.z-pz, distP=Math.hypot(dx,dz);
        const angle=Math.atan2(G.plane.y-rw.elev,Math.max(distP,1))*180/Math.PI;
        for(let i=0;i<4;i++){
          const pr=this.project(px+rx*i*4.2,rw.elev+1.6,pz+rz*i*4.2);
          if(!pr||pr.behind) continue;
          const white=angle>2.6+i*0.55;
          ctx.fillStyle=white?'#ffffff':'#ff4a3a';
          ctx.beginPath(); ctx.arc(pr.x,pr.y,clamp(pr.scale*0.9,1.4,5),0,7); ctx.fill();
          ctx.fillStyle=white?'rgba(255,255,255,0.30)':'rgba(255,74,58,0.30)';
          ctx.beginPath(); ctx.arc(pr.x,pr.y,clamp(pr.scale*2.6,3,13),0,7); ctx.fill();
        }
      }
      // Edge lights
      const lit=G.timeOfDay==='night'||G.timeOfDay==='dusk'||G.timeOfDay==='dawn';
      for(let a=-hl;a<=hl;a+=52) for(const s of [-hw-2.5,hw+2.5]){
        const pt=P(a,s), pr=this.project(pt[0],pt[1]+0.6,pt[2]);
        if(!pr||pr.behind) continue;
        const r=clamp(pr.scale*0.7,1,3.2);
        if(lit){ ctx.fillStyle='rgba(255,198,92,0.35)'; ctx.beginPath(); ctx.arc(pr.x,pr.y,r*2.4,0,7); ctx.fill(); }
        ctx.fillStyle=lit?'#ffd98a':'#e8e2cc'; ctx.beginPath(); ctx.arc(pr.x,pr.y,r,0,7); ctx.fill();
      }
    }
  }
  drawObjectives(G,pal){
    const {ctx}=this;
    // Drop target
    if(G.target){
      const t=G.target, pulse=1+Math.sin(G.t*4)*0.05;
      for(const [rr,col] of [[1,'rgba(255,120,80,0.30)'],[0.62,'rgba(255,170,80,0.35)'],[0.3,'rgba(255,220,120,0.5)']]){
        const pts=[]; for(let i=0;i<28;i++){ const a=i/28*Math.PI*2;
          pts.push([t.x+Math.cos(a)*t.r*rr*pulse, terrainHeight(t.x,t.z)+1.2, t.z+Math.sin(a)*t.r*rr*pulse]); }
        this.quadWorld(pts,col);
      }
      const pr=this.project(t.x,terrainHeight(t.x,t.z)+26,t.z);
      if(pr&&!pr.behind){ ctx.fillStyle='#ff8a5a'; ctx.font=`700 ${clamp(pr.scale*9,12,26)}px system-ui`;
        ctx.textAlign='center'; ctx.fillText('◎ DROP',pr.x,pr.y); }
    }
    // Beacon column
    if(G.beacon){
      const b=G.beacon, base=terrainHeight(b.x,b.z);
      const top=this.project(b.x,b.y+130,b.z), bot=this.project(b.x,base,b.z);
      if(top&&bot&&!top.behind&&!bot.behind){
        const w=clamp(bot.scale*16,4,60);
        const g=ctx.createLinearGradient(bot.x,bot.y,top.x,top.y);
        g.addColorStop(0,'rgba(120,230,255,0.42)'); g.addColorStop(1,'rgba(120,230,255,0)');
        ctx.fillStyle=g; ctx.beginPath();
        ctx.moveTo(bot.x-w,bot.y); ctx.lineTo(bot.x+w,bot.y); ctx.lineTo(top.x+w*0.4,top.y); ctx.lineTo(top.x-w*0.4,top.y);
        ctx.closePath(); ctx.fill();
      }
    }
    // Rings
    for(const ring of G.rings){
      if(ring.done&&G.t-ring.doneAt>2.5) continue;
      const dist=Math.hypot(ring.x-G.plane.x,ring.z-G.plane.z); if(dist>3600) continue;
      const fx=Math.sin(ring.heading||0), fz=Math.cos(ring.heading||0);
      const rx=fz, rz=-fx, pts=[];
      for(let i=0;i<=36;i++){ const a=i/36*Math.PI*2;
        pts.push(this.project(ring.x+rx*Math.cos(a)*ring.r, ring.y+Math.sin(a)*ring.r, ring.z+rz*Math.cos(a)*ring.r)); }
      if(pts.some(p=>!p||p.behind)) continue;
      const active=ring.active, pulse=active?1+Math.sin(G.t*5)*0.12:1;
      const col=ring.done?'#7ee787':active?'#ffc65c':'rgba(140,220,230,0.75)';
      ctx.lineJoin='round';
      for(const [w,alpha] of [[11*pulse,0.20],[5.5*pulse,0.95]]){
        ctx.beginPath(); pts.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));
        ctx.strokeStyle=col; ctx.globalAlpha=alpha; ctx.lineWidth=clamp(pts[0].scale*w,1.2,26); ctx.stroke();
      }
      ctx.globalAlpha=1;
      if(active){ // sparkles + chevrons pointing through
        const c=this.project(ring.x,ring.y,ring.z);
        if(c&&!c.behind){ ctx.fillStyle='#ffe9b0'; ctx.font=`800 ${clamp(c.scale*13,13,34)}px system-ui`;
          ctx.textAlign='center'; ctx.fillText('››',c.x,c.y+6); }
      }
    }
    // Stamps & oil pickups
    for(const s of G.pickups){
      if(s.taken) continue;
      const dist=Math.hypot(s.x-G.plane.x,s.y-G.plane.y,s.z-G.plane.z); if(dist>1500) continue;
      const bob=Math.sin(G.t*2.4+s.phase)*2.2;
      const pr=this.project(s.x,s.y+bob,s.z); if(!pr||pr.behind) continue;
      const sz=clamp(pr.scale*4.6,3,18);
      ctx.save(); ctx.translate(pr.x,pr.y);
      if(s.kind==='oil'){
        ctx.fillStyle='#ff9f43'; ctx.strokeStyle='#8a4b12'; ctx.lineWidth=2;
        ctx.beginPath(); ctx.roundRect(-sz*0.42,-sz*0.55,sz*0.84,sz*1.1,sz*0.18); ctx.fill(); ctx.stroke();
        ctx.fillStyle='#fff3d6'; ctx.font=`800 ${sz*0.62}px system-ui`; ctx.textAlign='center'; ctx.fillText('油',0,sz*0.24);
      } else {
        ctx.rotate(Math.sin(G.t*2+s.phase)*0.35);
        ctx.fillStyle='#ffd98a'; ctx.strokeStyle='#b8860b'; ctx.lineWidth=2; ctx.setLineDash([4,3]);
        ctx.beginPath(); ctx.roundRect(-sz*0.55,-sz*0.7,sz*1.1,sz*1.4,3); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle='#d94f30'; ctx.font=`800 ${sz*0.9}px system-ui`; ctx.textAlign='center'; ctx.fillText('★',0,sz*0.34);
      }
      ctx.restore();
    }
    // Parcels in flight
    for(const pc of G.parcels){
      const pr=this.project(pc.x,pc.y,pc.z); if(!pr||pr.behind) continue;
      const sz=clamp(pr.scale*3.4,3,26);
      ctx.save(); ctx.translate(pr.x,pr.y); ctx.rotate(pc.spin);
      ctx.fillStyle='#c98d54'; ctx.fillRect(-sz/2,-sz/2,sz,sz);
      ctx.strokeStyle='#7a4b22'; ctx.strokeRect(-sz/2,-sz/2,sz,sz);
      ctx.beginPath(); ctx.moveTo(-sz/2,0); ctx.lineTo(sz/2,0); ctx.moveTo(0,-sz/2); ctx.lineTo(0,sz/2); ctx.stroke();
      ctx.restore();
      // mini parachute
      ctx.fillStyle='rgba(255,150,90,0.9)'; ctx.beginPath();
      ctx.arc(pr.x,pr.y-sz*1.15,sz*0.95,Math.PI,0); ctx.closePath(); ctx.fill();
    }
    // Thermals: rising spiral motes when close
    for(const th of THERMALS){
      const dist=Math.hypot(th.x-G.plane.x,th.z-G.plane.z); if(dist>1100) continue;
      ctx.fillStyle='rgba(255,240,200,0.75)';
      for(let i=0;i<26;i++){
        const yy=((G.t*26+i*23)%300)+terrainHeight(th.x,th.z);
        const a=G.t*1.6+i*2.4, rr=th.r*0.55*(0.4+0.6*((i*37)%10)/10);
        const pr=this.project(th.x+Math.cos(a)*rr,yy,th.z+Math.sin(a)*rr);
        if(!pr||pr.behind) continue;
        ctx.globalAlpha=clamp(1-dist/1100,0,0.8);
        ctx.beginPath(); ctx.arc(pr.x,pr.y,clamp(pr.scale*1.6,1,5),0,7); ctx.fill();
      }
      ctx.globalAlpha=1;
    }
  }
  drawScenery(G,pal){
    const {ctx}=this; const p=G.plane;
    const near=G.scenery.filter(it=>dist2(it.x,it.z,p.x,p.z)<2300*2300);
    near.sort((a,b)=>dist2(b.x,b.z,p.x,p.z)-dist2(a.x,a.z,p.x,p.z));
    const lit=G.timeOfDay!=='day';
    for(const it of near){
      const pr=this.project(it.x,it.y,it.z); if(!pr||pr.behind) continue;
      if(pr.x<-140||pr.x>this.W+140||pr.y<-160||pr.y>this.H+80) continue;
      const s=pr.scale; // px per metre
      ctx.save(); ctx.translate(pr.x,pr.y);
      const amb=pal.amb;
      if(it.kind==='pine'||it.kind==='tree'){
        const hgt=(it.kind==='pine'?17:13)*it.s;
        ctx.fillStyle='#5d4630'; ctx.fillRect(-0.5*s,-hgt*0.32*s,1*s,hgt*0.32*s);
        if(it.kind==='pine'){
          ctx.fillStyle=shadec(it.hue>0.5?'#245c40':'#2c6b47',amb);
          for(let k=0;k<3;k++){ const w=(7.5-k*1.9)*it.s, y0=-(hgt*0.28+k*hgt*0.24)*s, y1=-(hgt*0.62+k*hgt*0.24)*s;
            ctx.beginPath(); ctx.moveTo(-w*s/2,y0); ctx.lineTo(w*s/2,y0); ctx.lineTo(0,y1); ctx.closePath(); ctx.fill(); }
        } else {
          ctx.fillStyle=shadec(it.hue>0.6?'#5d9c46':'#47853e',amb);
          for(const [ox,oy,r] of [[0,-0.78,4.6],[-3,-0.6,3.2],[3,-0.62,3.4]]){
            ctx.beginPath(); ctx.arc(ox*it.s*s,oy*hgt*s,r*it.s*s,0,7); ctx.fill(); }
          if(it.hue>0.82){ ctx.fillStyle='rgba(255,170,190,0.85)';
            ctx.beginPath(); ctx.arc(0,-0.8*hgt*s,3.4*it.s*s,0,7); ctx.fill(); }
        }
      } else if(it.kind==='house'){
        const w=15*it.s,h=10*it.s;
        ctx.fillStyle=shadec(it.hue>0.5?'#f0e4cc':'#e6d3b8',amb);
        ctx.fillRect(-w/2*s,-h*s,w*s,h*s);
        ctx.fillStyle=shadec(it.hue>0.4?'#b84a32':'#9c5a38',amb);
        ctx.beginPath(); ctx.moveTo(-w*0.62*s,-h*s); ctx.lineTo(w*0.62*s,-h*s); ctx.lineTo(0,-h*1.55*s); ctx.closePath(); ctx.fill();
        ctx.fillStyle=lit?'#ffd98a':'#7a94a8';
        for(const ox of [-0.28,0.05,0.32]) ctx.fillRect(ox*w*s,-h*0.68*s,1.7*s,2.3*s);
        if(lit){ ctx.fillStyle='rgba(255,205,110,0.20)'; ctx.beginPath(); ctx.arc(0,-h*0.5*s,w*0.75*s,0,7); ctx.fill(); }
      } else if(it.kind==='mill'){
        const h=30;
        ctx.fillStyle=shadec('#efe3c8',amb);
        ctx.beginPath(); ctx.moveTo(-5.5*s,0); ctx.lineTo(5.5*s,0); ctx.lineTo(3.4*s,-h*s); ctx.lineTo(-3.4*s,-h*s); ctx.closePath(); ctx.fill();
        ctx.fillStyle=shadec('#b84a32',amb);
        ctx.beginPath(); ctx.moveTo(-4.6*s,-h*s); ctx.lineTo(4.6*s,-h*s); ctx.lineTo(0,-(h+7)*s); ctx.closePath(); ctx.fill();
        ctx.save(); ctx.translate(0,-(h-2)*s); ctx.rotate(G.t*0.9+it.phase);
        ctx.strokeStyle=shadec('#8a6b48',amb); ctx.lineWidth=Math.max(1,1.1*s);
        for(let k=0;k<4;k++){ ctx.rotate(Math.PI/2);
          ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(0,-17*s); ctx.stroke();
          ctx.fillStyle='rgba(246,238,218,0.92)'; ctx.fillRect(0.6*s,-17*s,4.4*s,13*s); }
        ctx.restore();
        ctx.fillStyle=lit?'#ffd98a':'#7a94a8'; ctx.fillRect(-1.2*s,-13*s,2.4*s,3.2*s);
      } else if(it.kind==='lighthouse'){
        const h=58;
        for(let k=0;k<5;k++){ ctx.fillStyle=shadec(k%2?'#c94f38':'#f4efe2',amb);
          const w0=lerp(9,5.4,k/5), w1=lerp(9,5.4,(k+1)/5);
          ctx.beginPath(); ctx.moveTo(-w0*s,-h*k/5*s); ctx.lineTo(w0*s,-h*k/5*s);
          ctx.lineTo(w1*s,-h*(k+1)/5*s); ctx.lineTo(-w1*s,-h*(k+1)/5*s); ctx.closePath(); ctx.fill(); }
        ctx.fillStyle='#33404f'; ctx.fillRect(-6*s,-(h+7)*s,12*s,7*s);
        ctx.fillStyle='#ffd98a'; ctx.beginPath(); ctx.arc(0,-(h+3.5)*s,3.4*s,0,7); ctx.fill();
        ctx.fillStyle=shadec('#b84a32',amb);
        ctx.beginPath(); ctx.moveTo(-7*s,-(h+7)*s); ctx.lineTo(7*s,-(h+7)*s); ctx.lineTo(0,-(h+15)*s); ctx.closePath(); ctx.fill();
        if(lit){ const a=G.t*0.55, dir=Math.cos(a)>0?1:-1, len=260*s*Math.abs(Math.cos(a));
          const g=ctx.createLinearGradient(0,0,dir*len,0);
          g.addColorStop(0,'rgba(255,225,150,0.40)'); g.addColorStop(1,'rgba(255,225,150,0)');
          ctx.fillStyle=g; ctx.beginPath(); ctx.moveTo(0,-(h+3.5)*s);
          ctx.lineTo(dir*len,-(h+22)*s); ctx.lineTo(dir*len,-(h-15)*s); ctx.closePath(); ctx.fill();
          ctx.fillStyle='rgba(255,217,138,0.30)'; ctx.beginPath(); ctx.arc(0,-(h+3.5)*s,14*s,0,7); ctx.fill(); }
      } else if(it.kind==='shrine'){
        let y=0;
        for(let tier=0;tier<3;tier++){ const w=(34-tier*8), h=11;
          ctx.fillStyle=shadec('#8c4a34',amb); ctx.fillRect(-w/2*s,-(y+h)*s,w*s,h*s);
          ctx.fillStyle=shadec('#33404f',amb);
          ctx.beginPath(); ctx.moveTo(-w*0.66*s,-(y+h)*s); ctx.lineTo(w*0.66*s,-(y+h)*s);
          ctx.lineTo(w*0.3*s,-(y+h+6)*s); ctx.lineTo(-w*0.3*s,-(y+h+6)*s); ctx.closePath(); ctx.fill();
          y+=h+5; }
        ctx.strokeStyle='#ffd98a'; ctx.lineWidth=Math.max(1,0.7*s);
        ctx.beginPath(); ctx.moveTo(0,-y*s); ctx.lineTo(0,-(y+13)*s); ctx.stroke();
        ctx.fillStyle='#ffc65c'; ctx.beginPath(); ctx.arc(0,-(y+15)*s,3*s,0,7); ctx.fill();
        if(lit) for(let i=0;i<14;i++){ const a=i/14*Math.PI*2;
          ctx.fillStyle='rgba(255,180,90,0.9)';
          ctx.beginPath(); ctx.arc(Math.cos(a)*26*s,-(4+Math.sin(a*3+G.t)*1.5)*s,1.5*s,0,7); ctx.fill(); }
      } else if(it.kind==='hangar'){
        ctx.fillStyle=shadec('#7a5b3e',amb); ctx.fillRect(-26*s,-17*s,52*s,17*s);
        ctx.fillStyle=shadec('#4a6b6e',amb);
        ctx.beginPath(); ctx.moveTo(-29*s,-17*s); ctx.lineTo(29*s,-17*s); ctx.lineTo(0,-30*s); ctx.closePath(); ctx.fill();
        ctx.fillStyle='#2c2620'; ctx.fillRect(-15*s,-14*s,30*s,14*s);
        ctx.fillStyle=lit?'#ffd98a':'#9db4c4'; ctx.fillRect(-23*s,-12*s,5*s,5*s); ctx.fillRect(18*s,-12*s,5*s,5*s);
      } else if(it.kind==='tower'){
        ctx.fillStyle=shadec('#e8dcc0',amb); ctx.fillRect(-5*s,-34*s,10*s,34*s);
        ctx.fillStyle='#33404f'; ctx.fillRect(-8*s,-42*s,16*s,8*s);
        ctx.fillStyle=lit?'#ffd98a':'#bfe3f2'; ctx.fillRect(-7*s,-41*s,14*s,6*s);
        ctx.fillStyle=shadec('#b84a32',amb);
        ctx.beginPath(); ctx.moveTo(-9*s,-42*s); ctx.lineTo(9*s,-42*s); ctx.lineTo(0,-50*s); ctx.closePath(); ctx.fill();
      } else if(it.kind==='boat'){
        const bob=Math.sin(G.t*1.6+it.x)*0.5;
        ctx.translate(0,bob*s);
        ctx.fillStyle=shadec(it.hue>0.5?'#8c4a34':'#5d6e7a',amb);
        ctx.beginPath(); ctx.moveTo(-9*it.s*s,0); ctx.lineTo(9*it.s*s,0); ctx.lineTo(6*it.s*s,3.4*s); ctx.lineTo(-6*it.s*s,3.4*s); ctx.closePath(); ctx.fill();
        ctx.strokeStyle='#6b543a'; ctx.lineWidth=Math.max(1,0.7*s);
        ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(0,-15*it.s*s); ctx.stroke();
        ctx.fillStyle='rgba(250,244,226,0.95)';
        ctx.beginPath(); ctx.moveTo(0,-15*it.s*s); ctx.lineTo(0,-2*s); ctx.lineTo(8*it.s*s,-2*s); ctx.closePath(); ctx.fill();
      } else if(it.kind==='rock'){
        ctx.fillStyle=shadec('#7d7a72',amb);
        ctx.beginPath(); ctx.moveTo(-7*it.s*s,0); ctx.lineTo(-3*it.s*s,-6*it.s*s);
        ctx.lineTo(3*it.s*s,-8*it.s*s); ctx.lineTo(8*it.s*s,0); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
    // Balloons & birds
    for(const b of G.balloons){
      const pr=this.project(b.x,b.y+Math.sin(G.t*0.7+b.phase)*6,b.z); if(!pr||pr.behind) continue;
      const s=pr.scale, cols=[['#d94f30','#f3e5c3'],['#1f7a7d','#ffd98a'],['#5b3a8c','#f3e5c3']][Math.floor(b.hue*3)%3];
      ctx.save(); ctx.translate(pr.x,pr.y);
      for(let k=0;k<6;k++){ ctx.fillStyle=cols[k%2];
        ctx.beginPath(); ctx.ellipse(0,0,13*s,16*s,0,Math.PI*(0.5+k/6),Math.PI*(0.5+(k+1)/6)); ctx.lineTo(0,0); ctx.fill(); }
      ctx.strokeStyle='#6b543a'; ctx.lineWidth=Math.max(1,0.5*s);
      ctx.beginPath(); ctx.moveTo(-6*s,13*s); ctx.lineTo(-3.4*s,20*s); ctx.moveTo(6*s,13*s); ctx.lineTo(3.4*s,20*s); ctx.stroke();
      ctx.fillStyle='#8a6b48'; ctx.fillRect(-3.8*s,20*s,7.6*s,5*s);
      if(lit){ ctx.fillStyle='#ffc65c'; ctx.beginPath(); ctx.arc(0,17*s,1.8*s,0,7); ctx.fill(); }
      ctx.restore();
    }
    ctx.strokeStyle=G.timeOfDay==='night'?'rgba(200,215,240,0.8)':'rgba(40,55,70,0.85)';
    ctx.lineWidth=2; ctx.lineCap='round';
    for(const fl of G.birds){
      for(let i=0;i<fl.n;i++){
        const ox=(i%4-1.5)*16, oz=Math.floor(i/4)*18;
        const bx=fl.x+ox*Math.cos(fl.heading)-oz*Math.sin(fl.heading);
        const bz=fl.z-ox*Math.sin(fl.heading)-oz*Math.cos(fl.heading);
        const pr=this.project(bx,fl.y+Math.sin(G.t*2+i)*2,bz); if(!pr||pr.behind) continue;
        const w=clamp(pr.scale*4.4,2,15), flap=Math.sin(G.t*9+fl.phase+i)*w*0.55;
        ctx.beginPath(); ctx.moveTo(pr.x-w,pr.y-flap); ctx.quadraticCurveTo(pr.x,pr.y+w*0.24,pr.x+w,pr.y-flap); ctx.stroke();
      }
    }
  }
  drawClouds(G,pal){
    const {ctx}=this;
    const list=G.clouds.map(c=>({c,pr:this.project(c.x,c.y,c.z)}))
      .filter(o=>o.pr&&!o.pr.behind&&o.pr.cz<5200).sort((a,b)=>b.pr.cz-a.pr.cz);
    for(const {c,pr} of list){
      const s=pr.scale*c.s*0.72;
      if(s<8) continue;
      const alpha=clamp(0.68-pr.cz/5200,0.06,0.40)*(G.weather==='storm'?1.15:0.85);
      ctx.save(); ctx.translate(pr.x,pr.y);
      for(let i=0;i<c.puffs;i++){
        const ox=(hash2(c.seed,i)-0.5)*s*1.7, oy=(hash2(c.seed,i+40)-0.5)*s*0.34;
        const r=s*(0.30+hash2(c.seed,i+80)*0.30);
        const g=ctx.createRadialGradient(ox,oy-r*0.3,0,ox,oy,r);
        const top=G.weather==='storm'?'#5a6474':G.timeOfDay==='night'?'#33456b':G.timeOfDay==='dusk'?'#f2b48f':G.timeOfDay==='dawn'?'#f7d9b8':'#ffffff';
        const bot=G.weather==='storm'?'#39414f':G.timeOfDay==='night'?'#1d2c4a':G.timeOfDay==='dusk'?'#b97a86':'#d9e8f0';
        g.addColorStop(0,top); g.addColorStop(1,bot+'00');
        ctx.globalAlpha=alpha; ctx.fillStyle=g;
        ctx.beginPath(); ctx.ellipse(ox,oy,r*1.75,r*0.62,0,0,7); ctx.fill();
      }
      ctx.restore();
    }
    ctx.globalAlpha=1;
  }
  drawParticles(G){
    const {ctx}=this;
    for(const pt of G.particles){
      const pr=this.project(pt.x,pt.y,pt.z); if(!pr||pr.behind) continue;
      ctx.globalAlpha=clamp(pt.life/pt.maxLife,0,1)*0.85;
      ctx.fillStyle=pt.col;
      ctx.beginPath(); ctx.arc(pr.x,pr.y,clamp(pr.scale*pt.size,0.8,16),0,7); ctx.fill();
    }
    ctx.globalAlpha=1;
  }
  drawPlaneShadow(G){
    const p=G.plane, gy=Math.max(terrainHeight(p.x,p.z),0);
    const pr=this.project(p.x,gy+0.4,p.z); if(!pr||pr.behind) return;
    const hgt=p.y-gy, a=clamp(0.42-hgt/700,0,0.42); if(a<=0.01) return;
    const {ctx}=this; ctx.fillStyle=`rgba(10,18,28,${a})`;
    ctx.beginPath(); ctx.ellipse(pr.x,pr.y,clamp(pr.scale*15,4,120),clamp(pr.scale*4.4,1.5,34),0,0,7); ctx.fill();
  }
  drawPlane(G){
    const {ctx,W,H}=this; const p=G.plane, skin=G.skin;
    const pr=this.project(p.x,p.y,p.z); if(!pr||pr.behind) return;
    const s=clamp(pr.scale*0.44,0.3,15);
    ctx.save(); ctx.translate(pr.x,pr.y);
    ctx.rotate(-p.roll*0.82);
    const pitchOff=clamp(-p.pitch*22,-14,14); ctx.translate(0,pitchOff*s*0.14);
    // Lantern glow beneath
    const glow=ctx.createRadialGradient(0,4.6*s,0,0,4.6*s,17*s);
    glow.addColorStop(0,'rgba(255,196,92,0.55)'); glow.addColorStop(1,'rgba(255,196,92,0)');
    ctx.fillStyle=glow; ctx.beginPath(); ctx.arc(0,4.6*s,17*s,0,7); ctx.fill();
    // Tail
    ctx.fillStyle=skin.wing;
    ctx.beginPath(); ctx.moveTo(-1.4*s,-0.6*s); ctx.lineTo(-8.6*s,2.6*s); ctx.lineTo(-9.6*s,5.2*s); ctx.lineTo(-1.2*s,2.2*s); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(1.4*s,-0.6*s); ctx.lineTo(8.6*s,2.6*s); ctx.lineTo(9.6*s,5.2*s); ctx.lineTo(1.2*s,2.2*s); ctx.closePath(); ctx.fill();
    ctx.fillStyle=skin.accent;
    ctx.beginPath(); ctx.moveTo(0,-2.6*s); ctx.lineTo(0.2*s,3.4*s); ctx.lineTo(3.4*s,5.6*s); ctx.lineTo(3.8*s,1.2*s); ctx.closePath(); ctx.fill();
    // Main wings (swept, checkered tips)
    for(const dir of [-1,1]){
      const wg=ctx.createLinearGradient(0,0,dir*21*s,0);
      wg.addColorStop(0,skin.wing); wg.addColorStop(0.72,skin.wing); wg.addColorStop(1,skin.wing2);
      ctx.fillStyle=wg;
      ctx.beginPath();
      ctx.moveTo(dir*1.6*s,-1.9*s); ctx.lineTo(dir*21*s,3.4*s); ctx.lineTo(dir*21.6*s,5.4*s);
      ctx.lineTo(dir*2.2*s,2.4*s); ctx.closePath(); ctx.fill();
      ctx.strokeStyle='rgba(30,40,50,0.35)'; ctx.lineWidth=Math.max(1,0.28*s); ctx.stroke();
      // checkers at tip
      ctx.fillStyle=skin.accent;
      for(let k=0;k<3;k++) if(k%2===0) ctx.fillRect(dir*(16.4+k*1.7)*s-(dir<0?1.7*s:0),(2.2+k*0.55)*s,1.7*s,1.5*s);
      // wingtip lantern
      ctx.fillStyle='#ffc65c'; ctx.beginPath(); ctx.arc(dir*21.2*s,4.6*s,0.85*s,0,7); ctx.fill();
    }
    // Fuselage
    const fg=ctx.createLinearGradient(0,-4*s,0,4*s);
    fg.addColorStop(0,'#fff6e0'); fg.addColorStop(0.5,skin.body); fg.addColorStop(1,shadec(skin.body.startsWith('#')?skin.body:'#cccccc',0.72));
    ctx.fillStyle=fg;
    ctx.beginPath(); ctx.ellipse(0,0.4*s,3.1*s,5.6*s,0,0,7); ctx.fill();
    ctx.strokeStyle='rgba(60,45,30,0.4)'; ctx.lineWidth=Math.max(1,0.3*s); ctx.stroke();
    // Parcel rack + parcel
    if(G.cargo>0){ ctx.fillStyle='#c98d54'; ctx.fillRect(-2.2*s,2.6*s,4.4*s,3*s);
      ctx.strokeStyle='#7a4b22'; ctx.strokeRect(-2.2*s,2.6*s,4.4*s,3*s); }
    // Cockpit + pilot + scarf
    ctx.fillStyle='#9fd4e8'; ctx.beginPath(); ctx.ellipse(0,-2.2*s,2.1*s,2.7*s,0,0,7); ctx.fill();
    ctx.fillStyle='#f2c49b'; ctx.beginPath(); ctx.arc(0,-2.9*s,1.35*s,0,7); ctx.fill();
    ctx.fillStyle='#2e7d86'; ctx.beginPath(); ctx.arc(0,-3.35*s,1.45*s,Math.PI,0); ctx.fill();
    ctx.fillStyle='#22303e'; ctx.beginPath(); ctx.arc(-0.62*s,-3.05*s,0.52*s,0,7); ctx.arc(0.62*s,-3.05*s,0.52*s,0,7); ctx.fill();
    const flutter=Math.sin(G.t*13)*0.7+Math.sin(G.t*7.3)*0.4;
    ctx.strokeStyle='#d94f30'; ctx.lineWidth=0.8*s; ctx.lineCap='round';
    ctx.beginPath(); ctx.moveTo(0.8*s,-1.9*s);
    ctx.quadraticCurveTo(2.6*s,(0.6+flutter)*s,4.4*s,(3.4+flutter*1.2)*s); ctx.stroke();
    ctx.lineWidth=0.55*s; ctx.beginPath(); ctx.moveTo(0.8*s,-1.7*s);
    ctx.quadraticCurveTo(2*s,(1.2-flutter)*s,3.2*s,(4.1-flutter)*s); ctx.stroke();
    // Prop blur at nose (top of frame in chase view)
    ctx.save(); ctx.translate(0,-5.9*s); ctx.rotate(G.t*(6+p.throttle*46));
    ctx.fillStyle='rgba(90,70,50,0.55)';
    ctx.beginPath(); ctx.ellipse(0,0,4.2*s,0.6*s,0,0,7); ctx.fill();
    ctx.restore();
    ctx.fillStyle='#8a6b48'; ctx.beginPath(); ctx.arc(0,-5.9*s,1.05*s,0,7); ctx.fill();
    // The great lantern slung below
    ctx.strokeStyle='#6b543a'; ctx.lineWidth=Math.max(1,0.4*s);
    ctx.beginPath(); ctx.moveTo(-1.8*s,3.4*s); ctx.lineTo(0,5.4*s); ctx.lineTo(1.8*s,3.4*s); ctx.stroke();
    const lg=ctx.createRadialGradient(-0.7*s,6.6*s,0,0,7.4*s,3.1*s);
    lg.addColorStop(0,'#fff3cf'); lg.addColorStop(0.55,'#ffc65c'); lg.addColorStop(1,'#e87a3a');
    ctx.fillStyle=lg; ctx.beginPath(); ctx.ellipse(0,7.4*s,2.55*s,3*s,0,0,7); ctx.fill();
    ctx.strokeStyle='rgba(140,80,30,0.65)'; ctx.lineWidth=Math.max(1,0.32*s);
    for(const k of [-0.62,-0.3,0,0.3,0.62]){ ctx.beginPath();
      ctx.ellipse(0,7.4*s,Math.abs(k)*4.1*s+0.4*s,3*s,0,0,7); ctx.stroke(); }
    // Gear
    if(p.gear>0.05){ ctx.strokeStyle='#3c4652'; ctx.lineWidth=Math.max(1,0.55*s);
      for(const dir of [-1,1]){ ctx.beginPath(); ctx.moveTo(dir*2*s,3*s);
        ctx.lineTo(dir*3.6*s,(3+4.4*p.gear)*s); ctx.stroke();
        ctx.fillStyle='#22282f'; ctx.beginPath(); ctx.arc(dir*3.6*s,(3.6+4.4*p.gear)*s,1.15*s,0,7); ctx.fill(); } }
    ctx.restore();
  }
  drawCockpit(G,pal){
    const {ctx,W,H}=this; const p=G.plane, skin=G.skin;
    // Nose + prop
    ctx.save(); ctx.translate(W/2,H*0.735); ctx.rotate(-p.roll*0.12);
    const ng=ctx.createLinearGradient(0,-90,0,60);
    ng.addColorStop(0,skin.wing); ng.addColorStop(1,shadec(skin.wing,0.6));
    ctx.fillStyle=ng; ctx.beginPath();
    ctx.moveTo(-64,80); ctx.quadraticCurveTo(-40,-58,0,-72); ctx.quadraticCurveTo(40,-58,64,80); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.translate(0,-70); ctx.rotate(G.t*(6+p.throttle*46));
    ctx.fillStyle='rgba(80,62,44,0.34)'; ctx.beginPath(); ctx.ellipse(0,0,112,8,0,0,7); ctx.fill(); ctx.restore();
    ctx.fillStyle='#8a6b48'; ctx.beginPath(); ctx.arc(0,-70,15,0,7); ctx.fill();
    ctx.restore();
    // Dashboard
    const dashY=H*0.735;
    ctx.fillStyle='#2e2620';
    ctx.beginPath(); ctx.moveTo(0,H); ctx.lineTo(0,dashY+54);
    ctx.quadraticCurveTo(W/2,dashY-58,W,dashY+54); ctx.lineTo(W,H); ctx.closePath(); ctx.fill();
    ctx.strokeStyle='#8a6b48'; ctx.lineWidth=5;
    ctx.beginPath(); ctx.moveTo(0,dashY+54); ctx.quadraticCurveTo(W/2,dashY-58,W,dashY+54); ctx.stroke();
    // Gauges: speed, altitude, heading, oil
    const gauges=[
      {x:W/2-252,label:'SPEED km/h',val:p.speed*3.6,max:300},
      {x:W/2-84, label:'ALTITUDE m',val:Math.max(0,p.y),max:800},
      {x:W/2+84, label:'HEADING °',val:((p.heading*180/Math.PI)%360+360)%360,max:360},
      {x:W/2+252,label:'LANTERN OIL',val:G.fuel,max:G.fuelMax},
    ];
    for(const gg of gauges){
      const gy=dashY+58, R=50;
      ctx.fillStyle='#f6ecd4'; ctx.beginPath(); ctx.arc(gg.x,gy,R,0,7); ctx.fill();
      ctx.strokeStyle='#8a6b48'; ctx.lineWidth=5; ctx.stroke();
      ctx.strokeStyle='#5d4630'; ctx.lineWidth=2;
      for(let i=0;i<=10;i++){ const a=Math.PI*0.75+i/10*Math.PI*1.5;
        ctx.beginPath(); ctx.moveTo(gg.x+Math.cos(a)*(R-9),gy+Math.sin(a)*(R-9));
        ctx.lineTo(gg.x+Math.cos(a)*(R-3),gy+Math.sin(a)*(R-3)); ctx.stroke(); }
      const a=Math.PI*0.75+clamp(gg.val/gg.max,0,1)*Math.PI*1.5;
      ctx.strokeStyle='#c0392b'; ctx.lineWidth=4; ctx.lineCap='round';
      ctx.beginPath(); ctx.moveTo(gg.x,gy); ctx.lineTo(gg.x+Math.cos(a)*(R-13),gy+Math.sin(a)*(R-13)); ctx.stroke();
      ctx.fillStyle='#ffd98a'; ctx.font='700 13px system-ui'; ctx.textAlign='center';
      ctx.fillText(gg.label,gg.x,gy+R+20);
      ctx.fillStyle='#33404f'; ctx.font='800 19px system-ui'; ctx.fillText(String(Math.round(gg.val)),gg.x,gy+32);
    }
    // Hanging lantern + photo of the hangar cat
    const sway=Math.sin(G.t*1.7)*10-p.roll*36;
    ctx.strokeStyle='#6b543a'; ctx.lineWidth=2.5;
    ctx.beginPath(); ctx.moveTo(W/2+330,0); ctx.lineTo(W/2+330+sway,74); ctx.stroke();
    const lg=ctx.createRadialGradient(W/2+330+sway,92,0,W/2+330+sway,92,30);
    lg.addColorStop(0,'#fff3cf'); lg.addColorStop(1,'#e87a3a');
    ctx.fillStyle=lg; ctx.beginPath(); ctx.ellipse(W/2+330+sway,92,19,23,0,0,7); ctx.fill();
    ctx.save(); ctx.translate(W/2-338,86); ctx.rotate(-0.06);
    ctx.fillStyle='#fff8ea'; ctx.fillRect(-34,-42,68,84);
    ctx.fillStyle='#f2c49b'; ctx.fillRect(-27,-35,54,54);
    ctx.fillStyle='#e8913a'; ctx.beginPath(); ctx.arc(0,-8,17,0,7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-15,-20); ctx.lineTo(-11,-34); ctx.lineTo(-3,-22); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(15,-20); ctx.lineTo(11,-34); ctx.lineTo(3,-22); ctx.closePath(); ctx.fill();
    ctx.fillStyle='#33404f'; ctx.font='700 10px system-ui'; ctx.textAlign='center'; ctx.fillText('the boss',0,34);
    ctx.restore();
    // Windshield frame
    ctx.strokeStyle='rgba(46,38,32,0.85)'; ctx.lineWidth=11;
    ctx.beginPath(); ctx.moveTo(0,H*0.84); ctx.lineTo(0,0); ctx.lineTo(W,0); ctx.lineTo(W,H*0.84); ctx.stroke();
    ctx.lineWidth=7; ctx.beginPath(); ctx.moveTo(W*0.16,H*0.84); ctx.lineTo(W*0.30,0);
    ctx.moveTo(W*0.84,H*0.84); ctx.lineTo(W*0.70,0); ctx.stroke();
  }
  drawWeather(G){
    const {ctx,W,H}=this;
    if(G.weather==='storm'||G.weather==='rain'){
      ctx.strokeStyle='rgba(200,225,245,0.55)'; ctx.lineWidth=1.6; ctx.lineCap='round';
      const slant=G.windVec?G.windVec.x*0.7:8;
      ctx.beginPath();
      for(let i=0;i<150;i++){
        const x=(hash2(i,Math.floor(G.t*7))*W+G.t*260)%W;
        const y=(hash2(i,31)*H+G.t*980)%H;
        ctx.moveTo(x,y); ctx.lineTo(x+slant,y+17);
      }
      ctx.stroke();
      ctx.fillStyle='rgba(30,40,60,0.16)'; ctx.fillRect(0,0,W,H);
    } else if(G.weather==='snow'){
      ctx.fillStyle='rgba(255,255,255,0.9)';
      for(let i=0;i<170;i++){
        const x=(hash2(i,5)*W+Math.sin(G.t+i)*26+G.t*34)%W;
        const y=(hash2(i,17)*H+G.t*74)%H;
        ctx.beginPath(); ctx.arc(x,y,1.4+hash2(i,9)*2.2,0,7); ctx.fill();
      }
    } else if(G.timeOfDay==='dusk'){
      // Drifting petals / festival motes in golden light.
      ctx.fillStyle='rgba(255,214,170,0.75)';
      for(let i=0;i<46;i++){
        const x=(hash2(i,21)*W+G.t*(22+hash2(i,4)*30))%W;
        const y=(hash2(i,27)*H+Math.sin(G.t*1.4+i)*22+G.t*12)%H;
        ctx.beginPath(); ctx.ellipse(x,y,3.2,1.9,G.t+i,0,7); ctx.fill();
      }
    }
    // Speed streaks
    if(G.plane.speed>52&&!G.plane.onGround){
      ctx.strokeStyle='rgba(255,255,255,0.35)'; ctx.lineWidth=2;
      for(let i=0;i<22;i++){
        const a=hash2(i,Math.floor(G.t*9))*Math.PI*2, r0=H*(0.34+hash2(i,3)*0.2);
        const x=W/2+Math.cos(a)*r0, y=H/2+Math.sin(a)*r0*0.72;
        ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x+Math.cos(a)*34,y+Math.sin(a)*24); ctx.stroke();
      }
    }
  }
}

function dist2(x1,z1,x2,z2){ const dx=x1-x2,dz=z1-z2; return dx*dx+dz*dz; }

// Pre-rendered parchment minimap of the whole bay.
export function makeMinimap(size=440){
  const cv=document.createElement('canvas'); cv.width=size; cv.height=size;
  const ctx=cv.getContext('2d'); const RANGE=3600, step=6;
  for(let py=0;py<size;py+=step) for(let px=0;px<size;px+=step){
    const x=(px/size*2-1)*RANGE, z=(1-py/size*2)*RANGE;
    const h=terrainHeight(x,z);
    ctx.fillStyle= h<0.5 ? (h<-12?'#1b6d8c':'#2f96ad')
      : h<14?'#a8c46a':h<60?'#6da354':h<130?'#4c7f4c':h<210?'#7d8464':'#b5ab98';
    ctx.fillRect(px,py,step,step);
  }
  ctx.strokeStyle='rgba(255,243,214,0.5)'; ctx.lineWidth=2; ctx.strokeRect(1,1,size-2,size-2);
  return { canvas:cv, range:RANGE,
    toMap(x,z){ return [ (x/RANGE*0.5+0.5)*size, (0.5-z/RANGE*0.5)*size ]; } };
}
export { PLACES };
