import { expect, it, vi } from 'vitest';
import { scoreText, shareScore, dailyScoreModel, dailyScoreText, survivalScoreModel, survivalScoreText, soloScoreModel, soloScoreText,practiceScoreModel,practiceScoreText,withLink } from './shareScore';

const text = scoreText([true, false, true, true, false, true], [false, true, true, true, false, false], 'You', 'CPU');

it('keeps both rows in order, including sudden death and uneven early finishes', () => {
  expect(text).toBe('PK Stars  4–3\nYou  ●○●●○ ●\nCPU  ○●●●○ ○');
  expect(scoreText([false, false, false, true], [true, true, true], 'A', 'B')).toBe('PK Stars  1–3\nA  ○○○●\nB  ●●●');
  expect(scoreText([true, true], [false, false], 'あなた', 'CPU', 'ピケスタ')).toBe('ピケスタ  2–0\nあなた  ●●\nCPU  ○○');
});
it('opens the share sheet with anonymous content only', async () => {
  const share = vi.fn().mockResolvedValue(undefined);
  expect(await shareScore({ share }, text)).toBe('idle');
  expect(share).toHaveBeenCalledWith({ text });
});
it('does not touch the clipboard after cancellation or failed sharing', async () => {
  const writeText = vi.fn();
  for (const [name, status] of [['AbortError', 'idle'], ['NotAllowedError', 'manual']]) {
    const share = vi.fn().mockRejectedValue(new DOMException('', name));
    expect(await shareScore({ share, clipboard: { writeText } }, text)).toBe(status);
  }
  expect(writeText).not.toHaveBeenCalled();
});
it('copies when sharing is unsupported, with a manual fallback for unavailable or denied clipboard', async () => {
  const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error());
  expect(await shareScore({ clipboard: { writeText } }, text)).toBe('copied');
  expect(writeText).toHaveBeenCalledWith(text);
  expect(await shareScore({ clipboard: { writeText } }, text)).toBe('manual');
  expect(await shareScore({}, text)).toBe('manual');
});

it('shares the exact current daily attempt with date, role and metric, without an invented opposing score',()=>{
  const model=dailyScoreModel([true,false,false,false,false],'2026-12-27','Daily PK challenge','Goalkeeper','No-goal kicks');
  expect(model).toEqual({date:'2026-12-27',challenge:'Daily PK challenge',role:'Goalkeeper',metric:'No-goal kicks',score:1,kicks:[true,false,false,false,false]});
  expect(dailyScoreText(model!,'PK Stars')).toBe('PK Stars · Daily PK challenge · 2026-12-27\nGoalkeeper · No-goal kicks 1/5\n●○○○○');
});
it('does not generate sharing results from partial or malformed daily attempts',()=>{
  expect(dailyScoreModel([true,false],'2026-12-27','Daily','Shooter','Goals')).toBeNull();
  expect(dailyScoreModel([true,true,true,true,true],'bad-date','Daily','Shooter','Goals')).toBeNull();
});

it('shares the actual completed survival streak without account data or saved personal best',()=>{
  const model=survivalScoreModel([true,true,false],'Clean-sheet streak challenge','Goalkeeper','No-goal kicks','Pro','Kicks');
  expect(model).toEqual({challenge:'Clean-sheet streak challenge',role:'Goalkeeper',metric:'No-goal kicks',difficulty:'Pro',kicksLabel:'Kicks',score:2,attempts:3});
  expect(survivalScoreText(model!,'PK Stars')).toBe('PK Stars · Clean-sheet streak challenge\nGoalkeeper · Pro\nNo-goal kicks 2 · Kicks 3');
  expect(survivalScoreModel([false],'Goal streak challenge','Shooter','Goals','Pro','Kicks')?.score).toBe(0);
  expect(survivalScoreModel(Array(100).fill(true),'Goal streak challenge','Shooter','Goals','Pro','Kicks')?.score).toBe(100);
});
it('refuses to share unfinished or malformed survival runs',()=>{
  for(const kicks of [[],[true], [false,true],Array(101).fill(true),[1,false]])expect(survivalScoreModel(kicks as boolean[],'Challenge','Role','Metric','Pro','Kicks')).toBeNull();
});

it('shares completed 3, 5 and 10 kick solo scores with the actual metric and level',()=>{
  for(const count of [3,5,10]){
    const kicks=Array.from({length:count},(_,i)=>i%2===0);
    const m=soloScoreModel(kicks,'Goalkeeper','Saves','Legend')!;
    expect(m).toEqual({role:'Goalkeeper',metric:'Saves',difficulty:'Legend',kicks,score:Math.ceil(count/2)});
    expect(soloScoreText(m,'PK Stars')).toBe(`PK Stars · Goalkeeper · Legend\nSaves ${Math.ceil(count/2)}/${count}\n${kicks.map(x=>x?'●':'○').join('')}`);
  }
  for(const kicks of [[],[true],[true,false],[true,false,true,false],Array(11).fill(true),[true,1,false]])expect(soloScoreModel(kicks as boolean[],'Shooter','Goals','Pro')).toBeNull();
});


it('shares the completed practice objective at a single pace without identities, simulations or fabricated scores',()=>{
  const rows=[{attempt:1,achieved:true,scale:.75,opponentId:'secret-rival',retrySetup:{seed:89}},{attempt:2,achieved:false,scale:.75},{attempt:3,achieved:true,scale:.75}];
  const model=practiceScoreModel({attempts:3,successes:2},rows,'Practice summary','Goalkeeper','Correct reads','Pro','Game speed')!;
  expect(model).toEqual({practice:'Practice summary',role:'Goalkeeper',metric:'Correct reads',difficulty:'Pro',paceLabel:'Game speed',pace:.75,score:2,kicks:[true,false,true]});
  expect(practiceScoreText(model)).toBe('PK Stars · Practice summary\nGoalkeeper · Pro · Game speed 75%\nCorrect reads 2/3\n●○●');
  expect(JSON.stringify(model)).not.toContain('secret-rival');expect(JSON.stringify(model)).not.toContain('seed');
  expect(practiceScoreModel({attempts:4,successes:2},rows,'P','R','M','D','S')).toBeNull();
  expect(practiceScoreModel({attempts:3,successes:1},rows,'P','R','M','D','S')).toBeNull();
  expect(practiceScoreModel({attempts:3,successes:2},[rows[0]!,{...rows[1]!,scale:1},rows[2]!],'P','R','M','D','S')).toBeNull();
  expect(practiceScoreModel({attempts:3,successes:2},[rows[0]!,{...rows[1]!,attempt:4},rows[2]!],'P','R','M','D','S')).toBeNull();
});
it('ends the words with the link, and asks only when there is one to follow',()=>{
  expect(withLink('PK','https://pk.example/?d=1-3&l=en','Can you beat it?')).toBe('PK\nCan you beat it?\nhttps://pk.example/?d=1-3&l=en');
  expect(withLink('PK','https://pk.example/')).toBe('PK\nhttps://pk.example/');
  expect(withLink('PK',null,'Can you beat it?')).toBe('PK');
});
