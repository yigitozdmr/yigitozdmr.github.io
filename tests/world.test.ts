import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { Grid, Pulse } from '../src/world/grid.ts';
import { facility, fromMap, isScene, leaks, LEAK_REACH, ROBOT_RADIUS, roadAt, roadLength, roadNear, roadPoints, stops } from '../src/world/route.ts';

const square = () => new Grid(-20, -20, 40, 40, 0.5);
const at = (grid: Grid, x: number, z: number) => grid.seen[grid.index(x, z)];

test('grid: a circle hits walls and the edge of the map, but not open ground', () => {
  const grid = square();
  grid.blockRect(5, 0, 1, 6);
  assert.equal(grid.hits(0, 0, 0.7), false);
  assert.equal(grid.hits(4.1, 0, 0.7), true);
  assert.equal(grid.hits(3.2, 0, 0.7), false);
  assert.equal(grid.hits(19.8, 0, 0.7), true);
  assert.equal(grid.index(20.1, 0), -1);
});

test('pulse: maps what it crosses and leaves a shadow behind walls', () => {
  const grid = square();
  grid.blockRect(4, 0, 1, 6);
  const pulse = new Pulse(grid, 15);
  assert.equal(pulse.grow(5), false, 'a pulse that has not started maps nothing');
  pulse.start(0, 0);
  assert.equal(grid.explored(), 0);
  assert.equal(pulse.grow(5), true);
  assert.equal(at(grid, 12, 0), 0, 'not reached yet');
  pulse.grow(100);
  assert.equal(pulse.active, false);
  assert.equal(at(grid, -8, 0), 255);
  assert.ok(at(grid, 8, 0) > 0 && at(grid, 8, 0) < 128, 'behind the wall it is darker');
  pulse.start(0, 0);
  pulse.grow(100);
  const before = grid.seen.slice();
  pulse.start(0, 0);
  assert.equal(pulse.grow(100), false, 'repeating the same sweep finds nothing new');
  assert.deepEqual(grid.seen, before);
});

test('grid: a packed map comes back the same, and text from another map is ignored', () => {
  const grid = square();
  const pulse = new Pulse(grid, 15);
  pulse.start(3, -4);
  pulse.grow(100);
  const copy = square();
  copy.unpack(grid.pack());
  assert.ok(grid.explored() > 0.1);
  assert.equal(copy.explored(), grid.explored());
  assert.equal(copy.pack(), grid.pack());
  const other = new Grid(0, 0, 10, 10, 0.5);
  other.unpack(grid.pack());
  assert.equal(other.explored(), 0);
});

test('road: even, clamped, and roadNear is the inverse of roadAt', () => {
  assert.deepEqual([roadAt(-5).x, roadAt(-5).z], [...roadPoints[0]]);
  assert.deepEqual([roadAt(1e6).x, roadAt(1e6).z], [...roadPoints[roadPoints.length - 1]]);
  for (let d = 10; d < roadLength; d += 37) {
    const p = roadAt(d);
    assert.ok(Math.abs(roadNear(p.x, p.z) - d) < 0.5, `at ${d} m`);
  }
});

test('stops: the robot waits near the road, and the page visits them in road order', () => {
  let last = -1;
  for (const [name, stop] of Object.entries(stops)) {
    const [x, z] = stop.robot;
    const d = roadNear(x, z);
    const p = roadAt(d);
    assert.ok(Math.hypot(p.x - x, p.z - z) < 4, `${name} is off the road`);
    assert.ok(d > last, `${name} is out of order`);
    last = d;
  }
  assert.equal(isScene('home'), true);
  assert.equal(isScene('nowhere'), false);
});

const file = fileURLToPath(new URL('../src/assets/world/facility.png', import.meta.url));

test('facility: the road goes through its doors, not its walls', async () => {
  const { data, info } = await sharp(file).greyscale().raw().toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height], [facility.width, facility.height]);
  const { x0, z0 } = { x0: fromMap(0, 0)[0], z0: fromMap(0, 0)[1] };
  for (const [x, z] of roadPoints) {
    const px = Math.round((x - x0) / facility.scale);
    const py = Math.round((z - z0) / facility.scale);
    if (px < 0 || py < 0 || px >= facility.width || py >= facility.height) continue;
    assert.ok(data[(py * info.width + px) * info.channels] > 128, `wall on the road at pixel ${px}, ${py}`);
  }
});

test('facility: every leak and both exits can be reached by driving', async () => {
  const { data, info } = await sharp(file).greyscale().raw().toBuffer({ resolveWithObject: true });
  // The same grid as the scene's.
  const grid = new Grid(-64, -470, 128, 494, 0.8);
  for (let py = 0; py < info.height; py++) {
    for (let px = 0; px < info.width; px++) if (data[(py * info.width + px) * info.channels] < 128) grid.block(...fromMap(px, py));
  }
  const step = 0.25;
  const todo: [number, number][] = [[0, 0]];
  const seen = new Set(['0,0']);
  const [startX, startZ] = stops.facility.robot;
  const left = new Set<[number, number]>([...leaks, [10, -138], [-9, -206]]);
  while (todo.length && left.size) {
    const [i, j] = todo.pop()!;
    const [x, z] = [startX + i * step, startZ + j * step];
    for (const leak of left) if (Math.hypot(leak[0] - x, leak[1] - z) < LEAK_REACH) left.delete(leak);
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
      const key = `${a},${b}`;
      const [nx, nz] = [startX + a * step, startZ + b * step];
      if (seen.has(key) || Math.hypot(nx - startX, nz - startZ) > 90 || grid.hits(nx, nz, ROBOT_RADIUS)) continue;
      seen.add(key);
      todo.push([a, b]);
    }
  }
  assert.deepEqual([...left], []);
});
