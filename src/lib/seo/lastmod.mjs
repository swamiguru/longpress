/**
 * lastmod for the sitemap, derived from content — no dependencies.
 *
 * Google largely ignores <priority> and <changefreq>, but it does read
 * <lastmod> when the value is honest. So: every URL gets the date of the
 * content behind it, and the pages that are rebuilt every morning (home,
 * the archives, the column and topic hubs) get the newest issue's date.
 */
import fs from 'node:fs';
import path from 'node:path';

const DAILY_DIR = 'src/content/daily';
const STORIES_DIR = 'src/content/stories';
const FINE_PRINT_DIR = 'src/content/fine-print';
const WEEKLY_DIR = 'src/content/weekly';

// A lastmod in the future is a wrong date. A piece dated for Thursday that is
// merged on Tuesday (Fine Print drafts, weekly issues dated for Saturday) is
// clamped to the start of today (UTC) until its date arrives. Midnight, not
// "now", so the value does not change on every deploy.
const startOfToday = () => {
  const n = new Date();
  return Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate());
};
const iso = (d) => new Date(Math.min(new Date(d).getTime(), startOfToday())).toISOString();
const read = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.md')) : []);

/** Front matter is small and flat here; a scanner beats pulling in a parser. */
function frontmatter(file) {
  const raw = fs.readFileSync(file, 'utf8');
  const block = raw.split('---')[1] ?? '';
  const out = {};
  for (const line of block.split('\n')) {
    const m = line.match(/^([A-Za-z0-9_]+):\s*(.+)$/);
    if (m) out[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
  }
  return out;
}

export function buildLastmodMap(root = process.cwd()) {
  const map = new Map();
  const dailyDates = [];

  for (const f of read(path.join(root, DAILY_DIR))) {
    const date = frontmatter(path.join(root, DAILY_DIR, f)).date ?? f.replace(/\.md$/, '');
    if (!/^\d{4}-\d{2}-\d{2}/.test(date)) continue;
    dailyDates.push(date);
    map.set(`/daily/${f.replace(/\.md$/, '')}`, iso(date));
  }
  // The Daily Five closed on 15 Dec 2026, so /daily is an archive: dated by the
  // newest brief, not by whatever else is published today.
  const dailyNewest = [...dailyDates].sort().pop();
  if (dailyNewest) map.set('/daily', iso(dailyNewest));

  const storyDates = [];
  for (const f of read(path.join(root, STORIES_DIR))) {
    const fm = frontmatter(path.join(root, STORIES_DIR, f));
    if (fm.draft === 'true' || !fm.slug) continue;
    const date = fm.updated ?? fm.published;
    if (!date) continue;
    storyDates.push(date);
    map.set(`/${fm.slug}`, iso(date));
  }

  // Fine Print: the newest changelog entry (or `published`). Deliberately NOT
  // `lastChecked` -- that moves on a no-change re-check, and lastmod has to mean
  // the content changed. Changelog is nested YAML, so scan its `- date:` lines.
  const fpDates = [];
  for (const f of read(path.join(root, FINE_PRINT_DIR))) {
    const file = path.join(root, FINE_PRINT_DIR, f);
    const fm = frontmatter(file);
    if (fm.draft === 'true' || !fm.slug) continue;
    const block = fs.readFileSync(file, 'utf8').split('---')[1] ?? '';
    // Skip "Re-checked ... No change" entries: they move Last checked, not the content.
    const dates = [...block.matchAll(/^\s*-\s*date:\s*["']?(\d{4}-\d{2}-\d{2})["']?[^\n]*\n\s*text:\s*([^\n]*)/gm)]
      .filter((m) => !/^["']?re-checked\b.*\bno change\b/i.test(m[2].trim()))
      .map((m) => m[1]);
    if (fm.published) dates.push(fm.published);
    const newest = dates.sort().pop();
    if (!newest) continue;
    fpDates.push(newest);
    map.set(`/fine-print/${fm.slug}`, iso(newest));
  }
  const fpNewest = fpDates.sort().pop();
  if (fpNewest) map.set('/fine-print', iso(fpNewest));

  // Weekly issues: `published`, since an issue is written once. A correction
  // adds a real edit and moves this by hand; nothing else may.
  const weeklyDates = [];
  const callsDates = [];
  for (const f of read(path.join(root, WEEKLY_DIR))) {
    const fm = frontmatter(path.join(root, WEEKLY_DIR, f));
    if (fm.draft === 'true' || !fm.slug || !fm.published) continue;
    weeklyDates.push(fm.published);
    callsDates.push(fm.callsUpdated || fm.published);
    map.set(`/weekly/${fm.slug}`, iso(fm.published));
  }
  const weeklyNewest = weeklyDates.sort().pop();
  if (weeklyNewest) map.set('/weekly', iso(weeklyNewest));
  // The record of calls changes when a new issue adds calls or a status is marked
  // (callsUpdated). A Last checked bump with no change must not move it.
  const callsNewest = callsDates.sort().pop();
  if (callsNewest) map.set('/weekly/calls', iso(callsNewest));

  // Newest content on the site. The rolling pages inherit it.
  const newest = [...dailyDates, ...storyDates, ...weeklyDates].sort().pop();
  const fallback = newest ? iso(newest) : new Date().toISOString();

  // Archive index pages: dated by the newest issue they contain.
  for (const d of dailyDates) {
    const [y, m] = d.split('-');
    for (const key of [`/daily/${y}`, `/daily/${y}/${m}`]) {
      if (!map.has(key) || map.get(key) < iso(d)) map.set(key, iso(d));
    }
  }

  return { map, fallback };
}

/**
 * Pages with no content date of their own that still change whenever a new
 * issue, brief or column is published, because it reflows them. /daily is not
 * one: it is a closed archive and carries its own date (see above).
 */
const ROLLING = (pathname) =>
  pathname === '/' ||
  pathname === '/known-issue' ||
  pathname.startsWith('/topics/');

/**
 * @astrojs/sitemap `serialize`. Rolling pages inherit the newest-content date.
 * A page with neither — /about — gets no lastmod at all: a wrong date repeated
 * every deploy is how Google learns to ignore the field on a domain.
 */
export function serializeWithLastmod(site) {
  const { map, fallback } = buildLastmodMap();
  const origin = new URL(site).origin;

  return (item) => {
    if (!item.url.startsWith(origin)) return item;
    const pathname = new URL(item.url).pathname.replace(/\/$/, '') || '/';
    const lastmod = map.get(pathname) ?? (ROLLING(pathname) ? fallback : undefined);
    if (lastmod) item.lastmod = lastmod;
    return item;
  };
}
