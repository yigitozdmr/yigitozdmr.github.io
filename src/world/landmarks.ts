import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  DoubleSide,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  type Points,
  RingGeometry,
  type ShaderMaterial,
  ShaderMaterial as Shader,
  SphereGeometry,
  type Vector3,
} from 'three';
import facilityUrl from '../assets/world/facility.png';
import { CloudBuilder, cloudMaterial, random, type Shared } from './cloud';
import type { Grid } from './grid';
import { type Risk, riskColors } from './risks';
import { facility, fromMap, roadGap, roadPoints } from './route';

const c = (hex: string) => new Color(hex);
const AMBER = c('#ffb02e');
const AQUA = c('#5fe0d2');
const BONE = c('#f2f7f4');
const CORAL = c('#ff7a5c');
const BLUE = c('#5d9bff');
const TEAL = c('#2b8d95');
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Ground height: flat along the road and around the facility, hills further out. */
export function height(x: number, z: number, gap: number): number {
  const wide = smooth(-128, -146, z) * smooth(-222, -204, z) * smooth(-24, -4, x) * 44;
  const stage = smooth(-46, -34, z) * 24;
  const rise = smooth(13 + wide + stage, 46 + wide + stage, gap);
  if (rise === 0) return 0;
  const wave = Math.sin(x * 0.09 + z * 0.05) * 1.6 + Math.sin(x * 0.041 - z * 0.077 + 2) * 2.2 + Math.sin(z * 0.15 + x * 0.02) * 0.8;
  return rise * (5.2 + wave);
}

export interface Palette {
  ground: Color;
  horizon: Color;
}

