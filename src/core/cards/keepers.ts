import type { KeeperCelebration, StanceName } from '../motion/keeperMotion';
import { KEEPERS, type Kit, type Look, type Strategy, type Text } from '../roster';
import type { Art, Finish, Fx, Gear } from './art';
import type { Figures } from './skills';
import { kit, look, text, unit } from './takers';
import type { KeeperCard, Rarity } from './types';

interface Def {
  id: string; r: Rarity; name: Text; no: number; cm: number; look: Look; kit: Kit; gear: readonly Gear[]; finish?: Finish; headless?: boolean; fx?: Fx;
  /** reflexes, spring, reach, hands, tricks, nerve */
  fig: Figures; plan: Readonly<Record<Strategy, number>>; stance: StanceName; feints?: readonly [number, number, number, number]; offset?: number; study?: number; patience?: number; bias?: number; joy: KeeperCelebration;
  tag: Text; note: Text; hint: Text;
}
function keeper(d: Def): KeeperCard {
  const f = d.fig, q = (i: number) => unit(f[i]!), art: Art = { kit: d.kit, gear: d.gear, ...(d.finish ? { finish: d.finish } : {}), ...(d.headless ? { headless: true } : {}), ...(d.fx ? { fx: d.fx } : {}) };
  return {
    kind: 'keeper', id: d.id, rarity: d.r, figures: f, fx: d.fx ?? 'none',
    profile: {
      id: d.id, name: d.name, club: 'wonder', number: d.no, look: d.look, height: d.cm / 183, reach: 0.97 + 0.07 * q(2), spring: 0.92 + 0.24 * q(1), trickery: q(4), strategy: d.plan, stance: d.stance, feints: d.feints ?? [1, 1, 0.7, 0.5],
      offset: d.offset ?? 0, quick: 1.2 - 0.5 * q(0), study: d.study ?? 1, patience: d.patience ?? 0.6, bias: d.bias ?? 0, celebration: d.joy, tag: d.tag, note: d.note, hint: d.hint, art,
    },
  };
}
const pro = (id: string, rarity: Rarity, figures: Figures, fx: Fx = 'none'): KeeperCard => ({ kind: 'keeper', id, rarity, figures, fx, profile: KEEPERS.find((k) => k.id === id)! });
const READ = { early: 0.15, read: 0.75, late: 0.1, hold: 0 }, EARLY = { early: 0.8, read: 0.2, late: 0, hold: 0 }, STAY = { early: 0.1, read: 0.35, late: 0.05, hold: 0.5 }, LATE = { early: 0, read: 0.35, late: 0.65, hold: 0 }, MIX = { early: 0.35, read: 0.5, late: 0.1, hold: 0.05 };

