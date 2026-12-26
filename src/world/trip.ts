/** A drive that outlives the page: where the robot stands and what it has found, for this tab only. */
export interface Trip {
  x: number;
  z: number;
  heading: number;
  /** The map, from `Grid.pack`. */
  seen: string;
  /** Leaks already found, by index. */
  found: number[];
}

const KEY = 'trip';
/** Set when the next home page should start with driving. */
const GO = 'trip:go';

export function loadTrip(): Trip | null {
  try {
    const trip = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Trip | null;
    return trip && [trip.x, trip.z, trip.heading].every(Number.isFinite) && Array.isArray(trip.found) ? trip : null;
  } catch {
    return null;
  }
}

export function saveTrip(trip: Trip): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(trip));
  } catch {}
}

/** `asked`: the visitor chose to drive on. `left`: the page was left during a drive, so only going back to it resumes. */
export function planDrive(reason: 'asked' | 'left' | null): void {
  try {
    if (reason) sessionStorage.setItem(GO, reason);
    else sessionStorage.removeItem(GO);
  } catch {}
}

/** Whether this page should start with driving. Answers once. */
export function drivePlanned(): boolean {
  let reason: string | null = null;
  try {
    reason = sessionStorage.getItem(GO);
  } catch {}
  planDrive(null);
  const [entry] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  return reason === 'asked' || (reason === 'left' && (entry?.type === 'back_forward' || entry?.type === 'reload'));
}
