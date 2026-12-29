// Run exactly one of four deterministic file-group shards, preserving all
// Playwright settings and verifying the real CLI selection before execution.
import {execFileSync,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {inventoryOf,planShards,assertSelection} from './e2e-shards.mjs';
const [project,rawIndex,flag,...extra]=process.argv.slice(2);
const index=Number(rawIndex);
if(!['desktop','mobile'].includes(project)||!Number.isInteger(index)||index<1||index>4||(flag!==undefined&&flag!=='--list-only')||extra.length)throw new Error('usage: node scripts/e2e-balanced.mjs desktop|mobile 1..4 [--list-only]');
const weights=JSON.parse(readFileSync(new URL('./e2e-shard-weights.json',import.meta.url),'utf8'));
const cli=resolve('node_modules/@playwright/test/cli.js');
const common=['test','--project='+project,'--fully-parallel','--workers=1'];
function list(args=[]){
  const result=execFileSync(process.execPath,[cli,...common,'--list','--reporter=json',...args],{encoding:'utf8',maxBuffer:16*1024*1024});
  const report=JSON.parse(result);
  if(!report.stats)throw new Error('Playwright report is missing counts');
  return inventoryOf(report,project);
}
const inventory=list(),plan=planShards(inventory,weights[project],4),shard=plan[index-1];
const planHash=createHash('sha256').update(JSON.stringify(plan)).digest('hex');
const dir=mkdtempSync(join(tmpdir(),'pk-e2e-shard-'));
try{
  const file=join(dir,'tests.txt');
  writeFileSync(file,shard.files.map(path=>`[${project}] › ${path}`).join('\n')+'\n');
  const selected=list(['--test-list',file]);assertSelection(shard,selected);
  console.log(`Verified ${project} shard ${index}/4: ${shard.ids.length}/${inventory.flatMap(e=>e.ids).length} tests, ${shard.files.length} files, historical estimate ${Math.round(shard.seconds)}s. Plan ${planHash}`);
  if(flag!=='--list-only'){
    const child=spawnSync(process.execPath,[cli,...common,'--test-list',file,'--reporter=list'],{stdio:'inherit'});
    if(child.error)throw child.error;
    process.exitCode=child.status??1;
  }
}finally{rmSync(dir,{recursive:true,force:true});}
