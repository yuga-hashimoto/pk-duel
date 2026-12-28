// @vitest-environment jsdom
import { act,useRef,useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach,beforeEach,describe,expect,it,vi } from 'vitest';
import { useMenuNav } from './hooks';

function Menu({behind,resume,quit,modal=true,disclosure=false,editor=false,padConfirm}:{behind:()=>void;resume:()=>void;quit:()=>void;modal?:boolean;disclosure?:boolean;editor?:boolean;padConfirm?:(aim:-1|0|1)=>boolean}) {
  useMenuNav(true,undefined,undefined,padConfirm);const [volume,setVolume]=useState(.5);
  return <><div data-menu><button id="behind" onClick={behind}>Behind</button></div>
    <div data-menu data-menu-modal={modal?'':undefined}><button id="resume" data-primary onClick={resume}>Resume</button>{disclosure&&<details id="disclosure"><summary id="summary">Scout</summary><button id="hidden">Rival</button></details>}{editor&&<><input id="range" type="range" min={0} max={1} step={.05} value={volume} onChange={e=>setVolume(Number(e.target.value))}/><output id="volume">{volume}</output><input id="search" type="search"/><textarea id="copy" readOnly value="score"/></>}<button id="quit" onClick={quit}>Quit</button></div></>;
}

function NativeDialog({close,save=()=>{}}:{close:()=>void;save?:()=>void}){
  const ref=useRef<HTMLDialogElement>(null);
  useMenuNav(true,close,ref);
  return <dialog ref={ref} open data-menu data-menu-modal onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();close();}}}>
    <button id="resume" onClick={close}>Close</button><button id="quit" onClick={save}>Save</button>
  </dialog>;
}
function NestedMenu({close,save,back}:{close:()=>void;save:()=>void;back:()=>void}){
  const [open,setOpen]=useState(true);
  useMenuNav(true,back);
  return <div data-menu><button id="behind" onClick={back}>Back</button>{open&&<NativeDialog close={()=>{setOpen(false);close();}} save={save}/>}</div>;
}

