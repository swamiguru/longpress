import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const ITEM_KINDS = [
  'commentary', 'news', 'tip', 'comparison',
  'myth-buster', 'hot-take', 'known-issue', 'community', 'security', 'ai',
] as const;

const REGIONS = ['india', 'global'] as const;

/**
 * Taps were retired on 5 Dec 2026. The field stays optional so briefs written
 * before then still validate. Nothing renders it.
 */
const tap = z.object({
  region: z.enum(REGIONS).optional(),
  /** First-party: the tap's source is the company's own newsroom. */
  firstParty: z.boolean().optional(),
  headline: z.string().min(3),
  line: z.string().optional(),
  source: z.object({ label: z.string().optional(), url: z.string().url() }).optional(),
});

/** One item inside a daily brief. */
const briefItem = z
  .object({
    slot: z.number().int().min(1),
    kind: z.enum(ITEM_KINDS),
    /** Where the story is centred. Drives the India chip; older issues have none. */
    region: z.enum(REGIONS).optional(),
    /**
     * First-party: the primary source is the company's own newsroom (blog.google,
     * Apple Newsroom, Meta, OpenAI, etc.). Drives the "From source" marker. Set by
     * the sourcing step; the renderer falls back to a source-host check when unset.
     */
    firstParty: z.boolean().optional(),
    heading: z.string().min(3),
    /** Full text - use ONLY when this item is not promoted to its own page. */
    body: z.string().optional(),
    /** Slug of the standalone story this item points at. */
    story: z.string().optional(),
    /** Two-line teaser - required when `story` is set. */
    teaser: z.string().optional(),
    /** Legacy single link. Prefer `sources`; both render, de-duplicated. */
    source: z.string().url().optional(),
    /**
     * Where the claims in this item come from. Pages the generator actually
     * opened that run, never URLs reconstructed from memory. Rendered as a
     * Sources row under the item. Inline [label](url) links in the prose cite
     * a specific claim; this row lists everything the item rests on.
     */
    sources: z
      .array(z.object({ label: z.string().optional(), url: z.string().url() }))
      .max(6)
      .optional(),
    /** Square social card or diagram for this item, e.g. /images/daily/card_1.webp */
    image: z.string().optional(),
    imageAlt: z.string().optional(),
    imageCaption: z.string().optional(),

    /**
     * The press-and-hold structure. Optional, but when present this is what
     * separates the brief from an aggregator: not just what happened, but
     * what was broken, what changed, what the catch is, and what it means.
     */
    problem: z.string().optional(),
    breakthrough: z.string().optional(),
    catch: z.string().optional(),
    forYou: z.string().optional(),

    /**
     * Answer-first framing for search and AI answer engines (AEO/GEO audit,
     * 12 Oct 2026). `question` is the literal query a reader would type or
     * ask a chatbot; `answer` is a 30-50 word standalone answer shown right
     * under it as "In one line"; `qa` is 2-3 visible follow-up questions.
     * Rendered as plain visible text with question-shaped headings. No
     * FAQPage schema on purpose: Google limits those rich results, and the
     * visible text is what gets extracted anyway.
     */
    question: z.string().min(8).optional(),
    answer: z.string().optional(),
    qa: z.array(z.object({ q: z.string().min(8), a: z.string().min(20) })).max(4).optional(),
  })
  .refine((i) => !i.question || Boolean(i.answer), {
    message: 'A question needs its answer: set `answer` whenever `question` is set.',
  })
  .refine((i) => Boolean(i.body) !== Boolean(i.story), {
    message:
      'Full text lives in exactly one place: set EITHER body (stays in the brief) ' +
      'OR story (promoted to its own page), never both and never neither.',
  })
  .refine((i) => !i.story || Boolean(i.teaser), {
    message: 'A promoted item needs a teaser - the brief links, it does not repeat the text.',
  });

