import {
  Color,
  DataTexture,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  type Points,
  RedFormat,
  Scene,
  SphereGeometry,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
} from 'three';
import type { Shared } from './cloud';
import { Driver } from './drive';
import { Grid, Pulse } from './grid';
import { backdrop, Bars, buildFacility, city, Constellations, Gate, height as height3, mailbox, Signals, sky, terrain } from './landmarks';
import { Letters } from './letters';
import { Robot } from './robot';
import { isScene, LEAK_REACH, leaks as leakSpots, roadAt, roadGap, roadNear, type SceneName, type Stop, stops } from './route';
import { state } from './state';
import { loadTrip, saveTrip } from './trip';

const FOV = 40;
const TAN = Math.tan((FOV / 2) * (Math.PI / 180));
const EYE = 2.1;
const LETTERS_Z = -26;
const HOME_Z = 12;
const PULSE_SPEED = 20;
const PULSE_RANGE = 48;

/** Colours that change between night (dark theme) and day (light theme). */
const themes = {
  top: ['#03151b', '#7fc3cf'],
  middle: ['#0a3a48', '#c4e4e2'],
  horizon: ['#145263', '#f7ecd2'],
  glow: ['#ffa05c', '#ffd58c'],
  ember: ['#b0506a', '#ffdcae'],
  ground: ['#05222a', '#dfeae6'],
  silhouette: ['#0a2f3b', '#a9ccd0'],
  solid: ['#07262f', '#c9dcdb'],
  wall: ['#4a2a2c', '#eab59c'],
  scan: ['#ffb02e', '#e06a00'],
} as const;

interface Frame {
  position: Vector3;
  look: Vector3;
  /** Where on the screen the target sits, as fractions. */
  at: Vector2;
  road: number;
}

/** Sent to the page on every frame of a drive, as the detail of `world:drive`. */
export interface DriveDetail {
  found: number;
  total: number;
  nearest: SceneName;
  /** Near enough to look into the place. */
  close: boolean;
  explored: number;
}

