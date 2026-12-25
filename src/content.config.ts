import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

/** Same text in both languages (names, technologies) or one text per language. */
const text = z.union([z.string(), z.object({ tr: z.string(), en: z.string() })]);
const texts = z.object({ tr: z.array(z.string()), en: z.array(z.string()) });

const lane = z.object({
  title: text.optional(),
  steps: z.array(
    z.object({
      name: text,
      note: text.optional(),
      /** true = Yiğit built this part; drawn in amber. */
      mine: z.boolean().default(false),
    }),
  ),
});

const projectText = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string(),
  officialTitle: z.string().optional(),
  highlights: z.array(z.string()).default([]),
  summary: z.string(),
  facts: z.array(z.object({ label: z.string(), value: z.string() })).default([]),
  /** A project with a case study gets its own page. */
  caseStudy: z
    .object({
      problem: z.array(z.string()),
      solution: z.array(z.string()),
      role: z.array(z.object({ title: z.string(), text: z.string() })),
      result: z.array(z.string()),
    })
    .optional(),
});

const projects = defineCollection({
  loader: glob({ pattern: '*.yaml', base: './src/content/projects' }),
  schema: z
    .object({
      order: z.number(),
      /** Place in the 3D world. The names are in src/world/route.ts; "road" suits any project. */
      scene: z.enum(['shap', 'facility', 'wifi', 'gate', 'road']).default('road'),
      sceneNote: text.optional(),
      /** Small interactive piece shown with the project on the home page. */
      demo: z.enum(['shap', 'wifi', 'token']).optional(),
      tech: z.array(z.string()),
      repo: z.url().optional(),
      live: z.url().optional(),
      flow: z.array(lane).default([]),
      tr: projectText,
      en: projectText,
    })
    .refine((p) => Boolean(p.tr.caseStudy) === Boolean(p.en.caseStudy), {
      message: 'caseStudy must exist in both languages or in neither',
    }),
});

const experience = defineCollection({
  loader: glob({ pattern: '*.yaml', base: './src/content/experience' }),
  schema: z.object({
    order: z.number(),
    size: z.enum(['main', 'normal', 'brief']),
    company: z.string(),
    role: text,
    period: text,
    context: text.optional(),
    sceneNote: text.optional(),
    points: texts,
    flow: lane.optional(),
  }),
});

const profile = defineCollection({
  loader: glob({ pattern: 'profile.yaml', base: './src/content' }),
  schema: z.object({
    name: z.string(),
    role: z.string(),
    email: z.email(),
    github: z.url(),
    linkedin: z.url(),
    location: text,
    lead: text,
    description: text,
    hello: z.object({ title: text, text: texts }),
    highlights: z.array(z.object({ title: text, detail: text, href: text })),
    skills: z.array(z.object({ group: text, items: z.array(z.string()), used: text })),
    education: z.array(z.object({ title: text, detail: text, period: text.optional() })),
    contact: text,
  }),
});

export const collections = { projects, experience, profile };
