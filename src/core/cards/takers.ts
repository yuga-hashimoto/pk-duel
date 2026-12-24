import type { Celebration } from '../motion/shooterMotion';
import { SHOOTERS, type HairStyle, type KickMix, type Kit, type Look, type Pattern, type ShooterProfile, type Text } from '../roster';
import type { Foot, RunUp, Technique } from '../types';
import type { Art, Finish, Fx, Gear } from './art';
import type { Figures } from './skills';
import type { Rarity, TakerCard } from './types';

export const text = (ja: string, en: string): Text => ({ ja, en });
export const kit = (shirt: string, accent: string, pattern: Pattern, shorts: string, socks: string, boots: string, gloves?: string): Kit => ({ shirt, accent, pattern, shorts, socks, boots, ...(gloves ? { gloves } : {}) });
export const look = (skin: string, hair = '#17120f', style: HairStyle = 'crop', beard = 0, build = 0.5): Look => ({ skin, hair, style, beard, build });
export const unit = (v: number) => Math.min(1, Math.max(0, (v - 50) / 49));

type Zones = ShooterProfile['zones'];
const LOW: Zones = [0.42, 0.06, 0.34, 0.08, 0.03, 0.07], HIGH: Zones = [0.2, 0.06, 0.16, 0.28, 0.09, 0.21], WIDE: Zones = [0.34, 0.03, 0.27, 0.18, 0.03, 0.15];

interface Def {
  id: string; r: Rarity; name: Text; no: number; foot?: Foot; cm: number; look: Look; kit: Kit; gear: readonly Gear[]; finish?: Finish; headless?: boolean; fx?: Fx;
  /** pace, accuracy, curve, tricks, timing, nerve */
  fig: Figures; sig: Technique; kicks: KickMix; runs?: Readonly<Partial<Record<RunUp, number>>>; zones?: Zones; waits?: number; duration?: number; bounce?: number; joy: Celebration;
  tag: Text; note: Text; hint: Text;
}
const ANGLE: Readonly<Record<Technique, number>> = { inside: 0.5, instep: 0.38, curl: 0.72, outside: 0.38, knuckle: 0.32, low: 0.36, panenka: 0.46 };
function taker(d: Def): TakerCard {
  const f = d.fig, art: Art = { kit: d.kit, gear: d.gear, ...(d.finish ? { finish: d.finish } : {}), ...(d.headless ? { headless: true } : {}), ...(d.fx ? { fx: d.fx } : {}) };
  return {
    kind: 'taker', id: d.id, rarity: d.r, figures: f, signature: d.sig, fx: d.fx ?? 'none',
    profile: {
      id: d.id, name: d.name, club: 'wonder', number: d.no, look: d.look, foot: d.foot ?? 'right', height: d.cm / 183, power: unit(f[0]), accuracy: unit(f[1]), trickery: unit(f[3]), composure: unit(f[5]),
      zones: d.zones ?? WIDE, kicks: d.kicks, runUps: d.runs ?? { normal: 0.8, long: 0.2 }, waits: d.waits ?? 0.2, duration: d.duration ?? 2.1, angle: ANGLE[d.sig], bounce: d.bounce ?? 0.5, celebration: d.joy, tag: d.tag, note: d.note, hint: d.hint, art,
    },
  };
}
const pro = (id: string, rarity: Rarity, figures: Figures, signature: Technique, fx: Fx = 'none'): TakerCard => ({ kind: 'taker', id, rarity, figures, signature, fx, profile: SHOOTERS.find((s) => s.id === id)! });