/** Dark ground that hides what is behind the hills, fading into the horizon. */
export function terrain(shared: Shared, palette: Palette) {
  const width = 200;
  const depth = 600;
  const geometry = new PlaneGeometry(width, depth, 100, 300).rotateX(-Math.PI / 2);
  geometry.translate(0, 0, 100 - depth / 2);
  const position = geometry.getAttribute('position');
  const gaps = new Float32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    gaps[i] = roadGap(position.getX(i), position.getZ(i));
    position.setY(i, height(position.getX(i), position.getZ(i), gaps[i]) - 0.02);
  }
  const ground = new Mesh(
    geometry,
    new Shader({
      uniforms: { uFog: shared.uFog, uGround: { value: palette.ground }, uHorizon: { value: palette.horizon } },
      vertexShader: /* glsl */ `
        varying float vDepth;
        void main() {
          vec4 view = modelViewMatrix * vec4(position, 1.0);
          vDepth = -view.z;
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec2 uFog;
        uniform vec3 uGround;
        uniform vec3 uHorizon;
        varying float vDepth;
        void main() {
          gl_FragColor = vec4(mix(uGround, uHorizon, smoothstep(uFog.x * 0.7, uFog.y * 1.05, vDepth)), 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  ground.frustumCulled = false;

  const points = new CloudBuilder(7);
  const { rnd } = points;
  const color = new Color();
  for (let i = 0; i < 70000; i++) {
    let z = (i % 9 ? 14 : 80) - rnd() * (i % 9 ? 520 : 66);
    let x = (rnd() + rnd() - 1) * 78 + 4;
    if (i % 5 < 2) {
      // Finer ground close to the road, where the camera is.
      const [rx, rz] = roadPoints[Math.floor(rnd() * roadPoints.length)];
      const r = 1.5 + rnd() ** 1.5 * 13;
      const a = rnd() * Math.PI * 2;
      [x, z] = [rx + Math.cos(a) * r, rz + Math.sin(a) * r];
    }
    const gap = roadGap(x, z);
    if (gap < 1.5) continue;
    const y = height(x, z, gap);
    color.lerpColors(TEAL, y > 0.2 ? c('#7fc4ff') : AQUA, Math.min(1, y / 11 + rnd() * 0.25));
    points.add(x, y + 0.03, z, color, (gap < 12 ? 0.035 : 0.07) + rnd() ** 3 * 0.06);
  }
  // The road itself: two dotted edges.
  roadPoints.forEach(([x, z], i) => {
    if (i % 3) return;
    const next = roadPoints[Math.min(i + 1, roadPoints.length - 1)];
    const last = roadPoints[Math.max(i - 1, 0)];
    const heading = Math.atan2(next[0] - last[0], next[1] - last[1]);
    const inside = z < facility.z && z > facility.z - 48;
    if (inside) return;
    for (const side of [-1.35, 1.35]) {
      points.add(x + Math.cos(heading) * side, 0.04, z - Math.sin(heading) * side, BONE, 0.11);
    }
  });
  return [ground, points.build(cloudMaterial(shared))];
}

/** Sky with a glow on the horizon, stars and a moon; by day the same sky in daylight. */
export function sky(palette: Record<'top' | 'middle' | 'horizon' | 'glow' | 'ember', Color>, day: { value: number }, moon: Vector3) {
  const dome = new Mesh(
    new SphereGeometry(400, 48, 32),
    new Shader({
      side: BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: palette.top },
        uMiddle: { value: palette.middle },
        uHorizon: { value: palette.horizon },
        uGlow: { value: palette.glow },
        uEmber: { value: palette.ember },
        uMoon: { value: moon },
        uDay: day,
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop;
        uniform vec3 uMiddle;
        uniform vec3 uHorizon;
        uniform vec3 uGlow;
        uniform vec3 uEmber;
        uniform vec3 uMoon;
        uniform float uDay;
        varying vec3 vDir;
        void main() {
          vec3 dir = normalize(vDir);
          float h = max(dir.y, 0.0);
          vec3 color = mix(uHorizon, uMiddle, smoothstep(0.0, 0.16, h));
          color = mix(color, uTop, smoothstep(0.1, 0.62, h));
          float side = pow(max(dot(normalize(dir.xz), normalize(vec2(0.3, -1.0))), 0.0), 4.0);
          color = mix(color, uEmber, side * exp(-h * 7.0) * 0.8);
          color = mix(color, uGlow, side * exp(-h * 13.0) * 0.95);
          vec3 moon = normalize(uMoon);
          float angle = acos(clamp(dot(dir, moon), -1.0, 1.0));
          float disc = smoothstep(0.052, 0.0505, angle);
          color += (1.0 - uDay) * vec3(0.8, 0.82, 0.78) * exp(-angle * 11.0) * 0.16;
          color = mix(color, vec3(1.0, 0.955, 0.86) * (0.93 + 0.07 * uDay), disc);
          gl_FragColor = vec4(color, 1.0);
          // Dithering keeps the gradient free of bands.
          gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
          #include <colorspace_fragment>
        }`,
    }),
  );
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  return dome;
}

