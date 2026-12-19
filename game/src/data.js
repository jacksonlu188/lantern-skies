// Lantern Skies · 灯屿信使 — data: places, missions, skins, upgrades, achievements.
// Aurel Bay is an original archipelago: a lantern-powered courier glider carries
// parcels, letters and festival light between its islands.

export const PLACES = [
  { id:'port',    name:'Aurel Port',        zh:'奥雷尔港',   x:0,     z:0,     kind:'runway', blurb:'Home strip. Hangar, oil, repairs and the cat who supervises both.' },
  { id:'light',   name:'Beacon Isle',       zh:'灯塔屿',     x:1150,  z:1500,  kind:'lighthouse', blurb:'The great lighthouse; its keeper orders tea by glider, weekly.' },
  { id:'mills',   name:'Windmill Terraces', zh:'风车梯田',   x:-1500, z:1100,  kind:'mills', blurb:'Nine mills grind festival flour. Mind the blades on approach.' },
  { id:'coral',   name:'Coral Village',     zh:'珊瑚村',     x:1650,  z:-650,  kind:'village', blurb:'Red roofs, warm windows, and a harbour that smells of oranges.' },
  { id:'pine',    name:'Pine Peak',         zh:'松峰',       x:-1250, z:-1450, kind:'peak', blurb:'The highest ground in the bay. Thermals love it here.' },
  { id:'shrine',  name:'Lantern Shrine',    zh:'灯龛',       x:350,   z:2550,  kind:'shrine', blurb:'A thousand paper lanterns, relit every dusk by courier.' },
  { id:'strip2',  name:'Gullwing Strip',    zh:'鸥翼跑道',   x:-2350, z:-250,  kind:'runway', blurb:'A short grass strip for brave landings and quick refuels.' },
  { id:'strip3',  name:'Ember Cay Strip',   zh:'余烬礁跑道', x:2450,  z:1250,  kind:'runway', blurb:'Sun-baked clay, crosswinds, and the best sunset in the bay.' },
];

export const RUNWAYS = [
  { id:'port',  name:'Aurel Port',     x:0,     z:0,    heading:0,            len:520, wid:46, elev:14 },
  { id:'gull',  name:'Gullwing Strip', x:-2350, z:-250, heading:Math.PI/2,    len:380, wid:36, elev:10 },
  { id:'ember', name:'Ember Cay',      x:2450,  z:1250, heading:-Math.PI/3,   len:400, wid:38, elev:9 },
];

