import 'fake-indexeddb/auto';
import {expect,it} from 'vitest';
import {sanitizeTutorialProgress,tutorialProgressAfter,nextTutorialLesson} from './tutorialProgress';
import {DEFAULTS,sanitize,Storage} from '../storage/db';

it('uses stable full-course lesson keys, not legacy onboarding completion or an attempted/skipped lesson',()=>{
  expect(sanitize({tutorialDone:true}).tutorialProgress).toEqual([]);
  expect(sanitizeTutorialProgress(['t3','unknown','t1','t3',9,null])).toEqual(['t1','t3']);
  const empty=sanitizeTutorialProgress([]);
  expect(tutorialProgressAfter(empty,'first',1,true)).toBe(empty);
  expect(tutorialProgressAfter(empty,'full',4,false)).toBe(empty);
  expect(tutorialProgressAfter(empty,'full',999,true)).toBe(empty);
  const completed=tutorialProgressAfter(empty,'full',4,true);
  expect(completed).toEqual(['t5']);expect(tutorialProgressAfter(completed,'full',4,true)).toBe(completed);
  expect(tutorialProgressAfter(completed,'full',0,true)).toEqual(['t1','t5']);
});
it('persists verified lesson progress separately from the flag that skips onboarding',async()=>{
  const a=await Storage.open('tutorial-progress-test');
  await a.saveSettings({...DEFAULTS,tutorialDone:false,tutorialProgress:['t5','t1']});a.close();
  const b=await Storage.open('tutorial-progress-test');
  expect(await b.loadSettings()).toMatchObject({tutorialDone:false,tutorialProgress:['t1','t5']});
  expect(b.all()).toHaveLength(0);b.close();
});

it('recommends the first genuinely unfinished lesson and stops recommending once all are complete',()=>{
  expect(nextTutorialLesson([])).toBe(0);
  expect(nextTutorialLesson(['t1','t5'])).toBe(1);
  expect(nextTutorialLesson(['t1','t2','t3','t4','t5','t6','t7','t9','t10','t8'])).toBeNull();
});