/** Mountains and stars travel with the camera, so they always stay on the horizon, all the way around. */
export function backdrop(shared: Shared, silhouette: Color) {
  const group = new Group();
  // Whole multiples of the angle, so that the ridge closes on itself.
  const ridge = (angle: number, layer: number) =>
    Math.max(
      0,
      (Math.sin(angle * 5 + layer * 2.4) * 0.5 + 0.55) * 20 +
        Math.abs(Math.sin(angle * 14 + layer)) * 11 +
        Math.abs(Math.sin(angle * 33 + layer * 5)) * 5 -
        6 * layer,
    );
  const cloud = new CloudBuilder(21);
  const { rnd } = cloud;
  const color = new Color();
  const farFog = { value: shared.uFog.value.clone().set(900, 1000) };
  for (const layer of [0, 1]) {
    const radius = 250 - layer * 50;
    const at = (angle: number, y: number, r = radius) => [Math.sin(angle) * r, y, -Math.cos(angle) * r];
    const positions: number[] = [];
    const steps = 420;
    for (let i = 0; i < steps; i++) {
      const [a, b] = [(i / steps) * Math.PI * 2, ((i + 1) / steps) * Math.PI * 2];
      const [ya, yb] = [ridge(a, layer), ridge(b, layer)];
      positions.push(...at(a, -8), ...at(b, -8), ...at(b, yb), ...at(a, -8), ...at(b, yb), ...at(a, ya));
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    const mesh = new Mesh(geometry, new MeshBasicMaterial({ color: silhouette, side: DoubleSide, fog: false }));
    mesh.renderOrder = -6 + layer;
    group.add(mesh);
    for (let i = 0; i < 11000; i++) {
      // More detail ahead than behind.
      const angle = (rnd() - 0.5) * (i % 3 ? 2.4 : Math.PI * 2);
      const t = Math.sqrt(rnd());
      color.lerpColors(c('#2a6f8f'), c(layer ? '#6fb7d9' : '#b7a6ea'), t);
      const [x, y, z] = at(angle, ridge(angle, layer) * t, radius - 0.8);
      cloud.add(x, y, z, color, 0.5 + rnd() * 0.35);
    }
  }
  group.add(cloud.build(cloudMaterial({ ...shared, uFog: farFog }, { known: 0.62 })));

  const stars = new CloudBuilder(4);
  for (let i = 0; i < 900; i++) {
    const angle = stars.rnd() * Math.PI * 2;
    const up = 0.12 + stars.rnd() * 0.85;
    const r = 330;
    const flat = Math.sqrt(1 - up * up);
    stars.add(Math.sin(angle) * flat * r, up * r, Math.cos(angle) * flat * r, stars.rnd() < 0.12 ? AMBER : BONE, 0.55 + stars.rnd() ** 3 * 1.5);
  }
  const starCloud = stars.build(cloudMaterial({ ...shared, uFog: farFog }, { known: 0.9, twinkle: 0.6 }));
  group.add(starCloud);
  return { group, stars: starCloud };
}

/** Walls of the real SLAM map that the team's robot produced in simulation. */
export async function buildFacility(shared: Shared, grid: Grid) {
  const image = new Image();
  image.src = facilityUrl.src;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = facility.width;
  canvas.height = facility.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0);
  const { data } = ctx.getImageData(0, 0, facility.width, facility.height);
  const cloud = new CloudBuilder(33);
  const { rnd } = cloud;
  const color = new Color();
  const tall = 2.6;
  const isWall = (px: number, py: number) =>
    px >= 0 && py >= 0 && px < facility.width && py < facility.height && data[(py * facility.width + px) * 4] < 128;
  const h = facility.scale / 2;
  const vertices: number[] = [];
  const shades: number[] = [];
  /** One wall face, darker or lighter depending on where it points. */
  const face = (shade: number, a: number[], b: number[], d: number[], e: number[]) => {
    vertices.push(...a, ...b, ...d, ...a, ...d, ...e);
    for (let i = 0; i < 18; i++) shades.push(shade);
  };
  for (let py = 0; py < facility.height; py++) {
    for (let px = 0; px < facility.width; px++) {
      if (!isWall(px, py)) continue;
      const [x, z] = fromMap(px, py);
      grid.block(x, z);
      const [l, r, n, s] = [x - h, x + h, z - h, z + h];
      face(1.25, [l, tall, s], [r, tall, s], [r, tall, n], [l, tall, n]);
      if (!isWall(px, py + 1)) face(0.85, [l, 0, s], [r, 0, s], [r, tall, s], [l, tall, s]);
      if (!isWall(px, py - 1)) face(0.7, [r, 0, n], [l, 0, n], [l, tall, n], [r, tall, n]);
      if (!isWall(px + 1, py)) face(0.55, [r, 0, s], [r, 0, n], [r, tall, n], [r, tall, s]);
      if (!isWall(px - 1, py)) face(0.55, [l, 0, n], [l, 0, s], [l, tall, s], [l, tall, n]);
      for (let k = 0; k < 11; k++) {
        const t = rnd();
        color.lerpColors(CORAL, AMBER, t * t);
        cloud.add(x + (rnd() - 0.5) * 0.2, t * tall, z + (rnd() - 0.5) * 0.2, color, 0.12);
      }
      for (let k = 0; k < 2; k++) cloud.add(x + (rnd() - 0.5) * 0.12, tall + 0.04, z + (rnd() - 0.5) * 0.12, c('#ffe0ac'), 0.2);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(vertices), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(shades), 3));
  return { cloud: cloud.build(cloudMaterial(shared, { known: 0.35 })), geometry };
}

