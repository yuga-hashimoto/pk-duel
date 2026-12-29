/** Which display names other players are not shown (App Review guideline 1.2: a way to filter what users post).
 * Kept short on purpose: it stops the obvious, and reports and takedown handle the rest. */

/** Refused wherever they appear: no ordinary name contains them. */
const ANYWHERE = [
  'fuck', 'motherf', 'nigger', 'nigga', 'faggot', 'asshole', 'hitler', 'hurensohn', 'wichser', 'arschloch', 'putain', 'encule', 'connard',
  'puttana', 'stronzo', 'orospu', 'siktir', 'хуй', 'пизд', 'ебан', 'бляд', 'ちんこ', 'ちんぽ', 'まんこ', 'せっくす', 'れいぷ', '死ね', 'きちがい',
  '傻逼', '操你', '씨발', '개새끼', '병신', 'شرموط',
];
/** Refused only as a word of their own: inside longer words they are innocent (Matsushita, Grape, Essex). */
const WHOLE = [
  'shit', 'ass', 'bitch', 'cunt', 'pussy', 'dick', 'cock', 'porn', 'rape', 'sex', 'slut', 'whore', 'penis', 'vagina', 'nazi', 'kkk',
  'puta', 'puto', 'mierda', 'cabron', 'pendejo', 'maricon', 'caralho', 'porra', 'viado', 'merde', 'salope', 'fotze', 'cazzo', 'amk',
];
/** Innocent words that contain one of the above. */
const INNOCENT = ['ぱちんこ'];

const DIGITS: Readonly<Record<string, string>> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's' };

/** One spelling for the many ways of writing the same word: width, case, accents, kana, digits for letters. */
const plain = (s: string): string => s.normalize('NFKC').toLowerCase()
  .normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC')
  .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
  .replace(/[013457@$]/g, (c) => DIGITS[c]!);

const anywhere = ANYWHERE.map(plain), whole = new Set(WHOLE.map(plain));

export function objectionable(name: string): boolean {
  const words = INNOCENT.reduce((s, w) => s.replaceAll(w, ' '), plain(name)).split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean), joined = words.join('');
  return anywhere.some((w) => joined.includes(w)) || [...words, joined].some((w) => whole.has(w));
}
