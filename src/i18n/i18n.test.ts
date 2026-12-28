import { describe, expect, it } from 'vitest';
import { CARDS } from '../core/cards';
import { KEEPERS, SHOOTERS } from '../core/roster';
import { sanitize } from '../storage/db';
import { CLUB } from './club';
import { PROFILE } from './profile';
import { cardText, detectLang, LANGS, LANGUAGES, loadLang, reasonText, REASONS, RTL, table, translate, type Locale } from './index';

const files = import.meta.glob<Locale>('./locales/*.json', { import: 'default', eager: true });
const locales = Object.fromEntries(Object.entries(files).map(([path, l]) => [path.slice('./locales/'.length, -'.json'.length), l]));
const marks = (s: string) => [...(s.match(/\{\w+\}/g) ?? [])].sort();
const sorted = (o: object) => Object.keys(o).sort();
const people = new Map([...SHOOTERS, ...KEEPERS, ...CARDS.map((c) => c.profile)].map((p) => [p.id, p]));

it('Japanese and English are complete and use the same placeholders', () => {
  for (const [k, [ja, en]] of [...Object.entries(table), ...Object.entries(REASONS)]) {
    expect(ja.length, k).toBeGreaterThan(0); expect(en.length, k).toBeGreaterThan(0);
    expect(marks(ja), k).toEqual(marks(en));
    expect(/[ぁ-んァ-ヶ一-龠]/.test(en), k).toBe(false);
  }
});

it('every offered language except the two built in has a file, and there are no others', () => {
  expect(sorted(locales)).toEqual(LANGS.filter((l) => l !== 'ja' && l !== 'en').sort());
  expect(LANGS.length).toBeGreaterThanOrEqual(30);
  for (const l of RTL) expect(LANGUAGES[l], l).toBeTruthy();
});

describe.each(Object.entries(locales))('%s', (code, locale) => {
  it('translates every screen text with the same placeholders', () => {
    expect(sorted(locale.ui)).toEqual(sorted(table));
    expect(sorted(locale.reasons)).toEqual(sorted(REASONS));
    for (const [k, [, en]] of [...Object.entries(table), ...Object.entries(REASONS)]) {
      const s = (locale.ui as Record<string, string>)[k] ?? (locale.reasons as Record<string, string>)[k]!;
      expect(s.trim(), `${code} ${k}`).not.toBe('');
      expect(marks(s), `${code} ${k}`).toEqual(marks(en));
      expect(/[ぁ-んァ-ヶ]/.test(s), `${code} ${k} still has Japanese`).toBe(false);
    }
  });
  it('names the actual special forms on their new athlete cards',()=>{
    const mina=locale.cards.mina_kisaragi!,sofia=locale.cards.sofia_vale!;
    expect(mina[1]).toContain(locale.ui.form_backheel);
    expect(sofia[1]).toContain(locale.ui.form_rabona);
    expect(mina[2]).not.toBe(locale.ui.runShortD);
    expect(sofia[2]).not.toBe(locale.ui.fx_tricks);
  });
  it('translates the four texts of every player', () => {
    expect(sorted(locale.cards)).toEqual([...people.keys()].sort());
    for (const [id, texts] of Object.entries(locale.cards)) {
      expect(texts, `${code} ${id}`).toHaveLength(4);
      for (const s of texts) { expect(s.trim(), `${code} ${id}`).not.toBe(''); expect(/[ぁ-んァ-ヶ]/.test(s), `${code} ${id}`).toBe(false); }
    }
  });
});

it('fills parameters, and uses the loaded file for other languages', async () => {
  expect(translate('ja', 'kickN', { n: 3 })).toBe('3本目'); expect(translate('en', 'reaction', { n: 250 })).toBe('Reaction 250 ms');
  await loadLang('fr');
  expect(translate('fr', 'back')).toBe(locales.fr!.ui.back); expect(translate('fr', 'reaction', { n: 250 })).toContain('250');
  expect(reasonText('fr', 'calmFinish')).toBe(locales.fr!.reasons.calmFinish);
  const vega = people.get('vega')!;
  expect(cardText('fr', vega, 'tag')).toBe(locales.fr!.cards.vega![1]); expect(cardText('ja', vega, 'name')).toBe(vega.name.ja);
});

it('falls back to English until a file is loaded', () => {
  expect(translate('de', 'back')).toBe('Back'); expect(cardText('de', people.get('vega')!, 'name')).toBe(people.get('vega')!.name.en);
});

it('picks the first language of the device that the game speaks', () => {
  expect(detectLang(['ja-JP', 'en'])).toBe('ja'); expect(detectLang(['fr-CA'])).toBe('fr'); expect(detectLang(['ca-ES', 'es-ES'])).toBe('es');
  expect(detectLang(['zh-CN'])).toBe('zh-Hans'); expect(detectLang(['zh'])).toBe('zh-Hans'); expect(detectLang(['zh-Hans-HK'])).toBe('zh-Hans');
  expect(detectLang(['zh-TW'])).toBe('zh-Hant'); expect(detectLang(['zh-HK'])).toBe('zh-Hant'); expect(detectLang(['zh-Hant'])).toBe('zh-Hant');
  expect(detectLang(['pt-PT'])).toBe('pt'); expect(detectLang(['nn-NO'])).toBe('nb'); expect(detectLang(['no'])).toBe('nb');
  expect(detectLang(['iw-IL'])).toBe('he'); expect(detectLang(['in-ID'])).toBe('id'); expect(detectLang(['sw'])).toBe('en'); expect(detectLang([])).toBe('en');
});

it('keeps a chosen language in the settings', () => {
  for (const l of LANGS) expect(sanitize({ language: l }).language).toBe(l);
  expect(sanitize({ language: 'xx' }).language).toBe('auto');
});

it('no text hides another one with the same name', () => { for (const [k, v] of [...Object.entries(CLUB), ...Object.entries(PROFILE)]) expect((table as Record<string, unknown>)[k], k).toBe(v); });
