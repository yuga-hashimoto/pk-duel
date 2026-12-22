import type { Foot } from './types';

export interface Text { readonly ja: string; readonly en: string }
export type HairStyle = 'crop' | 'fade' | 'curly' | 'long' | 'shaved' | 'mohawk';
export interface Look { skin: string; hair: string; style: HairStyle; beard: number; build: number }
export type Pattern = 'plain' | 'stripes' | 'hoops' | 'sash' | 'half' | 'fadeDown';
export interface Kit { shirt: string; accent: string; pattern: Pattern; shorts: string; socks: string; boots: string; gloves?: string }
export interface Club { id: string; name: Text; short: string; outfield: Kit; keeper: Kit }

export interface ShooterProfile {
  id: string; name: Text; club: string; number: number; look: Look; foot: Foot;
  power: number; accuracy: number; composure: number; trickery: number;
  /** six zone weights, index as in stats.ZONES */
  zones: readonly [number, number, number, number, number, number];
  panenka: number; instep: number;
  duration: number; angle: number; stutter: number; bounce: number;
  note: Text; hint: Text;
}
export type Strategy = 'early' | 'read' | 'hold';
export interface KeeperProfile {
  id: string; name: Text; club: string; number: number; look: Look;
  reach: number; spring: number; trickery: number;
  strategy: Readonly<Record<Strategy, number>>;
  /** -1..1 preference for a side, world x */
  bias: number;
  note: Text; hint: Text;
}

export const CLUBS: readonly Club[] = [
  { id: 'kaze', name: { ja: '風凪FC', en: 'Kazenagi FC' }, short: 'KZN',
    outfield: { shirt: '#1238b8', accent: '#0b2070', pattern: 'stripes', shorts: '#f4f5f7', socks: '#1238b8', boots: '#d8ff3a' },
    keeper: { shirt: '#ffb400', accent: '#e08a00', pattern: 'fadeDown', shorts: '#1b1d26', socks: '#ffb400', boots: '#ffffff', gloves: '#f5f7fa' } },
  { id: 'norte', name: { ja: 'ノルテ・ブラーサ', en: 'Norte Brasa' }, short: 'NBR',
    outfield: { shirt: '#d92a2a', accent: '#f3f3f0', pattern: 'sash', shorts: '#f3f3f0', socks: '#d92a2a', boots: '#111318' },
    keeper: { shirt: '#19c37d', accent: '#0f8a58', pattern: 'plain', shorts: '#0f3d2c', socks: '#e9f5ee', boots: '#ff5a2a', gloves: '#ff5a2a' } },
  { id: 'fjell', name: { ja: 'フィエル・ラーゲン', en: 'Fjell Lagen' }, short: 'FJL',
    outfield: { shirt: '#f2f4f5', accent: '#17a2b8', pattern: 'hoops', shorts: '#12323b', socks: '#f2f4f5', boots: '#ff3d6e' },
    keeper: { shirt: '#ff5d8f', accent: '#c93a68', pattern: 'half', shorts: '#f7f2f4', socks: '#30222a', boots: '#e8ff52', gloves: '#e8ff52' } },
  { id: 'savan', name: { ja: 'サヴァン・ユナイテッド', en: 'Savan United' }, short: 'SVU',
    outfield: { shirt: '#ffd02e', accent: '#1d6b3a', pattern: 'half', shorts: '#1d6b3a', socks: '#ffd02e', boots: '#ffffff' },
    keeper: { shirt: '#4dc4ff', accent: '#1687c4', pattern: 'hoops', shorts: '#f2f7fa', socks: '#14405a', boots: '#ffd02e', gloves: '#ffffff' } },
];
export const clubOf = (id: string): Club => CLUBS.find((c) => c.id === id) ?? CLUBS[0]!;

const look = (skin: string, hair: string, style: HairStyle, beard: number, build: number): Look => ({ skin, hair, style, beard, build });

