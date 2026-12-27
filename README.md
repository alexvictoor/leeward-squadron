# Leeward Squadron

A 3D air combat game for the browser, seen from behind your aircraft and set in the Second World War. Fly a US Navy fighter through seven campaigns of four missions each: four in the Pacific against Japanese forces, and three in Europe against German ones.

**Play:** https://alexvictoor.github.io/leeward-squadron/

It works on computers and phones, and can be installed to play offline.

## Campaigns

| Campaign | Where | Ends with |
|---|---|---|
| Coral Sea | Atolls, volcanic islands and a typhoon | An aircraft carrier |
| Green Hell | Jungle, rivers, lakes and limestone towers in New Guinea | A heavy bomber |
| Red Desert | Dunes, rocks, table mountains and dust in north-west Australia | An armored train |
| Aleutian Winter | Ice floes, snowfields and northern lights | A battleship |
| French Coast | Chalk cliffs, sea stacks and long beaches on the Channel | A battleship |
| Normandy | Rolling hills with hedgerows, fields and villages with their churches | An armored train |
| Over Germany | Old towns with winding streets, parks, rivers and bridges | A heavy bomber |

- **Missions** ask you to shoot down aircraft, destroy ships or vehicles, get through to the other side, or beat a boss. They open one after another. The next campaign opens once you have won two missions of the one before it. The Pacific and Europe are both open from the start.
- **Safe points** are the two marks on the progress bar. After being shot down you go on from the last one, also on another day.
- **Money** comes from everything you destroy. It is yours once you reach a safe point or win. What you earned since then is lost if you are shot down.
- **Medals** depend on how often you were hit: at most once for gold, three times for silver. They raise the pay.
- **The workshop** sells armor, guns, engines, bomb racks, ailerons and wingmen.
- **After the last mission** you can start another tour against a stronger enemy, with your money and aircraft.

Progress is kept in the browser, on that device only.

## Controls

| Action | Computer | Phone |
|---|---|---|
| Bank, climb and dive | Mouse, arrows or WASD | Tilt the phone, or drag |
| Guns | Click or Space | Automatic |
| Bomb ships and vehicles | Right click, Shift or F | Bomb button |
| Barrel roll out of danger | E | Roll button |
| Pause | P | Pause button |

Guns are led on to the target you point near. Mountains are solid, so climb over or steer around them. The menu can invert pitch. On a phone, the Screen button in the menu locks the game to portrait or landscape. Gamepads work too. To install on Android, tap Install in the menu. On iPhone, open the page in Safari, tap Share, then Add to Home Screen.

## How the scenery works

- **Islands** are generated at start-up from ridged Perlin noise, then eroded by simulated rainfall. Sea and land shaders read the same height maps, which gives lagoons, surf and mountain shadows.
- **Clouds** are volumetric: a shader marches through tiling 3D noise and lights each sample towards the sun. Tall peaks reach up into them, and they shade the sea and land below.
- **Land** in the jungle, desert and snow is one shader that paints the plain and the mountains alike, so that they meet without a seam. Only the plain is flat to fly over: its dunes and hollows are light and shade.
- **The coast** of France is one formula, `coastHeight`, that gives the height at any place along the flight. The rules and the shaders share it, so its cliffs are as solid as they look. The hills of Normandy work the same way, with `hillHeight`.
- **Villages and towns** follow a plan in `settlement.ts` and `town.ts`: winding streets, parks, rivers and bridges. The ground shader has the same formulas. The plan keeps houses off the roads and tall buildings out of the flight path. Houses are scenery: they cannot be hit.
- **Fog** pools at sea level and thins with height, summed along each line of sight. Distant haze takes its colour from the sky at the horizon.

## Development

You need Node 22.18 or later.

```sh
npm install
npm run dev           # play while you edit
npm run test:watch    # run the tests on every change
npm run build         # check types, run the tests, and build into dist/
npm run test:browser  # play the built game in Chrome: controls, tilt, saving, every mission and offline
```

Every push runs the type check and the tests. Pushes to `main` are then built and published, which also updates installed copies.

The rules know nothing about drawing. They change plain data and announce events, and the view follows.

| Folder | Contents |
|---|---|
| `src/land` | Noise, island shapes, erosion, where islands stand, the coast, and the plan of villages and towns |
| `src/game` | The rules: flying, shooting, scoring, enemies and bosses. `missions.ts` lists the campaigns, and `career.ts` has the money and upgrades |
| `src/input` | Keys, mouse, touch, tilt, gamepad and screen direction |
| `src/view` | Drawing with three.js, sound, readouts and the menu |
| `src/main.ts` | Connects the page to all of these |
| `test` | Tests of the rules, and browser tests in `test/browser` |

### How to change the rules

The rules are written with [Canon TDD](https://tidyfirst.substack.com/p/canon-tdd):

1. Add the behaviour to [the test list](docs/test-list.md).
2. Write one test for it and see it fail.
3. Make it pass, along with all the others.
4. Tidy up if that helps, then commit.

## Earlier versions

- `top-down`: the first version, seen from above
- `javascript`: the last version before TypeScript

## Third-party files

- [three.js](https://threejs.org) 0.187.0, MIT
- Barlow and Big Shoulders Display fonts, licences in `public/fonts`
