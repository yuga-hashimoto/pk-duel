// File groups keep serial suites/hooks together. Durations affect ordering,
// never inclusion: the source of truth is Playwright's current test list.
const compare=(a,b)=>a<b?-1:a>b?1:0;
const sorted=values=>[...values].sort(compare);
export function inventoryOf(report,project){
  if(!Array.isArray(report?.suites)||report.errors?.length)throw new Error('Playwright test inventory has errors');
  const files=new Map(),seen=new Set();
  function walk(suites){
    for(const s of suites){
      for(const spec of s.specs??[]){
        if(typeof spec.file!=='string'||!spec.file||spec.file.startsWith('/')||spec.file.split('/').includes('..')||/[\r\n›>]/u.test(spec.file))throw new Error('Invalid listed test path');
        if(!Array.isArray(spec.tests)||!spec.tests.length)throw new Error('Missing listed tests');
        for(const test of spec.tests){
          if(test.projectName!==project)throw new Error('Unexpected project in inventory');
          if(typeof spec.id!=='string'||!spec.id||seen.has(spec.id))throw new Error('Missing or duplicate test identity');
          seen.add(spec.id);
          if(!files.has(spec.file))files.set(spec.file,[]);
          files.get(spec.file).push(spec.id);
        }
      }
      walk(s.suites??[]);
    }
  }
  walk(report.suites);
  if(!seen.size)throw new Error('Playwright test inventory is empty');
  if(report.stats){
    const counts=['expected','skipped','unexpected','flaky'].map(key=>report.stats[key]);
    if(counts.some(n=>!Number.isInteger(n)||n<0)||counts.reduce((a,b)=>a+b,0)!==seen.size)throw new Error('Playwright report count differs from inventory');
  }
  return sorted(files.keys()).map(file=>({file,ids:sorted(files.get(file))}));
}
function cost(entry,weights){
  const historic=weights[entry.file];
  return historic?.tests>0&&Number.isFinite(historic.tests)&&historic.seconds>0&&Number.isFinite(historic.seconds)
    ?historic.seconds*entry.ids.length/historic.tests:15*entry.ids.length;
}
export function planShards(inventory,weights,count){
  if(!Number.isInteger(count)||count<1||inventory.length<count)throw new Error('Cannot make nonempty shards');
  if(new Set(inventory.map(e=>e.file)).size!==inventory.length)throw new Error('Duplicate file group');
  const all=inventory.flatMap(e=>e.ids);
  if(new Set(all).size!==all.length)throw new Error('Duplicate test identity');
  const plan=Array.from({length:count},()=>({files:[],ids:[],seconds:0}));
  const ordered=inventory.map(e=>({...e,seconds:cost(e,weights)})).sort((a,b)=>b.seconds-a.seconds||compare(a.file,b.file));
  for(const e of ordered){
    const shard=plan.reduce((best,p)=>p.seconds<best.seconds?p:best,plan[0]);
    shard.files.push(e.file);shard.ids.push(...e.ids);shard.seconds+=e.seconds;
  }
  if(plan.some(p=>!p.ids.length)||JSON.stringify(sorted(plan.flatMap(p=>p.ids)))!==JSON.stringify(sorted(all)))throw new Error('Shard partition does not cover inventory');
  return plan.map(p=>({files:sorted(p.files),ids:sorted(p.ids),seconds:p.seconds}));
}
export function assertSelection(planned,actual){
  if(JSON.stringify(sorted(actual.map(e=>e.file)))!==JSON.stringify(sorted(planned.files))||
     JSON.stringify(sorted(actual.flatMap(e=>e.ids)))!==JSON.stringify(sorted(planned.ids)))throw new Error('Playwright selection differs from shard plan');
}