export const GOALIES: readonly KeeperCard[] = [
  // ---- professionals
  pro('mizuno', 1, [66, 64, 66, 68, 52, 70]),
  pro('brandt', 2, [60, 62, 84, 74, 56, 70]), pro('silva', 2, [70, 72, 64, 66, 84, 62]), pro('holm', 2, [68, 62, 76, 72, 62, 80]), pro('rossi', 2, [70, 70, 74, 68, 78, 66]),
  pro('adeyemi', 3, [82, 90, 82, 74, 70, 74]), pro('seo', 3, [92, 88, 68, 78, 62, 80]), pro('garza', 3, [76, 76, 82, 74, 90, 82]),

  // ---- one star
  keeper({ id: 'heno', r: 1, name: text('かかしのヘノヘノ', 'Henoheno the Scarecrow'), no: 1, cm: 185, look: look('#e6cf9a', '#c9a55a', 'shaved', 0, 0.2), kit: kit('#8a5a34', '#c9a55a', 'half', '#3d5a80', '#c9a55a', '#4a3423', '#d9b96a'),
    gear: [['scarecrowHead', '#ecd9ab', '#2a1d12'], ['strawHat', '#d8b25c', '#7a2e2e']], headless: true, fig: [56, 58, 74, 60, 62, 78], plan: STAY, stance: 'cross', patience: 1, joy: 'calm',
    tag: text('立っているのが仕事', 'Paid to stand still'), note: text('両手を広げて動かない。カラスは一羽も通していない。', 'Arms out, never moves. No crow has ever got past.'), hint: text('中央は危険。隅なら届かない。', 'Not the middle. He cannot reach the corners.') }),
  keeper({ id: 'yukida', r: 1, name: text('雪だるま ユキオ', 'Yukio the Snowman'), no: 12, cm: 178, look: look('#f7fbff', '#f7fbff', 'shaved', 0, 1), kit: kit('#f7fbff', '#bfe3ff', 'plain', '#e6f4ff', '#f7fbff', '#24303f', '#d7263d'),
    gear: [['snowmanHead', '#fbfdff', '#f77f00', '#1b2430'], ['scarf', '#d7263d']], headless: true, fx: 'ice', fig: [58, 56, 68, 74, 60, 66], plan: MIX, stance: 'wall', joy: 'fists',
    tag: text('溶ける前に止める', 'Saves before he melts'), note: text('前半は最強。後半は少し小さくなっている。', 'Great early on. Slightly smaller by the end.'), hint: text('動きは重い。沈んだら逆へ。', 'Heavy on his feet. When he sinks, go the other way.') }),

  // ---- two stars
  keeper({ id: 'oyama', r: 2, name: text('横綱 大山', 'Oyama the Yokozuna'), no: 1, cm: 188, look: look('#e7b48d', '#0f0d0c', 'crop', 0, 3), kit: kit('#5b2a86', '#e8d7ff', 'plain', '#2b1140', '#5b2a86', '#f5f5f5', '#f5f5f5'),
    gear: [['topknot', '#0f0d0c'], ['shoulderPlates', '#f3ead2', '#5b2a86', 'rope']], fig: [70, 58, 80, 78, 58, 90], plan: STAY, stance: 'sumo', patience: 1, joy: 'roar',
    tag: text('ゴールが小さく見える', 'Makes the goal look small'), note: text('四股を踏むとゴールが揺れる。寄り切りで失点なし。', 'Stamps, and the goal shakes with him.'), hint: text('体は大きいが隅は遠い。思い切って端へ。', 'Huge, but the corners are far. Be bold.') }),
  keeper({ id: 'fuku', r: 2, name: text('招き猫 フク', 'Fuku the Lucky Cat'), no: 8, cm: 170, look: look('#fffaf0', '#fffaf0', 'shaved', 0, 0.8), kit: kit('#fffaf0', '#d7263d', 'plain', '#fffaf0', '#fffaf0', '#d4af37', '#fffaf0'),
    gear: [['catHead', '#fffaf0', '#e07a1f', '#d7263d'], ['tail', '#fffaf0', '#e07a1f', 'long']], finish: 'fur', headless: true, fx: 'gold', fig: [80, 74, 58, 70, 86, 64], plan: MIX, stance: 'beckon', feints: [0.5, 1, 1.6, 0.8], offset: 0.3, joy: 'point',
    tag: text('こっちへおいで', 'Come this way'), note: text('手招きで片側へ誘い込む。小判もボールも逃さない。', 'Waves you to one side, and is waiting there.'), hint: text('手招きは罠。体が沈む側だけを見よう。', 'The paw is a trap. Watch where the body sinks.') }),
  keeper({ id: 'gonta', r: 2, name: text('ヒグマ ゴンタ', 'Gonta the Bear'), no: 31, cm: 198, look: look('#6b4226', '#6b4226', 'shaved', 0, 1.2), kit: kit('#2d6a4f', '#95d5b2', 'half', '#1b4332', '#2d6a4f', '#3b2413', '#6b4226'),
    gear: [['bearHead', '#6b4226', '#c89b6d'], ['tail', '#6b4226', '#6b4226', 'puff']], finish: 'fur', headless: true, fig: [66, 68, 82, 80, 56, 72], plan: EARLY, stance: 'giant', patience: 0.3, joy: 'roar',
    tag: text('鮭をとる要領で', 'Like catching salmon'), note: text('来た球は全部、鮭だと思って叩き落とす。', 'Every ball is a salmon to him.'), hint: text('早く動くので逆を突ける。低い球は苦手。', 'He goes early. Use the other side, keep it low.') }),

  // ---- three stars
  keeper({ id: 'toto', r: 3, name: text('ミイラ トト', 'Toto the Mummy'), no: 13, cm: 186, look: look('#d8cba8', '#d8cba8', 'shaved', 0, 0.3), kit: kit('#d8cba8', '#b7a67c', 'hoops', '#c9bb94', '#d8cba8', '#4a4028', '#e8ddbf'),
    gear: [['bandages', '#e3d8b8', '#7dffb0', 'full'], ['scarf', '#e3d8b8', '#e3d8b8', 'long']], fx: 'smoke', fig: [70, 72, 86, 88, 78, 86], plan: LATE, stance: 'statue', patience: 1, joy: 'calm',
    tag: text('包帯が一手遅れて届く', 'His bandages arrive later'), note: text('3千年動かなかった男。待つことに関しては世界一。', 'Three thousand years still. Nobody waits better.'), hint: text('待たれる。隅へ速く、正確に。', 'He waits you out. Fast and exact, into a corner.') }),
  keeper({ id: 'hachi', r: 3, name: text('蛸入道 ハチ', 'Hachi the Octopus'), no: 88, cm: 176, look: look('#c8443c', '#c8443c', 'shaved', 0, 0.6), kit: kit('#1b3a5c', '#e76f51', 'fadeDown', '#122842', '#e76f51', '#f4a261', '#c8443c'),
    gear: [['octopusHead', '#cf4a40', '#ffd8c9'], ['manyArms', '#cf4a40', '#ffb7a1', 'tentacles']], headless: true, fx: 'bubbles', fig: [84, 70, 80, 94, 86, 70], plan: MIX, stance: 'dancer', feints: [1.2, 1, 1.6, 0.6], joy: 'fists',
    tag: text('8本で考える', 'Thinks with eight arms'), note: text('どの腕が本命か、本人にも分からない。', 'Not even he knows which arm will do it.'), hint: text('腕の動きは無視。腰が落ちる方を見る。', 'Forget the arms. Watch the hips drop.') }),
  keeper({ id: 'pedro', r: 3, name: text('サボテン ペドロ', 'Pedro the Cactus'), no: 20, cm: 184, look: look('#4f9d4a', '#4f9d4a', 'shaved', 0, 0.8), kit: kit('#e4572e', '#ffd166', 'hoops', '#7a4419', '#ffd166', '#7a4419', '#4f9d4a'),
    gear: [['cactusHead', '#4f9d4a', '#ff5d8f', '#f7f3d0'], ['cowboyHat', '#d9b36c', '#e4572e']], headless: true, fx: 'leaves', fig: [76, 74, 78, 82, 72, 92], plan: STAY, stance: 'windmill', joy: 'point',
    tag: text('触ると痛い', 'Do not touch'), note: text('砂漠で鍛えた忍耐力。ボールがしぼむので嫌われる。', 'Desert patience. Balls go flat around him.'), hint: text('足元と中央に強い。高めの隅へ。', 'Strong low and central. Go high and wide.') }),

  // ---- four stars
  keeper({ id: 'gran', r: 4, name: text('巨岩兵 グラン', 'Gran the Golem'), no: 1, cm: 208, look: look('#8b8f94', '#8b8f94', 'shaved', 0, 1.3), kit: kit('#6d7278', '#4f7a4a', 'half', '#565b60', '#6d7278', '#4a4e52', '#8b8f94'),
    gear: [['golemHead', '#8b8f94', '#5f9e57', '#ffb03a'], ['shoulderPlates', '#7d8287', '#5f9e57', 'rock']], finish: 'stone', headless: true, fx: 'leaves', fig: [72, 74, 99, 88, 66, 99], plan: STAY, stance: 'wall', patience: 1, joy: 'roar',
    tag: text('千年ゴールを守る岩', 'A thousand years in goal'), note: text('神殿の門番だった。ゴールも門の一種だと思っている。', 'Once guarded a temple gate. A goal is a gate.'), hint: text('とにかく大きい。迷わず四隅だけを狙え。', 'Enormous. Only the four corners will do.') }),
  keeper({ id: 'yeti', r: 4, name: text('雪男 イエティ', 'Yeti'), no: 40, cm: 204, look: look('#dfeaf5', '#dfeaf5', 'shaved', 0, 1.2), kit: kit('#264b73', '#8fd3ff', 'fadeDown', '#1b3552', '#8fd3ff', '#8fd3ff', '#dfeaf5'),
    gear: [['yetiHead', '#eaf2fa', '#6f9fc8'], ['shoulderPlates', '#eaf2fa', '#cfe2f3', 'fur']], finish: 'fur', headless: true, fx: 'ice', fig: [82, 88, 96, 80, 74, 84], plan: MIX, stance: 'spring', joy: 'roar',
    tag: text('吹雪の壁', 'Wall of snow'), note: text('目撃例は少ない。ゴールを決めた者の証言はもっと少ない。', 'Rarely seen. Even more rarely beaten.'), hint: text('跳んで揺さぶる。着地した瞬間に逆へ。', 'He bounces to unsettle you. Strike as he lands.') }),
  keeper({ id: 'gk7', r: 4, name: text('鉄壁機 GK-7', 'GK-7'), no: 7, cm: 200, look: look('#3b4656', '#3b4656', 'shaved', 0, 1), kit: kit('#2b3442', '#ff8c1a', 'hoops', '#1a2029', '#2b3442', '#ff8c1a', '#ff8c1a'),
    gear: [['guardRobotHead', '#4b586b', '#ff8c1a', '#52f2ff'], ['shoulderPlates', '#4b586b', '#ff8c1a', 'mech']], finish: 'metal', headless: true, fx: 'lightning', fig: [98, 84, 88, 92, 60, 96], plan: READ, stance: 'gunslinger', study: 1.7, patience: 0.9, joy: 'calm',
    tag: text('軌道計算、完了', 'Trajectory computed'), note: text('あなたの過去の全キックを記憶している。', 'Remembers every kick you have ever taken.'), hint: text('癖を読まれる。同じ蹴り方を続けない。', 'It learns. Never repeat yourself.') }),
  keeper({ id: 'aun', r: 4, name: text('狛獅子 アウン', 'Aun the Guardian Lion'), no: 21, cm: 194, look: look('#d9a441', '#d9a441', 'shaved', 0, 1), kit: kit('#a4161a', '#d4af37', 'sash', '#5c0a0d', '#a4161a', '#2a0608', '#d9a441'),
    gear: [['lionHead', '#e0a83c', '#1f7a5c', '#fff3d6'], ['tail', '#e0a83c', '#1f7a5c', 'flame'], ['shoulderPlates', '#d4af37', '#a4161a', 'lames']], finish: 'fur', headless: true, fx: 'gold', fig: [92, 96, 84, 82, 90, 90], plan: MIX, stance: 'crouch', feints: [1.2, 1.4, 0.6, 1], joy: 'roar',
    tag: text('阿吽の呼吸', 'Two breaths, one save'), note: text('吸って誘い、吐いて飛ぶ。神社の守りは鉄壁。', 'Breathes in to lure you, out to fly.'), hint: text('深く沈むのは構え。足が開くまで動くな。', 'The deep crouch is only his stance. Wait for the feet.') }),

  // ---- five stars
  keeper({ id: 'ashura', r: 5, name: text('千手 アシュラ', 'Ashura of a Thousand Hands'), no: 1000, cm: 198, look: look('#b9823f', '#1a120b', 'mohawk', 0, 0.9), kit: kit('#7b2d26', '#e9c46a', 'sash', '#3d1310', '#e9c46a', '#2a0d0b', '#e9c46a'),
    gear: [['manyArms', '#c08a45', '#e9c46a', 'six'], ['halo', '#ffd86b', '#ff9f1c', 'sun'], ['crown', '#e9c46a', '#7b2d26'], ['shoulderPlates', '#e9c46a', '#7b2d26', 'collar']], fx: 'gold', fig: [94, 90, 96, 99, 96, 97], plan: MIX, stance: 'prayer', feints: [1, 1, 1.8, 0.4], study: 1.4, patience: 0.9, joy: 'calm',
    tag: text('救えぬ球はない', 'No ball is beyond saving'), note: text('千の手でゴールを抱く守護神。残りの994本は見えない。', 'A guardian with a thousand hands. You see six.'), hint: text('腕はすべて幻。沈む腰だけが実体。', 'The arms are visions. Only the hips are real.') }),
  keeper({ id: 'kerberos', r: 5, name: text('冥界の番犬 ケルベロス', 'Kerberos'), no: 3, cm: 202, look: look('#23202b', '#23202b', 'shaved', 0, 1.2), kit: kit('#1a1420', '#7b2cff', 'fadeDown', '#0e0a13', '#7b2cff', '#ff3b1f', '#23202b'),
    gear: [['threeHeads', '#2b2733', '#ff3b1f', '#8a8296'], ['tail', '#2b2733', '#ff3b1f', 'long'], ['shoulderPlates', '#17131d', '#7b2cff', 'spikes']], finish: 'fur', headless: true, fx: 'fire', fig: [99, 97, 92, 90, 88, 95], plan: { early: 0.3, read: 0.5, late: 0.2, hold: 0 }, stance: 'crouch', joy: 'roar',
    tag: text('左も右も中央も', 'Left, right and centre'), note: text('三つの頭が三方向を見張る。地獄の門は通れない。', 'Three heads watch three ways. Nothing leaves hell.'), hint: text('頭の向きは三者三様で当てにならない。足を見よ。', 'Each head looks elsewhere. Watch the feet.') }),
];
