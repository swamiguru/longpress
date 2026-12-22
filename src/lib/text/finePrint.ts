/**
 * Fine Print inline markers. The text fields are plain strings with two
 * markers and nothing else:
 *   [^n]       -> superscript link to source n (#fp-src-n)
 *   ==text==   -> highlighter sweep
 * Everything is HTML-escaped first, so frontmatter can never inject markup.
 */
const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(s: string): string {
  return String(s).replace(/[&<>"']/g, (c) => ESC[c]);
}

export function fpInline(text: string, sourceCount = 99): string {
  return escapeHtml(text)
    .replace(/==(.+?)==/g, '<span class="fp-hl">$1</span>')
    .replace(/\[\^(\d{1,2})\]/g, (m, n) =>
      Number(n) >= 1 && Number(n) <= sourceCount
        ? `<a class="fp-fn" href="#fp-src-${n}" aria-label="Source ${n}">${n}</a>`
        : '',
    );
}

/** Same text with the markers removed - for teasers, meta and search. */
export function fpPlain(text: string): string {
  return String(text).replace(/==(.+?)==/g, '$1').replace(/\[\^\d{1,2}\]/g, '');
}

export const FP_STATUS: Record<string, { label: string; tone: 'ink' | 'yellow' | 'outline' }> = {
  'no-change': { label: 'No change', tone: 'ink' },
  'you-pay': { label: 'You pay', tone: 'yellow' },
  act: { label: 'Act now', tone: 'yellow' },
  check: { label: 'Check', tone: 'outline' },
};

/**
 * Where a piece sits in the listings (homepage, /fine-print, the sidebar): the later of
 * `published` and `updated`. `updated` is set by hand only when a piece is substantially
 * rewritten, so a routine monthly re-check (lastChecked) never reorders anything.
 */
type FpDates = { published: Date; updated?: Date; lastChecked: Date };
export function fpListDate(d: FpDates): Date {
  return d.updated && d.updated > d.published ? d.updated : d.published;
}
/** True when the listing date comes from `updated`, so the card can say "Updated". */
export function fpIsUpdated(d: FpDates): boolean {
  return Boolean(d.updated && d.updated > d.published);
}
/** Newest listing date first; on the same day, the most recently checked first. */
export function fpListSort(a: { data: FpDates }, b: { data: FpDates }): number {
  return fpListDate(b.data).valueOf() - fpListDate(a.data).valueOf() || b.data.lastChecked.valueOf() - a.data.lastChecked.valueOf();
}
