/** Original women footballers, using the same figures and physical rules as
 * the rest of the collection. Their names, kits and playing styles are fictional. */
import type { HairStyle, Look } from '../roster';
import type { Gear } from './art';
import { EARLY, HIGH, kit, keeper, LATE, LOW, MIX, READ, STAY, taker, text, WIDE } from './make';
import type { KeeperCard, TakerCard } from './types';

const athlete = (skin:string, hair:string, style:HairStyle, build:number):Look =>
  ({skin,hair,style,build,beard:0,silhouette:'woman'});
const hair = (color:string,tie:string,style:'sportPony'|'sportBun'|'sportBob'|'braid'):readonly Gear[] =>
  [['longHair',color,tie,style]];

// Four text fields are translated using the already localized football
// concepts in locales/*, so scouting describes the actual card's tendencies.
export const WOMEN_TAKERS:readonly TakerCard[] = [
  taker({id:'mina_kisaragi', r:1, name:text('如月 ミナ','Mina Kisaragi'), no:23, cm:166,
    look:athlete('#e8b995','#2a201c','shaved',0.42), kit:kit('#176a69','#e3f5e1','sash','#173e48','#176a69','#f2cc6c'),
    gear:hair('#2a201c','#345a82','sportBob'), fig:[65,72,57,58,71,65], sig:'low', form:'backheel', kicks:{low:0.75,inside:0.25}, zones:LOW, joy:'pump', duration:1.65,
    tag:text('地を這う · ヒールキック','Low drive - Backheel'),
    note:text('後ろ向きに助走し、かかとで蹴る。','Approaches backwards and strikes with the heel.'),
    hint:text('高さは選べない。手の下を抜ける速い球。','Always along the grass, fast, under the gloves.')}),
  taker({id:'amina_diallo', r:2, name:text('アミナ・ディアロ','Amina Diallo'), no:14, cm:174,
    look:athlete('#815034', '#191412', 'cornrows', 0.82), kit:kit('#d16c25','#e6f2dc','half','#3d4b32','#d16c25','#f6eee1'),
    gear:[['headband','#e6f2dc','#3d4b32']], fig:[81,68,64,61,72,73], sig:'instep', form:'sprint', kicks:{instep:0.75,low:0.25}, zones:HIGH, joy:'jump', duration:2.4,
    tag:text('強打 · 全力疾走','Power - Full Sprint'),
    note:text('勢いが乗って速い。狙いは散らばりやすい。','More pace, less precision.'),
    hint:text('止めにくい速さ。狙いは大きく散らばる。','Too fast to stop, but it sprays widely.')}),
  taker({id:'elena_marquez', r:3, name:text('エレナ・マルケス','Elena Marquez'), no:18, cm:169, foot:'left',
    look:athlete('#bd8861','#3b2417','shaved',0.56), kit:kit('#9f233a','#f4be65','stripes','#20314a','#9f233a','#f4be65'),
    gear:hair('#3b2417','#9f233a','braid'), fig:[74,83,88,76,81,79], sig:'curl', form:'sidewinder', kicks:{curl:0.7,inside:0.3}, zones:WIDE, joy:'calm', fx:'leaves',
    tag:text('巻く · 回り込み','Curl - Sidewinder'),
    note:text('巻く球とアウトの曲がりが大きい','Curls and outside kicks bend more'),
    hint:text('途中で曲がり、伸ばした手を避けて隅へ。','Bends late, around the glove and into the corner.')}),
  taker({id:'freya_lind', r:4, name:text('フレイヤ・リンド','Freya Lind'), no:26, cm:179,
    look:athlete('#f0c2a6','#a4773e','shaved',0.62), kit:kit('#245ca6','#d2f2ff','fadeDown','#172b50','#245ca6','#d2f2ff'),
    gear:hair('#a4773e','#172b50','sportBun'), fig:[82,87,76,94,89,85], sig:'panenka', form:'freeze', kicks:{panenka:0.45,inside:0.35,instep:0.2}, waits:0.85, zones:HIGH, joy:'wings', fx:'ice',
    tag:text('チップ · 急停止','Chip - Dead Stop'),
    note:text('一度止まり、早く動くキーパーを釣り出す。球は少し弱い。','Halts to lure early divers. Slightly less pace.'),
    hint:text('真ん中へふわり。残る相手と、二度目には弱い。','Floats down the middle. Bad against keepers who stay, or twice in a row.')}),
  taker({id:'sofia_vale', r:5, name:text('ソフィア・ヴェイル','Sofia Vale'), no:10, cm:175, foot:'left',
    look:athlete('#cf9c78','#1d1814','shaved',0.77), kit:kit('#202b55','#e6b95a','sash','#151e3d','#202b55','#e6b95a'),
    gear:hair('#1d1814','#e6b95a','sportPony'), fig:[90,94,97,95,98,93], sig:'outside', form:'rabona', kicks:{outside:0.65,curl:0.25,inside:0.1}, waits:0.8, zones:WIDE, joy:'pump', fx:'gold',
    tag:text('アウト · ラボーナ','Outside - Rabona'),
    note:text('軸足の後ろに蹴り足を交差させる。','Crosses the kicking leg behind the plant leg.'),
    hint:text('腰に出にくく読まれにくい。精度は落ちる。','Your hips give little away. Less accurate.')}),
];