const daily = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/daily' }),
  schema: z.object({
    date: z.coerce.date(),
    title: z.string(),
    /**
     * Search title for <title> only, 60 characters or fewer (Google cuts at
     * about 580px). The full headline stays in `title` for the H1, og:title,
     * twitter:title and the NewsArticle headline. Leave it out when `title`
     * already fits.
     */
    seoTitle: z.string().min(10).max(60).optional(),
    /** Byline - defaults to Swami Guru so the archive carries it without editing 60+ back issues. */
    author: z.string().default('Swami Guru'),
    /** Meta description - hard capped so it does not truncate in results. */
    description: z.string().max(160),
    /** The full standfirst, shown on the page. No length limit. */
    intro: z.string().optional(),
    items: z.array(briefItem).min(1),
    /** Quick hits under the five. Optional: issues before 12 Oct 2026 have none. */
    taps: z.array(tap).max(8).optional(),
    draft: z.boolean().default(false),
  }),
});

const stories = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/stories' }),
  schema: z.object({
    /** Landing pages only: a plain title and sub-title that do not give away the call or action. */
    cardTitle: z.string().optional(),
    cardDek: z.string().max(200).optional(),
    /** Explicit and permanent. Never derived from the title at build time. */
    slug: z.string(),
    title: z.string(),
    /**
     * Search title for <title> only, 60 characters or fewer (Google cuts at
     * about 580px). The full headline stays in `title` for the H1, og:title,
     * twitter:title and the NewsArticle headline. Leave it out when `title`
     * already fits.
     */
    seoTitle: z.string().min(10).max(60).optional(),
    /** Byline - defaults to Swami Guru, same as the daily brief. */
    author: z.string().default('Swami Guru'),
    description: z.string().max(160),
    published: z.coerce.date(),
    updated: z.coerce.date().optional(),
    category: z.enum(['known-issue', 'explainer', 'comparison', 'news', 'tip']),
    topics: z.array(z.string()).default([]),
    heroImage: z.string().optional(),
    heroImageAlt: z.string().optional(),
    heroImageCaption: z.string().optional(),

    /**
     * Square generated illustration (same Gemini pipeline and line-art style
     * as the Daily Five card art) -- distinct from heroImage, which is a
     * general-purpose 16:9 slot any story category can use. Rendered at 1:1
     * on the story page and reused as-is for the homepage thumbnail (lead
     * card and entry cards), same convention as briefItem.image.
     */
    image: z.string().optional(),
    imageAlt: z.string().optional(),
    imageCaption: z.string().optional(),

    /**
     * The Known Issue column's four tenets, in reading order. Optional on
     * the schema so any story type could carry a verdict, but in practice
     * these are what make a known-issue piece read as the column rather
     * than a longer news item. Never flatten these into body prose - they
     * are the structure, not decoration.
     */
    /**
     * Year the problem started, e.g. 2014. Optional. When set, the homepage's
     * featured column shows "N years open" on its image. Leave it out and
     * nothing renders.
     */
    openSince: z.number().int().min(1990).optional(),
    /**
     * Date the problem was first reported or shipped, e.g. 2011-10-12.
     * Optional. On a Known Issue page it drives the "Open for N days"
     * counter in the head. Must be a real, checkable date. Without it the
     * head falls back to openSince (years), and without either the
     * strip is not rendered.
     */
    reportedOn: z.coerce.date().optional(),
    /** One line on what a reader can do about it today. Shown in the head strip. Optional. */
    workaround: z.string().optional(),

    /** "Not today's news." What's been true for months, and why this is worth saying now rather than at launch. */
    trigger: z.string().optional(),
    /** "Plain about the money." Who benefits from the thing staying broken - usually the part nobody prints. */
    whoBenefits: z.string().optional(),
    /** "The operator's read." The inside-the-job take a reporter without that background couldn't write. */
    operatorsRead: z.string().optional(),
    /** "A bottom line." Buy, skip, or wait - never "it depends". */
    verdict: z.enum(['buy', 'skip', 'wait']).optional(),
    /** One or two sentences backing the bottom line. */
    verdictNote: z.string().optional(),

    /** Where the claims come from: primary pages first. Absolute http(s) URLs only. */
    sources: z.array(z.object({ label: z.string().optional(), url: z.string().url() })).max(12).optional(),

    draft: z.boolean().default(false),
  }),
});

