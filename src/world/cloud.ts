import {
  BufferAttribute,
  BufferGeometry,
  Color,
  type DataTexture,
  Points,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
} from 'three';

/** Everything in the world is drawn as lidar points. These uniforms are shared by all of them. */
export interface Shared {
  uRobot: { value: Vector3 };
  uPulse: { value: number };
  uSeen: { value: DataTexture };
  uMap: { value: Vector4 };
  uPx: { value: number };
  uSize: { value: Vector2 };
  uFog: { value: Vector2 };
  uDay: { value: number };
  uScan: { value: Color };
  uTime: { value: number };
}

const vertexShader = /* glsl */ `
  attribute vec3 tint;
  attribute float size;
  uniform vec3 uRobot;
  uniform float uPulse;
  uniform sampler2D uSeen;
  uniform vec4 uMap;
  uniform float uPx;
  uniform vec2 uSize;
  uniform vec2 uFog;
  uniform float uDay;
  uniform vec3 uScan;
  uniform float uTime;
  uniform float uKnown;
  uniform float uBoost;
  uniform vec3 uTint;
  uniform float uTintMix;
  uniform float uTwinkle;
  varying vec4 vColor;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    float seen = max(texture2D(uSeen, (world.xz - uMap.xy) / uMap.zw).r, uKnown);
    float gap = distance(world.xz, uRobot.xz) - uPulse;
    // The ring leads with a sharp edge and trails off behind it.
    float ring = gap > 0.0 ? exp(-gap * gap * 3.0) : exp(gap * 0.55);
    ring *= step(0.01, uPulse) * smoothstep(48.0, 20.0, uPulse) * (1.0 - uKnown * 0.8);
    vec4 view = viewMatrix * world;
    float depth = -view.z;
    float fog = 1.0 - smoothstep(uFog.x, uFog.y, depth);
    float near = smoothstep(0.5, 2.5, depth);
    float twinkle = 1.0 - uTwinkle * (0.5 + 0.5 * sin(uTime * 1.7 + position.x * 12.9 + position.y * 78.2));
    vec3 color = mix(tint, uTint, uTintMix);
    color = mix(color, color * vec3(0.42, 0.5, 0.54), uDay);
    vColor.rgb = mix(color, uScan, ring * 0.85);
    vColor.a = clamp(mix(0.2, 0.95, seen) + ring * 0.8 + uBoost, 0.0, 1.0) * fog * near * twinkle;
    gl_PointSize = clamp(size * (1.0 + ring * 0.9 + uBoost * 0.5) * uPx / depth, uSize.x, uSize.y);
    gl_Position = projectionMatrix * view;
  }
`;

const fragmentShader = /* glsl */ `
  varying vec4 vColor;
  void main() {
    float r = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.3, r) * vColor.a;
    if (a < 0.02) discard;
    gl_FragColor = vec4(vColor.rgb, a);
    #include <colorspace_fragment>
  }
`;

export interface CloudOptions {
  /** 1 = always fully visible, without waiting for the lidar. */
  known?: number;
  twinkle?: number;
}

export function cloudMaterial(shared: Shared, options: CloudOptions = {}): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    uniforms: {
      ...shared,
      uKnown: { value: options.known ?? 0 },
      uBoost: { value: 0 },
      uTint: { value: new Color('#ffffff') },
      uTintMix: { value: 0 },
      uTwinkle: { value: options.twinkle ?? 0 },
    },
  });
}

/** Deterministic random numbers, so the world looks the same on every visit. */
export function random(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Collects points, then turns them into one drawable cloud. */
export class CloudBuilder {
  private readonly data: number[] = [];
  readonly rnd: () => number;

  constructor(seed: number) {
    this.rnd = random(seed);
  }

  get count(): number {
    return this.data.length / 7;
  }

  add(x: number, y: number, z: number, color: Color, size: number): void {
    this.data.push(x, y, z, color.r, color.g, color.b, size);
  }

  line(a: number[], b: number[], step: number, color: Color, size: number, jitter = 0): void {
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / step));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const j = () => (this.rnd() - 0.5) * jitter;
      this.add(a[0] + (b[0] - a[0]) * t + j(), a[1] + (b[1] - a[1]) * t + j(), a[2] + (b[2] - a[2]) * t + j(), color, size);
    }
  }

  /** Points scattered over the walls and roof of a box standing on the ground at y. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, step: number, low: Color, high: Color, size: number): void {
    const { rnd } = this;
    const mixed = new Color();
    const wall = (length: number, place: (t: number) => [number, number]) => {
      const count = Math.round((length * h) / (step * step));
      for (let i = 0; i < count; i++) {
        const [px, pz] = place((rnd() - 0.5) * length);
        const v = rnd();
        this.add(x + px, y + v * h, z + pz, mixed.lerpColors(low, high, v), size);
      }
    };
    wall(w, (t) => [t, d / 2]);
    wall(w, (t) => [t, -d / 2]);
    wall(d, (t) => [w / 2, t]);
    wall(d, (t) => [-w / 2, t]);
    const edge = step * 0.45;
    const [l, r, f, b, top] = [x - w / 2, x + w / 2, z + d / 2, z - d / 2, y + h];
    for (const [ex, ez] of [[l, f], [r, f], [r, b], [l, b]]) this.line([ex, y, ez], [ex, top, ez], edge, high, size * 1.15);
    this.line([l, top, f], [r, top, f], edge, high, size * 1.15);
    this.line([r, top, f], [r, top, b], edge, high, size * 1.15);
    this.line([r, top, b], [l, top, b], edge, high, size * 1.15);
    this.line([l, top, b], [l, top, f], edge, high, size * 1.15);
  }

  /** The points are shuffled so that drawing only the first part thins the cloud evenly. */
  build(material: ShaderMaterial): Points<BufferGeometry, ShaderMaterial> {
    const n = this.count;
    const order = new Uint32Array(n);
    for (let i = 0; i < n; i++) order[i] = i;
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(this.rnd() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const position = new Float32Array(n * 3);
    const tint = new Float32Array(n * 3);
    const size = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const o = order[i] * 7;
      for (let k = 0; k < 3; k++) {
        position[i * 3 + k] = this.data[o + k];
        tint[i * 3 + k] = this.data[o + 3 + k];
      }
      size[i] = this.data[o + 6];
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(position, 3));
    geometry.setAttribute('tint', new BufferAttribute(tint, 3));
    geometry.setAttribute('size', new BufferAttribute(size, 1));
    return new Points(geometry, material);
  }
}