// Mission steps: ring | beacon | drop | land | collect | altitude | survive
// Ring/beacon positions are absolute world coords (x, y=altitude, z).
export const MISSIONS = [
  { id:'m1', name:'First Light', zh:'初光', time:'dawn', weather:'clear', wind:2, par:150, reward:60,
    brief:'Dawn over Aurel Bay. Take off, thread three harbour rings, and bring the glider home. W/S climb & sink, A/D bank, Shift/Ctrl throttle.',
    steps:[ {t:'ring',x:0,y:120,z:650,r:34,label:'Harbour ring 1'},
            {t:'ring',x:420,y:170,z:1150,r:32,label:'Harbour ring 2'},
            {t:'ring',x:-260,y:150,z:700,r:32,label:'Harbour ring 3'},
            {t:'land',runway:'port',label:'Land at Aurel Port'} ] },
  { id:'m2', name:'Tea for the Keeper', zh:'给守塔人的茶', time:'day', weather:'clear', wind:4, par:210, reward:90,
    brief:'The lighthouse keeper is out of tea — an emergency, by her measure. Fly the rings to Beacon Isle, then drop the parcel (X) into the glowing circle.',
    steps:[ {t:'ring',x:500,y:190,z:900,r:30,label:'Bay ring'},
            {t:'ring',x:950,y:230,z:1300,r:28,label:'Beacon approach'},
            {t:'drop',x:1150,z:1500,r:85,label:'Drop the tea parcel (X)'},
            {t:'land',runway:'port',label:'Return & land'} ] },
  { id:'m3', name:'Flour Run', zh:'面粉快线', time:'day', weather:'breeze', wind:7, par:240, reward:120,
    brief:'Festival flour from the Windmill Terraces. Low rings between the mills — watch the blades, ride the gusts, land at Gullwing Strip.',
    steps:[ {t:'ring',x:-700,y:180,z:700,r:28,label:'Terrace ring 1'},
            {t:'ring',x:-1250,y:150,z:1000,r:26,label:'Between the mills'},
            {t:'ring',x:-1650,y:210,z:650,r:26,label:'Terrace ring 3'},
            {t:'beacon',x:-2000,y:170,z:150,r:120,label:'Coast beacon'},
            {t:'land',runway:'gull',label:'Land at Gullwing Strip'} ] },
  { id:'m4', name:'Letters at Dusk', zh:'黄昏信件', time:'dusk', weather:'clear', wind:5, par:260, reward:150,
    brief:'Golden hour over Coral Village. Collect 6 floating stamps on your way through the dusk rings, then land before dark.',
    steps:[ {t:'collect',n:6,label:'Collect 6 stamps'},
            {t:'ring',x:1200,y:200,z:-200,r:28,label:'Dusk ring 1'},
            {t:'ring',x:1650,y:240,z:-650,r:26,label:'Over Coral Village'},
            {t:'ring',x:900,y:190,z:-450,r:26,label:'Dusk ring 3'},
            {t:'land',runway:'port',label:'Land at Aurel Port'} ] },
  { id:'m5', name:'The High Post', zh:'高空邮路', time:'day', weather:'breeze', wind:8, par:280, reward:180,
    brief:'Pine Peak weather station needs its post. Climb to 520 m, ride a thermal if you can find one, thread the summit rings.',
    steps:[ {t:'altitude',y:520,label:'Climb to 520 m'},
            {t:'ring',x:-1050,y:430,z:-1150,r:28,label:'Summit ring 1'},
            {t:'ring',x:-1400,y:480,z:-1550,r:26,label:'Summit ring 2'},
            {t:'drop',x:-1250,z:-1450,r:95,label:'Drop the post (X)'},
            {t:'land',runway:'port',label:'Return & land'} ] },
  { id:'m6', name:'Lantern Festival', zh:'灯会之夜', time:'night', weather:'clear', wind:4, par:300, reward:220,
    brief:'Festival night. Your lantern is the brightest thing in the sky. Light the shrine rings in order and bring the last flame home.',
    steps:[ {t:'ring',x:200,y:220,z:1200,r:30,label:'Festival ring 1'},
            {t:'ring',x:350,y:300,z:2000,r:28,label:'Festival ring 2'},
            {t:'ring',x:350,y:340,z:2550,r:26,label:'Over the Lantern Shrine'},
            {t:'ring',x:-150,y:260,z:1500,r:28,label:'Festival ring 4'},
            {t:'land',runway:'port',label:'Land by lantern light'} ] },
  { id:'m7', name:'Storm Post', zh:'风暴邮差', time:'dusk', weather:'storm', wind:16, par:300, reward:280,
    brief:'A storm is chewing the bay and Coral Village still needs its medicine. Gusts, rain, lightning — fly gentle, land softer.',
    steps:[ {t:'ring',x:700,y:230,z:250,r:32,label:'Storm ring 1'},
            {t:'ring',x:1300,y:260,z:-350,r:30,label:'Storm ring 2'},
            {t:'drop',x:1650,z:-650,r:110,label:'Drop the medicine (X)'},
            {t:'land',runway:'ember',label:'Divert: land at Ember Cay'} ] },
  { id:'m8', name:'The Longest Evening', zh:'最长的黄昏', time:'dusk', weather:'breeze', wind:9, par:420, reward:400,
    brief:'The grand tour: every corner of Aurel Bay in one golden flight. Eight rings, one parcel, one perfect landing to finish.',
    steps:[ {t:'ring',x:600,y:220,z:1000,r:28,label:'Tour 1 · Beacon road'},
            {t:'ring',x:1150,y:300,z:1500,r:26,label:'Tour 2 · Lighthouse'},
            {t:'ring',x:350,y:360,z:2550,r:26,label:'Tour 3 · Shrine'},
            {t:'ring',x:-900,y:320,z:1600,r:26,label:'Tour 4 · High terraces'},
            {t:'ring',x:-1500,y:240,z:1100,r:26,label:'Tour 5 · Windmills'},
            {t:'ring',x:-1250,y:460,z:-1450,r:26,label:'Tour 6 · Pine Peak'},
            {t:'ring',x:900,y:240,z:-900,r:26,label:'Tour 7 · South sea'},
            {t:'ring',x:1650,y:260,z:-650,r:26,label:'Tour 8 · Coral Village'},
            {t:'land',runway:'port',label:'The perfect landing'} ] },
];