export const TAKERS: readonly TakerCard[] = [
  // ---- professionals
  pro('draven', 1, [74, 64, 55, 56, 66, 52], 'low'), pro('han', 1, [62, 66, 62, 72, 68, 66], 'inside'),
  pro('aoi', 2, [66, 80, 72, 58, 74, 76], 'inside'), pro('vega', 2, [84, 60, 56, 54, 66, 64], 'instep'), pro('sorel', 2, [77, 66, 60, 58, 68, 70], 'knuckle'),
  pro('nyberg', 3, [68, 80, 74, 82, 86, 84], 'inside'), pro('okoro', 3, [74, 72, 82, 90, 78, 76], 'outside', 'leaves'), pro('moreau', 3, [70, 86, 90, 70, 78, 88], 'curl', 'petals'),

  // ---- one star: ordinary people with a dream
  taker({ id: 'sato', r: 1, name: text('佐藤 一郎', 'Ichiro Sato'), no: 17, cm: 171, look: look('#e4b48e', '#15110f', 'crop', 0, 0.45), kit: kit('#f4f6f8', '#c9d3de', 'plain', '#2a3446', '#2a3446', '#1a1a1a'),
    gear: [['tie', '#b3202c'], ['glasses', '#1b1d22']], fig: [60, 70, 56, 54, 74, 58], sig: 'inside', kicks: { inside: 0.85, low: 0.15 }, zones: LOW, runs: { short: 0.7, normal: 0.3 }, joy: 'bow',
    tag: text('定時で決める会社員', 'Office worker, home by five'), note: text('残業はしない。PKも5時までに終わらせる主義。', 'Never works late, and never drags out a penalty.'), hint: text('短い助走から堅実に低く。奇をてらわない。', 'Short run, low and safe. No surprises.') }),
  taker({ id: 'manabu', r: 1, name: text('受験生 マナブ', 'Manabu the Crammer'), no: 100, cm: 168, look: look('#ebc09a', '#12100f', 'crop', 0, 0.35), kit: kit('#1f2937', '#111827', 'plain', '#1f2937', '#f3f4f6', '#e5e7eb'),
    gear: [['headband', '#f5f5f5', '#d61f2c'], ['glasses', '#0f1115']], fig: [56, 76, 62, 52, 70, 50], sig: 'curl', kicks: { inside: 0.5, curl: 0.5 }, joy: 'pump',
    tag: text('角度は計算済み', 'Has done the maths'), note: text('入射角と風速は完璧。本番に弱いのだけが悩み。', 'Angles and wind are solved. Exam nerves are not.'), hint: text('勝負どころで狙いが散る。揺さぶれば崩れる。', 'He scatters under pressure. Make him nervous.') }),
  taker({ id: 'gen', r: 1, name: text('農家のゲンさん', 'Gen the Farmer'), no: 8, cm: 166, look: look('#c98f63', '#8f8f8f', 'shaved', 0.5, 0.8), kit: kit('#4a78b0', '#30567f', 'plain', '#5b4632', '#5b4632', '#3a2c1f'),
    gear: [['strawHat', '#e3bf6b', '#a8322a'], ['scarf', '#f7f7f2']], fig: [72, 58, 50, 60, 62, 76], sig: 'low', kicks: { low: 0.75, instep: 0.25 }, zones: LOW, runs: { short: 0.4, normal: 0.6 }, joy: 'calm',
    tag: text('大根を抜く足腰', 'Legs that pull radishes'), note: text('毎朝4時起き。畑で鍛えた蹴りは地を這う。', 'Up at four. A field-hardened kick along the ground.'), hint: text('ほとんど低い球。先に腰を落とそう。', 'Nearly always low. Get down early.') }),
  taker({ id: 'tome', r: 1, name: text('給食のトメさん', 'Tome the Lunch Lady'), no: 3, cm: 160, look: look('#ecc4a2', '#6d6a68', 'crop', 0, 0.9), kit: kit('#ffffff', '#e8eef2', 'plain', '#ffffff', '#ffffff', '#f7a8b8'),
    gear: [['chefHat', '#ffffff']], fig: [58, 66, 54, 72, 60, 80], sig: 'panenka', kicks: { panenka: 0.35, inside: 0.65 }, waits: 0.6, joy: 'wings',
    tag: text('おかわりのチップ', 'Second helpings, chipped'), note: text('ふわっと盛るのは得意。慌てた子から止められない。', 'Serves it soft and high. The hasty never stop it.'), hint: text('中央へのふわりが怖い。たまには残ろう。', 'Beware the soft one down the middle. Stay sometimes.') }),
  taker({ id: 'pochi', r: 1, name: text('柴犬 ポチ', 'Pochi the Shiba'), no: 11, cm: 165, look: look('#d98f45', '#d98f45', 'shaved', 0, 0.5), kit: kit('#d92e2e', '#ffffff', 'hoops', '#ffffff', '#d92e2e', '#ffffff'),
    gear: [['dogHead', '#dd9148', '#fff3e2'], ['tail', '#dd9148', '#fff3e2', 'curl']], finish: 'fur', headless: true, fig: [70, 60, 52, 64, 58, 62], sig: 'instep', kicks: { instep: 0.6, inside: 0.4 }, bounce: 0.9, joy: 'jump',
    tag: text('ボール大好き', 'Loves the ball'), note: text('蹴った球を自分で取りに行ってしまう。', 'Always wants to fetch it himself.'), hint: text('まっすぐな性格。体の向きに素直に出る。', 'An honest dog: his body tells the truth.') }),

  // ---- two stars
  taker({ id: 'djken', r: 2, name: text('DJ ケン', 'DJ Ken'), no: 45, cm: 178, look: look('#a9714b', '#101010', 'fade', 0.3, 0.45), kit: kit('#7b2ff7', '#f107a3', 'fadeDown', '#15121f', '#f107a3', '#29ffc6'),
    gear: [['headphones', '#15121f', '#29ffc6'], ['cap', '#15121f', '#f107a3']], fig: [68, 66, 76, 80, 70, 72], sig: 'outside', kicks: { outside: 0.6, inside: 0.4 }, runs: { hop: 0.6, stop: 0.4 }, waits: 0.5, joy: 'robot',
    tag: text('裏拍で外す', 'Off the beat'), note: text('助走のリズムを自在に崩し、アウトで逆を突く。', 'Breaks the rhythm of his run, then uses the outside.'), hint: text('リズムに乗せられるな。腰だけを見よう。', 'Do not dance to his beat. Watch the hips.') }),
  taker({ id: 'homura', r: 2, name: text('消防士 ホムラ', 'Homura the Firefighter'), no: 19, cm: 186, look: look('#cf9367', '#1a120d', 'crop', 0.4, 0.9), kit: kit('#f28c28', '#ffe14d', 'hoops', '#2b2f3a', '#2b2f3a', '#1c1c1c'),
    gear: [['fireHat', '#c8202a', '#ffd54a']], fig: [80, 64, 54, 52, 68, 84], sig: 'instep', kicks: { instep: 0.8, inside: 0.2 }, zones: HIGH, runs: { long: 0.7, normal: 0.3 }, joy: 'pump',
    tag: text('火事場の一撃', 'Strongest in an emergency'), note: text('追い込まれるほど強くなる。大一番は任せろ。', 'The worse it looks, the better he gets.'), hint: text('球は速く、浮きがち。早めに高く。', 'Fast and rising. Go early, go high.') }),
  taker({ id: 'kero', r: 2, name: text('カエル ケロッパ', 'Keroppa the Frog'), no: 6, cm: 158, look: look('#5fb548', '#5fb548', 'shaved', 0, 0.45), kit: kit('#f3d23b', '#2f7d32', 'half', '#2f7d32', '#f3d23b', '#ffffff'),
    gear: [['frogHead', '#5fb548', '#e8f5c8']], headless: true, fig: [66, 70, 68, 82, 76, 66], sig: 'inside', kicks: { inside: 0.7, panenka: 0.3 }, runs: { hop: 1 }, waits: 0.7, bounce: 1, joy: 'jump',
    tag: text('跳ねて見てから', 'Hops, looks, scores'), note: text('最後の一歩で大きく跳び、宙から逆を選ぶ。', 'One big hop, and he chooses your wrong side in mid-air.'), hint: text('跳んでいる間に動くと負け。着地まで我慢。', 'Move while he is in the air and you lose.') }),
  taker({ id: 'rabi', r: 2, name: text('月うさぎ ラビ', 'Rabi the Moon Rabbit'), no: 15, foot: 'left', cm: 162, look: look('#f5f1ee', '#ffffff', 'shaved', 0, 0.4), kit: kit('#f6a6c1', '#ffffff', 'stripes', '#ffffff', '#f6a6c1', '#ffd84d'),
    gear: [['rabbitHead', '#f8f5f2', '#f3a3b8'], ['tail', '#ffffff', '#ffffff', 'puff']], finish: 'fur', headless: true, fig: [78, 62, 64, 68, 72, 60], sig: 'low', kicks: { low: 0.6, instep: 0.4 }, zones: LOW, runs: { short: 0.8, hop: 0.2 }, bounce: 1, joy: 'wings',
    tag: text('最速の助走', 'Fastest feet on the moon'), note: text('気づいた時にはもう蹴っている。餅つきで鍛えた左。', 'Already kicked it. A left foot trained on rice cakes.'), hint: text('助走が短い。最初から集中。', 'The run is short. Be ready at once.') }),
  taker({ id: 'jesse', r: 2, name: text('早撃ち ジェシー', 'Quick-Draw Jesse'), no: 44, cm: 180, look: look('#e0ab82', '#7a4a23', 'long', 0.2, 0.5), kit: kit('#8c5a2b', '#e9d8a6', 'sash', '#33415c', '#8c5a2b', '#5a3a1c'),
    gear: [['cowboyHat', '#6e4420', '#d9b36c'], ['scarf', '#c8202a']], fig: [76, 72, 58, 74, 82, 70], sig: 'instep', kicks: { instep: 0.5, inside: 0.5 }, runs: { stop: 0.7, normal: 0.3 }, waits: 0.8, joy: 'sword',
    tag: text('抜くのは最後', 'Draws last'), note: text('先に動いた方が負け。荒野の掟を持ち込んだ。', 'Whoever moves first loses. Law of the desert.'), hint: text('にらみ合いに付き合え。先に飛ぶな。', 'Hold the stare. Do not go first.') }),
  taker({ id: 'nico', r: 2, name: text('サンタ ニコ', 'Nico Claus'), no: 24, cm: 176, look: look('#f0c6a8', '#f2f2f2', 'crop', 0, 1), kit: kit('#d21f2b', '#ffffff', 'hoops', '#d21f2b', '#ffffff', '#1a1a1a'),
    gear: [['santaHat', '#d21f2b', '#ffffff'], ['bigBeard', '#ffffff']], fx: 'ice', fig: [70, 68, 66, 70, 64, 82], sig: 'panenka', kicks: { panenka: 0.4, instep: 0.6 }, joy: 'calm',
    tag: text('贈り物は枠の中へ', 'Delivers inside the frame'), note: text('良い子にはふわり、悪い子には豪速球。', 'A soft one for the good, a rocket for the naughty.'), hint: text('チップか強打の二択。間はない。', 'It is a chip or a rocket, nothing in between.') }),
  taker({ id: 'linlin', r: 2, name: text('パンダ リンリン', 'Linlin the Panda'), no: 88, cm: 172, look: look('#1c1c1e', '#1c1c1e', 'shaved', 0, 1), kit: kit('#2fa866', '#ffffff', 'sash', '#ffffff', '#2fa866', '#ffd23f'),
    gear: [['pandaHead', '#fbfbfb', '#17171a']], finish: 'fur', headless: true, fig: [74, 66, 60, 62, 62, 86], sig: 'instep', kicks: { instep: 0.6, low: 0.4 }, bounce: 0.3, joy: 'calm',
    tag: text('動じない白黒', 'Black, white and calm'), note: text('どんな場面でも笹のことしか考えていない。', 'Thinks of bamboo, whatever the score.'), hint: text('プレッシャーは効かない。軸足を見よう。', 'Pressure does nothing. Read the plant foot.') }),
  taker({ id: 'zon', r: 2, name: text('墓場のゾン', 'Zon from the Graveyard'), no: 13, cm: 183, look: look('#8fae7c', '#3b3f35', 'fade', 0.4, 0.4), kit: kit('#5a5148', '#3b352f', 'half', '#3c4a3f', '#5a5148', '#2b2622'),
    gear: [['bandages', '#cfc8b0'], ['halo', '#7dff8a', '#7dff8a', 'broken']], fx: 'smoke', fig: [64, 64, 74, 76, 60, 90], sig: 'knuckle', kicks: { knuckle: 0.7, inside: 0.3 }, runs: { stop: 0.5, normal: 0.5 }, joy: 'robot',
    tag: text('揺れて届く', 'Wobbles in'), note: text('外しても落ち込まない。もう死んでいるので。', 'Never sad about a miss. He is already dead.'), hint: text('球が揺れる。面を大きく作ろう。', 'It wobbles. Make yourself big.') }),

  // ---- three stars
  taker({ id: 'garo', r: 3, name: text('海賊船長 ガロ', 'Captain Garo'), no: 77, cm: 187, look: look('#c58a5e', '#20140e', 'long', 1, 0.8), kit: kit('#7a1623', '#d9b04c', 'sash', '#1d1d24', '#f0eadb', '#2a1a10'),
    gear: [['pirateHat', '#17171c', '#e0b84c'], ['eyePatch', '#0d0d10']], fx: 'gold', fig: [84, 72, 70, 82, 74, 86], sig: 'instep', kicks: { instep: 0.55, outside: 0.45 }, runs: { long: 0.6, stop: 0.4 }, waits: 0.4, joy: 'sword',
    tag: text('お宝はゴール隅に', 'Treasure in the corner'), note: text('片目で十分。欲しいものは力で奪い取る。', 'One eye is enough. He takes what he wants.'), hint: text('視線は当てにならない。眼帯側に騙されるな。', 'His eye tells you nothing. Trust the hips.') }),
  taker({ id: 'pipi', r: 3, name: text('宇宙人 ピピ', 'Pipi the Visitor'), no: 51, cm: 164, look: look('#9fe3b8', '#9fe3b8', 'shaved', 0, 0.2), kit: kit('#c7ced8', '#6df0ff', 'fadeDown', '#8f98a8', '#c7ced8', '#6df0ff'),
    gear: [['alienHead', '#9fe3b8', '#0b0f14']], headless: true, fx: 'stars', fig: [68, 78, 92, 80, 72, 80], sig: 'curl', kicks: { curl: 0.7, knuckle: 0.3 }, joy: 'wings',
    tag: text('重力を曲げる', 'Bends gravity'), note: text('地球のルールは昨日覚えた。物理法則は無視する。', 'Learned the rules yesterday, ignores physics today.'), hint: text('見た目より大きく曲がる。外へ外へ。', 'It bends more than you think. Reach wider.') }),
  taker({ id: 'ragna', r: 3, name: text('ヴァイキング ラグナ', 'Ragna the Viking'), no: 9, cm: 194, look: look('#eec2a0', '#b5541c', 'long', 1, 1), kit: kit('#3f5a73', '#c9b48a', 'half', '#5c4630', '#3f5a73', '#3a2a1c'),
    gear: [['hornHelmet', '#9aa3ad', '#efe6cf'], ['bigBeard', '#b5541c']], fx: 'ice', fig: [92, 64, 54, 56, 68, 88], sig: 'instep', kicks: { instep: 1 }, zones: HIGH, runs: { long: 1 }, duration: 2.5, joy: 'pump',
    tag: text('北海の大砲', 'Cannon of the North Sea'), note: text('小細工なし。長い助走から網を破りに来る。', 'No tricks. A long run and a hole in the net.'), hint: text('とにかく速い。読みを信じて先に動け。', 'It is fast. Trust your read and go.') }),
  taker({ id: 'elsol', r: 3, name: text('エル・ソル', 'El Sol'), no: 21, cm: 182, look: look('#b87d52', '#1a100b', 'shaved', 0, 1), kit: kit('#ffb703', '#d62828', 'sash', '#d62828', '#ffb703', '#ffffff'),
    gear: [['wrestlerMask', '#d62828', '#ffd23f', '#ffffff'], ['cape', '#d62828', '#ffd23f']], fx: 'gold', fig: [82, 70, 68, 86, 72, 90], sig: 'outside', kicks: { outside: 0.5, instep: 0.5 }, runs: { hop: 0.5, long: 0.5 }, waits: 0.3, bounce: 0.9, joy: 'jump',
    tag: text('仮面の千両役者', 'Masked showman'), note: text('素顔は誰も知らない。大観衆ほど燃える男。', 'Nobody has seen his face. The bigger the crowd, the better.'), hint: text('派手な動きはすべて飾り。軸足だけが本音。', 'The show is decoration. The plant foot is honest.') }),
  taker({ id: 'mirabel', r: 3, name: text('魔女 ミラベル', 'Mirabel the Witch'), no: 31, foot: 'left', cm: 170, look: look('#ecd0c0', '#7a3fb0', 'long', 0, 0.3), kit: kit('#3a1f5d', '#8e44ad', 'fadeDown', '#1c1030', '#8e44ad', '#2dd4bf'),
    gear: [['witchHat', '#241338', '#2dd4bf'], ['cape', '#241338', '#8e44ad']], fx: 'dark', fig: [66, 80, 86, 90, 74, 78], sig: 'curl', kicks: { curl: 0.5, panenka: 0.2, outside: 0.3 }, waits: 0.6, joy: 'dance',
    tag: text('曲がる呪文', 'A spell that bends'), note: text('視線に魔法をかける。目を合わせたら負け。', 'Her glance is a spell. Do not look back.'), hint: text('目線はほぼ嘘。腰が開くまで待とう。', 'Her eyes lie. Wait for the hips.') }),
  taker({ id: 'garuru', r: 3, name: text('人狼 ガルル', 'Garuru the Werewolf'), no: 18, cm: 191, look: look('#5d6470', '#5d6470', 'shaved', 0, 0.9), kit: kit('#20242c', '#8b1e1e', 'stripes', '#20242c', '#8b1e1e', '#d9d9d9'),
    gear: [['wolfHead', '#5d6470', '#c9ced6'], ['tail', '#5d6470', '#c9ced6', 'long']], finish: 'fur', headless: true, fx: 'dark', fig: [90, 66, 60, 74, 70, 78], sig: 'low', kicks: { low: 0.55, instep: 0.45 }, zones: LOW, joy: 'pump',
    tag: text('満月に吠える', 'Howls at the floodlights'), note: text('ナイター照明を満月と間違えて本気を出す。', 'Mistakes the floodlights for the moon and goes wild.'), hint: text('低く速い。沈む前に足を出せ。', 'Low and fast. Get a leg out.') }),
  taker({ id: 'kawa', r: 3, name: text('河童 カワタロウ', 'Kawataro the Kappa'), no: 5, cm: 163, look: look('#6fae5e', '#1f2b1b', 'shaved', 0, 0.5), kit: kit('#1d7f8c', '#9be7d8', 'hoops', '#14545d', '#9be7d8', '#e6c84f'),
    gear: [['kappaHead', '#6fae5e', '#e7c04b', '#bfeaf5'], ['shoulderPlates', '#4b6b2f', '#7a9a4a', 'shell']], headless: true, fx: 'bubbles', fig: [70, 82, 76, 84, 88, 72], sig: 'low', kicks: { low: 0.6, inside: 0.4 }, zones: LOW, waits: 0.7, joy: 'bow',
    tag: text('水面を滑る球', 'Skims like water'), note: text('芝を川に変える低い球。お辞儀をされると弱い。', 'Turns grass into a river. Cannot refuse a bow.'), hint: text('地面すれすれ。先に腰を落とそう。', 'Along the ground. Be low before he strikes.') }),
  taker({ id: 'bones', r: 3, name: text('ガイコツ ボーンズ', 'Bones'), no: 0, cm: 184, look: look('#e9e2cf', '#e9e2cf', 'shaved', 0, 0), kit: kit('#15161b', '#e9e2cf', 'hoops', '#15161b', '#15161b', '#e9e2cf'),
    gear: [['skullHead', '#eee7d5', '#7cf5ff']], finish: 'bone', headless: true, fx: 'smoke', fig: [72, 76, 72, 92, 80, 82], sig: 'panenka', kicks: { panenka: 0.3, outside: 0.3, inside: 0.4 }, runs: { stop: 0.6, hop: 0.4 }, waits: 0.6, joy: 'robot',
    tag: text('骨の髄までフェイント', 'Fakes to the bone'), note: text('筋肉がないので、力みもない。', 'No muscles, so never tense.'), hint: text('細い体の揺れは無視。つま先だけ見よう。', 'Ignore the rattle. Watch the toes.') }),
  taker({ id: 'same', r: 3, name: text('サメ シャークス', 'Sharks'), no: 33, cm: 185, look: look('#6b8299', '#6b8299', 'shaved', 0, 0.8), kit: kit('#0f4c75', '#bbe1fa', 'half', '#1b262c', '#0f4c75', '#ff5252'),
    gear: [['sharkHead', '#6b8299', '#eef4f8', '#ffffff'], ['tail', '#6b8299', '#eef4f8', 'fin']], headless: true, fx: 'bubbles', fig: [88, 74, 58, 66, 78, 84], sig: 'knuckle', kicks: { knuckle: 0.6, instep: 0.4 }, joy: 'wings',
    tag: text('血の匂いで加速', 'Smells hesitation'), note: text('迷いを嗅ぎつける。ためらった瞬間に決まる。', 'Smells doubt. Hesitate and it is in.'), hint: text('揺れる速球。迷わず体ごと行け。', 'Fast and wobbling. Commit with your whole body.') }),

  // ---- four stars
  taker({ id: 'tsurugi', r: 4, name: text('剣豪 ツルギ', 'Tsurugi the Swordsman'), no: 1, cm: 181, look: look('#e2ad83', '#0f0c0b', 'long', 0.35, 0.7), kit: kit('#8e1b1b', '#1a1a1f', 'half', '#1a1a1f', '#8e1b1b', '#d4af37'),
    gear: [['kabuto', '#1b1b22', '#d4af37', '#8e1b1b'], ['shoulderPlates', '#1b1b22', '#8e1b1b', 'lames']], fx: 'petals', fig: [84, 90, 82, 78, 94, 92], sig: 'inside', kicks: { inside: 0.7, curl: 0.3 }, runs: { stop: 0.6, short: 0.4 }, waits: 0.9, joy: 'sword',
    tag: text('後の先', 'Moves second, strikes first'), note: text('相手が動いた刹那、逆を斬る。生涯無敗のPK。', 'The instant you move, he cuts the other way.'), hint: text('先に動けば斬られる。足踏みで誘い、待て。', 'Move first and you are cut. Fake, then wait.') }),
  taker({ id: 'hayate', r: 4, name: text('忍 ハヤテ', 'Hayate the Shinobi'), no: 7, foot: 'left', cm: 173, look: look('#dba57c', '#0e0e12', 'crop', 0, 0.4), kit: kit('#23263a', '#4b5078', 'plain', '#1a1c2b', '#23263a', '#0f1018'),
    gear: [['ninjaHood', '#1c1e2e', '#8b93a7'], ['scarf', '#d7263d', '#d7263d', 'long']], fx: 'smoke', fig: [88, 82, 80, 98, 86, 80], sig: 'outside', kicks: { outside: 0.55, low: 0.25, inside: 0.2 }, runs: { short: 0.6, hop: 0.4 }, waits: 0.5, joy: 'dance',
    tag: text('残像の左足', 'A left foot you never saw'), note: text('見えている動きは、すべて分身の方。', 'Whatever you saw was the decoy.'), hint: text('上半身は全部偽物。腰と軸足だけを追え。', 'Everything above the hips is fake.') }),
  taker({ id: 'vladis', r: 4, name: text('夜伯爵 ヴラディス', 'Count Vladis'), no: 66, cm: 190, look: look('#dfe3ea', '#0d0d12', 'long', 0, 0.45), kit: kit('#1b1020', '#a4133c', 'sash', '#120a16', '#a4133c', '#0b0b0f'),
    gear: [['collar', '#17101c', '#a4133c'], ['cape', '#120c18', '#a4133c']], fx: 'dark', fig: [80, 86, 92, 94, 84, 88], sig: 'curl', kicks: { curl: 0.7, panenka: 0.15, outside: 0.15 }, waits: 0.6, joy: 'bow',
    tag: text('夜だけの芸術', 'Art after dark'), note: text('500年磨いた巻き球。ナイトゲームしか出場しない。', 'Five centuries of practice. Night games only.'), hint: text('隅へ大きく曲がる。早めに外へ踏み出せ。', 'It bends far into the corner. Step out early.') }),
  taker({ id: 'nefer', r: 4, name: text('黄金王 ネフェル', 'Nefer the Golden King'), no: 30, cm: 183, look: look('#a86f45', '#0f0b08', 'crop', 0, 0.6), kit: kit('#f4e9c9', '#1f6f8b', 'hoops', '#f4e9c9', '#d4af37', '#1f4e79'),
    gear: [['nemes', '#d9ae3a', '#1f4e79'], ['shoulderPlates', '#d9ae3a', '#1f6f8b', 'collar']], finish: 'skin', fx: 'gold', fig: [78, 94, 86, 84, 88, 96], sig: 'inside', kicks: { inside: 0.6, panenka: 0.25, curl: 0.15 }, joy: 'calm',
    tag: text('4千年外していない', 'Has not missed in 4000 years'), note: text('王は急がない。ボールの方が道を空ける。', 'Kings do not hurry. The ball makes way.'), hint: text('隅へ正確。甘えは期待するな。', 'Precise into the corners. Expect no gifts.') }),
  taker({ id: 'leon', r: 4, name: text('白騎士 レオン', 'Leon the White Knight'), no: 4, cm: 188, look: look('#eec4a2', '#d8b25c', 'long', 0, 0.8), kit: kit('#f2f5fa', '#2b59c3', 'half', '#2b59c3', '#f2f5fa', '#c9d1de'),
    gear: [['knightHelm', '#dfe5ee', '#d4af37', '#2b59c3'], ['shoulderPlates', '#dfe5ee', '#d4af37', 'plate'], ['cape', '#2b59c3', '#d4af37']], fx: 'stars', fig: [92, 86, 70, 68, 82, 98], sig: 'instep', kicks: { instep: 0.7, inside: 0.3 }, zones: HIGH, joy: 'sword',
    tag: text('正々堂々の一撃', 'An honest thunderbolt'), note: text('フェイントは騎士道に反する。それでも止まらない。', 'Feints are beneath him. It goes in anyway.'), hint: text('嘘はつかない。見えたら即、飛べ。', 'He never lies. See it, go.') }),
  taker({ id: 'raigo', r: 4, name: text('雷神 ライゴウ', 'Raigo the Thunder God'), no: 10, cm: 192, look: look('#c4483a', '#f5e6a8', 'mohawk', 0.5, 1), kit: kit('#ffd60a', '#1a1a1a', 'stripes', '#1a1a1a', '#ffd60a', '#17130c'),
    gear: [['oniHorns', '#f3e9d2'], ['drums', '#8c1c13', '#ffd60a']], fx: 'lightning', fig: [98, 76, 66, 72, 80, 90], sig: 'instep', kicks: { instep: 0.65, knuckle: 0.35 }, runs: { long: 0.7, short: 0.3 }, zones: HIGH, joy: 'pump',
    tag: text('落雷シュート', 'Struck by lightning'), note: text('太鼓が鳴れば終わり。球より先に音が届く。', 'When the drums roll it is over.'), hint: text('最速級。蹴る前に決め打つ勇気を。', 'As fast as they come. Dare to guess.') }),

  // ---- five stars
  taker({ id: 'suzaku', r: 5, name: text('不死鳥 スザク', 'Suzaku the Phoenix'), no: 10, cm: 186, look: look('#e8a06a', '#ff6a1a', 'mohawk', 0, 0.55), kit: kit('#c1121f', '#ffb703', 'fadeDown', '#7a0c14', '#ffb703', '#5c0a10'),
    gear: [['flameCrest', '#ff6a1a', '#ffd23f'], ['wings', '#ff7b1c', '#ffd23f', '#c1121f']], fx: 'fire', fig: [94, 92, 96, 88, 90, 99], sig: 'curl', kicks: { curl: 0.5, instep: 0.3, outside: 0.2 }, waits: 0.4, joy: 'wings',
    tag: text('外れても、甦る', 'Rises from every miss'), note: text('敗北の灰から何度でも立ち上がる炎の化身。', 'Fire made flesh. Every defeat only lights it again.'), hint: text('炎の軌道は隅で曲がる。最後まで手を伸ばせ。', 'The flame bends at the corner. Keep reaching.') }),
  taker({ id: 'ryuga', r: 5, name: text('竜王 リュウガ', 'Ryuga the Dragon King'), no: 99, cm: 196, look: look('#1f8a70', '#d4af37', 'shaved', 0, 1), kit: kit('#0b3d2e', '#d4af37', 'fadeDown', '#06261d', '#d4af37', '#0b1f18'),
    gear: [['dragonHead', '#1f8a70', '#f1d27a', '#ffcf33'], ['tail', '#1f8a70', '#d4af37', 'dragon'], ['shoulderPlates', '#1f8a70', '#d4af37', 'lames']], headless: true, fx: 'lightning', fig: [99, 88, 84, 82, 90, 97], sig: 'instep', kicks: { instep: 0.6, knuckle: 0.4 }, zones: HIGH, runs: { long: 0.6, normal: 0.4 }, joy: 'pump',
    tag: text('天を裂く咆哮', 'A roar that splits the sky'), note: text('球を宝珠と思い込み、誰にも渡さない古の竜。', 'An ancient dragon who takes the ball for his pearl.'), hint: text('誰よりも速い。見てからでは遅い。', 'Nobody hits it harder. Seeing it is too late.') }),
  taker({ id: 'zero', r: 5, name: text('機神 ゼロ', 'Zero the Machine God'), no: 0, cm: 188, look: look('#cfd6e0', '#cfd6e0', 'shaved', 0, 0.7), kit: kit('#e9eef5', '#ff2e4d', 'half', '#1c2230', '#e9eef5', '#ff2e4d'),
    gear: [['robotHead', '#e9eef5', '#1c2230', '#ff2e4d'], ['shoulderPlates', '#e9eef5', '#ff2e4d', 'mech']], finish: 'metal', headless: true, fx: 'stars', fig: [92, 99, 90, 86, 99, 94], sig: 'inside', kicks: { inside: 0.5, curl: 0.3, knuckle: 0.2 }, waits: 0.8, joy: 'robot',
    tag: text('誤差0.0ミリ', 'Error: 0.0 mm'), note: text('10億本のPKを学習した。だが心だけは読めない。', 'Trained on a billion penalties. Hearts remain unsolved.'), hint: text('最後まで見て決める。偽の足踏みで計算を狂わせろ。', 'It waits for you. Break its sums with a fake step.') }),
  taker({ id: 'astra', r: 5, name: text('星を蹴る者 アストラ', 'Astra, Kicker of Stars'), no: 42, foot: 'left', cm: 184, look: look('#1b1f4b', '#8ecbff', 'shaved', 0, 0.45), kit: kit('#141a46', '#6a4cff', 'fadeDown', '#0c1030', '#6a4cff', '#9be8ff'),
    gear: [['cosmosHead', '#141a46', '#9be8ff', '#ffffff'], ['halo', '#9be8ff', '#6a4cff', 'ring'], ['cape', '#0c1030', '#6a4cff']], finish: 'cosmos', headless: true, fx: 'stars', fig: [86, 94, 99, 96, 92, 95], sig: 'outside', kicks: { outside: 0.4, curl: 0.4, panenka: 0.2 }, waits: 0.6, joy: 'dance',
    tag: text('銀河を曲げる左', 'Curves whole galaxies'), note: text('この人にとって、ボールは小さな惑星にすぎない。', 'To this one, the ball is just a small planet.'), hint: text('どちらにも曲がる。軸足が着くまで決めるな。', 'It can bend either way. Wait for the plant foot.') }),
];
