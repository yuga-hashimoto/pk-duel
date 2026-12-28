import { DAILY_KICKS } from '../core/daily';
import { KICKS_EACH } from '../core/match';
import {SOLO_LENGTHS} from '../core/soloSeries';
import {SURVIVAL_LIMIT,survivalFinished,survivalScore} from '../core/survival';

/** Accept only kick outcomes and generic translated labels. Never serialize a player or match. */
export function scoreText(you: readonly boolean[], them: readonly boolean[], ownLabel: string, otherLabel: string, title = 'PK Stars') {
  const row = (kicks: readonly boolean[]) => kicks.map((goal, i) =>
    (i > 0 && i % KICKS_EACH === 0 ? ' ' : '') + (goal ? '●' : '○')).join('');
  return `${title}  ${you.filter(Boolean).length}–${them.filter(Boolean).length}\n${ownLabel}  ${row(you)}\n${otherLabel}  ${row(them)}`;
}

export interface DailyScoreModel { date:string; challenge:string; role:string; metric:string; score:number; kicks:readonly boolean[] }

/** Share the actual completed attempt, never the saved personal best or an account. */
export function dailyScoreModel(kicks:readonly boolean[],date:string,challenge:string,role:string,metric:string):DailyScoreModel|null {
  if(kicks.length!==DAILY_KICKS||kicks.some(k=>typeof k!=='boolean')||!/^\d{4}-\d{2}-\d{2}$/.test(date))return null;
  return {date,challenge,role,metric,score:kicks.filter(Boolean).length,kicks:[...kicks]};
}

export function dailyScoreText(model:DailyScoreModel,title='PK Stars'):string {
  return `${title} · ${model.challenge} · ${model.date}\n${model.role} · ${model.metric} ${model.score}/${model.kicks.length}\n${model.kicks.map(k=>k?'●':'○').join('')}`;
}

export interface SoloScoreModel {role:string;metric:string;difficulty:string;score:number;kicks:readonly boolean[]}
/** A completed normal CPU series, with no account, opponent score or personal best. */
export function soloScoreModel(kicks:readonly boolean[],role:string,metric:string,difficulty:string):SoloScoreModel|null {
  if(!SOLO_LENGTHS.some(n=>n===kicks.length)||kicks.some(k=>typeof k!=='boolean'))return null;
  return {role,metric,difficulty,score:kicks.filter(Boolean).length,kicks:[...kicks]};
}
export function soloScoreText(model:SoloScoreModel,title='PK Stars'):string{
  return `${title} · ${model.role} · ${model.difficulty}\n${model.metric} ${model.score}/${model.kicks.length}\n${model.kicks.map(k=>k?'●':'○').join('')}`;
}

export interface SurvivalScoreModel {challenge:string;role:string;metric:string;difficulty:string;kicksLabel:string;score:number;attempts:number}
/** A completed run only: no account, saved best, ordinary records or invented opponent score. */
export function survivalScoreModel(kicks:readonly boolean[],challenge:string,role:string,metric:string,difficulty:string,kicksLabel:string):SurvivalScoreModel|null{
  if(!kicks.length||kicks.length>SURVIVAL_LIMIT||kicks.some(k=>typeof k!=='boolean')||!survivalFinished(kicks))return null;
  const failure=kicks.indexOf(false);
  if(failure>=0&&failure!==kicks.length-1)return null;
  return {challenge,role,metric,difficulty,kicksLabel,score:survivalScore(kicks),attempts:kicks.length};
}
export function survivalScoreText(model:SurvivalScoreModel,title='PK Stars'):string{
  return `${title} · ${model.challenge}\n${model.role} · ${model.difficulty}\n${model.metric} ${model.score} · ${model.kicksLabel} ${model.attempts}`;
}

export interface PracticeScoreModel {practice:string;role:string;metric:string;difficulty:string;paceLabel:string;pace:number;score:number;kicks:readonly boolean[]}
/** Share only a complete, retained session at one pace. Practice objectives
 * are not match scores, and incomplete recent windows are not whole sessions. */
export function practiceScoreModel(progress:{attempts:number;successes:number},rows:readonly {attempt:number;achieved:boolean;scale:number}[],practice:string,role:string,metric:string,difficulty:string,paceLabel:string):PracticeScoreModel|null{
  if(rows.length<1||rows.length>20||rows.length!==progress.attempts)return null;
  const pace=rows[0]!.scale;
  if(![.5,.75,1].includes(pace)||rows.some((r,i)=>r.attempt!==i+1||r.scale!==pace||typeof r.achieved!=='boolean'))return null;
  const kicks=rows.map(r=>r.achieved),score=kicks.filter(Boolean).length;
  if(score!==progress.successes)return null;
  return {practice,role,metric,difficulty,paceLabel,pace,score,kicks};
}
export function practiceScoreText(model:PracticeScoreModel,title='PK Stars'):string{
  return `${title} · ${model.practice}\n${model.role} · ${model.difficulty} · ${model.paceLabel} ${Math.round(model.pace*100)}%\n${model.metric} ${model.score}/${model.kicks.length}\n${model.kicks.map(k=>k?'●':'○').join('')}`;
}

/** The link is always the last line; a challenge asks its question just before it. */
export const withLink=(text:string,link:string|null,ask?:string):string=>link?[text,ask,link].filter(Boolean).join('\n'):text;

interface ShareTarget {
  share?: (data: ShareData) => Promise<void>;
  clipboard?: Pick<Clipboard, 'writeText'>;
}
export type ShareStatus = 'idle' | 'copied' | 'manual';

export async function shareScore(target: ShareTarget, text: string): Promise<ShareStatus> {
  try {
    if (target.share) {
      await target.share({ text });
      return 'idle';
    }
    if (!target.clipboard) return 'manual';
    await target.clipboard.writeText(text);
    return 'copied';
  } catch (e) {
    // Dismissing the sheet must never trigger a second action.
    return e instanceof DOMException && e.name === 'AbortError' ? 'idle' : 'manual';
  }
}

/** Native WebViews use the OS share sheet rather than relying on Web Share or
 * clipboard availability. The exact anonymous preview is the only payload. */
export async function shareNativeScore(text:string):Promise<ShareStatus>{
  try{
    const {Share}=await import('@capacitor/share');
    if(!(await Share.canShare()).value)return 'manual';
    await Share.share({text});
    return 'idle';
  }catch(e){
    return /cancel/i.test(`${(e as {code?:unknown})?.code} ${(e as Error)?.message}`)?'idle':'manual';
  }
}
