import { state, touch } from './state';

const canvas = document.querySelector<HTMLCanvasElement>('[data-world-canvas]');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const root = document.documentElement;

let choice: string | null = null;
try {
  choice = localStorage.getItem('motion');
} catch {}

function apply(): void {
  state.still = choice ? choice === 'off' : calm.matches;
  root.dataset.motion = state.still ? 'off' : 'on';
  for (const button of document.querySelectorAll<HTMLElement>('[data-motion-toggle]')) {
    button.setAttribute('aria-pressed', String(state.still));
  }
  touch();
}

apply();
calm.addEventListener('change', apply);
for (const button of document.querySelectorAll('[data-motion-toggle]')) {
  button.addEventListener('click', () => {
    choice = state.still ? 'on' : 'off';
    try {
      localStorage.setItem('motion', choice);
    } catch {}
    apply();
  });
}

if (canvas) {
  // The page is complete without the world; it loads once the text is on screen.
  const load = () => import('./scene').then((module) => module.createWorld(canvas)).catch(() => canvas.remove());
  const later = window.requestIdleCallback ?? ((run: () => void) => setTimeout(run, 60));
  if (document.readyState === 'complete') later(load);
  else window.addEventListener('load', () => later(load), { once: true });
}
