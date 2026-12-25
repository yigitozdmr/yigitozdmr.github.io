/** The road through the world and the camera's stops along it. Distances are in metres; the road runs towards -z. */

export type Vec3 = [number, number, number];

/** Facility map: pixels of the robot's own SLAM map (397 × 302) to world coordinates. */
export const facility = { width: 397, height: 302, scale: 0.16, x: 10, z: -150, px: 160, py: 294 };
export const fromMap = (px: number, py: number): [number, number] => [
  facility.x + (px - facility.px) * facility.scale,
  facility.z - (facility.py - py) * facility.scale,
];

/** Leaks to find while driving, and how close the robot has to get. */
export const leaks = [fromMap(262, 164), fromMap(56, 171), fromMap(27, 66)];
export const LEAK_REACH = 2.3;
/** Room the robot needs around its centre. */
export const ROBOT_RADIUS = 0.6;

const points: [number, number][] = [
  [5.4, 1],
  [14, -6],
  [27, -18],
  [26, -36],
  [12, -50],
  [3, -62],
  [-5, -76],
  [-11, -90],
  [-9, -106],
  [2, -120],
  [10, -134],
  fromMap(161, 292),
  fromMap(161, 215),
  fromMap(150, 178),
  fromMap(128, 156),
  fromMap(92, 153),
  fromMap(50, 163),
  fromMap(31, 142),
  fromMap(30, 95),
  fromMap(25, 40),
  fromMap(24, 6),
  [-9, -206],
  [-4, -218],
  [-1, -230],
  [0, -244],
  [0, -262],
  [0, -278],
  [2, -292],
  [0, -306],
  [0, -330],
  [0, -372],
  [0, -392],
  [2, -406],
  [3, -418],
];

const SAMPLES = 1400;

/** Centripetal-ish Catmull–Rom through the points, sampled at even distances. */
function buildRoad() {
  const raw: [number, number][] = [];
  const at = (i: number) => points[Math.max(0, Math.min(points.length - 1, i))];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < 40; k++) {
      const t = k / 40;
      const f = (p: number, q: number, r: number, s: number) =>
        0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t * t * t);
      raw.push([f(a[0], b[0], c[0], d[0]), f(a[1], b[1], c[1], d[1])]);
    }
  }
  raw.push(points[points.length - 1]);

  const lengths = [0];
  for (let i = 1; i < raw.length; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  }
  const total = lengths[lengths.length - 1];
  const even: [number, number][] = [];
  let j = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const target = (i / (SAMPLES - 1)) * total;
    while (j < lengths.length - 2 && lengths[j + 1] < target) j++;
    const t = (target - lengths[j]) / (lengths[j + 1] - lengths[j] || 1);
    even.push([raw[j][0] + (raw[j + 1][0] - raw[j][0]) * t, raw[j][1] + (raw[j + 1][1] - raw[j][1]) * t]);
  }
  return { even, total };
}

const { even, total } = buildRoad();
export const roadLength = total;
export const roadPoints: readonly [number, number][] = even;

export function roadAt(distance: number): { x: number; z: number; heading: number } {
  const f = Math.max(0, Math.min(1, distance / total)) * (SAMPLES - 1);
  const i = Math.min(Math.floor(f), SAMPLES - 2);
  const t = f - i;
  const [a, b] = [even[i], even[i + 1]];
  return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, heading: Math.atan2(b[0] - a[0], b[1] - a[1]) };
}

/** Distance along the road that is closest to a point. */
export function roadNear(x: number, z: number): number {
  let best = 0;
  let min = Infinity;
  even.forEach((p, i) => {
    const d = (p[0] - x) ** 2 + (p[1] - z) ** 2;
    if (d < min) [min, best] = [d, i];
  });
  return (best / (SAMPLES - 1)) * total;
}

/** Distance from a point to the road, for keeping the ground flat around it. */
export function roadGap(x: number, z: number): number {
  let min = Infinity;
  for (let i = 0; i < even.length; i += 8) min = Math.min(min, (even[i][0] - x) ** 2 + (even[i][1] - z) ** 2);
  return Math.sqrt(min);
}

export interface Stop {
  /** Where the robot waits. */
  robot: [number, number];
  /** What the camera frames, from which side, and how large it is. */
  target: Vec3;
  from: Vec3;
  size: [number, number];
  /** Another side for narrow screens, where the camera stands further back and something could be in the way. */
  narrow?: { from: Vec3; size: [number, number] };
}

const [mapX, mapZ] = fromMap(198, 158);

/** One stop per `data-scene` name used on the page. */
export const stops = {
  home: { robot: [5.4, 1], target: [0, 2.1, -26], from: [0, 0, 1], size: [40, 20] },
  hello: { robot: [3, -62], target: [2.4, 1.25, -62.2], from: [-0.42, 0.16, 1], size: [3.9, 3.6] },
  shap: { robot: [-11, -90], target: [-1, 4.6, -100], from: [-0.36, 0.16, 1], size: [25, 14] },
  facility: { robot: fromMap(131, 158), target: [mapX - 1, 0, mapZ + 1], from: [-0.12, 0.66, 0.75], size: [67, 38] },
  wifi: { robot: [-3, -222], target: [7, 5.6, -236], from: [-0.3, 0.13, 1], size: [26, 17] },
  gate: {
    robot: [0, -254],
    target: [-0.6, 2, -262],
    from: [0.42, 0.2, 1],
    size: [15, 9.5],
    narrow: { from: [-0.3, 0.24, 1], size: [13, 9.5] },
  },
  road: { robot: [2, -290], target: [1.5, 1.6, -290], from: [-0.5, 0.25, 1], size: [8, 6] },
  city: { robot: [0, -322], target: [-7, 8.5, -342], from: [0.2, 0.1, 1], size: [30, 22] },
  avenue: { robot: [0, -358], target: [-4, 8, -376], from: [0.16, 0.16, 1], size: [30, 22] },
  /** Looks up from here; the constellations are hung in front of the camera at the distance that fits the screen. */
  sky: { robot: [0, -384], target: [0, 100, -476], from: [0, -1, 1], size: [86, 36] },
  campus: { robot: [1.4, -402], target: [1.2, 1.2, -402.2], from: [0.4, 0.14, 1], size: [4.4, 3.9] },
  mail: { robot: [3, -418], target: [4.2, 1.5, -420.5], from: [-0.3, 0.12, 1], size: [7.5, 5.2] },
} satisfies Record<string, Stop>;

export type SceneName = keyof typeof stops;
export const isScene = (name: string): name is SceneName => name in stops;