/**
 * Fine Print - the third pillar. Plain-language explainers of the rules,
 * prices and services that change things for people in India, kept current.
 * Every block below is the format, not decoration: a piece without
 * "does this apply to you", rupee maths where money is involved, the
 * fine print and a change log is not a Fine Print piece.
 *
 * Inline markers in the text fields: [^n] links to source n, ==text== is
 * a highlighter sweep. Nothing else is interpreted; everything is escaped.
 */
const finePrint = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/fine-print' }),
  schema: z.object({
    /** Landing pages only: a plain title and sub-title that do not give away the call or action. */
    cardTitle: z.string().optional(),
    cardDek: z.string().max(200).optional(),
    /** Explicit and permanent: the URL is /fine-print/<slug>. */
    slug: z.string(),
    title: z.string(),
    /**
     * Search title for <title> only, 60 characters or fewer (Google cuts at
     * about 580px). The full headline stays in `title` for the H1, og:title,
     * twitter:title and the NewsArticle headline. Leave it out when `title`
     * already fits.
     */
    seoTitle: z.string().min(10).max(60).optional(),
    /** Meta description - hard capped so it does not truncate in results. */
    description: z.string().max(160),
    /** Short beat label shown as the eyebrow, e.g. "Payments". */
    category: z.string(),
    author: z.string().default('Swami Guru'),
    published: z.coerce.date(),
    /**
     * Set by hand only when a piece is substantially rewritten (the answer changed).
     * Listings place the piece by the later of published and updated and label it
     * "Updated". A re-check with no change moves lastChecked, never this.
     */
    updated: z.coerce.date().optional(),
    /** When the facts were last re-checked against the sources. Shown as a stamp. */
    lastChecked: z.coerce.date(),
    nextCheck: z.coerce.date().optional(),
    /** The whole answer in one sentence. */
    oneLine: z.string(),
    /**
     * Two images per piece, photographic by default: a hero under the title and one inside the body.
     * Made by scripts/og/illustrate.py into public/images/fine-print/<slug>-hero.webp
     * and <slug>-body.webp (1600x900, plus a -800w.webp). Alt text is required with
     * each image. The hero also becomes the share and Discover image.
     */
    heroImage: z.string().optional(),
    heroImageAlt: z.string().optional(),
    heroImageCaption: z.string().optional(),
    bodyImage: z.string().optional(),
    bodyImageAlt: z.string().optional(),
    bodyImageCaption: z.string().optional(),
    /** Which block the body image follows. */
    bodyImageAfter: z.enum(['rules', 'costs', 'steps']).default('rules'),
    /**
     * Up to three numbers that carry the whole story, shown under the title.
     * Optional: a piece with no honest headline numbers leaves it out.
     * Each must appear in the body of the piece; never a figure only here.
     */
    keyFigures: z
      .array(
        z.object({
          big: z.string().max(12),
          label: z.string().max(70),
          /** Highlighter behind this one. At most one, usually the number the reader pays. */
          highlight: z.boolean().default(false),
        }),
      )
      .max(3)
      .optional(),
    /**
     * The one status that goes on the verdict stamp. Same keys as the apply rows.
     * Leave it out and the stamp uses the first apply row. Only an explicit
     * 'act' pins a piece to the top of /fine-print, so set it when there is
     * something to do before a deadline, and change it once the deadline passes.
     */
    headlineStatus: z.enum(['no-change', 'you-pay', 'act', 'check']).optional(),
    /** "Does this apply to you?" - one row per kind of reader. */
    applies: z
      .array(
        z.object({
          who: z.string(),
          status: z.enum(['no-change', 'you-pay', 'act', 'check']),
          text: z.string(),
        }),
      )
      .min(1),
    /** The rule quoted from the primary document, beside the plain version. */
    rules: z
      .array(z.object({ quote: z.string(), plain: z.string() }))
      .default([]),
    /** Worked rupee examples. Optional for pieces with no money angle. */
    costs: z
      .object({
        /** Section heading; defaults to the payment framing. */
        title: z.string().default('What it costs, in rupees'),
        note: z.string().optional(),
        itemLabel: z.string().default('Payment'),
        ruleLabel: z.string().default('Rule'),
        payerLabel: z.string().default('Cost'),
        /** Closing line of the receipt, e.g. "You pay, on every line" / "Rs 0". Only when it is literally true. */
        footer: z.object({ label: z.string(), amount: z.string() }).optional(),
        rows: z
          .array(
            z.object({
              item: z.string(),
              rule: z.string(),
              amount: z.string(),
              highlight: z.boolean().default(false),
            }),
          )
          .min(1),
      })
      .optional(),
    steps: z.array(z.string()).default([]),
    /** The catches. The section the pillar is named after. */
    finePrint: z.array(z.string()).min(1),
    unknowns: z.array(z.string()).default([]),
    /** One paragraph of opinion. */
    take: z.string(),
    changelog: z.array(z.object({ date: z.coerce.date(), text: z.string() })).min(1),
    /** Numbered in order; [^1] in the text points at the first. Primary documents first. */
    sources: z.array(z.object({ label: z.string(), url: z.string().url() })).min(1).max(12),
    /** The Hindi long-form on @builtbyswami, when there is one. */
    video: z.object({ title: z.string(), url: z.string().url() }).optional(),
    topics: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
  }).superRefine((d, ctx) => {
    if (d.heroImage && !d.heroImageAlt) ctx.addIssue({ code: 'custom', path: ['heroImageAlt'], message: 'heroImage needs heroImageAlt' });
    if (d.bodyImage && !d.bodyImageAlt) ctx.addIssue({ code: 'custom', path: ['bodyImageAlt'], message: 'bodyImage needs bodyImageAlt' });
    if (d.headlineStatus && !d.applies.some((a) => a.status === d.headlineStatus)) ctx.addIssue({ code: 'custom', path: ['headlineStatus'], message: 'headlineStatus must match the status of one "Does this apply to you?" row' });
  }),
});


