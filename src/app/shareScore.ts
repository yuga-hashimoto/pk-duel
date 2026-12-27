import { KICKS_EACH } from '../core/match';

/** Accept only kick outcomes and generic translated labels. Never serialize a player or match. */
export function scoreText(you: readonly boolean[], them: readonly boolean[], ownLabel: string, otherLabel: string, title = 'PK Stars') {
  const row = (kicks: readonly boolean[]) => kicks.map((goal, i) =>
    (i > 0 && i % KICKS_EACH === 0 ? ' ' : '') + (goal ? '●' : '○')).join('');
  return `${title}  ${you.filter(Boolean).length}–${them.filter(Boolean).length}\n${ownLabel}  ${row(you)}\n${otherLabel}  ${row(them)}`;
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
