import { describe, expect, it } from 'vitest';
import { playLink, readArrival, viaOf, withLink } from './arrival';

describe('links that bring somebody to the game', () => {
  it('are read back as they were made, whatever the address of the game', () => {
    const link = playLink('https://play.test/pk/index.html?quality=low#x', 'invite', 'ja', '0042');
    expect(link).toBe('https://play.test/pk/?via=invite&friend=0042&hl=ja');
    expect(readArrival(new URL(link).search)).toEqual({ via: 'invite', code: '0042', daily: false, dare: null, rest: '' });
    expect(readArrival(new URL(playLink('https://play.test/', 'daily', 'fr')).search)).toEqual({ via: 'daily', code: null, daily: true, dare: null, rest: '' });
  });
  it('do not exist where nobody could open them', () => {
    for (const base of ['', 'capacitor://localhost/', 'file:///x/index.html']) expect(playLink(base, 'share', 'en'), base).toBe('');
    expect(withLink('3–1', '')).toBe('3–1'); expect(withLink('3–1', 'https://play.test/')).toBe('3–1\nhttps://play.test/');
  });
  it('keep the other settings of the address, and take nothing that is not ours', () => {
    expect(readArrival('?quality=low&friend=12345&via=<b>&hl=ja')).toEqual({ via: null, code: null, daily: false, dare: null, rest: '?quality=low' });
    expect(readArrival('?offline&db=x').rest).toBe('?offline=&db=x');
    expect(viaOf('toString')).toBeNull(); expect(viaOf(undefined)).toBeNull();
  });
});

describe('challenge links', () => {
  it('carry the day and the score', () => {
    const link = playLink('https://play.test/', 'dare', 'ja', undefined, { day: 20816, score: 3 });
    expect(link).toBe('https://play.test/?via=dare&daily=20816-3&hl=ja');
    expect(readArrival(new URL(link).search)).toEqual({ via: 'dare', code: null, daily: false, dare: { day: 20816, score: 3 }, rest: '' });
  });
  it('take only a day and a score of five kicks; anything else is the plain daily link', () => {
    for (const v of ['20816-6', '20816', '-3', '020816-3', '20816-3x', '1234567-1', '1']) expect(readArrival(`?daily=${v}`), v).toMatchObject({ dare: null, daily: true });
  });
});
