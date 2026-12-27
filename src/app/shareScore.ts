import { DAILY_KICKS } from '../core/daily';
import { KICKS_EACH } from '../core/match';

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
