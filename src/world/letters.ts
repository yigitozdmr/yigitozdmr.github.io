import { Color, Group } from 'three';
import { CloudBuilder, cloudMaterial, type Shared } from './cloud';

const EM = 150;
/** Distance between points, as a fraction of the font size. */
const STEP = 0.0135;

/**
 * Turns the page's <h1> into a wall of points that stands exactly where the heading is on screen.
 * Each line is built once in font-size units; `place` then follows the layout.
 */
export class Letters {
  readonly group = new Group();
  private readonly lines: { group: Group; element: HTMLElement }[] = [];

  constructor(shared: Shared, heading: HTMLElement) {
    const low = new Color('#5fd8cf');
    const high = new Color('#f7fbf8');
    const side = new Color('#1f7f8f');
    heading.querySelectorAll<HTMLElement>('[data-line]').forEach((element, index) => {
      const text = element.textContent ?? '';
      const style = getComputedStyle(element);
      const spacing = (parseFloat(style.letterSpacing) || 0) / parseFloat(style.fontSize);
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(EM * text.length * 1.1);
      canvas.height = Math.ceil(EM * 1.6);
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      ctx.font = `800 expanded ${EM}px Archivo, sans-serif`;
      const base = EM * 1.2;
      let x = 0;
      for (const letter of text) {
        ctx.fillText(letter, x, base);
        x += ctx.measureText(letter).width + spacing * EM;
      }
      const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const inside = (px: number, py: number) =>
        px >= 0 && py >= 0 && px < width && py < height && data[(Math.round(py) * width + Math.round(px)) * 4 + 3] > 127;

      const cloud = new CloudBuilder(200 + index);
      const { rnd } = cloud;
      const color = new Color();
      const step = STEP * EM;
      for (let py = 0; py < height; py += step) {
        for (let px = 0; px < width; px += step) {
          if (!inside(px, py)) continue;
          const [ex, ey] = [px / EM, (base - py) / EM];
          const edge = !inside(px - step, py) || !inside(px + step, py) || !inside(px, py - step) || !inside(px, py + step);
          color.lerpColors(low, high, Math.min(1, Math.max(0, ey / 0.55)) * 0.85 + rnd() * 0.15);
          cloud.add(ex + (rnd() - 0.5) * STEP * 0.5, ey + (rnd() - 0.5) * STEP * 0.5, 0, color, edge ? 0.0155 : 0.0135);
          // The outline continues backwards, which gives the letters their depth.
          if (edge) for (let k = 0; k < 5; k++) cloud.add(ex, ey, -0.02 - rnd() * 0.2, side, 0.009);
        }
      }
      const points = cloud.build(cloudMaterial(shared, { known: 0.4 }));
      points.frustumCulled = false;
      const group = new Group();
      group.add(points);
      this.group.add(group);
      this.lines.push({ group, element });
    });
  }

  /** `unit` is the size of one CSS pixel at the letters' distance; the baseline of the last line is the ground. */
  place(unit: number, centerX: number, groundPx: number): void {
    for (const { group, element } of this.lines) {
      const size = parseFloat(getComputedStyle(element).fontSize);
      const mark = element.querySelector('i')!.getBoundingClientRect();
      const box = element.getBoundingClientRect();
      group.position.set((box.left - centerX) * unit, (groundPx - (mark.bottom + window.scrollY)) * unit, 0);
      group.scale.setScalar(size * unit);
      for (const child of group.children) {
        // Point sizes do not scale with the group, so the shader gets the size in metres.
        const material = (child as ReturnType<CloudBuilder['build']>).material;
        material.uniforms.uPx = { value: 0 };
      }
      group.userData.size = size * unit;
    }
  }

  /** White letters turn into dark ones by day. */
  set day(value: number) {
    for (const { group } of this.lines) {
      for (const child of group.children) {
        const { uTint, uTintMix } = (child as ReturnType<CloudBuilder['build']>).material.uniforms;
        uTint.value.set('#0d4a56');
        uTintMix.value = value * 0.9;
      }
    }
  }

  /** Keeps point sizes in step with the size of the letters. */
  scale(px: number): void {
    for (const { group } of this.lines) {
      for (const child of group.children) {
        (child as ReturnType<CloudBuilder['build']>).material.uniforms.uPx.value = px * (group.userData.size as number);
      }
    }
  }
}