describe('menu navigation',()=>{
  let root:Root,host:HTMLDivElement,rafs:Map<number,FrameRequestCallback>,rafId:number,clockBase=0,frameTime=0,pressed:boolean,padBack:boolean,connected:boolean,padIndex:number,padX:number,padY:number,padLeft:boolean,padRight:boolean;
  const behind=vi.fn(),resume=vi.fn(),quit=vi.fn();
  const button=(id:string)=>host.querySelector<HTMLButtonElement>('#'+id)!;
  const key=(code:string,shiftKey=false)=>{const e=new KeyboardEvent('keydown',{code,key:code,shiftKey,bubbles:true,cancelable:true});document.activeElement!.dispatchEvent(e);return e;};
  const frame=(at=frameTime+16)=>{frameTime=at;const next=[...rafs.values()];rafs.clear();act(()=>next.forEach(f=>f(clockBase+at)));};
  const render=(modal=true,disclosure=false,editor=false)=>act(()=>root.render(<Menu {...{behind,resume,quit,modal,disclosure,editor}}/>));
  beforeEach(()=>{
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);vi.clearAllMocks();pressed=false;connected=true;padIndex=0;padX=0;padY=0;padBack=false;padLeft=false;padRight=false;rafs=new Map();rafId=0;clockBase+=10000;frameTime=0;
    vi.stubGlobal('requestAnimationFrame',(f:FrameRequestCallback)=>{rafs.set(++rafId,f);return rafId;});
    vi.stubGlobal('cancelAnimationFrame',(id:number)=>{rafs.delete(id);});
    vi.stubGlobal('navigator',{getGamepads:()=>connected?[{connected:true,index:padIndex,id:'controller-'+padIndex,buttons:Array.from({length:16},(_,i)=>({pressed:i===0?pressed:i===1?padBack:i===14?padLeft:i===15?padRight:false})),axes:[padX,padY]}]:[]});
    vi.spyOn(HTMLElement.prototype,'offsetParent','get').mockReturnValue(document.body);
    vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockImplementation(function(this:HTMLElement){
      const y=this.id==='behind'?0:this.id==='resume'?100:this.id==='summary'?150:this.id==='hidden'?175:this.id==='range'?170:this.id==='search'?180:this.id==='copy'?190:200;return new DOMRect(0,y,60,30);
    });
    host=document.createElement('div');document.body.append(host);root=createRoot(host);
  });
  afterEach(()=>{act(()=>root.unmount());host.remove();vi.restoreAllMocks();vi.unstubAllGlobals();});
  it('navigates native dialog controls locally while preventing keys from reaching gameplay',()=>{
    const close=vi.fn(),game=vi.fn();
    act(()=>root.render(<NativeDialog close={close}/>));
    window.addEventListener('keydown',game);
    try{
      button('resume').focus();key('ArrowDown');expect(document.activeElement).toBe(button('quit'));
      key('ArrowUp');expect(document.activeElement).toBe(button('resume'));
      key('Escape');expect(close).toHaveBeenCalledOnce();expect(game).not.toHaveBeenCalled();
    }finally{window.removeEventListener('keydown',game);}
  });
  it('a scoped native dialog alone handles gamepad confirm and back, then releases navigation to the parent',()=>{
    const close=vi.fn(),save=vi.fn(),back=vi.fn();
    act(()=>root.render(<NestedMenu {...{close,save,back}}/>));
    button('quit').focus();pressed=true;frame();
    expect(save).toHaveBeenCalledOnce();
    pressed=false;frame();padBack=true;frame();
    expect(close).toHaveBeenCalledOnce();expect(back).not.toHaveBeenCalled();
    expect(host.querySelector('dialog')).toBeNull();
    frame();expect(back).not.toHaveBeenCalled();
    padBack=false;frame();padBack=true;frame();expect(back).toHaveBeenCalledOnce();
  });
  it('does not move keyboard focus to controls behind a modal',()=>{
    render();button('resume').focus();key('ArrowUp');expect(document.activeElement).toBe(button('resume'));
    key('ArrowDown');expect(document.activeElement).toBe(button('quit'));
  });
  it('cycles tab focus within modal controls',()=>{
    render();button('quit').focus();expect(key('Tab').defaultPrevented).toBe(true);expect(document.activeElement).toBe(button('resume'));
    expect(key('Tab',true).defaultPrevented).toBe(true);expect(document.activeElement).toBe(button('quit'));
  });
  it('uses the same gamepad sample for directional confirm only when a screen consumes it',()=>{
    const padConfirm=vi.fn((aim:-1|0|1)=>aim!==0);
    act(()=>root.render(<Menu {...{behind,resume,quit,modal:false,padConfirm}}/>));button('resume').focus();
    // A and the stick change in one frame: focus cannot move first.
    padX=-.9;pressed=true;frame();expect(padConfirm).toHaveBeenCalledExactlyOnceWith(-1);expect(resume).not.toHaveBeenCalled();
    frame();expect(padConfirm).toHaveBeenCalledTimes(1);
    pressed=false;padX=0;frame();padRight=true;pressed=true;frame();
    expect(padConfirm).toHaveBeenLastCalledWith(1);expect(resume).not.toHaveBeenCalled();
    pressed=false;padRight=false;frame();button('resume').focus();
    pressed=true;frame();expect(padConfirm).toHaveBeenLastCalledWith(0);expect(resume).toHaveBeenCalledOnce();
    // A newly connected held controller cannot deliver a custom confirmation.
    padIndex=1;padX=1;frame();expect(padConfirm).toHaveBeenCalledTimes(3);
  });
  it('does not send a custom directional confirm through a modal',()=>{
    const padConfirm=vi.fn(()=>true);
    act(()=>root.render(<Menu {...{behind,resume,quit,modal:true,padConfirm}}/>));
    button('resume').focus();padX=-1;pressed=true;frame();
    expect(padConfirm).not.toHaveBeenCalled();expect(resume).toHaveBeenCalledOnce();
  });
  it('does not activate a button already held when the menu mounts',()=>{
    pressed=true;render();button('resume').focus();frame();expect(resume).not.toHaveBeenCalled();
    pressed=false;frame();pressed=true;frame();expect(resume).toHaveBeenCalledOnce();
  });
  it('does not click a focused button behind a modal with the gamepad',()=>{
    render();button('behind').focus();pressed=true;frame();expect(behind).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(button('resume'));
    pressed=false;frame();pressed=true;frame();expect(resume).toHaveBeenCalledOnce();
  });
  it('does not resume a paused kick from a held button on controller reconnection',()=>{
    render();button('resume').focus();connected=false;frame();pressed=true;connected=true;frame();
    expect(resume).not.toHaveBeenCalled();pressed=false;frame();pressed=true;frame();expect(resume).toHaveBeenCalledOnce();
  });
  it('does not activate a focused action when a replacement controller is already held',()=>{
    render();button('quit').focus();padIndex=1;pressed=true;frame();expect(quit).not.toHaveBeenCalled();
    pressed=false;frame();pressed=true;frame();expect(quit).toHaveBeenCalledOnce();
  });
  it('waits for a fresh press when the first controller joins an open menu',()=>{
    connected=false;render();button('resume').focus();connected=true;pressed=true;frame();expect(resume).not.toHaveBeenCalled();
    pressed=false;frame();pressed=true;frame();expect(resume).toHaveBeenCalledOnce();
  });
  it('adjusts a focused range with gamepad left/right, keeps focus, and still allows vertical navigation',()=>{
    render(false,false,true);
    const range=host.querySelector<HTMLInputElement>('#range')!;range.focus();
    expect(range.value).toBe('0.5');
    padX=1;frame();expect(range.value).toBe('0.55');expect(host.querySelector('#volume')?.textContent).toBe('0.55');expect(document.activeElement).toBe(range);
    frame();expect(range.value).toBe('0.55');
    padX=0;frame();padX=-1;frame();expect(range.value).toBe('0.5');expect(host.querySelector('#volume')?.textContent).toBe('0.5');expect(document.activeElement).toBe(range);
    padX=0;frame();range.style.direction='rtl';padX=1;frame();expect(range.value).toBe('0.45');
    padX=0;frame();padY=-1;frame();expect(document.activeElement).toBe(button('resume'));
  });
  it('repeats held directions after a delay without repeatedly confirming or jumping after a slow frame',()=>{
    render(false,false,true);
    const range=host.querySelector<HTMLInputElement>('#range')!;range.focus();
    padX=1;frame(100);expect(range.value).toBe('0.55');
    frame(449);expect(range.value).toBe('0.55');
    frame(450);expect(range.value).toBe('0.6');
    frame(451);expect(range.value).toBe('0.6');
    // A slow frame repeats one step rather than replaying missed intervals.
    frame(1500);expect(range.value).toBe('0.65');
    padX=0;frame(1510);frame(2000);expect(range.value).toBe('0.65');
    button('resume').focus();pressed=true;frame(2010);frame(2500);frame(3500);
    expect(resume).toHaveBeenCalledOnce();
  });
  it('does not repeat a direction held during a controller replacement until a new press',()=>{
    render(false,true);button('resume').focus();padIndex=1;padY=1;
    frame(100);frame(700);frame(1500);expect(document.activeElement).toBe(button('resume'));
    padY=0;frame(1510);padY=1;frame(1520);expect(document.activeElement?.id).toBe('summary');
    frame(1870);expect(document.activeElement).toBe(button('quit'));
  });
  it('leaves native slider and text editing arrow keys to the focused control',()=>{
    render(false,false,true);
    for(const id of ['range','search','copy']){
      const editor=host.querySelector<HTMLElement>('#'+id)!;editor.focus();
      for(const code of ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight']){
        expect(key(code).defaultPrevented).toBe(false);expect(document.activeElement).toBe(editor);
      }
    }
    button('resume').focus();expect(key('ArrowUp').defaultPrevented).toBe(true);expect(document.activeElement).toBe(button('behind'));
  });
  it('keeps directional navigation across normal non-modal menus',()=>{
    render(false);button('resume').focus();key('ArrowUp');expect(document.activeElement).toBe(button('behind'));
  });
  it('reaches native disclosure controls via arrows, opens with a gamepad and excludes collapsed children',()=>{
    render(false,true);button('resume').focus();key('ArrowDown');
    const summary=host.querySelector<HTMLElement>('#summary')!, details=host.querySelector<HTMLDetailsElement>('#disclosure')!;
    expect(document.activeElement).toBe(summary);
    key('ArrowDown');expect(document.activeElement).toBe(button('quit'));
    key('ArrowUp');expect(document.activeElement).toBe(summary);
    pressed=true;frame();expect(details.open).toBe(true);
    key('ArrowDown');expect(document.activeElement).toBe(button('hidden'));
    key('ArrowUp');expect(document.activeElement).toBe(summary);
    pressed=false;frame();pressed=true;frame();expect(details.open).toBe(false);
  });

});
