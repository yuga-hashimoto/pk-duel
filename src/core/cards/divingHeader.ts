import {kit,look,LOW,taker,text} from './make';

/** Fictional arcade specialist. A real football penalty is a kick, so this
 * deliberately fantastical low diving-header form belongs to PK DUEL only. */
export const DIVING_HEADER_TAKER=taker({
  id:'maya_torpedo',r:3,name:text('マヤ・トルピード','Maya Torpedo'),no:27,cm:170,
  look:{...look('#c98d67', '#29212e', 'bun', 0, .60),silhouette:'woman'},
  kit:kit('#40317d','#71e6cd','sash','#20264b','#40317d','#e4c16e'),
  gear:[['headband','#71e6cd','#40317d']],fig:[72,82,70,80,83,77],sig:'low',form:'divingHeader',
  kicks:{low:.75,inside:.25},zones:LOW,waits:.3,joy:'pump',fx:'leaves',
  tag:text('地を這う · ダイビングヘッド','Low drive - Diving header'),
  note:text('静止球へ頭から飛び込む特殊フォーム。','Dives headfirst into the stationary ball.'),
  hint:text('接触直前の腰と頭の向きを見よう。','Watch the hips and head just before contact.'),
});
