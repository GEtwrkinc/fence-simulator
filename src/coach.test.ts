import { expect, it } from 'vitest';
import { TIPS, tipFor } from './coach';
import { STAGES } from './job';

it('every stage of a first job has one short tip, and it goes away once learned', () => {
  for (const s of [...STAGES, 'Chain'] as const) { const t = TIPS[s]; expect(t.say.length).toBeGreaterThan(20); expect((t.say + (t.t ?? '')).length).toBeLessThan(220); expect(tipFor(s, [], false)).toBe(t); expect(tipFor(s, [s], false)).toBeUndefined(); expect(tipFor(s, [], true)).toBeUndefined(); }
});
