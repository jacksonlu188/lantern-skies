# Lantern Skies · 灯屿信使

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/jacksonlu188/lantern-skies/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/jacksonlu188/lantern-skies/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

Entered in the make.fun bounty [Make the best flight game](https://make.fun/bounty/best-flight-game-20261219-1200).

**You are the courier of Aurel Bay.** Your lantern-powered glider carries tea,
letters, festival flour and storm medicine between eight islands — threading
golden rings, riding thermals, dropping parcels by parachute and landing by
lantern light.

## Modes

- **Campaign 战役** — 8 story missions: dawn training, lighthouse tea run,
  windmill flour, dusk letters, the high post over Pine Peak, Lantern
  Festival night, a storm diversion, and the grand tour of the whole bay
- **Free Flight** — pick your hour (dawn / day / dusk / night) and weather
  (clear, breeze, rain, storm, snow); land anywhere to refuel and repair
- **Ring Race** — 12 seeded rings against the clock
- **Daily Route** — one seeded route for everyone, today
- **Storm Endless** — survive an escalating squall, chasing oil and stamps

## Flying

A real little flight model: throttle, bank-to-turn, stall with warning,
flaps, retractable gear, air brake, wind and gusts, thermals over the peaks
(marked by spiral motes), fuel (lantern oil), hull damage and graded landings
— Feather 🪶 to Bouncy. Parcel drops drift with the wind under a parachute;
lead your target. Combos reward rings, dead-centre threads, wave-skimming,
balloon near-misses and bullseye drops.

- `Shift`/`Ctrl` throttle · `W`/`S` climb/sink · `A`/`D` bank · `Q`/`E` rudder
- `G` gear · `F` flaps · `B` brake · `X` drop parcel · `C` camera
  (chase / cockpit with working gauges / orbit) · `Esc` pause · `M` mute
- Optional mouse steering and touch buttons; invert-pitch setting included

## The bay

A hand-written software-3D renderer on Canvas2D — perspective-projected
terrain mesh with slope lighting and fog, billboard villages with lit
windows, nine turning windmills, a lighthouse with a rotating beam, the
Lantern Shrine, boats, balloons, bird flocks and drifting clouds — over
painted key art for the title and hangar. HUD carries compass tape, speed,
altitude, climb, throttle, gear/flaps, wind, oil/hull/cargo bars, an
objective marker and a parchment minimap. Hangar skins (5), upgrades
(brass engine, long wings, oak hull, big lantern, stamp magnet), 18
achievements, a bay guide and persistent progress in localStorage.
Fully synthesised WebAudio: engine, wind, chimes, thunder and a pentatonic
music loop — zero audio files, zero dependencies, works offline.

## Run

```sh
node serve.ts        # then open http://localhost:8080
```

`?shot=dusk|cockpit|night|storm|runway|hangar|title` stages deterministic
screenshots. MIT licensed. Original art, names and code.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
