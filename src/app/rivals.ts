import {recentMatching} from '../core/recentMatching';
import type {Card} from '../core/cards';
import {comparableFormKick,type RivalKick,type FormWindow} from '../core/recentForm';
import type {Difficulty,Role} from '../core/types';
import {cardText,translate,type Lang} from '../i18n';

export const OPPONENT_PAGE_SIZE=24;
const normalized=(s:string)=>s.normalize('NFKC').trim().toLowerCase();

/** Search only the already eligible rivals, with a bounded first page and
 * the chosen opponent pinned when it is outside the displayed results. */
export function opponentPage(rivals:readonly Card[],lang:Lang,query:string,selected:string|null,limit:number){
  const q=normalized(query);
  const matches=q?rivals.filter(c=>{
    const p=c.profile;
    const terms=[cardText(lang,p,'name'),p.name.ja,p.name.en,cardText(lang,p,'tag'),p.tag.ja,p.tag.en,String(p.number)];
    if(c.kind==='taker')terms.push(translate(lang,`form_${c.profile.form}`),translate('en',`form_${c.profile.form}`),translate('ja',`form_${c.profile.form}`),translate(lang,`k_${c.signature}`),translate('en',`k_${c.signature}`),translate('ja',`k_${c.signature}`));
    return terms.some(s=>normalized(s).includes(q));
  }):rivals;
  const visible=matches.slice(0,Math.max(1,Math.floor(limit)));
  const chosen=rivals.find(c=>c.id===selected);
  const pinned=chosen&&!visible.some(c=>c.id===chosen.id)?chosen:null;
  return {cards:pinned?[pinned,...visible]:visible,pinned:pinned?.id??null,total:matches.length,shown:visible.length,remaining:matches.length-visible.length};
}

export interface RecentRival extends FormWindow {card:Card}
/** Most recently faced eligible CPU players, at one difficulty, with at most ten attempts per rival.
 * A partial sample is displayed as its actual numerator/denominator, never ranked as a weakness. */
export function recentRivals(rivals:readonly Card[],records:readonly RivalKick[],human:Role,difficulty:Difficulty,limit=4):RecentRival[]{
  if(limit<=0)return [];
  const eligible=new Map(rivals.filter(c=>c.kind===(human==='keeper'?'taker':'keeper')).map(c=>[c.id,c]));
  const out=new Map<string,RecentRival>();
  for(let i=records.length-1;i>=0;i--){
    const k=records[i]!,card=eligible.get(k.opponentId);
    if(!card||!comparableFormKick(k,human,difficulty))continue;
    let row=out.get(card.id);
    if(!row){
      if(out.size>=limit)continue;
      row={card,attempts:0,success:0};out.set(card.id,row);
    }
    if(row.attempts>=10)continue;
    row.attempts++;if(k.success)row.success++;
    if(out.size>=limit&&[...out.values()].every(r=>r.attempts===10))break;
  }
  return [...out.values()];
}

/** Suggest a specific CPU rival only from a meaningful recent sample, using
 * role-appropriate thresholds. This is a training recommendation, not a rank. */
export function rivalFocus(rivals:readonly Card[],records:readonly RivalKick[],human:Role,difficulty:Difficulty):RecentRival|null {
  const eligible=new Map(rivals.filter(c=>c.kind===(human==='keeper'?'taker':'keeper')).map(c=>[c.id,c]));
  const rows=new Map<string,RecentRival>();
  for(const k of recentMatching(records,60,k=>comparableFormKick(k,human,difficulty))){
    const card=eligible.get(k.opponentId);if(!card)continue;
    const row=rows.get(k.opponentId)??{card,attempts:0,success:0};
    row.attempts++;if(k.success)row.success++;
    rows.set(k.opponentId,row);
  }
  return [...rows.values()].filter(r=>r.attempts>=5&&r.attempts-r.success>=3&&(human==='keeper'?r.success/r.attempts<=.2:r.success/r.attempts<.6))
    .sort((a,b)=>a.success/a.attempts-b.success/b.attempts||b.attempts-a.attempts||a.card.id.localeCompare(b.card.id))[0]??null;
}