export const SKINS = [
  { id:'teal',   name:'Harbour Teal',  zh:'港湾青', wing:'#1f7a7d', wing2:'#f3e5c3', body:'#e8dcc0', accent:'#d94f30', cost:0 },
  { id:'ember',  name:'Ember Cay',     zh:'余烬红', wing:'#b03a2e', wing2:'#f6d8a8', body:'#f0e2c8', accent:'#1f7a7d', cost:150 },
  { id:'plum',   name:'Festival Plum', zh:'灯会紫', wing:'#5b3a8c', wing2:'#ffd98a', body:'#e9ddf2', accent:'#ff9f43', cost:300 },
  { id:'mint',   name:'Mint Post',     zh:'薄荷邮差', wing:'#2e9e6b', wing2:'#fff3d6', body:'#eef6e4', accent:'#e2543e', cost:450 },
  { id:'night',  name:'Night Courier', zh:'夜航者', wing:'#22304d', wing2:'#ffd98a', body:'#39496b', accent:'#ffc65c', cost:700 },
];

export const UPGRADES = [
  { id:'engine', name:'Brass Engine', zh:'黄铜引擎', max:3, base:120, desc:'+12% thrust & top speed per level' },
  { id:'wing',   name:'Long Wings',   zh:'长翼',     max:3, base:100, desc:'Lower stall speed, gentler sink' },
  { id:'hull',   name:'Oak Hull',     zh:'橡木机身', max:3, base:100, desc:'+35 hull per level, harder landings forgiven' },
  { id:'tank',   name:'Big Lantern',  zh:'大灯笼',   max:3, base:90,  desc:'+40% lantern oil per level' },
  { id:'magnet', name:'Stamp Magnet', zh:'邮票磁石', max:3, base:80,  desc:'Stamps & oil drift toward you from farther' },
];

export const ACHIEVEMENTS = [
  { id:'first',    name:'First Light',      desc:'Complete your first mission' },
  { id:'rings10',  name:'Ring Threader',    desc:'Thread 10 rings' },
  { id:'rings50',  name:'Hoop Master',      desc:'Thread 50 rings' },
  { id:'perfect',  name:'Dead Centre',      desc:'Thread a ring within 4 m of centre' },
  { id:'smooth',   name:'Feather Landing',  desc:'Land with a Feather grade' },
  { id:'high',     name:'Thin Air',         desc:'Reach 600 m altitude' },
  { id:'thermal',  name:'Thermal Rider',    desc:'Gain 60 m in one thermal' },
  { id:'skim',     name:'Wave Skimmer',     desc:'Fly below 12 m over water at speed' },
  { id:'drop',     name:'Parcel Post',      desc:'Land a parcel drop in the circle' },
  { id:'bullseye', name:'Bullseye',         desc:'Drop a parcel within 15 m of centre' },
  { id:'night',    name:'Night Courier',    desc:'Complete the Lantern Festival' },
  { id:'storm',    name:'Storm Post',       desc:'Complete Storm Post' },
  { id:'tour',     name:'Grand Tour',       desc:'Complete The Longest Evening' },
  { id:'stamps',   name:'Stamp Collector',  desc:'Collect 40 stamps in total' },
  { id:'combo',    name:'On a Roll',        desc:'Reach a ×5 combo' },
  { id:'distance', name:'Bay Regular',      desc:'Fly 50 km in total' },
  { id:'race',     name:'Ring Racer',       desc:'Finish a Ring Race' },
  { id:'daily',    name:'Daily Post',       desc:'Finish a Daily Route' },
];

export const TIMES = {
  dawn:  { label:'Dawn',  sky:['#2e4a7a','#7fb0d8','#f7c98b','#ffe3b3'], fog:'#f2c99a', sun:0.16, sunCol:'#ffd9a0', amb:0.82, stars:0.25 },
  day:   { label:'Day',   sky:['#2f7fc4','#79bfe8','#cfeef7','#eefaf2'], fog:'#cfe8ef', sun:0.72, sunCol:'#fff3cf', amb:1.0,  stars:0 },
  dusk:  { label:'Dusk',  sky:['#2b2f5e','#7a4a7e','#e87a5a','#ffc98a'], fog:'#e8a37e', sun:0.07, sunCol:'#ffb37a', amb:0.78, stars:0.35 },
  night: { label:'Night', sky:['#060d24','#12244d','#27406e','#3d5a80'], fog:'#22385c', sun:-0.4, sunCol:'#e8efff', amb:0.52, stars:1 },
};
