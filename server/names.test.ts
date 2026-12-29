import { describe, expect, it } from 'vitest';
import { objectionable } from './names';

describe('names other players would see', () => {
  it.each([
    'fuck', 'FUCK YOU', 'f u c k', 'f.u_c-k', 'ｆｕｃｋ', 'Fück', '5h1t', 'sh1t', 'big ass', 'n1gger', 'Hitler88',
    'puta', 'Putain', 'hurensohn', 'cazzo', 'хуй', 'ちんこ', 'チンコ太郎', 'セックス', '死ね', '傻逼', '씨발', 'orospu', 'شرموطة',
  ])('refuses %s', (name) => expect(objectionable(name)).toBe(true));

  it.each([
    // ordinary names that contain a forbidden word by accident
    'Matsushita', 'Scunthorpe', 'Grape', 'Nazir', 'Ignazio', 'Cassandra', 'Essex', 'Dickson', 'Peacock', 'Deputado', 'Analia', 'パチンコ王',
    // ordinary names
    'ねこ 太郎', 'PLAYER 1234', 'Lionel', '김민준', '王小明', 'Дмитрий', 'محمد', 'José', 'Ren', 'x',
  ])('allows %s', (name) => expect(objectionable(name)).toBe(false));
});
