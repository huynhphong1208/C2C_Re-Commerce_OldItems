import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import { SEED_RANGE, SeedRng, randomDateBetween } from './config';

function parseFrontmatter(raw: string): { meta: Record<string, string>; body: string } {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) return { meta: {}, body: raw.trim() };

  const meta: Record<string, string> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim();
    meta[key] = val;
  }
  return { meta, body: match[2].trim() };
}

function unquote(val?: string): string {
  if (!val) return '';
  return val.replace(/^["']|["']$/g, '').trim();
}

function parseTags(val?: string): string[] {
  if (!val) return [];
  try {
    const parsed = JSON.parse(val);
    if (Array.isArray(parsed)) return parsed.map(String);
  } catch {
    // ignore
  }
  return [];
}

export async function seedBigBlog(prisma: PrismaClient, rng: SeedRng) {
  const blogDir = path.resolve(__dirname, '../data/blog');
  if (!fs.existsSync(blogDir)) {
    console.warn(`Blog directory not found: ${blogDir}`);
    return 0;
  }

  const files = fs
    .readdirSync(blogDir)
    .filter((f) => f.endsWith('.md'))
    .sort();

  const posts = files.map((file, idx) => {
    const raw = fs.readFileSync(path.join(blogDir, file), 'utf8');
    const { meta, body } = parseFrontmatter(raw);
    const slug = unquote(meta.slug) || file.replace(/\.md$/, '');
    const slotStart = new Date(
      SEED_RANGE.START.getTime() +
        ((SEED_RANGE.END.getTime() - SEED_RANGE.START.getTime()) * idx) /
          Math.max(1, files.length),
    );
    const slotEnd = new Date(slotStart.getTime() + 14 * 24 * 60 * 60 * 1000);
    const publishedAt = randomDateBetween(
      rng,
      slotStart,
      slotEnd > SEED_RANGE.END ? SEED_RANGE.END : slotEnd,
    );

    return {
      slug,
      title: unquote(meta.title) || slug,
      excerpt: unquote(meta.excerpt) || body.slice(0, 150),
      content: body,
      coverImage: null,
      tags: parseTags(meta.tags),
      metaTitle: unquote(meta.metaTitle) || unquote(meta.title) || slug,
      metaDescription: unquote(meta.metaDescription) || unquote(meta.excerpt) || '',
      viewCount: rng.int(180, 2400),
      publishedAt,
    };
  });

  await prisma.blogPost.createMany({ data: posts });
  console.log(`  [blog] ${posts.length} bài viết SEO`);
  return posts.length;
}