/** Columns of an additive explanation: average, five effects, prediction. */
export class Bars {
  readonly group = new Group();
  private readonly columns: { mesh: Mesh<BoxGeometry, MeshBasicMaterial>; cloud: Points<BufferGeometry, ShaderMaterial>; from: number; to: number; goalFrom: number; goalTo: number }[] = [];

  constructor(shared: Shared, grid: Grid) {
    this.group.position.set(-1, 0, -100);
    for (let i = 0; i < 7; i++) {
      const cloud = new CloudBuilder(50 + i);
      cloud.box(0, 0, 0, 1, 1, 1, 0.052, c('#c8d8da'), c('#ffffff'), 0.1);
      const points = cloud.build(cloudMaterial(shared, { known: 0.55 }));
      points.material.uniforms.uTintMix.value = 0.85;
      const mesh = new Mesh(new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new MeshBasicMaterial({ transparent: true, opacity: 0.6 }));
      for (const part of [mesh, points]) {
        part.position.x = (i - 3) * 3.35;
        part.scale.set(2.5, 1, 2.5);
        this.group.add(part);
      }
      grid.blockRect(-1 + (i - 3) * 3.35, -100, 2.5, 2.5);
      this.columns.push({ mesh, cloud: points, from: 0, to: 0.1, goalFrom: 0, goalTo: 0.1 });
    }
  }

  /** `steps` holds the average, then each effect; all on a 0–100 scale. */
  set(steps: number[]): void {
    const unit = 0.105;
    let level = steps[0] * unit;
    const goals: [number, number][] = [[0, level]];
    for (const effect of steps.slice(1)) {
      goals.push([level, level + effect * unit]);
      level += effect * unit;
    }
    goals.push([0, level]);
    goals.forEach(([from, to], i) => Object.assign(this.columns[i], { goalFrom: from, goalTo: to }));
  }

  update(dt: number): void {
    const ease = 1 - Math.exp(-dt * 7);
    this.columns.forEach((column, i) => {
      column.from += (column.goalFrom - column.from) * ease;
      column.to += (column.goalTo - column.to) * ease;
      const low = Math.min(column.from, column.to);
      const tall = Math.max(0.12, Math.abs(column.to - column.from));
      const color = i === 0 || i === 6 ? BONE : column.goalTo >= column.goalFrom ? AMBER : BLUE;
      for (const part of [column.mesh, column.cloud]) {
        part.position.y = low;
        part.scale.y = tall;
      }
      column.mesh.material.color.copy(color);
      column.mesh.material.opacity = i === 0 || i === 6 ? 0.34 : 0.62;
      column.cloud.material.uniforms.uTint.value.copy(color);
    });
  }
}

/** A mast that sends out rings, and one dome per sample network. */
export class Signals {
  readonly group = new Group();
  private readonly domes: Points<BufferGeometry, ShaderMaterial>[] = [];
  private readonly rings: Mesh<RingGeometry, MeshBasicMaterial>[] = [];
  active = 0;

