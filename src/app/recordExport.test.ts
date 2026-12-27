import {expect,it} from 'vitest';
import {recordsCsv,recordExportFields} from './recordExport';
import type {KickRecord} from '../core/types';
const k:KickRecord={at:Date.UTC(2026,11,28,1),mode:'shooter',role:'shooter',difficulty:'pro',opponentId:'silva',success:true,outcome:'goal',target:{x:-2.5,y:1.5},crossing:{x:-2,y:1.3},speed:23,keeperTarget:null,keeperCommitAt:null,shooterLockedAt:-.1,reactionMs:null,timingErrorMs:0,decisions:[],technique:'curl',playerCard:{id:'aoi',level:4},releaseGrade:'within'};
it('exports only counted local kick fields with stable columns and an Excel-readable encoding',async()=>{
  const file=recordsCsv([k,{...k,mode:'practice'},{...k,mode:'tutorial'}]);
  expect(file.name).toBe('pk-records.csv');
  const csv=await file.text(),lines=csv.replace(/^\uFEFF/,'').trimEnd().split('\r\n');
  expect(lines).toHaveLength(2);expect(lines[0]).toBe(recordExportFields.join(','));
  expect(lines[1]).toContain('"2026-12-28T01:00:00.000Z","shooter","shooter","pro","silva","aoi",4,1,"goal",-2.5,1.5,-2,1.3,23,,0,"curl"');
  expect(csv).not.toContain('decisions');expect(csv).not.toContain('token');
});
it('does not interpret spreadsheet formulas or fabricate missing historical fields',async()=>{
  const file=recordsCsv([{...k,at:NaN,opponentId:'=HYPERLINK("bad")',playerCard:undefined,reactionMs:NaN,releaseGrade:undefined,technique:undefined}]);
  const row=(await file.text()).replace(/^\uFEFF/,'').trimEnd().split('\r\n')[1]!;
  expect(row).toContain('"\'=HYPERLINK(""bad"")"');
  expect(row).not.toContain('NaN');expect(row).not.toContain('"aoi"');
});
