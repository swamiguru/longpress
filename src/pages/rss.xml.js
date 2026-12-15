import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';

export async function GET(context) {
  const briefs = await getCollection('daily', ({ data }) => !data.draft);
  const stories = await getCollection('stories', ({ data }) => !data.draft);
  const finePrint = await getCollection('finePrint', ({ data }) => !data.draft);
  const weekly = await getCollection('weekly', ({ data }) => !data.draft);

  const items = [
    ...weekly.map((w) => ({
      title: `Our Call, issue ${String(w.data.issue).padStart(2, '0')}: ${w.data.title}`,
      description: w.data.description,
      pubDate: w.data.published,
      link: `/weekly/${w.data.slug}`,
    })),
    ...briefs.map((b) => ({
      title: b.data.title,
      description: b.data.description,
      pubDate: b.data.date,
      link: `/daily/${b.id.replace(/\.md$/, '')}`,
    })),
    ...stories.map((s) => ({
      title: s.data.title,
      description: s.data.description,
      pubDate: s.data.published,
      link: `/${s.data.slug}`,
    })),
    ...finePrint.map((f) => ({
      title: `Fine Print: ${f.data.title}`,
      description: f.data.description,
      pubDate: f.data.published,
      link: `/fine-print/${f.data.slug}`,
    })),
  ].sort((a, b) => b.pubDate.valueOf() - a.pubDate.valueOf());

  return rss({
    title: 'Long Press',
    description: 'Our Call, one tech issue a week with a call on every story, plus Known Issue and Fine Print.',
    site: context.site,
    items,
  });
}
