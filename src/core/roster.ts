import type { KeeperCelebration, StanceName } from './motion/keeperMotion';
import type { FormId } from './motion/forms';
import type { Celebration } from './motion/shooterMotion';
import type { Foot, Technique } from './types';
import type { Art } from './cards/art';

export interface Text { readonly ja: string; readonly en: string }
export type HairStyle = 'crop' | 'fade' | 'curly' | 'long' | 'shaved' | 'mohawk' | 'buzz' | 'sidePart' | 'slick' | 'quiff' | 'curtain' | 'bowl' | 'messy' | 'afro' | 'cornrows' | 'locs' | 'bun' | 'undercut' | 'receding' | 'mullet' | 'bob';
export type BeardStyle = 'full' | 'stubble' | 'moustache' | 'goatee' | 'strap' | 'chops';
/** One face: shape factors around 1 (or -1..1), then what is only painted. See render/face.ts. */
export interface FaceShape {
  wide: number; jaw: number; angle: number; chin: number; chinLong: number; chinWide: number; full: number; cheek: number; forehead: number;
  nose: number; noseLong: number; noseWide: number; bridge: number; lips: number; mouth: number;
  eyes: number; eyeSize: number; tilt: number; open: number; fold: number; brow: number; earSize: number; earOut: number;
  browShape: number; browThick: number; browGap: number; iris: number; freckles: number; mole: number; scar: number; dimple: number; age: number; under: number; line: number; peak: number; recess: number;
}
/** `face` seeds the features (one per player); the rest overrides what the seed would choose. */
export interface Look { skin: string; hair: string; style: HairStyle; beard: number; build: number; silhouette?: 'woman'; face?: number; beardStyle?: BeardStyle; age?: number; dye?: { color: string; kind: 'tips' | 'streak' }; features?: Partial<FaceShape> }
/** Gives the player of this id a face of their own. */
export const faced = <T extends { id: string; look: Look }>(p: T): T => { let n = 2166136261; for (const c of p.id) n = Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0; return { ...p, look: { face: n, ...p.look } }; };
export type Pattern = 'plain' | 'stripes' | 'hoops' | 'sash' | 'half' | 'fadeDown';
export interface Kit { shirt: string; accent: string; pattern: Pattern; shorts: string; socks: string; boots: string; gloves?: string }
export interface Club { id: string; name: Text; short: string; outfield: Kit; keeper: Kit }

export type KickMix = Readonly<Partial<Record<Technique, number>>>;
export interface ShooterProfile {
  id: string; name: Text; club: string; number: number; look: Look; foot: Foot; height: number;
  power: number; accuracy: number; composure: number; trickery: number;
  /** six zone weights in the order of REAL.zones: natural side first */
  zones: readonly [number, number, number, number, number, number];
  kicks: KickMix;
  /** how this player runs up and swings; fixed */
  form: FormId;
  /** 0..1 how often the choice waits for the keeper's first move */
  waits: number;
  duration: number; angle: number; bounce: number; celebration: Celebration;
  tag: Text; note: Text; hint: Text;
  /** costume of the special characters */
  art?: Art;
}
export type Strategy = 'early' | 'read' | 'late' | 'hold';
export interface KeeperProfile {
  id: string; name: Text; club: string; number: number; look: Look; height: number;
  reach: number; spring: number; trickery: number;
  strategy: Readonly<Record<Strategy, number>>;
  stance: StanceName;
  /** weights of the feints: lean, step, arms, bounce */
  feints: readonly [number, number, number, number];
  /** stands this far from the middle, metres; the side changes from kick to kick */
  offset: number;
  /** loading time relative to the difficulty: small = explosive */
  quick: number;
  /** how much past kicks count, relative to the difficulty */
  study: number;
  /** 0..1 resists run-ups that stop or hop */
  patience: number;
  /** -1..1 preference for a side, world x */
  bias: number; celebration: KeeperCelebration;
  tag: Text; note: Text; hint: Text;
  art?: Art;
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
  { id: 'wonder', name: { ja: 'ワンダー・オールスターズ', en: 'Wonder All-Stars' }, short: 'WAS',
    outfield: { shirt: '#22304d', accent: '#c8ff2e', pattern: 'sash', shorts: '#141c2e', socks: '#22304d', boots: '#c8ff2e' },
    keeper: { shirt: '#c8ff2e', accent: '#22304d', pattern: 'fadeDown', shorts: '#141c2e', socks: '#c8ff2e', boots: '#ffffff', gloves: '#ffffff' } },
];
export const clubOf = (id: string): Club => CLUBS.find((c) => c.id === id) ?? CLUBS[0]!;

