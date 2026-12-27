import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { dailyHistoryAfter, dailyWeek, sanitizeDailyHistory } from './dailyHistory';
import { EMPTY_DAILY } from './daily';
import { DEFAULTS, sanitize, Storage } from '../storage/db';

const hits = (n: number) => Array.from({ length: 5 }, (_, i) => i < n);
describe('daily challenge week', () => {
  it('migrates existing best scores, including completed zero, without inventing earlier play', () => {
    const s = sanitize({ daily: { day: 100, best: 0 } });
    expect(s.dailyHistory).toEqual([{ day: 100, best: 0 }]);
    expect(sanitize(null).dailyHistory).toEqual([]);
    expect(dailyWeek(s.dailyHistory, 100)).toEqual([
      { day: 94, role: 'shooter', best: null }, { day: 95, role: 'keeper', best: null },
      { day: 96, role: 'shooter', best: null }, { day: 97, role: 'keeper', best: null },
      { day: 98, role: 'shooter', best: null }, { day: 99, role: 'keeper', best: null },
      { day: 100, role: 'shooter', best: 0 },
    ]);
  });
  it('keeps the best complete result once per day and ignores incomplete or backwards-clock runs', () => {
    const first = dailyHistoryAfter([], EMPTY_DAILY, 100, hits(3)), last = { day: 100, best: 3 };
    expect(first).toEqual([last]);
    expect(dailyHistoryAfter(first, last, 100, hits(1))).toEqual(first);
    expect(dailyHistoryAfter(first, last, 100, hits(5))).toEqual([{ day: 100, best: 5 }]);
    expect(dailyHistoryAfter(first, last, 101, hits(3).slice(0, 4))).toEqual(first);
    expect(dailyHistoryAfter(first, last, 99, hits(5))).toEqual(first);
    expect(dailyHistoryAfter(first, last, 101, hits(0))).toEqual([last, { day: 101, best: 0 }]);
  });
  it('retains seven calendar days, not seven played days, sorts and sanitizes duplicate or invalid rows', () => {
    const last = { day: 100, best: 3 };
    const history = sanitizeDailyHistory([
      { day: 99, best: 2 }, { day: 94, best: 4 }, { day: 93, best: 5 }, { day: 99, best: 4 },
      { day: 100, best: 5 }, { day: 101, best: 5 }, { day: 98, best: -1 }, { day: 97, best: NaN }, null,
    ], last);
    expect(history).toEqual([{ day: 94, best: 4 }, { day: 99, best: 4 }, last]);
    expect(dailyHistoryAfter(history, last, 106, hits(2))).toEqual([last, { day: 106, best: 2 }]);
    expect(dailyWeek(history, 103).map(x => x.best)).toEqual([null, null, 4, 3, null, null, null]);
    expect(sanitizeDailyHistory([{ day: 2, best: 5 }], EMPTY_DAILY)).toEqual([]);
  });
  it('persists history independently from ordinary match records', async () => {
    const previous = { day: 99, best: 0 }, latest = { day: 100, best: 3 };
    const history = dailyHistoryAfter([previous], previous, 100, hits(3));
    const a = await Storage.open('daily-week-test');
    await a.saveSettings({ ...DEFAULTS, daily: latest, dailyHistory: history });a.close();
    const b = await Storage.open('daily-week-test');
    const saved = await b.loadSettings();
    expect(saved.daily).toEqual(latest);
    expect(saved.dailyHistory).toEqual([previous, latest]);
    expect(b.all()).toHaveLength(0);b.close();
  });
});
