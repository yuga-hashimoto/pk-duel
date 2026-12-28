import {expect,it} from 'vitest';
import {preview} from './preview';

it('words a challenge and an invitation from checked numbers only',()=>{
  expect(preview('?d=20816-3&l=ja&x=<script>')).toEqual({query:'?d=20816-3&l=ja',text:{title:'挑戦状:相手は3/5 | ピケスタ',description:'同じ5本で勝負。超えられる?'}});
  expect(preview('?d=20816-3&l=fr').text!.title).toBe('Challenge: they got 3/5 | PK Stars');
  expect(preview('?d=20816-3&l=fr').query).toBe('?d=20816-3&l=en');
  expect(preview('?join=0042').text!.title).toBe('Your friend is waiting | PK Stars');
  expect(preview('?join=0042&l=ja').text!.title).toBe('友だちが待っています | ピケスタ');
});
it('leaves the front page as it is for anything else',()=>{
  for(const q of ['','?l=en','?l=fr','?d=20816-9','?join="><img>'])expect(preview(q)).toEqual({query:'',text:null});
});
it('words a plain Japanese link in Japanese, keeping only the language',()=>{
  const ja={query:'?l=ja',text:{title:'ピケスタ | 3D PKゲーム',description:'相手の体を読んで、蹴る、止める。すぐ遊べる3D PKゲーム。'}};
  for(const q of ['?l=ja','?l=ja&x=<script>','?d=20816-9&l=ja'])expect(preview(q)).toEqual(ja);
});