const look = (skin: string, hair: string, style: HairStyle, beard: number, build: number, more?: Partial<Look>): Look => ({ skin, hair, style, beard, build, ...more });

const cm = (h: number) => h / 183;
export const SHOOTERS: readonly ShooterProfile[] = ([
  { id: 'aoi', name: { ja: '蒼井 凌', en: 'Ryo Aoi' }, club: 'kaze', number: 10, look: look('#e6b48c', '#17120f', 'sidePart', 0, 0.45, { age: 26 }), foot: 'right', height: cm(178),
    power: 0.55, accuracy: 0.85, composure: 0.9, trickery: 0.3, zones: [0.42, 0.03, 0.31, 0.11, 0.03, 0.1], kicks: { inside: 0.8, curl: 0.12, low: 0.08 }, form: 'classic', waits: 0.1,
    duration: 2, angle: 0.5, bounce: 0.4, celebration: 'pump',
    tag: { ja: '精密インサイド', en: 'Side-foot precision' }, note: { ja: '精密機械。両サイドの低いコースを丁寧に突く。', en: 'A precision machine who paints both low corners.' },
    hint: { ja: 'フェイントは少ない。腰を素直に見よう。', en: 'Rarely feints. Simply trust the hips.' } },
  { id: 'vega', name: { ja: 'ルカス・ヴェガ', en: 'Lucas Vega' }, club: 'norte', number: 9, look: look('#a8714a', '#0f0c0a', 'fade', 0.7, 0.85, { age: 29 }), foot: 'right', height: cm(188),
    power: 1, accuracy: 0.5, composure: 0.6, trickery: 0.15, zones: [0.3, 0.06, 0.16, 0.24, 0.12, 0.12], kicks: { instep: 0.88, knuckle: 0.12 }, form: 'sprint', waits: 0,
    duration: 2.4, angle: 0.38, bounce: 0.7, celebration: 'jump',
    tag: { ja: '強打一筋', en: 'Pure power' }, note: { ja: '長い助走から力でねじ伏せる。枠を外すことも。', en: 'Long run, brute force. Sometimes he misses the goal.' },
    hint: { ja: '球が速い。軸足が着く前に動き始めよう。', en: 'It is fast: start moving just before the plant foot lands.' } },
  { id: 'nyberg', name: { ja: 'エリク・ニーベリ', en: 'Erik Nyberg' }, club: 'fjell', number: 7, look: look('#f1cba9', '#c9a15a', 'long', 0.25, 0.5), foot: 'left', height: cm(184),
    power: 0.5, accuracy: 0.75, composure: 0.85, trickery: 0.7, zones: [0.4, 0.05, 0.38, 0.07, 0.03, 0.07], kicks: { inside: 0.8, low: 0.15, panenka: 0.05 }, form: 'freeze', waits: 0.9,
    duration: 2.3, angle: 0.52, bounce: 0.3, celebration: 'calm',
    tag: { ja: '止まる助走', en: 'Stops his run-up' }, note: { ja: '助走を止め、先に動いたキーパーの逆へ流し込む左利き。', en: 'Left-footed. Halts, waits for you to move, rolls it the other way.' },
    hint: { ja: '止まっても飛ぶな。こちらから誘えば、逆へ蹴ってくる。', en: 'Do not go when he stops. Fake a side and he goes for the other.' } },
  { id: 'okoro', name: { ja: 'タリク・オコロ', en: 'Tariq Okoro' }, club: 'savan', number: 11, look: look('#5b3822', '#0b0908', 'mohawk', 0, 0.5), foot: 'right', height: cm(174),
    power: 0.65, accuracy: 0.65, composure: 0.7, trickery: 0.95, zones: [0.3, 0.1, 0.28, 0.12, 0.08, 0.12], kicks: { outside: 0.45, panenka: 0.2, inside: 0.25, curl: 0.1 }, form: 'dancer', waits: 0.45,
    duration: 2.2, angle: 0.4, bounce: 0.9, celebration: 'wings',
    tag: { ja: 'アウトとチップ', en: 'Outside foot and chips' }, note: { ja: '視線と肩で欺き、足の外側やチップで外す奇術師。', en: 'A trickster: lying eyes, the outside of the boot, and chips.' },
    hint: { ja: '目と肩は嘘。本当のことは腰と軸足だけ。', en: 'Eyes and shoulders lie. Hips and plant foot do not.' } },
  { id: 'moreau', name: { ja: 'ジュール・モロー', en: 'Jules Moreau' }, club: 'fjell', number: 8, look: look('#8a5a3a', '#1a1210', 'curly', 0.3, 0.4, { beardStyle: 'goatee' }), foot: 'left', height: cm(180),
    power: 0.55, accuracy: 0.92, composure: 1, trickery: 0.45, zones: [0.36, 0.02, 0.24, 0.22, 0.02, 0.14], kicks: { curl: 0.85, inside: 0.15 }, form: 'sidewinder', waits: 0.1,
    duration: 2.1, angle: 0.74, bounce: 0.35, celebration: 'calm',
    tag: { ja: '巻いて隅へ', en: 'Curls it in' }, note: { ja: '大きく回り込む助走から、曲げて隅を射抜く左足。', en: 'A wide run-up, then a left foot that bends it into the corner.' },
    hint: { ja: '球は途中で外へ曲がる。見えた線より遠くへ伸ばせ。', en: 'The ball bends away late. Reach past the line you see.' } },
  { id: 'draven', name: { ja: 'マテオ・ドラヴェン', en: 'Mateo Draven' }, club: 'norte', number: 14, look: look('#d9a47a', '#5a2d16', 'shaved', 1, 0.9, { age: 31 }), foot: 'right', height: cm(182),
    power: 0.85, accuracy: 0.65, composure: 0.35, trickery: 0.2, zones: [0.55, 0.05, 0.3, 0.05, 0.01, 0.04], kicks: { low: 0.85, instep: 0.15 }, form: 'toePoke', waits: 0,
    duration: 1.8, angle: 0.34, bounce: 0.6, celebration: 'pump',
    tag: { ja: '短い助走と低い弾道', en: 'Short run, low drive' }, note: { ja: '短い助走から地面を這う速い球。土壇場で乱れる。', en: 'Two steps and a drive along the grass. Shaky when it matters.' },
    hint: { ja: '助走が短い。最初から集中し、低く飛ぼう。', en: 'There is little time. Be ready at once and dive low.' } },
  { id: 'sorel', name: { ja: 'ティモ・ソレル', en: 'Timo Sorel' }, club: 'savan', number: 23, look: look('#efc7a4', '#3a2415', 'messy', 0.15, 0.6), foot: 'right', height: cm(186),
    power: 0.8, accuracy: 0.6, composure: 0.75, trickery: 0.25, zones: [0.3, 0.07, 0.24, 0.17, 0.08, 0.14], kicks: { knuckle: 0.85, instep: 0.15 }, form: 'straight', waits: 0,
    duration: 2.2, angle: 0.32, bounce: 0.5, celebration: 'wings',
    tag: { ja: '無回転', en: 'Knuckleball' }, note: { ja: 'ほぼ真っすぐ走り込み、揺れる無回転を打つ。', en: 'Runs in almost straight and hits a ball that wobbles.' },
    hint: { ja: 'つかめない球。体ごと面で弾き出そう。', en: 'It cannot be held. Get your whole body behind it.' } },
  { id: 'han', name: { ja: 'ハン・ジウ', en: 'Han Jiwoo' }, club: 'kaze', number: 19, look: look('#ecbf97', '#14100e', 'curtain', 0, 0.42, { age: 22 }), foot: 'right', height: cm(176),
    power: 0.6, accuracy: 0.72, composure: 0.8, trickery: 0.8, zones: [0.38, 0.07, 0.3, 0.1, 0.05, 0.1], kicks: { inside: 0.62, low: 0.2, panenka: 0.1, curl: 0.08 }, form: 'floater', waits: 0.7,
    duration: 2.2, angle: 0.46, bounce: 0.6, celebration: 'jump',
    tag: { ja: '跳ねてから蹴る', en: 'Hops before the strike' }, note: { ja: '最後にふわりと跳び、宙でキーパーの動きを見る。', en: 'Floats on the last stride and watches you from the air.' },
    hint: { ja: '跳んでいる間は我慢。着地してからが本当の合図。', en: 'Hold still while he is in the air. The truth comes after he lands.' } },
] as const satisfies readonly ShooterProfile[]).map(faced<ShooterProfile>);

