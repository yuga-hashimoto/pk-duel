import {expect,it} from 'vitest';
import {inviteQuery,linkBase,parseInvite,stripInvite} from './invite';

it('reads only exact daily challenges and room codes',()=>{
  expect(parseInvite('?d=20816-0&l=ja')).toEqual({kind:'dare',day:20816,score:0});
  expect(parseInvite('?d=20816-5')).toEqual({kind:'dare',day:20816,score:5});
  expect(parseInvite('?join=0007&offline')).toEqual({kind:'join',code:'0007'});
  for(const bad of ['','?d=20816-6','?d=20816--1','?d=-1-3','?d=020816-3','?d=1234567-3','?d=20816-03','?d=20816-3x','?d=%2020816-3','?d=2e4-3','?d=20816',
    '?join=123','?join=12345','?join=12a4','?join=１２３４','?join=1234%0A'])expect(parseInvite(bad),bad).toBeNull();
});
it('writes links that read back, on the web address or the app server',()=>{
  const dare={kind:'dare',day:20816,score:3} as const;
  expect(inviteQuery(dare,'ja')).toBe('?d=20816-3&l=ja');expect(parseInvite(inviteQuery(dare,'en'))).toEqual(dare);
  expect(inviteQuery({kind:'join',code:'0420'},'en')).toBe('?join=0420&l=en');
  const at={origin:'https://pk.example',pathname:'/'};
  expect(linkBase(false,'',at)).toBe('https://pk.example/');
  expect(linkBase(true,'https://api.example',at)).toBe('https://api.example/');
  expect(linkBase(true,'',at)).toBeNull();
});
it('removes the invitation and nothing else from the address',()=>{
  expect(stripInvite({pathname:'/',search:'?d=1-2&offline&l=ja&quality=low&join=1234',hash:'#x'})).toBe('/?offline&quality=low#x');
  expect(stripInvite({pathname:'/',search:'?d=broken&l=en',hash:''})).toBe('/');
});
