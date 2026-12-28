import { useId, useMemo, useState } from 'react';
import { albumCards, ALBUM_DEFAULT, type AlbumOptions,type AlbumBrowsing } from '../app/album';
import { CARDS, MAX_LEVEL, TAKERS, type Card, type Owned } from '../core/cards';
import { TECHNIQUE_ORDER } from '../core/kick';
import { FORM_ORDER } from '../core/motion/forms';
import type { Lang } from '../i18n';
import { formKey, kickKey } from './Kicks';
import { useT } from './hooks';
import { Choice } from './Menus';

export const ALBUM_PAGE_SIZE=36;

export function useAlbum(kind: Card['kind'], owned: Owned, lang: Lang,initial?:AlbumBrowsing) {
  const [saved,setOptions] = useState(()=>initial?{...initial.options}:ALBUM_DEFAULT);
  const [expanded,setExpanded]=useState(initial?.expanded??false);
  // Preserve the taker shortlist when browsing keepers, but never apply hidden style filters to them.
  const options=useMemo(()=>kind==='keeper'?{...saved,signature:'any' as const,form:'any' as const}:saved,[kind,saved]);
  const list = useMemo(()=>albumCards(kind,owned,lang,options),[kind,owned,lang,options]);
  // A page belongs to one filtered/sorted result, so changes start at the first page.
  const [page,setPage]=useState<{list:Card[];limit:number}|null>(()=>initial?{list,limit:Math.max(ALBUM_PAGE_SIZE,initial.limit)}:null);
  const limit=page?.list===list?page.limit:ALBUM_PAGE_SIZE;
  const visible=useMemo(()=>list.slice(0,limit),[list,limit]);
  const remaining=list.length-visible.length;
  const maxCount=useMemo(()=>CARDS.filter(c=>c.kind===kind&&owned[c.id]===MAX_LEVEL).length,[kind,owned]);
  const showMore=()=>setPage(prev=>({list,limit:(prev?.list===list?prev.limit:ALBUM_PAGE_SIZE)+ALBUM_PAGE_SIZE}));
  const styles=useMemo(()=>{
    const signed=TAKERS.filter(c=>!!owned[c.id]);
    const signatures=new Set(signed.map(c=>c.signature)),forms=new Set(signed.map(c=>c.profile.form));
    return {signatures:TECHNIQUE_ORDER.filter(k=>signatures.has(k)),forms:FORM_ORDER.filter(f=>forms.has(f))};
  },[owned]);
  const filter=(filter:AlbumOptions['filter'])=>setOptions(prev=>({...prev,filter,query:filter==='missing'?'':prev.query,...((filter==='owned'||filter==='max')?{}:{signature:'any' as const,form:'any' as const})}));
  const order=(order:AlbumOptions['order'])=>setOptions(prev=>({...prev,order}));
  const query=(query:string)=>setOptions(prev=>({...prev,query}));
  const rarity=(rarity:AlbumOptions['rarity'])=>setOptions(prev=>({...prev,rarity}));
  const signature=(signature:AlbumOptions['signature'])=>setOptions(prev=>({...prev,signature}));
  const form=(form:AlbumOptions['form'])=>setOptions(prev=>({...prev,form}));
  const reset=()=>setOptions(ALBUM_DEFAULT);
  const capture=(scrollTop:number):AlbumBrowsing=>({options:{...saved},limit,expanded,scrollTop});
  return {kind,options,list,visible,remaining,maxCount,showMore,filter,order,query,rarity,signature,form,styles,reset,expanded,setExpanded,capture};
}

export function AlbumFilters({album}:{album:ReturnType<typeof useAlbum>}) {
  const t=useT(),{kind,options,list,visible,maxCount,filter,order,query,rarity,signature,form,styles,reset,expanded,setExpanded}=album;
  const active=Number(options.rarity!=='all')+Number(options.signature!=='any')+Number(options.form!=='any');
  const id=useId();
  const styleFilters=kind==='taker'&&(options.filter==='owned'||options.filter==='max');
  return <div className="album-filters">
    <Choice label={t('cards')} value={options.filter} options={[['all',t('albumAll')],['owned',t('albumOwned')],['missing',t('albumMissing')],['max',`MAX (${maxCount})`]] as const} onPick={filter}/>
    <Choice label={t('albumOrder')} value={options.order} options={[['rarity',t('albumRarity')],['strength',t('strength')]] as const} onPick={order}/>
    {options.filter!=='missing' && <input type="search" value={options.query} onChange={e=>query(e.target.value)} aria-label={t('albumSearch')} placeholder={t('albumSearch')}/>}
    <button className="line album-advanced-toggle" aria-expanded={expanded} aria-controls={id} onClick={()=>setExpanded(v=>!v)}><b>{t('albumRefine')}{active>0?' ('+active+')':''}</b><span aria-hidden="true">{expanded?'▴':'▾'}</span></button>
    {expanded&&<div className="album-advanced" id={id}>
      <Choice label={t('albumRarity')} value={options.rarity} options={[[ 'all',t('albumAll')] as const,...([1,2,3,4,5] as const).map(n=>[n,'★'+n] as const)]} onPick={rarity} grid/>
      {styleFilters&&<>
        <Choice label={t('albumSignature')} value={options.signature} options={[[ 'any',t('albumAll')] as const,...styles.signatures.map(k=>[k,t(kickKey(k))] as const)]} onPick={signature} grid/>
        <Choice label={t('form')} value={options.form} options={[[ 'any',t('albumAll')] as const,...styles.forms.map(f=>[f,t(formKey(f))] as const)]} onPick={form} grid/>
      </>}
    </div>}
    <div className="album-count" role="status"><span>{t('albumShown',{n:visible.length<list.length?`${visible.length} / ${list.length}`:list.length})}</span>
      {(options.filter!=='all'||options.order!=='rarity'||options.query||active>0) && <button className="album-reset" onClick={reset}>{t('albumReset')}</button>}
    </div>
    {!list.length && <p className="note">{t('albumEmpty')}</p>}
  </div>;
}
