import type { Key } from '../i18n';
import type { InputHub } from '../input/hub';
import type { TutorialStep } from './scenarios';

interface Instructions { title: Key; body: Key[]; otherControls: boolean }

/** Keep the lesson intact, but describe the controls the player is actually using. */
export function tutorialInstructions(step: Pick<TutorialStep, 'title' | 'body' | 'human'>, device: InputHub['device']): Instructions {
  const original: Instructions = { title: step.title, body: [step.body], otherControls: false };
  if (device === 'touch' || step.human === null) return original;
  const d = { mouse: 'Mouse', keyboard: 'Keyboard', gamepad: 'Gamepad' } as const;
  const suffix = d[device], shot: Key = device === 'mouse' ? 'hShootStartMouse' : device === 'keyboard' ? 'tKeysShoot' : 'tPadShoot';
  const dive: Key = `hKeep${suffix}`;
  switch (step.body) {
    case 'first1b': return { title: 'roleShoot', body: [shot], otherControls: device === 'mouse' };
    case 'first2b': return { ...original, body: ['t3b', dive] };
    case 't3b':
    case 't4b': return { ...original, body: [step.body, dive] };
    case 't5b': return { title: 'roleShoot', body: [shot, 'hPlan'], otherControls: false };
    case 't7b': return { ...original, body: ['t6b', `hShoot${suffix}`] };
    case 't9b': return { title: 'kicksT', body: device === 'mouse' ? ['t9b'] : [`hShootStart${suffix}`, 'tDifferentKick'], otherControls: false };
    default: return original;
  }
}