  constructor(shared: Shared, grid: Grid, risks: Risk[]) {
    const [mx, mz] = [9, -238];
    const mast = new CloudBuilder(61);
    const tall = 13;
    const at = (y: number) => 1.5 * (1 - y / (tall * 1.12));
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      mast.line([sx * at(0), 0, sz * at(0)], [sx * at(tall), tall, sz * at(tall)], 0.07, BONE, 0.12);
    }
    for (let k = 0; k < 8; k++) {
      const [y, y2] = [(k * tall) / 8, ((k + 1) * tall) / 8];
      const [a, b] = [at(y), at(y2)];
      for (const [p, q] of [[[-a, y, a], [b, y2, b]], [[a, y, a], [-b, y2, b]], [[a, y, a], [b, y2, -b]], [[-a, y, -a], [-b, y2, b]], [[-a, y, a], [a, y, a]], [[a, y, a], [a, y, -a]]]) {
        mast.line(p, q, 0.1, AQUA, 0.095);
      }
    }
    mast.line([0, tall, 0], [0, tall + 1.8, 0], 0.06, CORAL, 0.14);
    const cloud = mast.build(cloudMaterial(shared, { known: 0.35 }));
    cloud.position.set(mx, 0, mz);
    this.group.add(cloud);
    grid.blockRect(mx, mz, 2.4, 2.4);

    for (let i = 0; i < 4; i++) {
      const ring = new Mesh(
        new RingGeometry(0.975, 1, 96),
        new MeshBasicMaterial({ color: AQUA, transparent: true, side: DoubleSide, depthWrite: false }),
      );
      ring.position.set(mx, tall + 1.6, mz);
      ring.rotation.x = -Math.PI / 2 + 0.05;
      this.rings.push(ring);
      this.group.add(ring);
    }

    const places: [number, number, number][] = [[-3.5, -234, 2.5], [2.6, -231, 1.9], [0.4, -243, 3.1], [16.5, -234, 2.4], [15, -245, 3]];
    risks.slice(0, places.length).forEach((risk, i) => {
      const [x, z, r] = places[i];
      const dome = new CloudBuilder(70 + i);
      const color = c(riskColors[risk]);
      for (let k = 0; k < 1500; k++) {
        const y = dome.rnd();
        const a = dome.rnd() * Math.PI * 2;
        const flat = Math.sqrt(1 - y * y);
        dome.add(Math.cos(a) * flat * r, y * r, Math.sin(a) * flat * r, color, 0.085);
      }
      for (let a = 0; a < 170; a++) dome.add(Math.cos(a) * r, 0.05, Math.sin(a) * r, color, 0.13);
      dome.box(0, 0, 0, 1.3, 0.85, 1.1, 0.11, BONE, BONE, 0.1);
      const points = dome.build(cloudMaterial(shared, { known: 0.45 }));
      points.position.set(x, 0, z);
      this.domes.push(points);
      this.group.add(points);
      grid.blockRect(x, z, 1.3, 1.1);
    });
  }

  update(time: number, dt: number): void {
    this.rings.forEach((ring, i) => {
      const t = (time * 0.22 + i / this.rings.length) % 1;
      ring.scale.setScalar(0.5 + t * 13);
      ring.material.opacity = (1 - t) ** 1.6 * 0.75;
    });
    this.domes.forEach((dome, i) => {
      const goal = i === this.active ? 1.06 + Math.sin(time * 4) * 0.035 : 0.86;
      dome.scale.setScalar(dome.scale.x + (goal - dome.scale.x) * Math.min(1, dt * 6));
      const boost = dome.material.uniforms.uBoost;
      boost.value += ((i === this.active ? 0.45 : -0.18) - boost.value) * Math.min(1, dt * 6);
    });
  }
}

/** A checkpoint on the road whose barrier follows the token chosen in the demo. */
export class Gate {
  readonly group = new Group();
  private readonly arm = new Group();
  private readonly lamp: MeshBasicMaterial;
  private readonly halo: MeshBasicMaterial;
  open = true;

