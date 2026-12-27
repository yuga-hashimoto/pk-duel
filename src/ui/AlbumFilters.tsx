import { useMemo, useState } from 'react';
import { albumCards, ALBUM_DEFAULT, type AlbumOptions } from '../app/album';
import type { Card, Owned } from '../core/cards';
import type { Lang } from '../i18n';
import { useT } from './hooks';
import { Choice } from './Menus';

export function useAlbum(kind: Card['kind'], owned: Owned, lang: Lang) {
  const [options,setOptions] = useState(ALBUM_DEFAULT);
  const list = useMemo(()=>albumCards(kind,owned,lang,options),[kind,owned,lang,options]);
  const filter=(filter:AlbumOptions['filter'])=>setOptions(prev=>({...prev,filter,query:filter==='missing'?'':prev.query}));
  const order=(order:AlbumOptions['order'])=>setOptions(prev=>({...prev,order}));
  const query=(query:string)=>setOptions(prev=>({...prev,query}));
  const reset=()=>setOptions(ALBUM_DEFAULT);
  return {options,list,filter,order,query,reset};
}

export function AlbumFilters({album}:{album:ReturnType<typeof useAlbum>}) {
  const t=useT(),{options,list,filter,order,query,reset}=album;
  return <div className="album-filters">
    <Choice label={t('cards')} value={options.filter} options={[['all',t('albumAll')],['owned',t('albumOwned')],['missing',t('albumMissing')]] as const} onPick={filter}/>
    <Choice label={t('albumOrder')} value={options.order} options={[['rarity',t('albumRarity')],['strength',t('strength')]] as const} onPick={order}/>
    {options.filter!=='missing' && <input type="search" value={options.query} onChange={e=>query(e.target.value)} aria-label={t('albumSearch')} placeholder={t('albumSearch')}/>}
    <div className="album-count" role="status"><span>{t('albumShown',{n:list.length})}</span>
      {(options.filter!=='all'||options.order!=='rarity'||options.query) && <button className="album-reset" onClick={reset}>{t('albumReset')}</button>}
    </div>
    {!list.length && <p className="note">{t('albumEmpty')}</p>}
  </div>;
}
