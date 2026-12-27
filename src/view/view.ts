/* Draws the state of the game, and turns its events into explosions and sound. The rules never depend on this. */
import * as THREE from 'three';
import { bombSight, SECONDS_TO_FALL } from '../game/bombs';
import { campaignOf, missionOf } from '../game/missions';
import { SHELL_RADIUS, SHELL_SECONDS } from '../game/shells';
import { HULLS } from '../game/ships';
import { type Game, type GameEvent, SEA, surface, type Wingman } from '../game/state';
import { type Aircraft, alive, isEnemy, type Ship, type Thing } from '../game/things';
import { clamp, damp, lerp, TAU } from '../math';
import { bombModel, crateModel } from './crates';
import { Flakes, rain, RoundsView, TracersView, wake, wakeTick } from './effects';
import { Explosions } from './explosions';
import { type Model, type ModelName, modelFor, ModelShop, type Silhouette, spin } from './models';
import type { Picture } from './renderer';
import { type Scenery, U } from './scenery';
import { engine, sfx } from './sound';

type Actor = Partial<Model> & {
  /** Under which name it is kept as a spare. */
  name?: string;
  root: THREE.Object3D;
  shadow?: THREE.Mesh;
  wake?: THREE.Mesh;
  inside?: THREE.Object3D;
};
interface Mark {
  group: THREE.Group;
  material: THREE.MeshBasicMaterial;
}

const PALETTE_SECONDS = 5;

export class View {
  private readonly shop = new ModelShop();
  private readonly shadows: Map<ModelName, Silhouette>;
  private readonly explosions: Explosions;
  private readonly rounds: RoundsView;
  private readonly tracers: TracersView;
  private readonly rainfall: ReturnType<typeof rain>;
  private readonly flakes: Flakes;
  private readonly player: Actor;
  private readonly wingmen: Actor[];
  private readonly reticle = aimingMark(0.3);
  private readonly bracket = aimingMark(0.2);
  private readonly sight = aimingMark(0.5);
  /** Models in use, and spare ones by name. Making a model is slow, so they are kept. */
  private readonly actors = new Map<Thing, Actor>();
  private readonly spares = new Map<string, Actor[]>();
  private readonly look = new THREE.Vector3();
  private readonly chase = { x: 0, y: -20, title: 1 };
  private shake = 0;
  private hit = 0;
  private paletteTime = 0;
  private reflectionTime = 0;
  private clear = 0;
  private rainAmount = 0;

  constructor(
    private readonly game: Game,
    private readonly scenery: Scenery,
    private readonly picture: Picture,
    phone: boolean,
    /** Without shaking and rolling, for people who asked their system for less motion. */
    private readonly calm: boolean,
  ) {
    const { air, renderer } = picture;
    this.shadows = this.shop.silhouettes(renderer);
    this.explosions = new Explosions(air, phone);
    this.rounds = new RoundsView(air);
    this.tracers = new TracersView(air);
    this.rainfall = rain(air);
    this.flakes = new Flakes(air);
    this.player = this.createAircraft('player');
    this.wingmen = game.wingmen.map(() => this.createAircraft('player'));
    for (const { root } of this.wingmen) root.scale.setScalar(0.85);
    air.add(
      this.player.root,
      ...this.wingmen.map((w) => w.root),
      this.reticle.group,
      this.bracket.group,
      this.sight.group,
    );
    this.sight.group.rotation.x = -Math.PI / 2;
    this.bracket.group.rotation.z = Math.PI / 4;
    scenery.onLightning = () => sfx.thunder();
  }

  /** Follow the rules after they have moved everything. */
  update(dt: number) {
    const { game } = this,
      { run } = game;
    this.shake = Math.max(0, this.shake - dt * 1.7);
    this.hit = Math.max(0, this.hit - dt * 2);
    this.scenery.update(dt, run.speed, missionOf(run).look);
    for (const event of game.events) this.show(event);
    this.drawThings();
    this.explosions.update(dt, run.speed);
  }

