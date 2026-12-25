import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import type { APIRoute, GetStaticPaths } from 'astro';
import { getCollection, getEntry } from 'astro:content';
import satori from 'satori';
import sharp from 'sharp';

/** Share images (1200×630) for the home page and every case study: a picture of the scene with the title on it. */
export const getStaticPaths = (async () => {
  const profile = (await getEntry('profile', 'profile'))!.data;
  const projects = await getCollection('projects', ({ data }) => Boolean(data.tr.caseStudy));
  return (['tr', 'en'] as const).flatMap((lang) => [
    // On the home page the name is part of the scene.
    { params: { name: `home-${lang}` }, props: { scene: 'home', title: '', subtitle: profile.role, lines: [] } },
    ...projects.map(({ id, data }) => ({
      params: { name: `${id}-${lang}` },
      props: { scene: data.scene, title: data[lang].title, subtitle: profile.name, lines: data[lang].highlights },
    })),
  ]);
}) satisfies GetStaticPaths;

interface Props {
  scene: string;
  title: string;
  subtitle: string;
  lines: string[];
}
type Node = { type: string; props: { style: Record<string, unknown>; children?: Node[] | string } };
const box = (style: Record<string, unknown>, children?: Node[] | string): Node => ({
  type: 'div',
  props: { style: { display: 'flex', ...style }, children },
});

const font = (file: string) => readFile(`./src/assets/fonts/og-${file}.ttf`);
const fonts = Promise.all(
  (['bold', 'regular'] as const).flatMap((weight) =>
    (['latin', 'tr'] as const).map(async (set) => ({
      name: `Archivo ${set}`,
      data: await font(`${weight}-${set}`),
      weight: weight === 'bold' ? (700 as const) : (400 as const),
      style: 'normal' as const,
    })),
  ),
);

export const GET: APIRoute<Props> = async ({ props }) => {
  const { scene, title, subtitle, lines } = props;
  const picture = `./src/assets/og/${scene}.jpg`;
  const text = box(
    {
      flexDirection: 'column',
      justifyContent: title ? 'center' : 'flex-end',
      width: 1200,
      height: 630,
      boxSizing: 'border-box',
      padding: '56px 64px',
      backgroundImage: title
        ? 'linear-gradient(90deg, rgba(4,25,31,.96) 0%, rgba(4,25,31,.86) 40%, rgba(4,25,31,0) 64%)'
        : 'linear-gradient(0deg, rgba(4,25,31,.9) 0%, rgba(4,25,31,0) 34%)',
      color: '#eef6f4',
      fontFamily: 'Archivo latin, Archivo tr',
    },
    [
      ...(title ? [box({ width: 590, fontSize: title.length > 34 ? 54 : 62, fontWeight: 700, lineHeight: 1.06, letterSpacing: '-0.02em' }, title)] : []),
      ...lines.map((line, i) => box({ width: 540, marginTop: i ? 10 : 28, fontSize: 25, fontWeight: 700, lineHeight: 1.25 }, line)),
      box({ marginTop: title ? 28 : 0, fontSize: title ? 25 : 36, fontWeight: title ? 400 : 700, color: title ? '#abc6c8' : '#eef6f4' }, subtitle),
    ],
  );
  const svg = await satori(text as Parameters<typeof satori>[0], { width: 1200, height: 630, fonts: await fonts });
  const base = existsSync(picture) ? sharp(picture) : sharp({ create: { width: 1200, height: 630, channels: 3, background: '#0a3a48' } });
  const jpg = await base.composite([{ input: Buffer.from(svg) }]).jpeg({ quality: 84 }).toBuffer();
  return new Response(new Uint8Array(jpg), { headers: { 'Content-Type': 'image/jpeg' } });
};
