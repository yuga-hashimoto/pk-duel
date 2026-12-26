import { expect, it } from 'vitest';
import { CLUB } from './club';
import { PROFILE } from './profile';
import { detectLang, REASONS, table, translate } from './index';

it('both languages are complete and use the same placeholders', () => {
  for (const [k, [ja, en]] of [...Object.entries(table), ...Object.entries(REASONS)]) {
    expect(ja.length, k).toBeGreaterThan(0); expect(en.length, k).toBeGreaterThan(0);
    expect(ja.match(/\{\w+\}/g) ?? [], k).toEqual(en.match(/\{\w+\}/g) ?? []);
    expect(/[ぁ-んァ-ヶ一-龠]/.test(en), k).toBe(false);
  }
});
it('fills parameters and detects the language', () => {
  expect(translate('ja', 'kickN', { n: 3 })).toBe('3本目'); expect(translate('en', 'reaction', { n: 250 })).toBe('Reaction 250 ms');
  expect(detectLang(['ja-JP', 'en'])).toBe('ja'); expect(detectLang(['fr'])).toBe('en'); expect(detectLang([])).toBe('en');
});
it('no text hides another one with the same name', () => { for (const [k, v] of [...Object.entries(CLUB), ...Object.entries(PROFILE)]) expect((table as Record<string, unknown>)[k], k).toBe(v); });
