import { createContext, useCallback, useContext, useEffect, useState,type RefObject } from 'react';
import type { GameController } from '../app/controller';
import { serverNow, useClub } from '../app/club';
import { useGame } from '../app/store';
import { translate, type Key } from '../i18n';

export const Ctl = createContext<GameController | null>(null);
export const useCtl = (): GameController => { const c = useContext(Ctl); if (!c) throw new Error('controller missing'); return c; };
export function useT() { const lang = useGame((s) => s.lang); return useCallback((k: Key, p?: Record<string, string | number>) => translate(lang, k, p), [lang]); }

/** The server's time, looked at again now and then. */
export function useServerNow(): number { useClub((s) => s.at); const [, tick] = useState(0); useEffect(() => { const x = setInterval(() => tick((n) => n + 1), 10_000); return () => clearInterval(x); }, []); return serverNow(); }

// Nested native dialogs have their own navigation loop. All callbacks for
// one animation frame share a timestamp, including when a dialog closes
// synchronously before its parent receives that same gamepad sample.
let nativeDialogPadFrame=-1;

/** Arrow keys and the gamepad walk through buttons, so every menu works without a pointer. */
export function useMenuNav(active: boolean, onBack?: () => void, keyScope?:RefObject<HTMLElement|null>, onPadConfirm?:(aim:-1|0|1)=>boolean): void {
  useEffect(() => {
    if (!active) return;
    const modal = () => [...document.querySelectorAll<HTMLElement>('[data-menu-modal]')].filter(e=>e.offsetParent!==null||e.matches('dialog[open]')).at(-1);
    const controls = 'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), details > summary:first-of-type';
    const menuControls=controls.split(', ').map(selector=>`[data-menu] ${selector}`).join(', ');
    const visible = (el: HTMLElement) => {
      if(el.offsetParent===null||el.closest('[inert]'))return false;
      // A collapsed disclosure shows its own summary, never descendant controls.
      for(let ancestor=el.parentElement;ancestor;ancestor=ancestor.parentElement){
        if(ancestor.tagName==='DETAILS'&&!ancestor.hasAttribute('open')&&el!==ancestor.querySelector(':scope > summary:first-of-type'))return false;
      }
      return true;
    };
    const items = () => {
      const scope = modal();
      return [...(scope ?? document).querySelectorAll<HTMLElement>(scope ? controls : menuControls)].filter(visible);
    };
    const primary = (list: HTMLElement[]) => (list.find(e=>e.dataset.primary!==undefined) ?? list[0])?.focus();
    const move = (dx: number, dy: number) => {
      const list = items(), cur = document.activeElement as HTMLElement | null; if (!list.length) return;
      if (!cur || !list.includes(cur)) { primary(list); return; }
      const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2; let best: HTMLElement | null = null, score = Infinity;
      for (const e of list) { if (e === cur) continue; const r = e.getBoundingClientRect(), x = r.left + r.width / 2 - ax, y = r.top + r.height / 2 - ay, along = x * dx + y * dy, off = Math.abs(x * dy) + Math.abs(y * dx); if (along > 4 && along + off * 2.2 < score) { score = along + off * 2.2; best = e; } }
      best?.focus();
    };
    const key = (e: KeyboardEvent) => {
      const scope = modal();
      if(scope?.matches('dialog[open]')&&scope!==keyTarget)return;
      if(scope) {
        const focused = document.activeElement as HTMLElement | null;
        if(e.code==='Tab') {
          const tabStops=[...scope.querySelectorAll<HTMLElement>(controls+', [tabindex]:not([tabindex="-1"])')].filter(el=>visible(el)&&!el.matches(':disabled')&&el.tabIndex>=0);
          const first=tabStops[0],last=tabStops.at(-1);
          if(!focused||!scope.contains(focused)||!tabStops.includes(focused)||(!e.shiftKey&&focused===last)||(e.shiftKey&&focused===first)) {
            e.preventDefault();(e.shiftKey?last:first)?.focus();return;
          }
        }
        if((e.code==='Enter'||e.code==='Space')&&(!focused||!scope.contains(focused))) { e.preventDefault();primary(items());return; }
      }
      // Preserve native slider increments, text selection and select options.
      // Tab still leaves an editor; directional navigation remains on buttons.
      const target=e.target;
      const edits=target instanceof HTMLElement&&(target.isContentEditable||target.matches('textarea,select')||
        (target instanceof HTMLInputElement&&!['checkbox','radio','file','button','submit','reset','image'].includes(target.type)));
      const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.code];
      if (d && !edits && !e.defaultPrevented) { e.preventDefault(); move(d[0]!, d[1]!); }
      if (e.code === 'Escape' && onBack) { e.preventDefault();if(keyScope?.current)e.stopPropagation();onBack(); }
    };
    const padAction=():{identity:string;action:string;horizontal:-1|0|1}|null=>{
      let p:Gamepad|null=null;
      try{p=navigator.getGamepads?.().find(g=>g?.connected)??null;}catch{return null;}
      if(!p)return null;
      const b=(i:number)=>!!p!.buttons[i]?.pressed,x=p.axes[0]??0,y=p.axes[1]??0;
      const action=b(0)?'a':b(1)?'b':b(12)||y<-.6?'u':b(13)||y>.6?'d':b(14)||x<-.6?'l':b(15)||x>.6?'r':'';
      // A has priority over directional menu movement, but a timed drill
      // can still consume the direction from that very same sample.
      const horizontal=x<-.6?-1:x>.6?1:b(14)===b(15)?0:b(14)?-1:1;
      return {identity:`${p.index}:${p.id}`,action,horizontal};
    };
    const adjustRange=(direction:number):boolean=>{
      const el=document.activeElement;
      if(!(el instanceof HTMLInputElement)||el.type!=='range'||!items().includes(el))return false;
      const before=el.value,rtl=getComputedStyle(el).direction==='rtl';
      // Use the native step/min/max semantics, just as a keyboard does.
      try{if((direction>0)!==rtl)el.stepUp();else el.stepDown();}catch{return false;}
      if(el.value!==before){el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));}
      return true;
    };
    // The first sample of a newly joined or replacement controller is a
    // baseline, never a confirmation edge. A held button must be released and
    // pressed again, especially after disconnect has opened a pause menu.
    let raf=0,was=padAction(),repeatAt=Infinity;
    const pad=(at:number)=>{
      raf=requestAnimationFrame(pad);
      const now=padAction();
      // Hold a direction to browse long lists or adjust a slider. Confirm,
      // back, and the baseline of a newly connected controller never repeat.
      if(!now||!was||now.identity!==was.identity)repeatAt=Infinity;
      else{
        const action=now.action,edge=action!==was.action,direction=action==='u'||action==='d'||action==='l'||action==='r';
        if(edge)repeatAt=direction?at+350:Infinity;
        const repeat=direction&&!edge&&at>=repeatAt;
        if(repeat)repeatAt=at+120; // a stalled frame advances once, never bursts through several controls
        if(!edge&&!repeat){was=now;return;}
        const scope=modal(),native=scope?.matches('dialog[open]')?scope:null;
        if((native&&native!==keyTarget)||(!native&&nativeDialogPadFrame===at)){
          // Keep the held-button baseline current while the child owns the
          // input; returning to the parent requires a fresh press.
          repeatAt=Infinity;was=now;return;
        }
        if(native&&action)nativeDialogPadFrame=at;
        if(action==='a'&&(!scope||scope===keyTarget)&&onPadConfirm?.(now.horizontal)){
          repeatAt=Infinity;was=now;return;
        }
        if(action==='a'){
          const list=items(),focused=document.activeElement as HTMLElement|null;
          if(focused&&list.includes(focused))focused.click();else primary(list);
        }
        if(action==='b')onBack?.();if(action==='u')move(0,-1);if(action==='d')move(0,1);if(action==='l'&&!adjustRange(-1))move(-1,0);if(action==='r'&&!adjustRange(1))move(1,0);
      }
      was=now;
    };
    // Native dialogs deliberately stop key bubbling to gameplay. Listen on
    // their own element, before the React handler stops propagation.
    const keyTarget=keyScope?.current??window,keyListener=key as EventListener;
    keyTarget.addEventListener('keydown',keyListener);raf=requestAnimationFrame(pad);
    return()=>{keyTarget.removeEventListener('keydown',keyListener);cancelAnimationFrame(raf);};
  },[active,onBack,keyScope,onPadConfirm]);
}