/**
 * The weekly issue: one page a week, written on Friday with the week behind it.
 * Hand-authored like Fine Print: everything is frontmatter, no body. Every item
 * carries a call (buy, wait, skip or do) and the same four labelled blocks as
 * the old daily brief: The problem / What changed / The catch / What it means
 * for you. The call is never "it depends".
 */
const weeklyRows = z.array(z.object({ label: z.string(), value: z.string(), highlight: z.boolean().default(false) })).min(1);
const weeklyItem = z.object({
  region: z.enum(['india', 'global']),
  /** buy, wait, skip are purchases. do is for an action that costs nothing. */
  call: z.enum(['buy', 'wait', 'skip', 'do']),
  heading: z.string().min(10),
  /** What the call is about, in a word or three ("Pixel 11"). Shown beside the call on the homepage. */
  shortName: z.string().min(2).max(18).optional(),
  /** One number that carries the story, set large beside the call. It must appear in the piece. */
  figure: z.object({ big: z.string(), label: z.string() }),
  /** Story picture: public path of the 1024 webp (a -640w sibling is expected), made by scripts/og/weekly-art.py. Alt text is required with it. */
  image: z.string().optional(),
  imageAlt: z.string().optional(),
  /** The call in a sentence or two, shown in the strip at the top of the story. */
  callNote: z.string(),
  /** Why this matters, in a sentence or two. Shown on the lead story only. */
  context: z.string().optional(),
  /** Beat one, "What they said": the claim on the day. */
  said: z.string(),
  /** Beat two, "What the week showed": what came out since. Each entry is one bullet. */
  showed: z.array(z.string()).min(1),
  /** Beat three, "The call": what to do. */
  action: z.string(),
  /** What would move the call to a different one. */
  changeCall: z.string(),
  /** Marked once we know. Update this on the issue that made the call, then bump callsUpdated. */
  status: z.enum(['open', 'held', 'changed', 'wrong']).default('open'),
  /** Required once status is not open: what happened, in a sentence. */
  statusNote: z.string().optional(),
  /** A table that carries the numbers. Heading and column labels are per item. */
  numbers: z.object({ title: z.string(), note: z.string().optional(), colLabel: z.string().default('Item'), colValue: z.string().default('Rupees'), rows: weeklyRows }).optional(),
  /** A dated list. Optional. */
  timeline: z.object({ title: z.string(), note: z.string().optional(), rows: z.array(z.object({ date: z.string(), text: z.string() })).min(1) }).optional(),
  sources: z.array(z.object({ label: z.string(), url: z.string().url() })).min(1).max(6),
}).refine((it) => !it.image || (it.imageAlt && it.imageAlt.length >= 20), { message: 'imageAlt (20+ characters) is required when image is set', path: ['imageAlt'] }).refine((it) => it.status === 'open' || !!it.statusNote, { message: 'statusNote is required once a call is marked held, changed or wrong', path: ['statusNote'] });
const weekly = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/weekly' }),
  schema: z.object({
    /** Landing pages only: a plain title and sub-title that do not give away the call or action. */
    cardTitle: z.string().optional(),
    cardDek: z.string().max(200).optional(),
    topics: z.array(z.string()).default([]),
    /** Explicit and permanent: the URL is /weekly/<slug>. Two to five keywords from the stories, lowercase and hyphenated, no issue number, no verbs from the calls. 'calls' is the record page. */
    slug: z.string().min(5).max(60).regex(/^[a-z0-9]+(-[a-z0-9]+){1,7}$/).refine((v) => v !== 'calls', { message: "'calls' is reserved for /weekly/calls" }),
    issue: z.number().int().min(1),
    title: z.string(),
    seoTitle: z.string().min(10).max(60).optional(),
    description: z.string().max(160),
    author: z.string().default('Swami Guru'),
    published: z.coerce.date(),
    /** The week the issue covers, as printed: "7 to 13 December". */
    weekLabel: z.string(),
    standfirst: z.string(),
    items: z.array(weeklyItem).min(1).max(5),
    /** Loud this week, no action for most readers. */
    ignore: z.array(z.object({ what: z.string(), status: z.enum(['ignore', 'check', 'do']), text: z.string() })).default([]),
    ignoreSources: z.array(z.object({ label: z.string(), url: z.string().url() })).default([]),
    /** Dates that could change a call. firm says how solid each one is. */
    ahead: z.array(z.object({ date: z.string(), what: z.string(), detail: z.string().optional(), firm: z.enum(['official', 'reported', 'tipped']) })).default([]),
    aheadSources: z.array(z.object({ label: z.string(), url: z.string().url() })).default([]),
    /** What we said last time, and whether it held. Empty on issue 01. */
    lastWeek: z.array(z.object({ said: z.string(), held: z.enum(['held', 'changed', 'open']), text: z.string() })).default([]),
    /** The signed note. Short paragraphs. */
    note: z.array(z.string()).default([]),
    /** Moves only when a call's status really changes. Drives /weekly/calls in the sitemap. Not for re-checks. */
    callsUpdated: z.coerce.date().optional(),
    lastChecked: z.coerce.date(),
    draft: z.boolean().default(false),
  }),
});

export const collections = { daily, stories, finePrint, weekly };
