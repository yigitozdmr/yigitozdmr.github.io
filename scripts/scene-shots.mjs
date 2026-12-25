/**
 * Renders the 3D scenes behind the share images into src/assets/og.
 * Run it after changing a scene, with the site served on http://localhost:4321 and Playwright available:
 *   npm run dev   (in another terminal)
 *   node scripts/scene-shots.mjs
 */
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const site = process.env.SITE ?? 'http://localhost:4321';
const shots = {
  home: '/',
  shap: '/projeler/karar-destek-sistemi/',
  facility: '/projeler/otonom-denetim-robotu/',
  wifi: '/projeler/wifi-security-lab/',
};

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
await Promise.all(
  Object.entries(shots).map(async ([name, path]) => {
    // Reduced motion gives one finished frame: everything scanned, the robot in place.
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' });
    await page.goto(site + path);
    await page.waitForFunction(() => document.documentElement.dataset.world === 'on');
    await page.addStyleTag({
      content: 'body > :not(main), main > :not(.world), astro-dev-toolbar { visibility: hidden !important } .world canvas { transition: none !important }',
    });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `src/assets/og/${name}.jpg`, type: 'jpeg', quality: 88 });
  }),
);
await browser.close();
