/**
 * The weekly issue's name and labels, in one place. The name was still open on
 * 15 Dec 2026, so every page reads it from here: changing it is one line.
 * The URL (/weekly) does not change with the name.
 */
export const WEEKLY = {
  name: 'Our Call',
  nav: 'Our Call',
  path: '/weekly',
  /** Reused verbatim wherever the pillar is described. */
  line: 'One issue a week: what happened in tech, and what to do about it. Every story ends in a call: buy, wait, skip or do it.',
} as const;

export const CALLS = {
  buy: { label: 'Buy', word: 'Buy.' },
  wait: { label: 'Wait', word: 'Wait.' },
  skip: { label: 'Skip', word: 'Skip.' },
  do: { label: 'Do it', word: 'Do it.' },
} as const;

export type CallKey = keyof typeof CALLS;

/** Where a call stands once we know. Open means what it depends on hasn't happened yet. */
export const CALL_STATUS = {
  open: 'Open',
  held: 'Held',
  changed: 'Changed',
  wrong: 'Wrong',
} as const;
export type CallStatus = keyof typeof CALL_STATUS;

/** Page for the running record of calls. Not an issue, so not a slug. */
export const CALLS_PATH = '/weekly/calls';

export const AHEAD_FIRM = {
  official: 'Official',
  reported: 'Reported',
  tipped: 'Tipped',
} as const;

export const IGNORE_STATUS = {
  ignore: 'Ignore',
  check: 'Check',
  do: 'Do it',
} as const;

export const weeklyDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
