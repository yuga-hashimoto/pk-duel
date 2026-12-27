// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach,beforeEach,describe,expect,it,vi } from 'vitest';
import { useMenuNav } from './hooks';

function Menu({behind,resume,quit,modal=true,disclosure=false,editor=false}:{behind:()=>void;resume:()=>void;quit:()=>void;modal?:boolean;disclosure?:boolean;editor?:boolean}) {
  useMenuNav(true);
  return <><div data-menu><button id="behind" onClick={behind}>Behind</button></div>
    <div data-menu data-menu-modal={modal?'':undefined}><button id="resume" data-primary onClick={resume}>Resume</button>{disclosure&&<details id="disclosure"><summary id="summary">Scout</summary><button id="hidden">Rival</button></details>}{editor&&<><input id="range" type="range"/><input id="search" type="search"/><textarea id="copy" readOnly value="score"/></>}<button id="quit" onClick={quit}>Quit</button></div></>;
}

describe('menu navigation',()=>{
  let root:Root,host:HTMLDivElement,raf:FrameRequestCallback|null,pressed:boolean,connected:boolean,padIndex:number;
  const behind=vi.fn(),resume=vi.fn(),quit=vi.fn();
  const button=(id:string)=>host.querySelector<HTMLButtonElement>('#'+id)!;
  const key=(code:string,shiftKey=false)=>{const e=new KeyboardEvent('keydown',{code,key:code,shiftKey,bubbles:true,cancelable:true});document.activeElement!.dispatchEvent(e);return e;};
  const frame=()=>{const next=raf;raf=null;act(()=>next?.(10));};
  const render=(modal=true,disclosure=false,editor=false)=>act(()=>root.render(<Menu {...{behind,resume,quit,modal,disclosure,editor}}/>));
  beforeEach(()=>{
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);vi.clearAllMocks();pressed=false;connected=true;padIndex=0;raf=null;
    vi.stubGlobal('requestAnimationFrame',(f:FrameRequestCallback)=>{raf=f;return 1;});
    vi.stubGlobal('cancelAnimationFrame',()=>{raf=null;});
    vi.stubGlobal('navigator',{getGamepads:()=>connected?[{connected:true,index:padIndex,id:'controller-'+padIndex,buttons:[{pressed}],axes:[0,0]}]:[]});
    vi.spyOn(HTMLElement.prototype,'offsetParent','get').mockReturnValue(document.body);
    vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockImplementation(function(this:HTMLElement){
      const y=this.id==='behind'?0:this.id==='resume'?100:this.id==='summary'?150:this.id==='hidden'?175:200;return new DOMRect(0,y,60,30);
    });
    host=document.createElement('div');document.body.append(host);root=createRoot(host);
  });
  afterEach(()=>{act(()=>root.unmount());host.remove();vi.restoreAllMocks();vi.unstubAllGlobals();});
  it('does not move keyboard focus to controls behind a modal',()=>{
    render();button('resume').focus();key('ArrowUp');expect(document.activeElement).toBe(button('resume'));
    key('ArrowDown');expect(document.activeElement).toBe(button('quit'));
  });
  it('cycles tab focus within modal controls',()=>{
    render();button('quit').focus();expect(key('Tab').defaultPrevented).toBe(true);expect(document.activeElement).toBe(button('resume'));
    expect(key('Tab',true).defaultPrevented).toBe(true);expect(document.activeElement).toBe(button('quit'));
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
