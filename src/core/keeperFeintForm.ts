import {recentMatching} from './recentMatching';
import {feintReview} from './decisionReview';
import type {Difficulty,KickRecord} from './types';

type FeintKick=Pick<KickRecord,'mode'|'role'|'difficulty'|'keeperFeints'|'decisions'>;
export interface KeeperFeintForm {attempts:number;used:number;baited:number;punish:number;plan:number;unknown:number}

/** All tracked CPU keeper kicks, including off-target shots. Do not treat an old
 * record with missing input telemetry as a kick without a feint. */
export function keeperFeintForm(records:readonly FeintKick[],difficulty:Difficulty):KeeperFeintForm{
  const tracked=recentMatching(records,20,k=>{
    if(k.role!=='keeper'||k.difficulty!==difficulty||(k.mode!=='keeper'&&k.mode!=='shootout'))return false;
    const f=k.keeperFeints;
    return !!f&&Number.isInteger(f.count)&&f.count>=0&&(f.count===0?f.firstAt===null:typeof f.firstAt==='number'&&Number.isFinite(f.firstAt));
  });
  const out:KeeperFeintForm={attempts:tracked.length,used:0,baited:0,punish:0,plan:0,unknown:0};
  for(const k of tracked){
    const f=feintReview(k);
    if(!f)continue;
    out.used++;
    const strategy=f.strategy;out[strategy==='baited'||strategy==='punish'||strategy==='plan'?strategy:'unknown']++;
  }
  return out;
}
