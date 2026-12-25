import {
  AdditiveBlending,
  CanvasTexture,
  CircleGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const AMBER = '#ffab1f';

function softDisc(inner: string, outer: string): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  gradient.addColorStop(0, inner);
  gradient.addColorStop(1, outer);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  return new CanvasTexture(canvas);
}

/** The inspection robot: a small four-wheeler with a lidar on its back and two eyes. */
export class Robot {
  readonly group = new Group();
  x = 0;
  z = 0;
  /** Height of the ground below it. */
  y = 0;
  heading = Math.PI;
  /** Signed speed in m/s, only used to turn the wheels and tilt the body. */
  speed = 0;

  private readonly body = new Group();
  private readonly head = new Group();
  private readonly eyes = new Group();
  private readonly lidar = new Group();
  private readonly antenna = new Group();
  private readonly wheels: Group[] = [];
  private readonly glow: MeshBasicMaterial;
  private tilt = 0;
  private lastSpeed = 0;
  private blink = 2;
  private joy = 0;
  private readonly look = new Vector3();

  constructor() {
    const amber = new MeshStandardMaterial({ color: AMBER, roughness: 0.42, metalness: 0.05 });
    const dark = new MeshStandardMaterial({ color: '#13272c', roughness: 0.55, metalness: 0.2 });
    const pale = new MeshStandardMaterial({ color: '#eef4f1', roughness: 0.5 });
    const rubber = new MeshStandardMaterial({ color: '#0b1518', roughness: 0.9 });
    const aqua = new MeshBasicMaterial({ color: '#7ff3e4' });
    const box = (w: number, h: number, d: number, r: number, material: MeshStandardMaterial, y = 0, z = 0, x = 0) => {
      const mesh = new Mesh(new RoundedBoxGeometry(w, h, d, 4, r), material);
      mesh.position.set(x, y, z);
      return mesh;
    };

    // The robot faces +z.
    this.body.add(box(0.98, 0.34, 1.42, 0.13, amber, 0.56), box(0.86, 0.2, 1.3, 0.08, dark, 0.36));
    this.body.add(box(0.7, 0.1, 0.62, 0.045, pale, 0.755, -0.3));
    for (const x of [-0.27, 0.27]) {
      const lamp = new Mesh(new CylinderGeometry(0.075, 0.075, 0.04, 20).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: '#fff3cf' }));
      lamp.position.set(x, 0.56, 0.71);
      this.body.add(lamp);
    }

    const bolt = new Shape();
    const outline = [[15.2, 1.6], [6.9, 11.9], [10.8, 13], [8.8, 22.4], [17.2, 12], [13.3, 10.9]];
    outline.forEach(([x, y], i) => {
      const [px, py] = [(x - 12) * 0.0135, (12 - y) * 0.0135];
      if (i === 0) bolt.moveTo(px, py);
      else bolt.lineTo(px, py);
    });
    const badge = new ExtrudeGeometry(bolt, { depth: 0.012, bevelEnabled: false });
    for (const side of [-1, 1]) {
      const mesh = new Mesh(badge, dark);
      mesh.position.set(side * 0.487, 0.57, 0);
      mesh.rotation.y = (side * Math.PI) / 2;
      this.body.add(mesh);
    }

    const neck = new Mesh(new CylinderGeometry(0.075, 0.1, 0.34, 20), dark);
    neck.position.set(0, 0.85, 0.36);
    this.body.add(neck);

    this.head.position.set(0, 1.18, 0.38);
    this.head.add(box(0.86, 0.46, 0.44, 0.15, pale));
    this.head.add(box(0.72, 0.33, 0.06, 0.028, dark, 0, 0.205));
    for (const x of [-0.17, 0.17]) {
      const eye = new Mesh(new CircleGeometry(0.082, 28), aqua);
      eye.position.set(x, 0, 0.238);
      this.eyes.add(eye);
    }
    this.head.add(this.eyes);
    for (const x of [-0.45, 0.45]) this.head.add(box(0.07, 0.2, 0.2, 0.03, amber, 0, 0, x));
    this.body.add(this.head);

    const stem = new Mesh(new CylinderGeometry(0.012, 0.018, 0.42, 8), dark);
    stem.position.y = 0.21;
    const tip = new Mesh(new SphereGeometry(0.05, 16, 12), new MeshBasicMaterial({ color: '#ff6a4d' }));
    tip.position.y = 0.44;
    this.antenna.add(stem, tip);
    this.antenna.position.set(0.3, 0.76, -0.56);
    this.body.add(this.antenna);

    this.lidar.position.set(-0.08, 0.89, -0.3);
    this.lidar.add(new Mesh(new CylinderGeometry(0.2, 0.22, 0.2, 28), dark));
    const slit = new Mesh(new CylinderGeometry(0.206, 0.206, 0.05, 28, 1, true, 0, Math.PI * 0.8), aqua);
    slit.position.y = 0.02;
    this.lidar.add(slit);
    this.body.add(this.lidar);

    const tyre = new CylinderGeometry(0.29, 0.29, 0.22, 28).rotateZ(Math.PI / 2);
    const hub = new CylinderGeometry(0.14, 0.14, 0.23, 6).rotateZ(Math.PI / 2);
    for (const x of [-0.56, 0.56]) {
      for (const z of [-0.45, 0.45]) {
        const wheel = new Group();
        wheel.add(new Mesh(tyre, rubber), new Mesh(hub, amber));
        wheel.position.set(x, 0.29, z);
        this.wheels.push(wheel);
        this.group.add(wheel);
      }
    }

    const shadow = new Mesh(
      new PlaneGeometry(2.7, 3.1).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({ map: softDisc('rgba(0,8,12,.75)', 'rgba(0,8,12,0)'), transparent: true, depthWrite: false }),
    );
    shadow.position.y = 0.03;
    this.glow = new MeshBasicMaterial({ map: softDisc('rgba(255,176,70,.5)', 'rgba(255,171,31,0)'), transparent: true, depthWrite: false, blending: AdditiveBlending });
    const light = new Mesh(new PlaneGeometry(3.4, 5.6).rotateX(-Math.PI / 2), this.glow);
    light.position.set(0, 0.04, 2.9);
    shadow.renderOrder = light.renderOrder = 1;
    this.group.add(shadow, light, this.body);
    this.group.scale.setScalar(1.08);
  }

  set day(value: boolean) {
    this.glow.opacity = value ? 0.35 : 0.8;
  }

  /** A short happy hop. */
  cheer(): void {
    this.joy = 1;
  }

  update(dt: number, time: number, lookAt: Vector3 | null): void {
    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.y = this.heading;
    for (const wheel of this.wheels) wheel.rotation.x += (this.speed * dt) / 0.29;
    this.lidar.rotation.y -= dt * 7;

    const push = (this.speed - this.lastSpeed) / Math.max(dt, 0.001);
    this.lastSpeed = this.speed;
    this.tilt += (Math.max(-0.13, Math.min(0.13, -push * 0.012)) - this.tilt) * Math.min(1, dt * 8);
    this.body.rotation.x = this.tilt;
    this.joy = Math.max(0, this.joy - dt * 1.1);
    const hop = Math.abs(Math.sin(this.joy * Math.PI * 3)) * this.joy * 0.45;
    this.body.position.y = hop + Math.sin(time * 2.1) * 0.012 + Math.sin(time * 31) * Math.min(0.012, Math.abs(this.speed) * 0.002);
    this.antenna.rotation.x = -this.tilt * 3 + Math.sin(time * 3.3) * 0.05;
    this.antenna.rotation.z = Math.sin(time * 2.3) * 0.06;

    // The head turns towards what it looks at, within what a neck can do.
    let yaw = Math.sin(time * 0.6) * 0.25;
    let pitch = 0;
    if (lookAt) {
      this.group.worldToLocal(this.look.copy(lookAt));
      this.look.sub(this.head.position);
      yaw = Math.max(-1.15, Math.min(1.15, Math.atan2(this.look.x, this.look.z)));
      pitch = Math.max(-0.4, Math.min(0.35, -Math.atan2(this.look.y, Math.hypot(this.look.x, this.look.z))));
    }
    const ease = Math.min(1, dt * 6);
    this.head.rotation.y += (yaw - this.head.rotation.y) * ease;
    this.head.rotation.x += (pitch - this.head.rotation.x) * ease;
    this.eyes.position.set(this.head.rotation.y * 0.04, -this.head.rotation.x * 0.06, 0);
    this.blink -= dt;
    if (this.blink < 0) this.blink = 2.2 + Math.random() * 3;
    this.eyes.scale.y = this.blink < 0.13 ? 0.12 : 1;
  }
}