export const SHOOTERS: readonly ShooterProfile[] = [
  { id: 'aoi', name: { ja: '蒼井 凌', en: 'Ryo Aoi' }, club: 'kaze', number: 10, look: look('#e6b48c', '#17120f', 'crop', 0, 0.45), foot: 'right',
    power: 0.55, accuracy: 0.85, composure: 0.9, trickery: 0.3, zones: [0.34, 0.06, 0.3, 0.14, 0.04, 0.12], panenka: 0.03, instep: 0.3, duration: 2, angle: 0.5, stutter: 0.1, bounce: 0.4,
    note: { ja: '精密機械。両サイドの低いコースを丁寧に突く。', en: 'A precision machine who paints both low corners.' },
    hint: { ja: 'フェイントは少ない。腰を素直に見よう。', en: 'Rarely feints. Simply trust the hips.' } },
  { id: 'vega', name: { ja: 'ルカス・ヴェガ', en: 'Lucas Vega' }, club: 'norte', number: 9, look: look('#a8714a', '#0f0c0a', 'fade', 0.7, 0.75), foot: 'right',
    power: 1, accuracy: 0.55, composure: 0.6, trickery: 0.25, zones: [0.2, 0.05, 0.15, 0.32, 0.08, 0.2], panenka: 0, instep: 0.95, duration: 2.3, angle: 0.38, stutter: 0, bounce: 0.7,
    note: { ja: '力でねじ伏せる大砲。高めを好む。', en: 'A cannon who loves the top of the net.' },
    hint: { ja: '上体が反ったら高い。球が速いので早めに。', en: 'Leaning back means high. It is fast, so go in time.' } },
  { id: 'nyberg', name: { ja: 'エリク・ニーベリ', en: 'Erik Nyberg' }, club: 'fjell', number: 7, look: look('#f1cba9', '#c9a15a', 'long', 0.25, 0.5), foot: 'left',
    power: 0.6, accuracy: 0.7, composure: 0.8, trickery: 0.75, zones: [0.18, 0.1, 0.38, 0.08, 0.06, 0.2], panenka: 0.08, instep: 0.35, duration: 2.5, angle: 0.62, stutter: 0.8, bounce: 0.3,
    note: { ja: '左利きの間合い師。助走を止めてキーパーを誘う。', en: 'Left-footed. Stops his run to make you move first.' },
    hint: { ja: '止まっても飛ぶな。軸足が着くまで待て。', en: 'Do not go when he pauses. Wait for the plant foot.' } },
  { id: 'okoro', name: { ja: 'タリク・オコロ', en: 'Tariq Okoro' }, club: 'savan', number: 11, look: look('#5b3822', '#0b0908', 'mohawk', 0, 0.55), foot: 'right',
    power: 0.75, accuracy: 0.65, composure: 0.7, trickery: 0.95, zones: [0.24, 0.14, 0.22, 0.16, 0.08, 0.16], panenka: 0.14, instep: 0.5, duration: 2.2, angle: 0.55, stutter: 0.5, bounce: 0.9,
    note: { ja: '視線と肩で欺く奇術師。', en: 'A trickster who lies with eyes and shoulders.' },
    hint: { ja: '目と肩は嘘。本当のことは腰と軸足だけ。', en: 'Eyes and shoulders lie. Hips and plant foot do not.' } },
  { id: 'moreau', name: { ja: 'ジュール・モロー', en: 'Jules Moreau' }, club: 'fjell', number: 8, look: look('#8a5a3a', '#1a1210', 'curly', 0.3, 0.4), foot: 'left',
    power: 0.5, accuracy: 0.95, composure: 1, trickery: 0.6, zones: [0.26, 0.05, 0.24, 0.2, 0.04, 0.21], panenka: 0.06, instep: 0.15, duration: 2.1, angle: 0.58, stutter: 0.3, bounce: 0.35,
    note: { ja: '重圧の中ほど冴える、隅を射抜く左足。', en: 'Ice cold. His left foot finds the very corners.' },
    hint: { ja: '枠の隅まで飛べるよう、迷わず全力で。', en: 'He hits the corners: commit to a full stretch.' } },
  { id: 'draven', name: { ja: 'マテオ・ドラヴェン', en: 'Mateo Draven' }, club: 'norte', number: 14, look: look('#d9a47a', '#5a2d16', 'shaved', 1, 0.85), foot: 'right',
    power: 0.9, accuracy: 0.6, composure: 0.35, trickery: 0.4, zones: [0.42, 0.08, 0.1, 0.22, 0.06, 0.12], panenka: 0.02, instep: 0.7, duration: 1.8, angle: 0.3, stutter: 0, bounce: 0.6,
    note: { ja: '短い助走の豪脚。ただし土壇場で乱れる。', en: 'Short run, huge leg, shaky when it matters.' },
    hint: { ja: '自分から見て右(シューターの左)が好き。', en: 'Prefers his own left, which is your right.' } },
];