  constructor(shared: Shared, grid: Grid) {
    this.group.position.set(0, 0, -262);
    const frame = new CloudBuilder(81);
    frame.box(-3.1, 0, 0, 1.5, 2.7, 1.5, 0.1, TEAL, AQUA, 0.09);
    frame.box(3, 0, 0, 0.7, 1.7, 0.7, 0.08, TEAL, AQUA, 0.09);
    // Fence on both sides, so that the gate is the only way through.
    for (const side of [-1, 1]) {
      for (let x = 4.4; x < 26; x += 1.7) {
        frame.line([side * x, 0, 0], [side * x, 1.9, 0], 0.09, TEAL, 0.09);
        frame.line([side * x, 0.5, 0], [side * (x + 1.7), 0.5, 0], 0.11, TEAL, 0.075);
        frame.line([side * x, 1.6, 0], [side * (x + 1.7), 1.6, 0], 0.11, AQUA, 0.075);
      }
    }
    this.group.add(frame.build(cloudMaterial(shared, { known: 0.3 })));
    grid.blockRect(-3.1, -262, 1.5, 1.5);
    grid.blockRect(3, -262, 0.7, 0.7);
    for (const side of [-1, 1]) grid.blockRect(side * 15.2, -262, 22, 0.4);

    const beam = new CloudBuilder(82);
    for (let k = 0; k < 10; k++) {
      const color = k % 2 ? BONE : CORAL;
      beam.box(0.27 + k * 0.52, -0.09, 0, 0.5, 0.18, 0.16, 0.045, color, color, 0.07);
    }
    this.arm.add(beam.build(cloudMaterial(shared, { known: 1 })));
    this.arm.position.set(-2.3, 1.15, 0.1);
    this.group.add(this.arm);

    this.lamp = new MeshBasicMaterial({ color: AQUA });
    this.halo = new MeshBasicMaterial({ color: AQUA, transparent: true, opacity: 0.35, depthWrite: false, blending: AdditiveBlending });
    const lamp = new Mesh(new SphereGeometry(0.2, 20, 14), this.lamp);
    const halo = new Mesh(new CircleGeometry(0.55, 32), this.halo);
    lamp.position.set(-3.1, 3.05, 0);
    halo.position.set(-3.1, 3.05, 0.22);
    this.group.add(lamp, halo);
  }

  update(dt: number, passing: boolean): void {
    const goal = this.open || passing ? 1.32 : 0;
    this.arm.rotation.z += (goal - this.arm.rotation.z) * (1 - Math.exp(-dt * 5));
    const color = c(this.open || passing ? riskColors.low : riskColors.critical);
    this.lamp.color.lerp(color, Math.min(1, dt * 8));
    this.halo.color.copy(this.lamp.color);
  }
}