export const WOMEN_KEEPERS:readonly KeeperCard[] = [
  keeper({id:'hana_mori', r:1, name:text('森 ハナ','Hana Mori'), no:21, cm:172,
    look:athlete('#e0af89','#201b17','shaved',0.52), kit:kit('#c8df58','#293a1e','hoops','#293a1e','#c8df58','#f3f0dc','#eaf5be'),
    gear:hair('#201b17','#293a1e','sportPony'), fig:[64,59,66,70,53,69], plan:STAY, stance:'classic', patience:0.85, joy:'fists',
    tag:text('中央に残る','Stay central'), note:text('勝負の一本で力を出せる','Keeps calm when it matters'), hint:text('真ん中へふわり。残る相手と、二度目には弱い。','Floats down the middle. Bad against keepers who stay, or twice in a row.')}),
  keeper({id:'samira_haddad', r:2, name:text('サミラ・ハダド','Samira Haddad'), no:16, cm:177,
    look:athlete('#bb8b65','#241b17','shaved',0.76), kit:kit('#773a91','#f3d599','sash','#2c203e','#773a91','#f3d599','#f2e4fe'),
    gear:hair('#241b17','#773a91','sportBun'), fig:[81,78,68,70,65,66], plan:EARLY, stance:'spring', patience:0.25, joy:'point',
    tag:text('早く飛ぶ','Dive early'), note:text('飛び出しまでが短い','Pushes off sooner'), hint:text('一度止まり、早く動くキーパーを釣り出す。球は少し弱い。','Halts to lure early divers. Slightly less pace.')}),
  keeper({id:'imani_brooks', r:3, name:text('イマニ・ブルックス','Imani Brooks'), no:28, cm:181,
    look:athlete('#67452f', '#211914', 'locs', 0.94), kit:kit('#007a9b','#ccebf1','fadeDown','#123143','#007a9b','#ccebf1','#e9e4c9'),
    gear:[['headband','#f9e8bc','#123143']], fig:[75,85,82,86,68,79], plan:READ, stance:'wall', study:1.25, joy:'roar', fx:'lightning',
    tag:text('読んで飛ぶ','Read and dive'), note:text('球に合わせて手を伸ばせる','Hands follow the ball further'), hint:text('途中で曲がり、伸ばした手を避けて隅へ。','Bends late, around the glove and into the corner.')}),
  keeper({id:'lin_qiao', r:4, name:text('リン・チアオ','Lin Qiao'), no:31, cm:177,
    look:athlete('#e4b28f','#1d1b20','shaved',0.48), kit:kit('#edb23d','#3f3240','half','#3f3240','#edb23d','#fff3d5','#fff3d5'),
    gear:hair('#1d1b20','#3f3240','sportBob'), fig:[89,87,82,91,82,85], plan:LATE, stance:'statue', patience:0.95, study:1.25, joy:'calm',
    tag:text('遅く飛ぶ','Dive late'), note:text('球に合わせて手を伸ばせる','Hands follow the ball further'), hint:text('止めにくい速さ。狙いは大きく散らばる。','Too fast to stop, but it sprays widely.')}),
  keeper({id:'leona_costa', r:5, name:text('レオナ・コスタ','Leona Costa'), no:42, cm:184,
    look:athlete('#c48e66','#5a3326','shaved',0.9), kit:kit('#235b3e','#ecc45a','sash','#112e27','#235b3e','#ecc45a','#e9e4c9'),
    gear:hair('#5a3326','#235b3e','braid'), fig:[95,94,92,96,90,97], plan:MIX, stance:'crouch', feints:[1.1,1.3,1.2,0.7], study:1.5, patience:0.8, joy:'fists', fx:'gold',
    tag:text('合図を見て飛ぶ','Read and dive'), note:text('勝負の一本で力を出せる','Keeps calm when it matters'), hint:text('腰に出にくく読まれにくい。精度は落ちる。','Your hips give little away. Less accurate.')}),
];
