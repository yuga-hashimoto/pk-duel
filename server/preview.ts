import {inviteQuery,parseInvite,type LinkLang} from '../src/app/invite';

export interface Preview { /** the validated query, or nothing */ query:string; text:{title:string;description:string}|null }

/** What a shared link says about itself: fixed sentences and checked numbers, never the query's own text. */
export function preview(search:string):Preview{
  const invite=parseInvite(search),lang:LinkLang=new URLSearchParams(search).get('l')==='ja'?'ja':'en',ja=lang==='ja';
  if(!invite)return ja?{query:'?l=ja',text:{title:'ピケスタ | 3D PKゲーム',description:'相手の体を読んで、蹴る、止める。すぐ遊べる3D PKゲーム。'}}:{query:'',text:null};
  const text=invite.kind==='dare'
    ?{title:ja?`挑戦状:相手は${invite.score}/5 | ピケスタ`:`Challenge: they got ${invite.score}/5 | PK Stars`,description:ja?'同じ5本で勝負。超えられる?':'Same five kicks. Can you beat it?'}
    :{title:ja?'友だちが待っています | ピケスタ':'Your friend is waiting | PK Stars',description:ja?'リンクを開くと、すぐPK対戦。':'Open the link for a penalty shootout.'};
  return {query:inviteQuery(invite,lang),text};
}
