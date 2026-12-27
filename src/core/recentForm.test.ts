import { describe, expect, it } from 'vitest';
import { recentForm, type FormKick } from './recentForm';

const shot = (success: boolean, changes: Partial<FormKick> = {}): FormKick => ({
  mode: 'shooter', role: 'shooter', difficulty: 'pro', outcome: success ? 'goal' : 'saved', success, ...changes,
});
const series = (n: number, successes: number, changes: Partial<FormKick> = {}) => Array.from({ length: n }, (_, i) => shot(i < successes, changes));
describe('recent form', () => {
  it('compares equal non-overlapping windows in chronological order and ignores older kicks', () => {
    const records = [...series(8, 8), ...series(10, 3), ...series(10, 8)];
    expect(recentForm(records, 'shooter', 'pro')).toEqual({ previous: { attempts: 10, success: 3 }, latest: { attempts: 10, success: 8 }, sample: 20 });
  });
  it('excludes other difficulties, roles, online games and non-counted training', () => {
    const records = [...series(10, 3), ...series(10, 8, { mode: 'shootout' }), ...series(20, 20, { mode: 'practice' }), ...series(20, 20, { mode: 'tutorial' }), ...series(20, 20, { mode: 'duel' }), ...series(20, 20, { difficulty: 'amateur' }), ...series(20, 20, { role: 'keeper' })];
    expect(recentForm(records, 'shooter', 'pro')).toEqual({ previous: { attempts: 10, success: 3 }, latest: { attempts: 10, success: 8 }, sample: 20 });
  });
  it('does not count misses or posts as keeper save opportunities', () => {
    const keep = (success: boolean) => shot(success, { mode: 'keeper', role: 'keeper', outcome: success ? 'saved' : 'goal' });
    const records = [...Array.from({ length: 10 }, (_, i) => keep(i < 2)), ...Array.from({ length: 10 }, (_, i) => keep(i < 6)), ...series(20, 0, { mode: 'keeper', role: 'keeper', outcome: 'miss' }), ...series(20, 0, { mode: 'keeper', role: 'keeper', outcome: 'post' })];
    expect(recentForm(records, 'keeper', 'pro')).toEqual({ previous: { attempts: 10, success: 2 }, latest: { attempts: 10, success: 6 }, sample: 20 });
  });
  it('shows a partial latest window but never compares unequal or overlapping samples', () => {
    expect(recentForm(series(4, 2), 'shooter', 'pro')).toEqual({ previous: null, latest: { attempts: 4, success: 2 }, sample: 4 });
    expect(recentForm([...series(9, 9), ...series(10, 0)], 'shooter', 'pro')).toEqual({ previous: null, latest: { attempts: 10, success: 0 }, sample: 19 });
    expect(recentForm([], 'shooter', 'pro')).toEqual({ previous: null, latest: { attempts: 0, success: 0 }, sample: 0 });
  });
});
