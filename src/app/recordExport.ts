import type {KickRecord} from '../core/types';

/** Fixed English column names for spreadsheet/analysis interoperability. Only local kick fields. */
export const recordExportFields=['timestamp_utc','mode','role','difficulty','opponent_id','player_id','player_level','success','outcome',
  'target_x_m','target_y_m','crossing_x_m','crossing_y_m','speed_mps','reaction_ms','timing_error_ms','technique','run_up','release_grade',
  'keeper_before_contact','keeper_feint_count','keeper_first_feint_s'] as const;
function text(value:unknown):string{
  if(typeof value!=='string')return '';
  // A corrupted/legacy id must be data, never an executable spreadsheet formula.
  const safe=/^[\s]*[=+\-@]|^[\t\r\n]/.test(value)?"'"+value:value;
  return '"'+safe.replaceAll('"','""')+'"';
}
const number=(n:unknown)=>typeof n==='number'&&Number.isFinite(n)?String(n):'';
const boolean=(v:unknown)=>typeof v==='boolean'?(v?'1':'0'):'';
function row(k:KickRecord):string{
  const date=new Date(k.at);
  return [text(Number.isFinite(date.getTime())?date.toISOString():undefined),text(k.mode),text(k.role),text(k.difficulty),text(k.opponentId),
    text(k.playerCard?.id),number(k.playerCard?.level),boolean(k.success),text(k.outcome),
    number(k.target?.x),number(k.target?.y),number(k.crossing?.x),number(k.crossing?.y),number(k.speed),number(k.reactionMs),number(k.timingErrorMs),
    text(k.technique),text(k.runUp),text(k.releaseGrade),boolean(k.keeperBeforeContact),number(k.keeperFeints?.count),number(k.keeperFeints?.firstAt)].join(',');
}
export function recordsCsv(records:readonly KickRecord[]):File{
  // Chunk large histories rather than concatenating an unbounded single string.
  const chunks=['\uFEFF'+recordExportFields.join(',')+'\r\n'];let rows:string[]=[];
  for(const k of records){
    if(k.mode==='practice'||k.mode==='tutorial')continue;
    rows.push(row(k));
    if(rows.length===512){chunks.push(rows.join('\r\n')+'\r\n');rows=[];}
  }
  if(rows.length)chunks.push(rows.join('\r\n')+'\r\n');
  return new File(chunks,'pk-records.csv',{type:'text/csv;charset=utf-8'});
}
/** User-initiated OS share sheet where supported, otherwise browser download. */
export async function saveRecordsCsv(file:File):Promise<boolean>{
  try{
    if(navigator.share&&navigator.canShare?.({files:[file]})){
      await navigator.share({files:[file]});return true;
    }
  }catch(e){if(e instanceof DOMException&&e.name==='AbortError')return true;}
  let url:string|undefined;
  try{
    url=URL.createObjectURL(file);const link=document.createElement('a');
    link.href=url;link.download=file.name;document.body.append(link);link.click();link.remove();
    const used=url;setTimeout(()=>URL.revokeObjectURL(used),1000);return true;
  }catch{if(url)URL.revokeObjectURL(url);return false;}
}