const plain: readonly [number, number, number, number] = [1, 1, 0.7, 0.5];
export const KEEPERS: readonly KeeperProfile[] = ([
  { id: 'mizuno', name: { ja: '水野 岳', en: 'Gaku Mizuno' }, club: 'kaze', number: 1, look: look('#e3ae86', '#141010', 'messy', 0, 0.55, { age: 27 }), height: cm(186),
    reach: 1, spring: 1, trickery: 0.1, strategy: { early: 0.15, read: 0.8, late: 0.05, hold: 0 }, stance: 'statue', feints: plain, offset: 0, quick: 1, study: 1.2, patience: 0.95, bias: 0.05, celebration: 'calm',
    tag: { ja: '動かず読む', en: 'Still and reading' }, note: { ja: '棒立ちに見えて、腰と軸足を読み続ける理論派。', en: 'Looks idle, but never stops reading your hips and plant foot.' },
    hint: { ja: '狙いを早く見せない。腰の向きを出すのは最後に。', en: 'Hide your aim. Turn it at the very last moment.' } },
  { id: 'brandt', name: { ja: 'オスカー・ブラント', en: 'Oskar Brandt' }, club: 'fjell', number: 1, look: look('#f0c8a6', '#8b5a2b', 'undercut', 0.8, 1, { beardStyle: 'full' }), height: cm(201),
    reach: 1, spring: 0.92, trickery: 0.1, strategy: { early: 0.85, read: 0.13, late: 0, hold: 0.02 }, stance: 'giant', feints: [0.6, 0.4, 1, 0.1], offset: 0, quick: 1.2, study: 0.8, patience: 0.3, bias: -0.25, celebration: 'roar',
    tag: { ja: '2mの巨体', en: 'Two-metre giant' }, note: { ja: '両腕を広げて威圧し、早めに飛んで壁になる。', en: 'Spreads his arms to fill the goal, then goes early.' },
    hint: { ja: '動き出しは早く、重い。沈むのを見て逆へ。低い球も有効。', en: 'He goes early and heavily. See the drop, go the other way. Low works too.' } },
  { id: 'silva', name: { ja: 'ダニーロ・シルヴァ', en: 'Danilo Silva' }, club: 'norte', number: 12, look: look('#a06a43', '#0d0b0a', 'afro', 0.2, 0.4, { beardStyle: 'goatee' }), height: cm(184),
    reach: 0.98, spring: 1.05, trickery: 1, strategy: { early: 0.45, read: 0.45, late: 0.05, hold: 0.05 }, stance: 'dancer', feints: [1, 1.4, 0.6, 0.8], offset: 0, quick: 0.95, study: 0.8, patience: 0.6, bias: 0.15, celebration: 'fists',
    tag: { ja: '揺れるダンサー', en: 'Wobbling dancer' }, note: { ja: '膝を震わせ、左右に揺れて集中を乱す。', en: 'Wobbly knees and constant swaying to break your focus.' },
    hint: { ja: '揺れは無視。沈む腰と開くつま先だけが本物。', en: 'Ignore the swaying. Only dropping hips and a turned foot are real.' } },
  { id: 'adeyemi', name: { ja: 'コフィ・アデイェミ', en: 'Kofi Adeyemi' }, club: 'savan', number: 1, look: look('#4e2f1d', '#0a0807', 'shaved', 0.5, 0.6, { beardStyle: 'goatee' }), height: cm(190),
    reach: 1.03, spring: 1.14, trickery: 0.4, strategy: { early: 0.3, read: 0.65, late: 0.05, hold: 0 }, stance: 'spring', feints: [0.6, 0.8, 0.4, 1.6], offset: 0, quick: 0.85, study: 1, patience: 0.6, bias: 0, celebration: 'fists',
    tag: { ja: '規格外のバネ', en: 'Freakish spring' }, note: { ja: '細かく跳ね、隅まで片手を伸ばしてくる。', en: 'Bounces on his toes and gets one hand to the corners.' },
    hint: { ja: '甘いコースは届く。隅の高めか、強い球を。', en: 'He reaches loose shots. Go high and wide, or hit it hard.' } },
  { id: 'holm', name: { ja: 'スヴェン・ホルム', en: 'Sven Holm' }, club: 'fjell', number: 13, look: look('#eec3a0', '#b9893f', 'long', 0.4, 0.75), height: cm(194),
    reach: 1, spring: 0.96, trickery: 0.4, strategy: { early: 0.1, read: 0.35, late: 0, hold: 0.55 }, stance: 'wall', feints: [1.2, 0.5, 1, 0.1], offset: 0, quick: 1, study: 1, patience: 1, bias: 0.05, celebration: 'roar',
    tag: { ja: '残って足で止める', en: 'Stays and uses his legs' }, note: { ja: '動かない勇気を持つ。脚を開いて中央を塞ぐ。', en: 'Brave enough to stay. Drops into the splits to shut the middle.' },
    hint: { ja: '中央とチップは危険。迷わず隅へ。', en: 'The middle and the chip are dangerous. Pick a corner.' } },
  { id: 'rossi', name: { ja: 'ニコラ・ロッシ', en: 'Nicola Rossi' }, club: 'kaze', number: 21, look: look('#d8a077', '#2a1a12', 'slick', 0.6, 0.5, { beardStyle: 'goatee' }), height: cm(189),
    reach: 1.02, spring: 1.02, trickery: 0.6, strategy: { early: 0.6, read: 0.4, late: 0, hold: 0 }, stance: 'gunslinger', feints: [1.3, 0.8, 0.4, 0.1], offset: 0.42, quick: 1, study: 1, patience: 0.7, bias: 0, celebration: 'point',
    tag: { ja: '片側を空ける', en: 'Leaves one side open' }, note: { ja: '片側に寄って立ち、空けた側へ誘って飛ぶ。', en: 'Stands to one side and dives to the space he offers you.' },
    hint: { ja: '広い側は罠。沈んだ瞬間、狭い側へ。', en: 'The big gap is the trap. When he drops, use the small side.' } },
  { id: 'seo', name: { ja: 'ソ・ドユン', en: 'Seo Doyun' }, club: 'savan', number: 31, look: look('#e9bb92', '#120f0d', 'bowl', 0, 0.45, { age: 20 }), height: cm(179),
    reach: 1, spring: 1.17, trickery: 0.25, strategy: { early: 0, read: 0.25, late: 0.75, hold: 0 }, stance: 'spring', feints: [0.4, 0.4, 0.3, 1], offset: 0, quick: 0.7, study: 0.7, patience: 1, bias: 0, celebration: 'fists',
    tag: { ja: '蹴る瞬間まで待つ', en: 'Waits for the strike' }, note: { ja: '小柄だが爆発的。蹴る瞬間まで動かない。', en: 'Small but explosive. Never moves before the strike.' },
    hint: { ja: '逆は突けない。隅へ正確に、速く。', en: 'You cannot send him the wrong way. Be precise and quick.' } },
  { id: 'garza', name: { ja: 'エミル・ガルサ', en: 'Emil Garza' }, club: 'norte', number: 1, look: look('#cf9468', '#1b120d', 'mullet', 0.9, 0.7, { beardStyle: 'chops' }), height: cm(195),
    reach: 1.02, spring: 1, trickery: 0.85, strategy: { early: 0.45, read: 0.5, late: 0, hold: 0.05 }, stance: 'windmill', feints: [0.6, 0.8, 1.8, 0.8], offset: 0.12, quick: 1, study: 1.7, patience: 0.75, bias: 0, celebration: 'point',
    tag: { ja: '腕を振り、癖を覚える', en: 'Waves, taunts, remembers' }, note: { ja: '腕を振り回して挑発し、あなたの癖を誰より早く覚える。', en: 'Windmills his arms, and learns your habits faster than anyone.' },
    hint: { ja: '同じコースと同じ蹴り方を続けない。', en: 'Never repeat the same corner twice in a row.' } },
] as const satisfies readonly KeeperProfile[]).map(faced<KeeperProfile>);
export const shooterOf = (id: string) => SHOOTERS.find((s) => s.id === id) ?? SHOOTERS[0]!;
export const keeperOf = (id: string) => KEEPERS.find((s) => s.id === id) ?? KEEPERS[0]!;
/** Shown on the introduction card: what this shooter mostly hits. */
export const favourite = (p: ShooterProfile): Technique => (Object.entries(p.kicks) as [Technique, number][]).reduce((a, b) => (b[1] > a[1] ? b : a))[0];
