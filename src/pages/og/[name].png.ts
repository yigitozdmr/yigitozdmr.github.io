import { readFile } from 'node:fs/promises';
import type { APIRoute, GetStaticPaths } from 'astro';
import { getCollection, getEntry } from 'astro:content';
import satori from 'satori';
import sharp from 'sharp';
import { ui } from '../../i18n';

/** Share images (1200×630) for the home page and every case study, drawn at build time. */
export const getStaticPaths = (async () => {
  const profile = (await getEntry('profile', 'profile'))!.data;
  const projects = await getCollection('projects', ({ data }) => Boolean(data.tr.caseStudy));
  return (['tr', 'en'] as const).flatMap((lang) => [
    {
      params: { name: `home-${lang}` },
      props: {
        title: profile.name,
        subtitle: profile.role,
        steps: profile.evidence.slice(0, 3).map(({ title }) => (typeof title === 'string' ? title : title[lang])),
        end: ui[lang].plotResult,
      },
    },
    ...projects.map(({ id, data }) => ({
      params: { name: `${id}-${lang}` },
      props: { title: data[lang].title, subtitle: `${profile.name}, ${profile.role}`, steps: data[lang].highlights, end: '' },
    })),
  ]);
}) satisfies GetStaticPaths;

interface Props {
  title: string;
  subtitle: string;
  steps: string[];
  end: string;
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
  const { title, subtitle, steps, end } = props;
  const rows = steps.map((step, i) =>
    box({ alignItems: 'center', height: 66, borderTop: '1px solid #21434a' }, [
      box({ width: 640, fontSize: 28, fontWeight: 700 }, step),
      box({ marginLeft: i * 138, width: 138, height: 38, background: '#f5a524' }),
    ]),
  );
  const image = box(
    {
      flexDirection: 'column',
      boxSizing: 'border-box',
      width: 1200,
      height: 630,
      padding: '64px 72px',
      background: '#06181c',
      color: '#e6f0f0',
      fontFamily: 'Archivo latin, Archivo tr',
    },
    [
      box({ fontSize: title.length > 24 ? 62 : 92, fontWeight: 700, lineHeight: 1.05, letterSpacing: '-0.02em' }, title),
      box({ marginTop: 18, fontSize: 34, color: '#9db5b8' }, subtitle),
      box({ flexDirection: 'column', marginTop: 'auto' }, rows),
      ...(end
        ? [
            box({ justifyContent: 'flex-end' }, [
              box({ padding: '14px 26px', background: '#f5a524', color: '#1d1400', fontSize: 30, fontWeight: 700 }, end),
            ]),
          ]
        : []),
    ],
  );
  const svg = await satori(image as Parameters<typeof satori>[0], { width: 1200, height: 630, fonts: await fonts });
  const png = await sharp(Buffer.from(svg)).png({ palette: true }).toBuffer();
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};
