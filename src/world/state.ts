import type { Risk } from './risks';

/** What the page tells the world. The demos write here, the world reads it on every frame. */
export const state = {
  /** Average, then the effect of each input, on a 0–100 scale. */
  shap: [58, 9, 7, -4, 5, -3],
  gateOpen: true,
  network: 0,
  risks: ['low', 'improvable', 'high', 'critical', 'unrated'] as Risk[],
  constellation: -1,
  /** No animation: the visitor asked for it here or in the system settings. */
  still: false,
  driving: false,
};

/** Call after changing the state, so that a still world draws itself again. */
export const touch = () => window.dispatchEvent(new Event('world:touch'));