  private show(event: GameEvent) {
    const { explosions, game } = this,
      { plane } = game;
    switch (event.type) {
      case 'guns': {
        const bank = -plane.vx * 0.02;
        for (const side of [1.95, -1.95])
          explosions.fire.put(
            plane.x + side * Math.cos(bank),
            plane.y - 0.3 + side * Math.sin(bank),
            -2.6,
            plane.vx,
            plane.vy,
            -30,
            '#ffd27a',
            1.1,
            0.3,
            0.05,
            1.8,
          );
        return sfx.gun();
      }
      case 'spark':
        return explosions.spark(event.x, event.y, event.z, event.ship);
      case 'dirt':
        return explosions.dirt(event.x, event.y, event.z, event.land);
      case 'muzzle':
        return explosions.muzzle(event.x, event.y, event.z);
      case 'destroyed': {
        const { x, y, z, ship, size } = event;
        this.shake = Math.max(this.shake, { small: 0.12, large: 0.4, boss: 1 }[size]);
        sfx.boom({ small: 0.8, large: 1.5, boss: 2.2 }[size]);
        if (ship) return explosions.surfaceBlast(x, y, z, { small: 1.3, large: 2, boss: 3.4 }[size]);
        return explosions.blast(x, y, z, { small: 1.25, large: 2.1, boss: 3 }[size]);
      }
      case 'crashed': {
        const k = event.large ? 2 : 1;
        return event.land
          ? explosions.surfaceBlast(event.x, event.y, event.z, 1.2 * k)
          : explosions.splash(event.x, event.z, k);
      }
      case 'bombed':
        explosions.surfaceBlast(event.x, event.y, event.z, 1.7, !event.land);
        if (!event.land) explosions.splash(event.x, event.z, 1.3);
        this.shake = Math.max(this.shake, 0.3);
        return sfx.boom(1.3);
      case 'burst':
        explosions.burst(event.x, event.y, event.z);
        return sfx.flak();
      case 'scraped':
        return explosions.scrape(event.x, event.y);
      case 'hurt':
        this.shake = 0.8;
        this.hit = 1;
        explosions.sting(plane.x, plane.y);
        return sfx.hit();
      case 'downed':
        explosions.blast(plane.x, plane.y, 0, 1);
        sfx.boom(1.6);
        return engine(0, 1);
      case 'rolled':
        return sfx.roll();
      case 'dropped':
        return sfx.drop();
      case 'collected':
        return sfx.crate();
      case 'mission':
        this.paletteTime = 0;
        this.rainAmount = missionOf(game.run).look.rain;
        explosions.land = missionOf(game.run).land;
        return this.scenery.settle(missionOf(game.run));
      case 'notice':
      case 'ended':
      case 'finished':
      case 'saved':
        return; /* For the readouts and the menu */
    }
  }

  /* ---------- Models ---------- */

  private createAircraft(name: ModelName): Actor {
    return { ...this.shop.make(name), shadow: this.createShadow(name) };
  }