/** An avenue. The tower on the left has one lit window per commit at Etiqa. */
export const LIT_WINDOWS = 170;
export function city(shared: Shared, grid: Grid, solid: Color) {
  const group = new Group();
  const cloud = new CloudBuilder(91);
  const { rnd } = cloud;
  const boxes: [number, number, number, number, number][] = [];
  const building = (x: number, z: number, w: number, h: number, d: number, high: Color) => {
    cloud.box(x, 0, z, w, h, d, 0.52, c('#22566a'), high, 0.12);
    grid.blockRect(x, z, w, d);
    boxes.push([x, z, w, h, d]);
  };
  // 17 floors of 10 windows on the two sides that face the road.
  const tower = { x: -13, z: -344, w: 9, h: 21, d: 9 };
  building(tower.x, tower.z, tower.w, tower.h, tower.d, c('#7fb8d8'));
  let lit = 0;
  for (let floor = 0; floor < 17; floor++) {
    for (let i = 0; i < 10 && lit < LIT_WINDOWS; i++, lit++) {
      const front = i < 5;
      const t = ((i % 5) - 2) * 1.62;
      const y = 1.7 + floor * 1.13;
      const [x, z] = front ? [tower.x + t, tower.z + tower.d / 2 + 0.06] : [tower.x + tower.w / 2 + 0.06, tower.z + t];
      for (const a of [-0.3, 0, 0.3]) {
        for (const b of [-0.22, 0.22]) cloud.add(front ? x + a : x, y + b, front ? z : z + a, AMBER, 0.29);
      }
    }
  }
  const others: [number, number, number, number, number][] = [
    [-14, -322, 8, 8, 8], [-26, -335, 9, 14, 9], [-27, -356, 10, 18, 9], [-14, -362, 8, 11, 9], [-15, -379, 10, 15, 9],
    [14, -318, 9, 10, 8], [15, -334, 9, 16, 10], [14, -351, 8, 9, 9], [16, -367, 10, 19, 10], [28, -345, 10, 13, 12], [14, -384, 8, 8, 7],
  ];
  for (const [x, z, w, h, d] of others) {
    building(x, z, w, h, d, c(rnd() < 0.5 ? '#6f8fe0' : '#58b6c4'));
    const face = x < 0 ? x + w / 2 + 0.05 : x - w / 2 - 0.05;
    for (let y = 1.4; y < h - 0.8; y += 1.5) {
      for (let k = -d / 2 + 1; k < d / 2 - 0.5; k += 1.4) if (rnd() < 0.3) cloud.add(face, y, z + k, c('#bfe9ff'), 0.3);
      for (let k = -w / 2 + 1; k < w / 2 - 0.5; k += 1.4) if (rnd() < 0.3) cloud.add(x + k, y, z + d / 2 + 0.05, c('#bfe9ff'), 0.3);
    }
  }
  // Street lamps.
  for (let z = -314; z > -388; z -= 9) {
    for (const x of [-4.4, 4.4]) {
      cloud.line([x, 0, z], [x, 3.4, z], 0.16, TEAL, 0.08);
      for (let k = 0; k < 14; k++) cloud.add(x + (rnd() - 0.5) * 0.3, 3.5 + (rnd() - 0.5) * 0.3, z + (rnd() - 0.5) * 0.3, c('#ffe2a6'), 0.12);
    }
  }
  const material = new MeshBasicMaterial({ color: solid });
  for (const [x, z, w, h, d] of boxes) {
    const mesh = new Mesh(new BoxGeometry(w - 0.12, h - 0.05, d - 0.12), material);
    mesh.position.set(x, h / 2, z);
    group.add(mesh);
  }
  group.add(cloud.build(cloudMaterial(shared, { known: 0.3 })));
  return group;
}

/** One constellation per skill group; one star per skill. */
export class Constellations {
  readonly group = new Group();
  active = -1;
  private readonly items: { stars: Points<BufferGeometry, ShaderMaterial>; lines: LineSegments<BufferGeometry, LineBasicMaterial> }[] = [];

  /** Two columns on narrow screens, three otherwise. */
  constructor(shared: Shared, counts: number[], columns: number) {
    const rnd = random(12);
    const far = { ...shared, uFog: { value: shared.uFog.value.clone().set(900, 1000) }, uPulse: { value: 0 } };
    counts.forEach((count, g) => {
      const row = Math.floor(g / columns);
      const cx = ((g % columns) - (columns - 1) / 2) * 29 + (columns === 3 ? (row ? 5 : -5) : 0);
      const cy = ((Math.ceil(counts.length / columns) - 1) / 2 - row) * 20;
      const stars = new CloudBuilder(110 + g);
      const nodes: number[][] = [];
      for (let i = 0; i < count; i++) {
        const t = count === 1 ? 0.5 : i / (count - 1);
        nodes.push([cx + (t - 0.5) * 21, cy + Math.sin(t * 5.2 + g * 1.9) * 4.6 + (rnd() - 0.5) * 2.4, (rnd() - 0.5) * 8]);
      }
      for (const [x, y, z] of nodes) {
        stars.add(x, y, z, BONE, 1.15);
        for (let k = 0; k < 16; k++) {
          const a = rnd() * Math.PI * 2;
          const r = 0.5 + rnd() * 1.5;
          stars.add(x + Math.cos(a) * r, y + Math.sin(a) * r, z, AQUA, 0.2);
        }
      }
      const line = new BufferGeometry();
      line.setAttribute('position', new BufferAttribute(new Float32Array(nodes.slice(1).flatMap((n, i) => [...nodes[i], ...n])), 3));
      const item = {
        stars: stars.build(cloudMaterial(far, { known: 0.8, twinkle: 0.25 })),
        lines: new LineSegments(line, new LineBasicMaterial({ color: AQUA, transparent: true, opacity: 0.35, fog: false })),
      };
      this.items.push(item);
      this.group.add(item.stars, item.lines);
    });
  }

