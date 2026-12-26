import type { Vector3 } from 'three';
import type { Grid } from './grid';
import type { Robot } from './robot';
import { facility, ROBOT_RADIUS as RADIUS } from './route';

const TOP_SPEED = 13;

/** Keyboard and touch driving. */
export class Driver {
  private readonly keys = new Set<string>();
  private stick = { x: 0, y: 0 };
  private speed = 0;
  /** While waiting, the keys belong to the page. */
  private waiting = false;
  private readonly robot: Robot;
  private readonly grid: Grid;
  private readonly stop: AbortController;

  constructor(robot: Robot, grid: Grid, pad: HTMLElement | null) {
    this.robot = robot;
    this.grid = grid;
    this.stop = new AbortController();
    const { signal } = this.stop;
    const used = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD']);
    window.addEventListener(
      'keydown',
      (event) => {
        if (this.waiting || !used.has(event.code) || event.ctrlKey || event.metaKey || event.altKey) return;
        event.preventDefault();
        this.keys.add(event.code);
      },
      { signal },
    );
    window.addEventListener('keyup', (event) => this.keys.delete(event.code), { signal });
    window.addEventListener('blur', () => this.keys.clear(), { signal });
    if (!pad) return;
    const knob = pad.firstElementChild as HTMLElement;
    const move = (event: PointerEvent) => {
      const box = pad.getBoundingClientRect();
      const half = box.width / 2;
      let x = (event.clientX - box.left - half) / half;
      let y = (event.clientY - box.top - half) / half;
      const length = Math.hypot(x, y);
      if (length > 1) [x, y] = [x / length, y / length];
      this.stick = { x, y };
      knob.style.translate = `${x * half * 0.6}px ${y * half * 0.6}px`;
    };
    const release = () => {
      this.stick = { x: 0, y: 0 };
      knob.style.translate = '';
    };
    pad.addEventListener('pointerdown', (event) => (pad.setPointerCapture(event.pointerId), move(event)), { signal });
    pad.addEventListener('pointermove', (event) => pad.hasPointerCapture(event.pointerId) && move(event), { signal });
    pad.addEventListener('pointerup', release, { signal });
    pad.addEventListener('pointercancel', release, { signal });
  }

  /** The robot stands still while the visitor reads. */
  wait(waiting: boolean): void {
    if (waiting === this.waiting) return;
    this.waiting = waiting;
    this.keys.clear();
    this.stick = { x: 0, y: 0 };
    this.speed = this.robot.speed = 0;
  }

  dispose(): void {
    this.stop.abort();
  }

  update(dt: number): void {
    const { keys, robot, grid } = this;
    const on = (a: string, b: string) => (keys.has(a) || keys.has(b) ? 1 : 0);
    const gas = Math.max(-1, Math.min(1, on('ArrowUp', 'KeyW') - on('ArrowDown', 'KeyS') - this.stick.y));
    const steer = Math.max(-1, Math.min(1, on('ArrowRight', 'KeyD') - on('ArrowLeft', 'KeyA') + this.stick.x));
    const goal = gas * (gas < 0 ? TOP_SPEED * 0.55 : TOP_SPEED);
    this.speed += (goal - this.speed) * (1 - Math.exp(-dt * (gas ? 2.6 : 4)));
    if (Math.abs(this.speed) < 0.03) this.speed = 0;
    // It can turn on the spot, like the real one.
    robot.heading -= steer * dt * 2.5 * (this.speed < -0.5 ? -1 : 1);

    const dx = Math.sin(robot.heading) * this.speed * dt;
    const dz = Math.cos(robot.heading) * this.speed * dt;
    const free = (x: number, z: number) => !grid.hits(x, z, RADIUS) || grid.hits(robot.x, robot.z, RADIUS);
    if (free(robot.x + dx, robot.z + dz)) {
      robot.x += dx;
      robot.z += dz;
    } else if (free(robot.x + dx, robot.z)) {
      robot.x += dx;
      this.speed *= 0.96;
    } else if (free(robot.x, robot.z + dz)) {
      robot.z += dz;
      this.speed *= 0.96;
    } else this.speed *= -0.25;
    robot.speed = this.speed;
  }

  /** Chase camera: behind the robot, a little above it. */
  camera(position: Vector3, look: Vector3, narrow: boolean): void {
    const { robot } = this;
    // Between the facility's walls it climbs, so that they do not block the view.
    const inside = robot.x > facility.x - 26 && robot.x < facility.x + 40 && robot.z < facility.z + 6 && robot.z > facility.z - 50;
    const back = inside ? 6 : narrow ? 9.5 : 7.6;
    const up = inside ? 9 : narrow ? 5 : 3.7;
    const ahead = inside ? 1.5 : 4;
    position.set(robot.x - Math.sin(robot.heading) * back, robot.y + up, robot.z - Math.cos(robot.heading) * back);
    look.set(robot.x + Math.sin(robot.heading) * ahead, robot.y + 1.2, robot.z + Math.cos(robot.heading) * ahead);
  }
}