  private createShadow(name: ModelName): THREE.Mesh | undefined {
    const silhouette = this.shadows.get(name);
    if (!silhouette) return undefined;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), silhouette.material);
    mesh.scale.setScalar(silhouette.size * 1.25);
    mesh.renderOrder = 3;
    this.scenery.add(mesh);
    return mesh;
  }

  private createActor(thing: Thing): Actor {
    switch (thing.kind) {
      case 'aircraft':
        return this.createAircraft(this.modelOf(thing));
      case 'ship': {
        const { length, beam } = HULLS[thing.type],
          model = this.shop.make(this.modelOf(thing)),
          foam = wake(length, beam);
        model.root.add(foam);
        return { ...model, wake: foam };
      }
      case 'crate':
        return { root: crateModel(thing.item) };
      case 'bomb':
        return { root: bombModel() };
      case 'shell':
        return shellRings();
    }
  }

  /** The same part is played by other aircraft and vehicles in Europe. */
  private modelOf({ type }: Aircraft | Ship): ModelName {
    return modelFor(type, campaignOf(this.game.run).theatre);
  }

  private spareName(thing: Thing): string {
    if (thing.kind === 'crate') return `crate ${thing.item}`;
    return isEnemy(thing) ? this.modelOf(thing) : thing.kind;
  }

  private actorFor(thing: Thing): Actor {
    let actor = this.actors.get(thing);
    if (actor) return actor;
    const name = this.spareName(thing);
    actor = this.spares.get(name)?.pop() ?? { ...this.createActor(thing), name };
    this.actors.set(thing, actor);
    if (thing.kind === 'ship') this.scenery.add(actor.root);
    else this.picture.air.add(actor.root);
    if (actor.wake) actor.wake.visible = true;
    return actor;
  }

  private drawThings() {
    const present = new Set(this.game.things);
    for (const [thing, actor] of this.actors) {
      if (present.has(thing)) continue;
      this.actors.delete(thing);
      actor.root.removeFromParent();
      if (actor.shadow) actor.shadow.visible = false;
      const name = actor.name!,
        spares = this.spares.get(name);
      if (spares) spares.push(actor);
      else this.spares.set(name, [actor]);
    }
    for (const thing of this.game.things) this.drawThing(thing, this.actorFor(thing));
    this.rounds.draw(this.game.rounds);
    this.tracers.draw(this.game.tracers);
    this.game.wingmen.forEach((wingman, i) => this.drawWingman(wingman, this.wingmen[i]));
  }

  private drawThing(thing: Thing, actor: Actor) {
    const { root } = actor,
      { x, y, z, t } = thing;
    root.visible = t >= 0;
    if (actor.shadow) actor.shadow.visible = root.visible;
    if (!root.visible) return;
    root.position.set(x, y, z);
    switch (thing.kind) {
      case 'aircraft':
        return this.drawAircraft(thing, actor);
      case 'ship':
        return this.drawShip(thing, actor);
      case 'crate':
        root.rotation.z = Math.sin(t * 1.6) * 0.16;
        return;
      case 'bomb':
        root.rotation.x = -Math.min(t / SECONDS_TO_FALL, 1) * 1.1;
        return;
      case 'shell':
        root.scale.setScalar(SHELL_RADIUS);
        actor.inside!.scale.setScalar(clamp(1 - t / SHELL_SECONDS, 0.01, 1));
    }
  }

  private drawAircraft(e: Aircraft, { root, inner, flash, shadow }: Actor) {
    const { x, y, z, yaw, pitch, bank, spin: spinning } = e;
    if (e.fall !== undefined) {
      root.rotation.set(-Math.min(e.fall * 0.6, 1), yaw + e.fall * spinning * 0.12, 0);
      inner!.rotation.z = bank + e.fall * spinning * 0.8;
      flash!.value = Math.max(0, 0.5 - e.fall * 4);
      this.explosions.trail(x, y, z, e.r > 5 ? 2 : 1);
    } else {
      root.rotation.set(pitch, yaw, 0);
      inner!.rotation.z = bank;
      flash!.value = e.flash;
      if (e.boss ? e.hp < e.boss.full / 2 : e.type === 'bomber' && e.hp < 24)
        this.explosions.smoulder(x, y, z);
    }
    this.castShadow(shadow!, x, z, yaw);
  }

  private drawShip(e: Ship, { root, inner, hull, wake: foam }: Actor) {
    const { x, z, t, yaw, sinking } = e,
      dry = !missionOf(this.game.run).sea,
      large = HULLS[e.type].length > 50;
    let y = dry ? surface(this.game, x, z) : SEA + Math.sin(t * 1.1) * 0.2,
      lean = dry ? 0 : Math.sin(t * 0.9) * 0.02;
    foam!.visible = !dry && sinking === undefined;
    if (dry) {
      /* Vehicles stay where they are and burn */
      if (sinking !== undefined) this.explosions.sinking(e, HULLS[e.type].length, !!e.boss);
      if (sinking !== undefined || e.hp < (e.boss?.full ?? 0) * 0.6) this.explosions.smoulderShip(x, z);
      else if (!large && Math.random() < 0.3) this.explosions.dirt(x, y, z + 4, true);
    } else if (sinking !== undefined) {
      y -= sinking * sinking * (e.boss ? 0.8 : 1.6);
      lean += sinking * 0.1;
      this.explosions.sinking(e, HULLS[e.type].length, !!e.boss);
    } else if (e.hp < (e.boss ? e.boss.full * 0.6 : 26)) this.explosions.smoulderShip(x, z);
    root.position.y = y;
    root.rotation.y = yaw;
    inner!.rotation.z = lean;
    if (dry && sinking !== undefined)
      hull!.emissive.setRGB(0.3, 0.09, 0.02).multiplyScalar(Math.max(0, 1 - sinking / 4));
    else hull!.emissive.setRGB(1, 0.7, 0.45).multiplyScalar(e.flash * 0.12);
  }

  private drawWingman({ x, y, z, bank }: Wingman, { root, inner, shadow }: Actor) {
    root.visible = shadow!.visible = z < 12 && this.game.run.mode !== 'title';
    root.position.set(x, y, z);
    inner!.rotation.z = bank;
    this.castShadow(shadow!, x, z, 0);
  }

  private castShadow(shadow: THREE.Mesh, x: number, z: number, yaw: number) {
    shadow.position.set(x, surface(this.game, x, z) + 0.5, z);
    shadow.rotation.y = yaw;
  }

  /* ---------- Frame ---------- */

  render(dt: number) {
    const { time } = this.game;
    this.blendPalette(dt);
    spin(time);
    wakeTick(time, 0.35 + Math.min(U.uSun.value.g * 0.28, 0.75));
    this.drawPlayer();
    this.drawMarks();
    this.moveCamera(dt);
    this.rainAmount = damp(this.rainAmount, missionOf(this.game.run).look.rain, 1, dt);
    this.rainfall(dt, this.rainAmount, this.picture.camera.position);
    const { snow = 0, dust = 0 } = missionOf(this.game.run).look;
    this.flakes.update(dt, snow, dust, this.picture.camera.position);
    this.picture.render(dt, this.hit);
  }

  /** Take on the colours of a mission. While a large ship is near, clouds and fog make way. */
  private blendPalette(dt: number) {
    const { run } = this.game,
      { look } = missionOf(run),
      want = run.boss?.kind === 'ship' ? 1 : 0;
    this.clear = damp(this.clear, want, 0.8, dt);
    if (this.paletteTime >= PALETTE_SECONDS) {
      if (Math.abs(this.clear - want) > 0.01) this.scenery.blendTo(look, 0.2, this.clear);
      return;
    }
    const jump = this.paletteTime === 0;
    this.paletteTime += dt;
    this.scenery.blendTo(look, jump || this.paletteTime > 4.6 ? 1 : 1 - Math.exp(-1.5 * dt), this.clear);
    this.reflectionTime -= dt;
    if (jump || this.reflectionTime <= 0 || this.paletteTime >= PALETTE_SECONDS) {
      this.picture.refreshReflections();
      this.reflectionTime = 0.9;
    }
    this.picture.matchLight();
  }

  private drawPlayer() {
    const { run, plane, time } = this.game,
      { smoke, fire } = this.explosions;
    const { root, inner, shadow } = this.player,
      falling = plane.fall;
    const playing = run.mode === 'play';
    /* Blinks while nothing can hurt it */
    root.visible = !(playing && run.safe > 0 && run.safe < 1.8 && Math.sin(time * 42) > 0.4);
    if (falling !== undefined) {
      const z = -falling * 14,
        y = Math.max(plane.y - 13 * falling * falling, surface(this.game, plane.x, z));
      root.position.set(plane.x, y, z);
      root.rotation.set(-Math.min(falling * 0.4, 0.7), falling * 0.5, 0);
      inner!.rotation.z = falling * 3.4;
      smoke.put(plane.x, y, z, 0, 3, 0, '#1d1a19', 2, 7, 1.4, 0.7);
      fire.put(plane.x, y, z, Math.random() * 4 - 2, 3, Math.random() * 4 - 2, '#ff8a2a', 3, 1, 0.3, 1.5);
    } else {
      const angle = run.roll > 0 ? (1 - run.roll) * TAU * run.rollDir : 0;
      root.position.set(
        plane.x + Math.sin(angle) * 2.6,
        plane.y + Math.sin(time * 2) * 0.12 + (1 - Math.cos(angle)) * 1.8,
        0,
      );
      root.rotation.set(plane.vy * 0.0125, -plane.vx * 0.0065, 0);
      inner!.rotation.z = -plane.vx * 0.0175 - angle;
    }
    shadow!.visible = root.visible;
    this.castShadow(shadow!, root.position.x, root.position.z, 0);
    if (playing && run.armor < 3 && Math.random() < 0.5)
      smoke.put(
        plane.x + 0.5,
        plane.y - 0.3,
        3,
        Math.random() * 2 - 1,
        0,
        -40,
        run.armor < 2 ? '#1f1b1a' : '#8b8b88',
        0.8,
        2.4,
        0.5,
        0.4,
      );
    if (!this.calm && root.visible && falling === undefined && (Math.abs(plane.vx) > 30 || run.roll > 0))
      for (const tip of [-4.1, 4.1]) {
        const bank = inner!.rotation.z,
          x = root.position.x + tip * Math.cos(bank),
          y = root.position.y + tip * Math.sin(bank);
        smoke.put(x, y, 0.5, 0, 0, -run.speed * 0.3, '#ffffff', 0.16, 0.4, 0.28, 0.4);
      }
  }

  /** A reticle ahead of the guns, a bracket on the target they are led on to, and the bomb sight on the water. */
  private drawMarks() {
    const { game } = this,
      { run, plane, target, things, time } = game,
      playing = run.mode === 'play';
    const { reticle, bracket, sight } = this;
    reticle.group.visible = playing && run.roll <= 0;
    reticle.group.position.set(plane.x + plane.vx * 0.05, plane.y + plane.vy * 0.05, -80);
    reticle.group.scale.setScalar(2.1);
    reticle.material.opacity = target ? 0.25 : 0.7;

    bracket.group.visible = playing && target !== null && !target.gone;
    if (target) {
      const ship = target.kind === 'ship';
      bracket.group.position.set(target.x, ship ? SEA + 7 : target.y, target.z);
      bracket.group.scale.setScalar(Math.max(ship ? 9 : target.r * 1.25, (17 - target.z) * 0.024));
      bracket.material.color.setRGB(1, 0.72, 0.2);
    }

    sight.group.visible =
      playing && things.some((e) => isEnemy(e) && e.kind === 'ship' && alive(e) && e.z > -520 && e.z < -40);
    if (!sight.group.visible) return;
    const { x, z, ship } = bombSight(game);
    sight.group.position.set(x, surface(game, x, z) + (ship ? 9 : 1.2), z);
    sight.group.scale.setScalar(ship ? 11 + Math.sin(time * 14) : 9);
    if (ship) sight.material.color.setRGB(3.2, 0.8, 0.3);
    else sight.material.color.setRGB(1.2, 1.1, 0.8);
  }

  /** The camera trails the aircraft, a little behind its moves. On the title it swings out to one side. */
  private moveCamera(dt: number) {
    const { game, chase, look, calm } = this,
      { run, plane, area, time } = game,
      { camera } = this.picture;
    const { portrait } = area,
      title = run.mode === 'title' || run.mode === 'over' || run.mode === 'won';
    chase.title = damp(chase.title, title ? 1 : 0, title ? 1 : 2.4, dt);
    chase.x = damp(chase.x, plane.x, 7, dt);
    chase.y = damp(chase.y, plane.y, 7, dt);
    const s = chase.title * chase.title * (3 - 2 * chase.title);
    const angle = lerp(0, 0.62 + Math.sin(time * 0.13) * 0.16, s),
      sin = Math.sin(angle),
      cos = Math.cos(angle);
    const distance = lerp(portrait ? 20 : 17, portrait ? 23 : 18, s);
    const x = lerp(chase.x * 0.9, chase.x, s),
      y = chase.y + lerp(portrait ? 5.6 : 4.9, 2.6, s);
    const at = camera.position.set(x + sin * distance, y, cos * distance);
    at.y = Math.max(at.y, surface(game, at.x, at.z) + 3, surface(game, at.x, at.z - 9) + 3);
    const ahead = 60,
      side = portrait ? 0 : 19 * s;
    look.set(
      at.x - sin * ahead - cos * side + (chase.x - x) * 0.8 * (1 - s),
      y - lerp(portrait ? 7.5 : 6.4, portrait ? 27 : 1, s),
      at.z - cos * ahead + sin * side,
    );
    if (!calm && this.shake > 0) {
      const k = this.shake * this.shake * 1.4;
      at.x += (Math.random() - 0.5) * k;
      at.y += (Math.random() - 0.5) * k;
    }
    camera.lookAt(look);
    if (!calm) camera.rotateZ(-plane.vx * 0.0022 * (1 - s));
    camera.updateMatrixWorld();
  }
}

/** A ring that marks the spot, and one inside it that closes in until the shell bursts. */
function shellRings(): Actor {
  const root = new THREE.Group(),
    shape = new THREE.RingGeometry(0.96, 1, 48);
  const glow = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.5, 0.12, 0.03),
    transparent: true,
    opacity: 0.5,
    depthTest: false,
    fog: false,
  });
  const outside = new THREE.Mesh(shape, glow),
    inside = new THREE.Mesh(shape, glow);
  outside.renderOrder = inside.renderOrder = 19;
  root.add(outside, inside);
  return { root, inside };
}

/** A circle with four ticks that point inwards. */
function aimingMark(tick: number): Mark {
  const group = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0.8,
    depthTest: false,
    fog: false,
    side: THREE.DoubleSide,
  });
  group.add(new THREE.Mesh(new THREE.RingGeometry(0.95, 1, 48), material));
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2,
      bar = new THREE.Mesh(new THREE.PlaneGeometry(0.05, tick), material);
    bar.position.set(Math.sin(angle), Math.cos(angle), 0);
    bar.rotation.z = -angle;
    group.add(bar);
  }
  for (const child of group.children) child.renderOrder = 18;
  return { group, material };
}