  update(dt: number, day: number): void {
    const ease = Math.min(1, dt * 7);
    const calm = day > 0.5 ? c('#0d4a56') : AQUA;
    this.items.forEach(({ stars, lines }, i) => {
      const on = i === this.active;
      const { uBoost, uTint, uTintMix } = stars.material.uniforms;
      uBoost.value += ((on ? 1.1 : 0) - uBoost.value) * ease;
      uTintMix.value += ((on || day > 0.5 ? 1 : 0) - uTintMix.value) * ease;
      uTint.value.copy(on ? (day > 0.5 ? c('#ff8a00') : AMBER) : calm);
      lines.material.color.lerp(on ? c(day > 0.5 ? '#b85c00' : '#ffb02e') : calm, ease);
      lines.material.opacity += ((on ? 1 : this.active < 0 ? 0.42 : 0.16) - lines.material.opacity) * ease;
    });
  }
}

/** A mailbox at the end of the road. */
export function mailbox(shared: Shared, grid: Grid) {
  const [mx, mz] = [6.2, -422.5];
  const cloud = new CloudBuilder(131);
  cloud.box(0, 0, 0, 0.28, 1.35, 0.28, 0.05, TEAL, AQUA, 0.055);
  const [w, d, r, y] = [1.3, 1.9, 0.65, 1.95];
  const push = (px: number, py: number, pz: number, color = AMBER, size = 0.06) => cloud.add(px, py, pz, color, size);
  for (let i = 0; i < 5200; i++) {
    // Half cylinder on a box: the classic letterbox shape.
    const z = (cloud.rnd() - 0.5) * d;
    if (cloud.rnd() < 0.55) {
      const a = cloud.rnd() * Math.PI;
      push(Math.cos(a) * r, y + Math.sin(a) * r, z);
    } else push(cloud.rnd() < 0.5 ? -w / 2 : w / 2, y - cloud.rnd() * 0.6, z);
  }
  for (let i = 0; i < 2600; i++) {
    const [px, py] = [(cloud.rnd() - 0.5) * w, cloud.rnd() * 1.25 - 0.6];
    if (py < 0 || px * px + py * py < r * r) push(px, y + py, d / 2, c('#ffd98f'));
  }
  cloud.line([-0.36, y - 0.02, d / 2 + 0.02], [0.36, y - 0.02, d / 2 + 0.02], 0.02, c('#0b2a31'), 0.09);
  cloud.line([w / 2 + 0.08, y - 0.3, 0.2], [w / 2 + 0.08, y + 0.85, 0.2], 0.03, BONE, 0.06);
  cloud.box(w / 2 + 0.08, y + 0.5, 0, 0.06, 0.36, 0.5, 0.04, CORAL, CORAL, 0.06);
  const points = cloud.build(cloudMaterial(shared, { known: 0.8 }));
  points.position.set(mx, 0, mz);
  points.rotation.y = -0.45;
  grid.blockRect(mx, mz, 1.2, 1.6);
  return points;
}