export const KEEPERS: readonly KeeperProfile[] = [
  { id: 'mizuno', name: { ja: '水野 岳', en: 'Gaku Mizuno' }, club: 'kaze', number: 1, look: look('#e3ae86', '#141010', 'crop', 0, 0.55),
    reach: 1, spring: 1, trickery: 0.25, strategy: { early: 0.25, read: 0.65, hold: 0.1 }, bias: 0.1,
    note: { ja: '最後まで待ち、相手の腰を読む理論派。', en: 'Patient. Waits and reads your hips.' }, hint: { ja: '早く狙いを見せると読まれる。', en: 'Show your aim early and he will read it.' } },
  { id: 'brandt', name: { ja: 'オスカー・ブラント', en: 'Oskar Brandt' }, club: 'fjell', number: 1, look: look('#f0c8a6', '#8b5a2b', 'fade', 0.8, 0.9),
    reach: 1.05, spring: 0.95, trickery: 0.2, strategy: { early: 0.75, read: 0.2, hold: 0.05 }, bias: -0.25,
    note: { ja: '山のような体格。早めに飛んで壁になる。', en: 'A giant who goes early and becomes a wall.' }, hint: { ja: '腰が沈むのを待って逆へ。', en: 'Wait for his hips to drop, go the other way.' } },
  { id: 'silva', name: { ja: 'ダニーロ・シルヴァ', en: 'Danilo Silva' }, club: 'norte', number: 12, look: look('#a06a43', '#0d0b0a', 'curly', 0.2, 0.4),
    reach: 0.97, spring: 1.07, trickery: 0.95, strategy: { early: 0.45, read: 0.45, hold: 0.1 }, bias: 0.15,
    note: { ja: '踊るように揺さぶる。フェイントの達人。', en: 'He dances. A master of the feint.' }, hint: { ja: '肩や腕だけの動きは無視。沈む腰が本物。', en: 'Ignore shoulders and arms. Dropping hips are real.' } },
  { id: 'adeyemi', name: { ja: 'コフィ・アデイェミ', en: 'Kofi Adeyemi' }, club: 'savan', number: 1, look: look('#4e2f1d', '#0a0807', 'shaved', 0.5, 0.6),
    reach: 1.03, spring: 1.1, trickery: 0.55, strategy: { early: 0.35, read: 0.6, hold: 0.05 }, bias: 0,
    note: { ja: '規格外のバネ。遅い反応でも隅に届く。', en: 'Freakish spring. Reaches corners late.' }, hint: { ja: '甘いコースは届く。隅の高めを。', en: 'He reaches loose shots. Go high and wide.' } },
  { id: 'holm', name: { ja: 'スヴェン・ホルム', en: 'Sven Holm' }, club: 'fjell', number: 13, look: look('#eec3a0', '#b9893f', 'long', 0.4, 0.65),
    reach: 1, spring: 0.98, trickery: 0.5, strategy: { early: 0.15, read: 0.4, hold: 0.45 }, bias: 0.05,
    note: { ja: '動かない勇気を持つ。中央は危険。', en: 'Brave enough to stay. The middle is dangerous.' }, hint: { ja: '中央は避けて、隅を狙おう。', en: 'Avoid the middle. Pick a corner.' } },
  { id: 'rossi', name: { ja: 'ニコラ・ロッシ', en: 'Nicola Rossi' }, club: 'kaze', number: 21, look: look('#d8a077', '#2a1a12', 'mohawk', 0.6, 0.5),
    reach: 1.02, spring: 1.03, trickery: 0.75, strategy: { early: 0.55, read: 0.4, hold: 0.05 }, bias: 0.3,
    note: { ja: '勝負師。誘っておいて、逆へ飛ぶ。', en: 'A gambler: baits one side, dives to the other.' }, hint: { ja: '最初の動きは誘い。二度目を見ろ。', en: 'His first move is bait. Watch the second.' } },
];
export const shooterOf = (id: string) => SHOOTERS.find((s) => s.id === id) ?? SHOOTERS[0]!;
export const keeperOf = (id: string) => KEEPERS.find((s) => s.id === id) ?? KEEPERS[0]!;
