# Leeward Squadron

A 3D Pacific air combat game for the browser, seen from behind your aircraft and set in 1943. Fly a US Navy fighter over open ocean, volcanic islands, fog and storm fronts, against Japanese fighters, bombers and warships.

**Play:** https://alexvictoor.github.io/leeward-squadron/

It works on computers and phones, and can be installed to play offline.

## Controls

| Action | Computer | Phone |
|---|---|---|
| Bank, climb and dive | Mouse, arrows or WASD | Tilt the phone, or drag |
| Guns | Click or Space | Automatic |
| Bomb ships | Right click, Shift or F | Bomb button |
| Barrel roll out of danger | E | Roll button |
| Pause | P | Pause button |

Guns are led on to the target you point near. Mountains are solid, so climb over or steer around them. The menu can invert pitch. On a phone, the Screen button in the menu locks the game to portrait or landscape. Gamepads work too. To install on Android, tap Install in the menu. On iPhone, open the page in Safari, tap Share, then Add to Home Screen.

## How the scenery works

- **Islands** are generated at start-up from ridged Perlin noise, then eroded by simulated rainfall. Sea and land shaders read the same height maps, which gives lagoons, surf and mountain shadows.
- **Clouds** are volumetric: a shader marches through tiling 3D noise and lights each sample towards the sun. Tall peaks reach up into them, and they shade the sea and land below.
- **Fog** pools at sea level and thins with height, summed along each line of sight. Distant haze takes its colour from the sky at the horizon.

## Development

You need Node 22.18 or later.

```sh
npm install
npm run dev           # play while you edit
npm run test:watch    # run the tests on every change
npm run build         # check types, run the tests, and build into dist/
npm run test:browser  # play the built game in Chrome: controls, tilt, screen direction and offline
```

Every push runs the type check and the tests. Pushes to `main` are then built and published, which also updates installed copies.

The rules know nothing about drawing. They change plain data and announce events, and the view follows.

| Folder | Contents |
|---|---|
| `src/land` | Noise, island shapes, erosion, and where islands stand |
| `src/game` | The rules: flying, shooting, scoring, enemies, bosses and sectors |
| `src/input` | Keys, mouse, touch, tilt, gamepad and screen direction |
| `src/view` | Drawing with three.js, sound and readouts |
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
