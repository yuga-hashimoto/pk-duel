import type {Card} from '../core/cards';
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
