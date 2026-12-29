import {expect,it} from 'vitest';
import {inventoryOf,planShards,assertSelection} from './e2e-shards.mjs';
const report=(files,project='desktop')=>({errors:[],suites:files.map(([file,ids])=>({specs:ids.map(id=>({id,file,tests:[{projectName:project}]}))}))});
it('keeps each file together, balances historical cost, and still includes new files',()=>{
  const inventory=inventoryOf(report([['a.spec.ts',['a1','a2']],['b.spec.ts',['b']],['c.spec.ts',['c']],['d.spec.ts',['d']],['new.spec.ts',['n']]]),'desktop');
  const weights={'a.spec.ts':{tests:2,seconds:40},'b.spec.ts':{tests:1,seconds:31},'c.spec.ts':{tests:1,seconds:22},'d.spec.ts':{tests:1,seconds:12}};
  const plan=planShards(inventory,weights,4);
  expect(plan.flatMap(x=>x.files).sort()).toEqual(inventory.map(x=>x.file).sort());
  expect(plan.flatMap(x=>x.ids).sort()).toEqual(inventory.flatMap(x=>x.ids).sort());
  expect(plan.find(x=>x.files.includes('a.spec.ts')).ids).toContain('a2');
  expect(plan.find(x=>x.files.includes('new.spec.ts')).seconds).toBeGreaterThan(0);
  expect(planShards([...inventory].reverse(),weights,4)).toEqual(plan);
});
it('keeps nested suites and all discovered IDs, and fails closed on malformed inventory',()=>{
  const raw=report([['outer.spec.ts',['one']]]);
  raw.suites[0].suites=report([['outer.spec.ts',['two']]]).suites;
  expect(inventoryOf(raw,'desktop')).toEqual([{file:'outer.spec.ts',ids:['one','two']}]);
  expect(()=>inventoryOf(report([['a.spec.ts',['same']],['b.spec.ts',['same']]]),'desktop')).toThrow(/duplicate/);
  expect(()=>inventoryOf(report([['a.spec.ts',['wrong']]],'mobile'),'desktop')).toThrow(/project/);
  expect(()=>inventoryOf({errors:[{}],suites:[]},'desktop')).toThrow();
  expect(()=>inventoryOf({...report([['x.spec.ts',['one']]]),stats:{expected:0,skipped:2,unexpected:0,flaky:0}},'desktop')).toThrow(/count/);
  expect(()=>inventoryOf({errors:[],suites:[{specs:[{file:'x.spec.ts',id:'one'}]}]},'desktop')).toThrow(/tests/);
  expect(()=>planShards([],{},4)).toThrow();
});
it('requires the actual Playwright-selected inventory to match the planned IDs exactly',()=>{
  const all=inventoryOf(report([['a.spec.ts',['a']],['b.spec.ts',['b']]]),'desktop');
  const planned={files:['a.spec.ts'],ids:['a'],seconds:1};
  expect(()=>assertSelection(planned,all.slice(0,1))).not.toThrow();
  expect(()=>assertSelection(planned,all)).toThrow(/selection/);
  expect(()=>assertSelection(planned,[])).toThrow(/selection/);
  expect(()=>assertSelection(planned,[{file:'a.spec.ts',ids:['different']}])).toThrow(/selection/);
});
