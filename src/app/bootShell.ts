const japanese=(languages:readonly string[])=>languages[0]?.toLowerCase().split('-')[0]==='ja';

export function localizeBootShell(doc:Document,languages:readonly string[]):void {
  const message=doc.querySelector<HTMLElement>('[data-boot-message]');
  if(message&&japanese(languages)){message.textContent='ゲームを読み込み中…';message.lang='ja';}
}

/** The engine may fail to download; this entry path deliberately has no engine imports. */
export function showBootError(doc:Document,languages:readonly string[],retry:()=>void):void {
  const shell=doc.querySelector<HTMLElement>('[data-boot-shell]');
  if(!shell)return;
  const ja=japanese(languages);
  const message=shell.querySelector<HTMLElement>('[data-boot-message]');
  const progress=shell.querySelector<HTMLElement>('[data-boot-progress]');
  const button=shell.querySelector<HTMLButtonElement>('[data-boot-retry]');
  if(message){message.textContent=ja?'ゲームを読み込めません。通信状況を確認して再試行してください。':'Could not load the game. Check your connection and try again.';message.lang=ja?'ja':'en';}
  if(progress)progress.hidden=true;
  if(button){button.textContent=ja?'再試行':'Retry';button.lang=ja?'ja':'en';button.hidden=false;button.onclick=retry;}
  shell.setAttribute('aria-busy','false');
}

/** The diagnostic URL overrides the saved preference only with a known quality. */
export function bootQuality<T extends 'auto'|'low'|'medium'|'high'>(saved:T,search:string):T|'auto'|'low'|'medium'|'high' {
  const q=new URLSearchParams(search).get('quality');
  return q==='low'||q==='medium'||q==='high'||q==='auto'?q:saved;
}
