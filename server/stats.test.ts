import {DatabaseSync,type SQLInputValue} from 'node:sqlite';
import {expect,it} from 'vitest';
import {Stats} from './stats';

function storage():SqlStorage{
  const db=new DatabaseSync(':memory:');
  return {exec(q:string,...v:SQLInputValue[]){const rows=db.prepare(q).all(...v);return {toArray:()=>rows};}} as unknown as SqlStorage;
}
const DAY=86_400_000;

it('keeps one total per Japanese day, place and known word, for sixty days',()=>{
  let t=Date.parse('2026-12-29T14:59:00Z');
  const s=new Stats(storage(),()=>t);
  expect(s.add('web','open')).toBe(true);expect(s.add('web','open')).toBe(true);expect(s.add('app','share')).toBe(true);
  for(const [place,event] of [['web','buy'],['ios','open'],['web',undefined],[undefined,'open'],['web',['open']]])expect(s.add(place,event)).toBe(false);
  t+=120_000;s.add('web','open'); // midnight in Japan has passed
  expect(s.recent()).toEqual([
    {date:'2026-12-30',place:'web',event:'open',n:1},
    {date:'2026-12-29',place:'app',event:'share',n:1},{date:'2026-12-29',place:'web',event:'open',n:2},
  ]);
  t+=59*DAY;expect(s.recent().map(r=>r.date)).toEqual(['2026-12-30']);
});
it('stops a flood from one network for an hour, and remembers only so many',()=>{
  let t=0;const s=new Stats(storage(),()=>t);
  for(let i=0;i<1000;i++)expect(s.mayCount('a')).toBe(true);
  expect(s.mayCount('a')).toBe(false);expect(s.mayCount('b')).toBe(true);
  t+=3_600_001;expect(s.mayCount('a')).toBe(true);
  for(let i=0;i<6000;i++)s.mayCount(`n${i}`);
  expect(s.networks).toBe(5000);
});
