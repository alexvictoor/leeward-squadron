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

## Earlier version

The first version was seen from above. It is kept under the git tag `top-down`.

## Development

There is no build step. Serve the folder and open it:

```sh
python3 -m http.server
```

| File | Contents |
|---|---|
| `js/main.js` | Game rules, input, camera and HUD |
| `js/world.js` | Sectors, sea, islands, clouds and fog |
| `js/models.js` | Aircraft and ships |
| `js/noise.js` | Noise, textures, island shapes and erosion |
| `js/fx.js` | Particles, gunfire, wakes and rain |
| `js/audio.js` | Synthesised sound and music |

Tilt and offline play need HTTPS or `localhost`.
When you change any file, increase `VERSION` in `sw.js` so installed copies update.

## Third-party files

- [three.js](https://threejs.org) 0.187.0, MIT, in `vendor/three`
- Barlow and Big Shoulders Display fonts, licences in `fonts`
