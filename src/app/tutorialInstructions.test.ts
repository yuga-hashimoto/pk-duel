import { describe, expect, it } from 'vitest';
import { COURSES } from './scenarios';
import { tutorialInstructions } from './tutorialInstructions';

describe('tutorial instructions match the active input', () => {
  const first = COURSES.first;
  const full = COURSES.full;
  it('keeps the concise original touch instructions', () => {
    expect(tutorialInstructions(first[0]!, 'touch')).toEqual({ title: 'first1', body: ['first1b'], otherControls: false });
    expect(tutorialInstructions(first[1]!, 'touch')).toEqual({ title: 't3', body: ['first2b'], otherControls: false });
  });
  it('teaches drag and click on a desktop and names the keyboard and controller alternative before first input', () => {
    expect(tutorialInstructions(first[0]!, 'mouse')).toEqual({ title: 'roleShoot', body: ['hShootStartMouse'], otherControls: true });
    expect(tutorialInstructions(first[1]!, 'mouse').body).toEqual(['t3b', 'hKeepMouse']);
  });
  it('teaches the two distinct button presses to shoot and the correct dive control with keys and a pad', () => {
    expect(tutorialInstructions(first[0]!, 'keyboard').body).toEqual(['tKeysShoot']);
    expect(tutorialInstructions(first[0]!, 'gamepad').body).toEqual(['tPadShoot']);
    expect(tutorialInstructions(first[1]!, 'keyboard').body).toEqual(['t3b', 'hKeepKeyboard']);
    expect(tutorialInstructions(first[1]!, 'gamepad').body).toEqual(['t3b', 'hKeepGamepad']);
  });
  it('retains motion observation in the full course and teaches how to choose a non-side-foot kick without swiping', () => {
    expect(tutorialInstructions(full[1]!, 'gamepad').body).toEqual(['t2b']); // watch only
    expect(tutorialInstructions(full[3]!, 'keyboard').body).toEqual(['t4b', 'hKeepKeyboard']);
    expect(tutorialInstructions(full[4]!, 'mouse').body).toEqual(['hShootStartMouse', 'hPlan']);
    expect(tutorialInstructions(full[6]!, 'gamepad').body).toEqual(['t6b', 'hShootGamepad']);
    expect(tutorialInstructions(full[7]!, 'keyboard')).toEqual({ title: 'kicksT', body: ['hShootStartKeyboard', 'tDifferentKick'], otherControls: false });
    expect(tutorialInstructions(full[7]!, 'gamepad').body).toEqual(['hShootStartGamepad', 'tDifferentKick']);
    expect(tutorialInstructions(full[7]!, 'mouse').body).toEqual(['t9b']);
  });
});
