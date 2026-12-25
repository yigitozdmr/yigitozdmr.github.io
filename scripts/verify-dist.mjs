/**
 * Checks the built site: every internal link and anchor resolves, every page has its SEO tags
 * and language pair, every scene named on a page exists in the 3D world, and no phone number
 * has slipped into the public pages.
 */
import { readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { isScene } from '../src/world/route.ts';

const dist = new URL('../dist/', import.meta.url).pathname;
const site = 'https://yigitozdmr.github.io';
const phone = /(?:\+90|\b0)[\s(-]*5\d{2}[\s)-]*\d{3}[\s-]*\d{2}[\s-]*\d{2}\b/;
const errors = [];

const files = await readdir(dist, { recursive: true });
const pages = new Map();
for (const file of files.filter((name) => name.endsWith('.html'))) {
  pages.set(`/${file.replace(/index\.html$/, '')}`, await readFile(join(dist, file), 'utf8'));
}

const exists = (path) => stat(join(dist, decodeURIComponent(path))).then((s) => s.isFile(), () => false);
const hasId = (html, id) => html.includes(`id="${id}"`);

for (const [path, html] of pages) {
  const fail = (message) => errors.push(`${path}: ${message}`);
  if (phone.test(html)) fail('contains a phone number');

  const once = [/<title>[^<]+<\/title>/g, /<meta name="description" content="[^"]+"/g, /<h1[\s>]/g];
  for (const pattern of once) {
    if ((html.match(pattern) ?? []).length !== 1) fail(`expected exactly one ${pattern}`);
  }
  if (path !== '/404.html') {
    if (!html.includes(`rel="canonical" href="${site}${path}"`)) fail('canonical does not match its path');
    for (const lang of ['tr', 'en']) {
      const pair = html.match(new RegExp(`hreflang="${lang}" href="${site}([^"]+)"`))?.[1];
      if (!pages.has(pair)) fail(`${lang} version is missing: ${pair}`);
    }
  }

  for (const [, names] of html.matchAll(/data-scene="([^"]+)"/g)) {
    for (const name of names.split(' ')) if (!isScene(name)) fail(`unknown scene ${name}`);
  }

  const urls = [...html.matchAll(/(?:href|src|content)="([^"]+)"/g)].map((match) => match[1].replace(site, ''));
  for (const url of new Set(urls)) {
    if (!/^(\/|#[a-z])/.test(url) || /^#[0-9a-f]{6}$/.test(url)) continue;
    const [target, id] = url.split('#');
    const page = target === '' ? html : (pages.get(target) ?? null);
    if (page === null && !(await exists(target))) fail(`broken link ${url}`);
    if (page && id && !hasId(page, id)) fail(`missing anchor ${url}`);
  }
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log(`${pages.size} pages checked, no problems found.`);
