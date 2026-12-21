/**
 * The verdict stamp (v3 templates). One shape, four states, on every pillar.
 *   act     lime field   Our Call "Do it", Fine Print "Act now"
 *   commit  ink field    Our Call "Buy", Fine Print "You pay", Known Issue "Buy"
 *   wait    dashed line  Wait / Check
 *   none    solid line   Skip / No change
 */
import { FP_STATUS } from './text/finePrint';

export type StampState = 'act' | 'commit' | 'wait' | 'none';

const FP_STATE: Record<string, StampState> = {
  act: 'act',
  'you-pay': 'commit',
  check: 'wait',
  'no-change': 'none',
};

/** The stamp for a Fine Print piece: headlineStatus, else the first apply row. */
export function fpStamp(d: { headlineStatus?: string; applies: { status: string }[] }) {
  const key = d.headlineStatus ?? d.applies[0].status;
  return { key, state: FP_STATE[key] ?? 'none', label: FP_STATUS[key]?.label ?? 'Check' };
}
