/**
 * Occupancy grid of the world, seen from above. The robot's lidar walks rays over it:
 * a ray lights every cell it crosses and mostly stops at the first solid one.
 */
export class Grid {
  /** 1 = blocked. */
  readonly solid: Uint8Array;
  /** 0 = unknown, 255 = scanned. Uploaded to the GPU as a texture. */
  readonly seen: Uint8Array;
  readonly x0: number;
  readonly z0: number;
  readonly cols: number;
  readonly rows: number;
  readonly cell: number;

  constructor(x0: number, z0: number, width: number, depth: number, cell: number) {
    this.x0 = x0;
    this.z0 = z0;
    this.cell = cell;
    this.cols = Math.ceil(width / cell);
    this.rows = Math.ceil(depth / cell);
    this.solid = new Uint8Array(this.cols * this.rows);
    this.seen = new Uint8Array(this.cols * this.rows);
  }

  index(x: number, z: number): number {
    const c = Math.floor((x - this.x0) / this.cell);
    const r = Math.floor((z - this.z0) / this.cell);
    return c < 0 || r < 0 || c >= this.cols || r >= this.rows ? -1 : r * this.cols + c;
  }

  block(x: number, z: number): void {
    const i = this.index(x, z);
    if (i >= 0) this.solid[i] = 1;
  }

  blockRect(x: number, z: number, width: number, depth: number): void {
    const step = this.cell / 2;
    for (let dx = -width / 2; dx <= width / 2; dx += step) {
      for (let dz = -depth / 2; dz <= depth / 2; dz += step) this.block(x + dx, z + dz);
    }
  }

  /** True when a circle touches a solid cell or leaves the map. */
  hits(x: number, z: number, radius: number): boolean {
    const n = Math.ceil(radius / this.cell);
    for (let r = -n; r <= n; r++) {
      for (let c = -n; c <= n; c++) {
        const px = x + c * this.cell;
        const pz = z + r * this.cell;
        const i = this.index(px, pz);
        if (i < 0) return true;
        if (!this.solid[i]) continue;
        // Nearest point of that cell to the circle's centre.
        const cx = this.x0 + (Math.floor((px - this.x0) / this.cell) + 0.5) * this.cell;
        const cz = this.z0 + (Math.floor((pz - this.z0) / this.cell) + 0.5) * this.cell;
        const nx = Math.max(Math.abs(x - cx) - this.cell / 2, 0);
        const nz = Math.max(Math.abs(z - cz) - this.cell / 2, 0);
        if (nx * nx + nz * nz < radius * radius) return true;
      }
    }
    return false;
  }

  reveal(i: number, amount: number): boolean {
    if (this.seen[i] >= amount) return false;
    this.seen[i] = amount;
    return true;
  }

  /** The mapped cells as text, one bit per cell. */
  pack(): string {
    const bits = new Uint8Array(Math.ceil(this.seen.length / 8));
    this.seen.forEach((value, i) => value > 100 && (bits[i >> 3] |= 1 << (i & 7)));
    let text = '';
    for (const byte of bits) text += String.fromCharCode(byte);
    return btoa(text);
  }

  /** Adds the cells of an earlier `pack` to the map. Text from another map is ignored. */
  unpack(packed: string): void {
    const text = atob(packed);
    if (text.length !== Math.ceil(this.seen.length / 8)) return;
    for (let i = 0; i < this.seen.length; i++) if (text.charCodeAt(i >> 3) & (1 << (i & 7))) this.seen[i] = 255;
  }

  explored(): number {
    let n = 0;
    for (const value of this.seen) if (value > 100) n++;
    return n / this.seen.length;
  }
}

const RAYS = 220;
/** How much of the light gets past a wall, so that shadows stay readable. */
const LEAK = 0.42;

/** One lidar sweep: a ring that grows from the robot and maps what it crosses. */
export class Pulse {
  x = 0;
  z = 0;
  radius = 0;
  active = false;
  private readonly strength = new Float32Array(RAYS);
  private readonly grid: Grid;
  private readonly range: number;

  constructor(grid: Grid, range: number) {
    this.grid = grid;
    this.range = range;
  }

  start(x: number, z: number): void {
    this.x = x;
    this.z = z;
    this.radius = 0;
    this.active = true;
    this.strength.fill(1);
  }

  /** Grows the ring to `radius`; returns true when new cells were mapped. */
  grow(radius: number): boolean {
    if (!this.active) return false;
    const { grid } = this;
    const end = Math.min(radius, this.range);
    let changed = false;
    for (let k = 0; k < RAYS; k++) {
      const angle = (k / RAYS) * Math.PI * 2;
      const dx = Math.cos(angle);
      const dz = Math.sin(angle);
      for (let r = this.radius; r < end; r += grid.cell * 0.7) {
        const i = grid.index(this.x + dx * r, this.z + dz * r);
        if (i < 0) break;
        const fade = 1 - Math.max(0, r / this.range - 0.6) * 1.6;
        if (grid.reveal(i, Math.round(255 * this.strength[k] * fade))) changed = true;
        if (grid.solid[i] && this.strength[k] === 1) this.strength[k] = LEAK;
      }
    }
    this.radius = end;
    if (end >= this.range) this.active = false;
    return changed;
  }
}