const pause = () => new Promise<void>((resolve) => setTimeout(resolve));
const ease = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export async function createWorld(canvas: HTMLCanvasElement): Promise<void> {
  const root = document.documentElement;
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.3, 900);

  const colors = Object.fromEntries(Object.entries(themes).map(([name, [night]]) => [name, new Color(night)])) as Record<keyof typeof themes, Color>;
  const grid = new Grid(-64, -470, 128, 494, 0.8);
  const seen = new DataTexture(grid.seen, grid.cols, grid.rows, RedFormat);
  seen.minFilter = seen.magFilter = LinearFilter;
  seen.unpackAlignment = 1;
  seen.needsUpdate = true;
  const shared: Shared = {
    uRobot: { value: new Vector3() },
    uPulse: { value: 0 },
    uSeen: { value: seen },
    uMap: { value: new Vector4(grid.x0, grid.z0, grid.cols * grid.cell, grid.rows * grid.cell) },
    uPx: { value: 1 },
    uSize: { value: new Vector2(1.1, 14) },
    uFog: { value: new Vector2(46, 118) },
    uDay: { value: 0 },
    uScan: { value: colors.scan },
    uTime: { value: 0 },
  };

  // Building is split up so that the page stays responsive.
  const moon = new Vector3(0.3, 0.2, -1);
  const dome = sky(colors, shared.uDay, moon);
  const fog = new Fog(colors.horizon, 32, 124);
  scene.fog = fog;
  const far = backdrop(shared, colors.silhouette);
  const silhouettes: MeshBasicMaterial[] = [];
  far.group.traverse((item) => {
    if (item instanceof Mesh) silhouettes.push(item.material as MeshBasicMaterial);
  });
  scene.add(dome, far.group, ...terrain(shared, colors));
  await pause();
  const plant = await buildFacility(shared, grid);
  const solid = new MeshBasicMaterial({ color: colors.solid });
  const wall = new MeshBasicMaterial({ color: colors.wall, vertexColors: true });
  scene.add(new Mesh(plant.geometry, wall), plant.cloud);
  const leaks = leakSpots.map(([x, z]) => {
    const leak = new Mesh(new SphereGeometry(0.42, 20, 14), new MeshBasicMaterial({ color: '#5dff9b', transparent: true, opacity: 0.9 }));
    leak.position.set(x, 0.7, z);
    scene.add(leak);
    return leak;
  });
  await pause();
  const bars = new Bars(shared, grid);
  const signals = new Signals(shared, grid, state.risks);
  const gate = new Gate(shared, grid);
  scene.add(bars.group, signals.group, gate.group);
  await pause();
  const buildings = city(shared, grid, colors.solid);
  buildings.traverse((item) => {
    if (item instanceof Mesh) (item as Mesh).material = solid;
  });
  const counts = [...document.querySelectorAll<HTMLElement>('[data-stars]')].map((item) => Number(item.dataset.stars));
  const constellations = new Constellations(shared, counts.length ? counts : [7, 6, 4, 7, 10, 5], window.innerWidth < 900 ? 2 : 3);
  scene.add(buildings, constellations.group, mailbox(shared, grid));
  await pause();

  const heading = document.querySelector<HTMLElement>('[data-letters]');
  let letters: Letters | null = null;
  if (heading) {
    await document.fonts.load('800 expanded 100px Archivo', heading.textContent ?? '').catch(() => []);
    letters = new Letters(shared, heading);
    letters.group.position.z = LETTERS_Z;
    scene.add(letters.group);
  }

  const robot = new Robot();
  const lights = new Group();
  const sun = new DirectionalLight('#ffd9a8', 2.4);
  sun.position.set(6, 7, 3);
  const rim = new DirectionalLight('#d8f1ff', 1.1);
  rim.position.set(-6, 4, -6);
  const fill = new HemisphereLight('#bfe9ef', '#1b3b40', 1.5);
  lights.add(sun, sun.target, rim, rim.target, fill);
  scene.add(robot.group, lights);

  // ---- Layout: which scene belongs to which scroll position ----
  let width = 1;
  let height = 1;
  let frames: Frame[] = [];
  let names: SceneName[] = [];
  /** Scroll ranges in which the camera rests at a stop (or travels between two stops of one section). */
  let holds: { from: number; to: number; first: number; last: number; top: number }[] = [];
  const sections = [...document.querySelectorAll<HTMLElement>('[data-scene]')];
  let level = 0;
  const ratios = [1.75, 1.25, 1, 0.8];

  function frameFor(name: SceneName, side: string): Frame {
    const stop: Stop = stops[name];
    const narrow = width < 900;
    const aspect = width / height;
    const { from, size } = (narrow && stop.narrow) || stop;
    const road = roadNear(stop.robot[0], stop.robot[1]);
    if (name === 'home' && letters) {
      const mark = heading!.querySelector('[data-line]:last-child i')!.getBoundingClientRect().bottom + window.scrollY;
      const distance = HOME_Z - LETTERS_Z;
      const unit = (2 * distance * TAN) / height;
      letters.place(unit, width / 2, mark);
      const horizon = (mark - EYE / unit) / height;
      return { position: new Vector3(0, EYE, HOME_Z), look: new Vector3(0, EYE, LETTERS_Z), at: new Vector2(0.5, horizon), road };
    }
    const wide = side === 'center';
    const [w, h] = narrow ? [0.94, wide ? 0.5 : 0.36] : wide ? [0.96, 0.44] : [0.5, 0.74];
    const at = narrow
      ? new Vector2(0.5, wide ? 0.36 : 0.29)
      : wide
        ? new Vector2(0.5, 0.31)
        : new Vector2(side === 'left' ? 0.715 : 0.285, 0.52);
    const distance = Math.max(size[0] / (w * 2 * TAN * aspect), size[1] / (h * 2 * TAN));
    if (name === 'sky') {
      const [across, up] = narrow ? [52, 58] : size;
      const position = new Vector3(0, 12, -398);
      const reach = Math.max(across / (w * 2 * TAN * aspect), up / (h * 2 * TAN));
      const look = position.clone().add(new Vector3(0, 0.71, -0.71).multiplyScalar(reach));
      constellations.group.position.copy(look);
      constellations.group.lookAt(position);
      return { position, look, at, road };
    }
    const look = new Vector3(...stop.target);
    const position = new Vector3(...from).normalize().multiplyScalar(distance).add(look);
    position.y = Math.max(position.y, 0.5);
    return { position, look, at, road };
  }

  function layout(): void {
    width = window.innerWidth;
    height = canvas.clientHeight || window.innerHeight;
    const ratio = Math.min(window.devicePixelRatio, ratios[level]);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const px = (height * ratio) / (2 * TAN);
    shared.uPx.value = px;
    shared.uSize.value.set(1.15 * ratio, 9 * ratio);
    frames = [];
    names = [];
    holds = sections.map((section) => {
      const box = section.getBoundingClientRect();
      const top = box.top + window.scrollY;
      const first = frames.length;
      for (const name of section.dataset.scene!.split(' ')) {
        const known = isScene(name) ? name : 'road';
        names.push(known);
        frames.push(frameFor(known, section.dataset.side ?? 'center'));
      }
      const [from, to] = [top - height * 0.14, top + box.height - height * 0.86];
      const middle = (from + to) / 2;
      return { from: Math.min(from, middle), to: Math.max(to, middle), first, last: frames.length - 1, top };
    });
    letters?.scale(px);
    // Narrow screens see less of the sky, so the moon moves in.
    moon.x = Math.min(0.3, camera.aspect * 0.235);
    const narrow = width < 900;
    home.set(Math.min(5.4, camera.aspect * (narrow ? 0.95 : 3.05)), narrow ? 2.9 : 1);
    dirty = true;
  }

  function progressAt(y: number): number {
    if (y <= holds[0].from) return 0;
    for (let i = 0; i < holds.length; i++) {
      const hold = holds[i];
      if (y <= hold.to) return lerp(hold.first, hold.last, Math.max(0, (y - hold.from) / Math.max(1, hold.to - hold.from)));
      const next = holds[i + 1];
      if (next && y < next.from) return hold.last + ease((y - hold.to) / (next.from - hold.to));
    }
    return frames.length - 1;
  }

  /** Where the robot waits on the first screen (x and z). */
  const home = new Vector2();

  const scrims = { left: 0, right: 0 };
  function shade(): void {
    // The side with text gets a darker ground behind it.
    const goal = { left: 0, right: 0 };
    for (const section of sections) {
      const box = section.getBoundingClientRect();
      const visible = Math.min(box.bottom, height) - Math.max(box.top, 0);
      const side = section.dataset.side;
      if (side === 'left' || side === 'right') goal[side] = Math.max(goal[side], Math.min(1, (visible / height) * 2.2 - 0.3));
    }
    for (const side of ['left', 'right'] as const) {
      if (Math.abs(goal[side] - scrims[side]) < 0.004) continue;
      scrims[side] = goal[side];
      root.style.setProperty(`--scrim-${side}`, Math.max(0, goal[side]).toFixed(3));
    }
  }

  // ---- State that changes from frame to frame ----
  let dirty = true;
  let progress = 0;
  let time = 0;
  let day = root.dataset.theme === 'light' ? 1 : 0;
  let intro = letters && !state.still && window.scrollY < window.innerHeight * 0.4 ? 0 : 1;
  let restless = 0;
  let wait = 0.35;
  let driver: Driver | null = null;
  /** Where the visitor left the robot. The next drive goes on from there. */
  let parked: { x: number; z: number; heading: number } | null = null;
  const pulse = new Pulse(grid, PULSE_RANGE);
  const position = new Vector3();
  const look = new Vector3();
  const at = new Vector2(0.5, 0.5);
  const pointer = new Vector2(0, 0);
  const sway = new Vector2();
  let pointerUsed = false;
  const gaze = new Vector3();

  function paint(): void {
    for (const name of Object.keys(themes) as (keyof typeof themes)[]) {
      colors[name].set(themes[name][0]).lerp(new Color(themes[name][1]), day);
    }
    solid.color.copy(colors.solid);
    wall.color.copy(colors.wall);
    for (const material of silhouettes) material.color.copy(colors.silhouette);
    shared.uDay.value = day;
    far.stars.visible = day < 0.6;
    robot.day = day > 0.5;
    if (letters) letters.day = day;
    fill.intensity = lerp(1.5, 2.6, day);
  }

  function place(p: number, dt: number): void {
    const i = Math.min(Math.floor(p), frames.length - 1);
    const next = Math.min(i + 1, frames.length - 1);
    const t = p - i;
    const [a, b] = [frames[i], frames[next]];
    position.lerpVectors(a.position, b.position, t);
    look.lerpVectors(a.look, b.look, t);
    at.lerpVectors(a.at, b.at, t);
    // The stars scroll away with the page, so that the text below never runs over them.
    const stars = names.indexOf('sky');
    if (stars >= 0 && Math.abs(p - stars) < 1) {
      const passed = Math.max(0, window.scrollY - holds.find((hold) => hold.first === stars)!.top);
      at.y -= Math.min(1, passed / height) * (1 - Math.abs(p - stars));
    }
    const before = { x: robot.x, z: robot.z };
    const spot = roadAt(lerp(a.road, b.road, t));
    if (names[0] === 'home' && p < 0.6) {
      const k = 1 - ease(p / 0.6);
      spot.x += (home.x - spot.x) * k;
      spot.z += (home.y - spot.z) * k;
    }
    if (intro < 1 && p < 0.05) {
      // On arrival the robot drives in from the left.
      intro = Math.min(1, intro + dt / 3.4);
      const k = 1 - (1 - intro) ** 2.4;
      const reach = 2 + (width / height) * 6;
      spot.x = lerp(-reach, spot.x, k);
      spot.z = lerp(3.4, spot.z, k);
      spot.heading = Math.PI / 2 + 0.12;
    } else intro = 1;
    robot.x = spot.x;
    robot.z = spot.z;
    const step = Math.hypot(robot.x - before.x, robot.z - before.z);
    const forward = Math.sin(spot.heading) * (robot.x - before.x) + Math.cos(spot.heading) * (robot.z - before.z) >= 0;
    robot.speed = Math.min(30, step / Math.max(dt, 0.001));
    restless = robot.speed > 0.4 ? 0 : restless + dt;
    // Under way it follows the road; once it has arrived it turns to the visitor.
    const resting = restless > 0.25;
    const goal = resting ? Math.atan2(position.x - robot.x, position.z - robot.z) + 0.42 : spot.heading + (forward ? 0 : Math.PI);
    robot.heading += turn(robot.heading, goal) * (1 - Math.exp(-dt * (resting ? 3.2 : 9)));
  }

  /** Eases the camera back to the page after a drive. */
  let back = 1;
  const from = { position: new Vector3(), look: new Vector3(), at: new Vector2() };

  function leave(): void {
    driver?.dispose();
    driver = null;
    restless = 0;
    robot.y = 0;
    parked = { x: robot.x, z: robot.z, heading: robot.heading };
    progress = progressAt(window.scrollY);
    back = 0;
    from.position.copy(position);
    from.look.copy(look);
    from.at.copy(at);
  }

  function drive(dt: number): void {
    if (!driver) {
      driver = new Driver(robot, grid, document.querySelector('[data-pad]'));
      if (parked) Object.assign(robot, parked);
      else robot.heading = roadAt(roadNear(robot.x, robot.z)).heading;
      intro = 1;
    }
    driver.wait(Boolean(state.reading));
    if (state.reading) {
      // The robot waits; the camera shows the scene the way the page does.
      const frame = frames[names.indexOf(state.reading)];
      const k = state.still ? 1 : 1 - Math.exp(-dt * 3);
      position.lerp(frame.position, k);
      look.lerp(frame.look, k);
      at.lerp(frame.at, k);
      return;
    }
    driver.update(Math.min(dt, 0.06));
    const ground = height3(robot.x, robot.z, roadGap(robot.x, robot.z));
    robot.y += (ground - robot.y) * Math.min(1, dt * 10);
    const goalPosition = new Vector3();
    const goalLook = new Vector3();
    driver.camera(goalPosition, goalLook, width < 900);
    const k = 1 - Math.exp(-dt * 3.4);
    position.lerp(goalPosition, k);
    look.lerp(goalLook, 1 - Math.exp(-dt * 5));
    at.lerp(new Vector2(0.5, width < 900 ? 0.44 : 0.52), k);

    leaks.forEach((leak) => {
      if (!leak.visible || Math.hypot(leak.position.x - robot.x, leak.position.z - robot.z) > LEAK_REACH) return;
      leak.visible = false;
      robot.cheer();
    });
    let nearest = names[0];
    let gap = Infinity;
    names.forEach((name) => {
      const { target, robot: spot } = stops[name];
      const d = Math.min(Math.hypot(target[0] - robot.x, target[2] - robot.z), Math.hypot(spot[0] - robot.x, spot[1] - robot.z));
      if (d < gap) [gap, nearest] = [d, name];
    });
    const detail: DriveDetail = {
      found: leaks.filter((leak) => !leak.visible).length,
      total: leaks.length,
      nearest,
      close: gap < 26,
      explored: grid.explored(),
    };
    window.dispatchEvent(new CustomEvent('world:drive', { detail }));
  }

  function update(dt: number): void {
    time += dt;
    shared.uTime.value = time;
    const goalDay = root.dataset.theme === 'light' ? 1 : 0;
    if (day !== goalDay) {
      day = Math.abs(goalDay - day) < 0.01 ? goalDay : day + (goalDay - day) * (1 - Math.exp(-dt * 4.5));
      paint();
    }

    if (state.driving) drive(dt);
    else {
      if (driver) leave();
      const goal = progressAt(window.scrollY);
      progress = state.still ? Math.round(goal) : progress + (goal - progress) * (1 - Math.exp(-dt * 5.5));
      if (Math.abs(goal - progress) < 0.0004) progress = goal;
      place(progress, dt);
      if (back < 1) {
        back = state.still ? 1 : Math.min(1, back + dt / 1.6);
        const t = ease(back);
        position.lerpVectors(from.position, position, t);
        look.lerpVectors(from.look, look, t);
        at.lerpVectors(from.at, at, t);
      }
    }

    // Lidar: a new ring starts when the last one is done, or when the robot has left it behind.
    if (state.still && !state.driving) {
      if (grid.seen[0] !== 255) {
        grid.seen.fill(255);
        seen.needsUpdate = true;
      }
      shared.uPulse.value = 0;
    } else {
      const strayed = Math.hypot(robot.x - pulse.x, robot.z - pulse.z);
      if (!pulse.active) wait -= dt;
      if ((!pulse.active && wait <= 0) || (strayed > 13 && pulse.radius > 9)) {
        pulse.start(robot.x, robot.z);
        shared.uRobot.value.set(robot.x, 0, robot.z);
        wait = 1.5;
      }
      if (pulse.active) {
        if (pulse.grow(pulse.radius + dt * PULSE_SPEED)) seen.needsUpdate = true;
        shared.uPulse.value = pulse.active ? pulse.radius : 0;
      }
    }

    bars.set(state.shap);
    bars.update(dt);
    signals.active = state.network;
    signals.update(state.still ? 1.3 : time, dt);
    gate.open = state.gateOpen;
    gate.update(dt, robot.z < -258 && robot.z > -272);
    constellations.active = state.constellation;
    constellations.update(dt, day);
    leaks.forEach((leak, i) => leak.scale.setScalar(1 + (state.still ? 0 : Math.sin(time * 3.4 + i) * 0.22)));

    // The camera leans a little towards the pointer.
    if (!state.still && (!state.driving || state.reading)) sway.lerp(pointer, 1 - Math.exp(-dt * 2.6));
    else sway.set(0, 0);
    const distance = position.distanceTo(look);
    const onLetters = Math.max(0, 1 - progress * 4);
    const amount = Math.min(distance, 26) * lerp(0.05, 0.035, onLetters);
    camera.position.copy(position);
    camera.position.x += sway.x * amount;
    camera.position.y = Math.max(0.45, camera.position.y - sway.y * amount * 0.4);
    camera.lookAt(look);
    camera.setViewOffset(width, height, (0.5 - at.x) * width, (0.5 - at.y) * height, width, height);
    camera.updateMatrixWorld();

    // Its eyes follow the pointer.
    let target: Vector3 | null = null;
    if (!state.driving && restless > 0.2) {
      if (pointerUsed) {
        gaze.set(pointer.x, -pointer.y, 0.5).unproject(camera).sub(camera.position).normalize();
        target = gaze.multiplyScalar(camera.position.distanceTo(robot.group.position) * 0.55).add(camera.position);
      } else target = camera.position;
    }
    robot.update(state.still ? 0 : dt, state.still ? 0 : time, target);
    lights.position.set(robot.x, 0, robot.z);
    far.group.position.set(camera.position.x, 0, camera.position.z);
    dome.position.copy(camera.position);

    // The haze starts further away when the camera steps back to show something large.
    const reach = Math.max(0, distance - 44);
    shared.uFog.value.set(46 + reach * 1.15, 118 + reach * 1.6);
    fog.near = 34 + reach * 1.1;
    fog.far = 122 + reach * 1.6;
    fog.color.copy(colors.horizon);
    constellations.group.visible = camera.position.z < -300;
  }

  // ---- Loop ----
  let last = 0;
  let slow = 0;
  let onScreen = true;
  const clouds: Points[] = [];
  scene.traverse((item) => {
    if ((item as Points).isPoints) clouds.push(item as Points);
  });
  // The name keeps all of its points.
  const lettering = new Set<unknown>();
  letters?.group.traverse((item) => lettering.add(item));

  /** Drops resolution first, then points, on devices that cannot keep up. */
  function watch(dt: number): void {
    slow = dt > 0.026 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow < 45 || level >= ratios.length - 1) return;
    slow = 0;
    level++;
    if (level >= 2) {
      for (const cloud of clouds) {
        const count = cloud.geometry.getAttribute('position').count;
        if (count > 3000 && !lettering.has(cloud)) cloud.geometry.setDrawRange(0, Math.round(count * (level === 2 ? 0.7 : 0.5)));
      }
    }
    layout();
  }

  function frame(now: number): void {
    requestAnimationFrame(frame);
    const dt = Math.min(0.12, (now - last) / 1000 || 0.016);
    const real = now - last;
    last = now;
    if (!onScreen && !state.driving) return;
    shade();
    if (state.still && !state.driving) {
      const goal = Math.round(progressAt(window.scrollY));
      if (!dirty && goal === progress) return;
      dirty = false;
      robot.speed = 0;
      restless = 1;
      place(goal, 1);
      restless = 1;
      update(3);
    } else {
      update(dt);
      if (real < 200) watch(dt);
    }
    renderer.render(scene, camera);
  }

  const measure = () => {
    layout();
    if (!state.driving) progress = progressAt(window.scrollY);
  };
  let timer = 0;
  new ResizeObserver(() => {
    clearTimeout(timer);
    timer = window.setTimeout(measure, 120);
  }).observe(document.body);
  window.addEventListener('resize', () => {
    // Mobile browsers resize the window when the address bar hides; only a new width matters there.
    if (window.innerWidth !== width || Math.abs((canvas.clientHeight || 0) - height) > 2) measure();
  });
  const touched = () => (dirty = true);
  window.addEventListener('world:touch', touched);
  new MutationObserver(touched).observe(root, { attributeFilter: ['data-theme'] });
  window.addEventListener(
    'pointermove',
    (event) => {
      pointerUsed = event.pointerType === 'mouse';
      pointer.set((event.clientX / width) * 2 - 1, (event.clientY / height) * 2 - 1);
    },
    { passive: true },
  );
  new IntersectionObserver(([entry]) => (onScreen = entry.isIntersecting)).observe(canvas);
  // A drive goes on after a visit to another page.
  const trip = loadTrip();
  if (trip) {
    parked = { x: trip.x, z: trip.z, heading: trip.heading };
    grid.unpack(trip.seen);
    leaks.forEach((leak, i) => (leak.visible = !trip.found.includes(i)));
  }
  window.addEventListener('pagehide', () => {
    const { x, z, heading } = driver ? robot : (parked ?? robot);
    if (driver || parked) saveTrip({ x, z, heading, seen: grid.pack(), found: leaks.flatMap((leak, i) => (leak.visible ? [] : [i])) });
  });
  canvas.addEventListener('webglcontextlost', () => root.removeAttribute('data-world'));

  layout();
  progress = progressAt(window.scrollY);
  paint();
  position.copy(frames[0].position);
  look.copy(frames[0].look);
  if (state.still) grid.seen.fill(255);
  renderer.compile(scene, camera);
  update(0.016);
  renderer.render(scene, camera);
  root.dataset.world = 'on';
  requestAnimationFrame(frame);
}
