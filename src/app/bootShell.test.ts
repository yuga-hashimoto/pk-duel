// @vitest-environment jsdom
import {readFileSync} from 'node:fs';
import {expect,it,vi} from 'vitest';
import {showBootError} from './bootShell';
import {InstallPromptCache} from './installPrompt';

it('has a branded and accessible first paint before loading any game JavaScript',()=>{
  const html=readFileSync('index.html','utf8');
  const doc=new DOMParser().parseFromString(html,'text/html');
  const boot=doc.querySelector('#root [data-boot-shell]')!;
  expect(boot.textContent).toContain('PK Stars');
  expect(boot.getAttribute('aria-busy')).toBe('true');
  expect(boot.querySelector('[role=status]')).not.toBeNull();
  expect(boot.querySelector('button')?.hidden).toBe(true);
  expect(doc.querySelector('script[type=module]')?.getAttribute('src')).toBe('/src/entry.ts');
});
it('shows an actionable localized chunk-load error without relying on the engine',()=>{
  const doc=new DOMParser().parseFromString(readFileSync('index.html','utf8'),'text/html');
  const retry=vi.fn();
  showBootError(doc,['ja-JP'],retry);
  const boot=doc.querySelector('[data-boot-shell]')!;
  expect(boot.getAttribute('aria-busy')).toBe('false');
  expect(boot.querySelector('[data-boot-message]')?.textContent).toContain('読み込めません');
  const button=boot.querySelector('button')!;
  expect(button.hidden).toBe(false);button.click();expect(retry).toHaveBeenCalledOnce();
});
it('captures an install prompt before the game mounts and clears it after app installation',async()=>{
  const cache=new InstallPromptCache(),target=new EventTarget(),notify=vi.fn(),prompt=vi.fn(async()=>{});
  cache.attach(target);cache.attach(target);
  const event=Object.assign(new Event('beforeinstallprompt',{cancelable:true}),{prompt});
  target.dispatchEvent(event);expect(event.defaultPrevented).toBe(true);
  cache.watch(notify);expect(notify).toHaveBeenLastCalledWith(true);
  await cache.prompt();expect(prompt).toHaveBeenCalledOnce();
  target.dispatchEvent(new Event('appinstalled'));expect(notify).toHaveBeenLastCalledWith(false);
});
