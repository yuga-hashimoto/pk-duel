/** Latest matching records, restored to chronological order. Stop at the
 * requested sample instead of allocating a filtered copy of the entire history. */
export function recentMatching<T>(records:readonly T[],limit:number,matches:(record:T)=>boolean):T[]{
  const recent:T[]=[];
  for(let i=records.length-1;i>=0&&recent.length<limit;i--){
    const record=records[i]!;
    if(matches(record))recent.push(record);
  }
  return recent.reverse();
}
