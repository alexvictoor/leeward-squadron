/* Models of crates and bombs. */
import * as THREE from 'three';
import type { Item } from '../game/things';
import { TAU } from '../math';

const LABELS: Record<Item, [text: string, color: string]> = {
  gun: ['Guns', '#ffcf3f'],
  fix: ['Repair', '#7fe08a'],
  wing: ['Wingman', '#8fd0ff'],
  bomb: ['Bombs', '#ff8d5c'],
};

/** A box on a parachute, with its contents written above. */
export function crateModel(item: Item): THREE.Group {
  const [text, color] = LABELS[item],
    group = new THREE.Group();
  const cloth = (tint: string) =>
    new THREE.MeshStandardMaterial({ color: tint, roughness: 0.8, side: THREE.DoubleSide });
  const parachute = new THREE.Mesh(new THREE.SphereGeometry(3, 20, 8, 0, TAU, 0, 1.25), cloth(color));
  parachute.position.y = 1.4;
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.7, 1.9), cloth('#8a6a43'));
  box.position.y = -2.4;
  const ropes = [0, 1, 2, 3].flatMap((i) => {
    const angle = i * 1.571 + 0.785,
      x = Math.cos(angle),
      z = Math.sin(angle);
    return [x * 2.8, 2.3, z * 2.8, x * 0.9, -1.6, z * 0.9];
  });
  const lines = new THREE.BufferGeometry().setAttribute(
    'position',
    new THREE.Float32BufferAttribute(ropes, 3),
  );
  group.add(
    parachute,
    box,
    new THREE.LineSegments(lines, new THREE.LineBasicMaterial({ color: '#e8e2d2' })),
    label(text, color),
  );
  return group;
}

function label(text: string, color: string) {
  const canvas = document.createElement('canvas'),
    pen = canvas.getContext('2d')!;
  canvas.width = 256;
  canvas.height = 72;
  Object.assign(pen, {
    font: '800 50px "Big Shoulders Display",Impact,sans-serif',
    textAlign: 'center',
    textBaseline: 'middle',
    lineWidth: 11,
    lineJoin: 'round',
    strokeStyle: '#0b1a26',
    fillStyle: color,
  });
  pen.strokeText(text, 128, 38);
  pen.fillText(text, 128, 38);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, fog: false }));
  sprite.scale.set(9.4, 2.64, 1);
  sprite.position.y = 6.4;
  sprite.renderOrder = 21;
  return sprite;
}

export function bombModel(): THREE.Group {
  const group = new THREE.Group(),
    paint = new THREE.MeshStandardMaterial({ color: '#3d4a3a', roughness: 0.5 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, 2, 6, 12).rotateX(Math.PI / 2), paint);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 0.7), paint);
  fin.position.z = 1.5;
  const upright = fin.clone();
  upright.rotation.z = Math.PI / 2;
  group.add(body, fin, upright);
  return group;
}
