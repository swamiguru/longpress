/** One curated Known Issue or Fine Print story, as the homepage phone shelf shows it. */
export interface Pick {
  href: string;
  title: string;
  /** Short line that fits a half-width card on a phone. */
  shortMeta: string;
  thumb: { src: string; srcset?: string };
}
