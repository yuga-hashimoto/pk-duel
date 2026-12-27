// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { InputHub } from './hub';

describe('input interruption and pause', () => {
  let stage: HTMLDivElement, hub: InputHub;
  const key = (type: string, code: string, time: number, repeat = false) => {
    const event = new KeyboardEvent(type, { code, repeat, bubbles: true, cancelable: true });
    Object.defineProperty(event, 'timeStamp', { value: time });
    window.dispatchEvent(event);
  };
  const ptr = (type: string, x: number, y: number, time: number) => {
    const event = new PointerEvent(type, { clientX:x, clientY:y, pointerId:1, pointerType:'touch', bubbles:true, cancelable:true });
    Object.defineProperty(event,'timeStamp',{value:time});
    stage.dispatchEvent(event);
  };
  const start = () => { key('keydown','Space',10); key('keyup','Space',20); expect(hub.sample(20).start).toBe(true); };
  beforeEach(() => {
    stage=document.createElement('div'); stage.getBoundingClientRect=()=>new DOMRect(0,0,390,844); document.body.append(stage);
    hub=new InputHub(stage); hub.reset('shooter'); hub.enabled=true;
  });
  afterEach(()=>{hub.dispose();stage.remove();vi.unstubAllGlobals()});

  it('leaves Enter and Space on a focused native disclosure to the browser instead of skipping gameplay',()=>{
    hub.enabled=false;const skip=vi.fn();hub.onSkip=skip;
    const details=document.createElement('details'),summary=document.createElement('summary');
    summary.textContent='Scout';details.append(summary);document.body.append(details);
    try{
      summary.focus();
      for(const code of ['Enter','Space']){
        const e=new KeyboardEvent('keydown',{code,bubbles:true,cancelable:true});
        summary.dispatchEvent(e);
        expect(e.defaultPrevented).toBe(false);
        summary.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true,cancelable:true}));
      }
      expect(skip).not.toHaveBeenCalled();
      expect(hub.sample(100)).toMatchObject({start:false,shot:null,dive:null});
    }finally{details.remove();}
  });

  it('does not delay an earlier timestamped keeper action behind a later event delivered first',()=>{
    hub.reset('keeper');hub.enabled=true;
    key('keydown','KeyD',100); // a newer direct dive is queued first
    hub.feint(-1,40); // a delayed action carries its original hardware timestamp
    const earlier=hub.sample(50);expect(earlier.feint).toBe(1);expect(earlier.dive).toBeNull();
    const later=hub.sample(100);expect(later.feint).toBe(0);expect(later.dive?.x).toBeLessThan(0);
  });
  it('keeps a delayed shooter look in its own step and preserves the later shot',()=>{
    start();key('keydown','ArrowRight',90);key('keydown','Space',100);key('keyup','Space',180);
    hub.look(-1,80);
    expect(hub.sample(90)).toMatchObject({look:-1,shot:null});
    const shot=hub.sample(180);expect(shot.look).toBe(0);expect(shot.shot?.aim.x).toBeGreaterThan(2);
  });
  it('preserves enqueue order for equal timestamps instead of reversing simultaneous direction decisions',()=>{
    hub.reset('keeper');hub.enabled=true;
    key('keydown','KeyA',100);key('keydown','KeyD',100);
    expect(hub.sample(100).dive?.x).toBeGreaterThan(0);
  });

  it('does not remember a direction released while the next kick is disabled',()=>{
    key('keydown','ArrowRight',1); hub.enabled=false; key('keyup','ArrowRight',2);
    hub.enabled=true; start(); key('keydown','Space',100); key('keyup','Space',200);
    expect(hub.sample(201).shot?.aim.x).toBe(0);
  });

  it('cancels a held shot and its direction on focus loss without producing a ghost shot',()=>{
    start(); key('keydown','ArrowRight',90); key('keydown','Space',100);
    expect(hub.sample(110).pending?.()?.aim.x).toBeGreaterThan(2);
    window.dispatchEvent(new Event('blur'));
    expect(hub.sample(120).pending?.()).toBeNull();
    key('keyup','Space',130);
    expect(hub.sample(130).shot).toBeNull();
    key('keydown','Space',200); key('keyup','Space',300);
    expect(hub.sample(300).shot?.aim.x).toBe(0);
  });

  it('does not shoot from a swipe interrupted by a window blur',()=>{
    ptr('pointerdown',180,600,100); ptr('pointermove',250,530,140);
    expect(hub.drawing).toBe(true);
    window.dispatchEvent(new Event('blur'));
    expect(hub.touching).toBe(false);
    ptr('pointerup',280,500,175); expect(hub.sample(180)).toMatchObject({shot:null,start:false});
  });


  it('reads the stage rectangle once per coalesced pointer event and preserves every sample and timestamp',()=>{
    let left=10,top=20;
    const rect=vi.fn(()=>new DOMRect(left,top,390,844));stage.getBoundingClientRect=rect;
    ptr('pointerdown',180,600,100);rect.mockClear();
    const sample=(x:number,y:number,t:number)=>{
      const e=new PointerEvent('pointermove',{pointerId:1,pointerType:'touch',clientX:x,clientY:y,bubbles:true,cancelable:true});
      Object.defineProperty(e,'timeStamp',{value:t});return e;
    };
    const move=sample(220,560,140);
    Object.defineProperty(move,'getCoalescedEvents',{value:()=>[sample(190,590,110),sample(200,580,120),sample(210,570,130),sample(220,560,140)]});
    stage.dispatchEvent(move);
    expect(rect).toHaveBeenCalledTimes(1);
    expect(hub.swipe).toEqual([{x:170,y:580,t:100},{x:180,y:570,t:110},{x:190,y:560,t:120},{x:200,y:550,t:130},{x:210,y:540,t:140}]);
    // A later browser event uses fresh layout rather than a stale cached rectangle.
    left=20;top=30;rect.mockClear();stage.dispatchEvent(sample(230,550,150));
    expect(rect).toHaveBeenCalledTimes(1);expect(hub.swipe.at(-1)).toEqual({x:210,y:520,t:150});
  });


  it('cancels an in-progress swipe across a viewport resize without firing it on release',()=>{
    ptr('pointerdown',180,600,100);ptr('pointermove',250,520,140);
    expect(hub.drawing).toBe(true);
    stage.getBoundingClientRect=()=>new DOMRect(0,0,844,390);
    hub.resize(844,390);
    expect(hub.touching).toBe(false);expect(hub.swipe).toEqual([]);
    ptr('pointerup',530,180,175);
    expect(hub.sample(200)).toMatchObject({start:false,shot:null,dive:null});
    // A new gesture in the new coordinate system still works.
    ptr('pointerdown',420,300,250);ptr('pointermove',500,180,300);ptr('pointerup',540,100,340);
    expect(hub.sample(350).shot).not.toBeNull();
  });

  it('also rejects a gesture that ends after geometry changes before the resize observer fires',()=>{
    ptr('pointerdown',180,600,100);ptr('pointermove',250,520,140);
    stage.getBoundingClientRect=()=>new DOMRect(0,0,844,390);
    ptr('pointerup',530,180,175);
    expect(hub.sample(200)).toMatchObject({start:false,shot:null,dive:null});
    expect(hub.touching).toBe(false);expect(hub.swipe).toEqual([]);
  });

  it('does not erase a committed dive or keyboard charge when the viewport resizes',()=>{
    hub.reset('keeper');hub.enabled=true;
    ptr('pointerdown',180,600,100);ptr('pointermove',340,400,145);
    hub.resize(844,390);
    expect(hub.sample(150).dive).not.toBeNull();ptr('pointerup',350,390,160);
    expect(hub.sample(170).dive).toBeNull();
    hub.reset('shooter');hub.enabled=true;start();key('keydown','ArrowRight',90);key('keydown','Space',100);
    hub.resize(390,844);key('keyup','Space',200);expect(hub.sample(201).shot?.aim.x).toBeGreaterThan(2);
  });

  it('ignores new keyboard and touch gameplay actions while the pause menu is open',()=>{
    start(); hub.suspended=true;
    key('keydown','ArrowRight',100); key('keydown','Space',110); key('keyup','Space',150);
    ptr('pointerdown',180,600,160);ptr('pointerup',260,520,190);
    hub.poll(200); expect(hub.sample(200)).toMatchObject({shot:null,start:false,look:0});
    hub.suspended=false; key('keydown','Space',300);key('keyup','Space',400);
    expect(hub.sample(400).shot?.aim.x).toBe(0);
  });

  it('reserves keyboard, pointer and pad actions for the open kick guide, independently of the pause flag',()=>{
    const pause=vi.fn(),pad={connected:true,axes:[1,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))};
    hub.onPause=pause;vi.stubGlobal('navigator',{getGamepads:()=>[pad]});
    hub.guideOpen=true;hub.suspended=false; // the next controller frame syncs its pause flag
    key('keydown','Enter',10);key('keyup','Enter',20);key('keydown','Escape',30);
    ptr('pointerdown',180,600,40);ptr('pointerup',260,520,70);
    pad.buttons[0]!.pressed=true;pad.buttons[9]!.pressed=true;hub.poll(80);
    expect(hub.sample(80)).toMatchObject({start:false,shot:null});
    expect(pause).not.toHaveBeenCalled();
    hub.suspended=true;hub.guideOpen=false;expect(hub.suspended).toBe(true);
    hub.suspended=false;pad.buttons[0]!.pressed=false;pad.buttons[9]!.pressed=false;hub.poll(100);
    expect(hub.sample(100)).toMatchObject({start:false,shot:null});
    pad.buttons[0]!.pressed=true;hub.poll(130);expect(hub.sample(130).start).toBe(true);
  });

  it('does not switch to gameplay keyboard controls on the release of a guide confirmation',()=>{
    hub.device='touch';hub.guideOpen=true;
    key('keydown','Enter',10);hub.guideOpen=false;key('keyup','Enter',20);
    expect(hub.device).toBe('touch');expect(hub.sample(20).start).toBe(false);
    key('keydown','Enter',50);key('keyup','Enter',60);
    expect(hub.device).toBe('keyboard');expect(hub.sample(60).start).toBe(true);
    hub.device='touch';hub.guideOpen=true;key('keydown','Enter',80);
    hub.reset('shooter');hub.enabled=true;key('keyup','Enter',90);
    expect(hub.device).toBe('touch');expect(hub.sample(90).start).toBe(false);
  });

  it('allows Escape to resume, but a held key does not immediately toggle back',()=>{
    const pause=vi.fn();hub.onPause=pause;hub.suspended=true;
    key('keydown','Escape',10);key('keydown','Escape',30,true);key('keyup','Escape',40);
    expect(pause).toHaveBeenCalledTimes(1);
  });

  it('keeps gamepad A reserved for the menu and does not strike on release after resume',()=>{
    start();
    const pad={connected:true,axes:[1,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))};
    vi.stubGlobal('navigator',{getGamepads:()=>[pad]});const a=pad.buttons[0]!,s=pad.buttons[9]!;
    const pause=vi.fn(()=>{hub.suspended=false});hub.onPause=pause;hub.suspended=true;
    a.pressed=true;hub.poll(100);expect(hub.sample(100).pending?.()).toBeNull();
    s.pressed=true;hub.poll(120);expect(pause).toHaveBeenCalledTimes(1);
    a.pressed=false;s.pressed=false;hub.poll(130);expect(hub.sample(130).shot).toBeNull();
    a.pressed=true;hub.poll(200);a.pressed=false;hub.poll(350);expect(hub.sample(350).shot?.aim.x).toBeGreaterThan(2);
  });
  it('lets the result menu own A and Space without suppressing the next actual skip gesture',()=>{
    const skip=vi.fn(),pause=vi.fn();hub.onSkip=skip;hub.onPause=pause;hub.enabled=false;
    let owns=true;hub.menuOwnsSkip=()=>owns;
    const pad={connected:true,axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))};
    vi.stubGlobal('navigator',{getGamepads:()=>[pad]});
    key('keydown','Space',10);key('keyup','Space',20);
    hub.poll(30);pad.buttons[0]!.pressed=true;hub.poll(40);
    expect(skip).not.toHaveBeenCalled();
    pad.buttons[9]!.pressed=true;hub.poll(50);hub.poll(60);
    expect(pause).toHaveBeenCalledOnce();
    owns=false;hub.poll(70);expect(skip).not.toHaveBeenCalled();
    pad.buttons[0]!.pressed=false;pad.buttons[9]!.pressed=false;hub.poll(80);
    pad.buttons[0]!.pressed=true;hub.poll(90);expect(skip).toHaveBeenCalledOnce();
  });

  it.each(['pointercancel','lostpointercapture'])('clears an interrupted pointer path on %s without creating a shot',type=>{
    ptr('pointerdown',180,600,100);ptr('pointermove',280,480,145);
    expect(hub.drawing).toBe(true);expect(hub.swipe.length).toBeGreaterThan(1);
    ptr(type,280,480,150);
    expect(hub.touching).toBe(false);expect(hub.swipe).toEqual([]);
    hub.poll(250);ptr('pointerup',300,460,260);
    expect(hub.sample(300)).toMatchObject({shot:null,start:false});
  });

  it('cancels disconnected gamepad charge and does not treat an already-held reconnect button as a new press',()=>{
    start();
    const pad={connected:true,axes:[1,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))};
    let connected=true;
    vi.stubGlobal('navigator',{getGamepads:()=>connected?[pad]:[]});
    const a=pad.buttons[0]!;
    hub.poll(100);a.pressed=true;hub.poll(120);
    expect(hub.sample(125).pending?.()?.aim.x).toBeGreaterThan(2);
    connected=false;hub.poll(140);
    expect(hub.sample(145).pending?.()).toBeNull();
    connected=true;hub.poll(150);a.pressed=false;hub.poll(180);
    expect(hub.sample(180).shot).toBeNull();
    a.pressed=true;hub.poll(200);a.pressed=false;hub.poll(320);
    expect(hub.sample(320).shot?.aim.x).toBeGreaterThan(2);
  });

  it('a keyboard charge keeps its own direction and cannot be released by a gamepad button',()=>{
    start();key('keydown','ArrowRight',80);key('keydown','Space',100);
    const pad={connected:true,axes:[-1,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))};
    vi.stubGlobal('navigator',{getGamepads:()=>[pad]});
    hub.poll(110);expect(hub.sample(115).pending?.()?.aim.x).toBeGreaterThan(2);
    pad.buttons[0]!.pressed=true;hub.poll(130);pad.buttons[0]!.pressed=false;hub.poll(150);
    expect(hub.sample(150).shot).toBeNull();
    key('keyup','Space',200);expect(hub.sample(200).shot?.aim.x).toBeGreaterThan(2);
  });

  it('does not dive when a gamepad trigger has been held through an inactive menu',()=>{
    hub.reset('keeper');hub.enabled=false;
    const pad={connected:true,axes:[1,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))};
    pad.buttons[7]!.value=1;
    vi.stubGlobal('navigator',{getGamepads:()=>[pad]});hub.poll(100);
    hub.enabled=true;hub.poll(120);expect(hub.sample(120).dive).toBeNull();
    pad.buttons[7]!.value=0;hub.poll(150);pad.buttons[7]!.value=1;hub.poll(180);
    expect(hub.sample(180).dive).not.toBeNull();
  });

  it('a second keyboard strike key cannot release the first held key',()=>{
    start();key('keydown','ArrowLeft',90);key('keydown','Space',100);
    key('keydown','Enter',120);key('keyup','Enter',140);expect(hub.sample(140).shot).toBeNull();
    key('keyup','Space',200);expect(hub.sample(200).shot?.aim.x).toBeLessThan(-2);
  });

});

describe('active controller disconnect',()=>{
  let hub:InputHub,stage:HTMLDivElement,active:Gamepad[],lost:Mock<()=>void>;
  const pad=(index:number,id:string,pressed=false)=>({connected:true,index,id,axes:[.8,0],buttons:Array.from({length:16},(_,i)=>({pressed:i===0&&pressed,value:0}))}) as unknown as Gamepad;
  beforeEach(()=>{
    stage=document.createElement('div');document.body.append(stage);
    hub=new InputHub(stage);hub.reset('shooter');hub.enabled=true;lost=vi.fn();
    hub.onGamepadLost=lost;active=[pad(0,'main')];vi.stubGlobal('navigator',{getGamepads:()=>active});
  });
  afterEach(()=>{hub.dispose();stage.remove();vi.unstubAllGlobals();});
  it('reports loss once when the actively used pad disappears, and drops its charge',()=>{
    hub.poll(10);expect(hub.device).toBe('gamepad');
    active=[];hub.poll(20);hub.poll(30);
    expect(lost).toHaveBeenCalledTimes(1);expect(hub.device).not.toBe('gamepad');
    expect(hub.sample(30).shot).toBeNull();
  });
  it('does not interrupt someone using another input, or notify from a menu',()=>{
    hub.poll(10);hub.device='keyboard';
    active=[];hub.poll(20);expect(lost).not.toHaveBeenCalled();
    active=[pad(0,'main')];hub.poll(30);hub.device='gamepad';hub.enabled=false;
    active=[];hub.poll(40);expect(lost).not.toHaveBeenCalled();
  });
  it('cancels the old controller charge when a different controller takes its slot, without using a held button',()=>{
    hub.poll(10);active=[pad(0,'main',true)];hub.poll(20);
    active=[pad(1,'spare',true)];hub.poll(30);
    expect(lost).toHaveBeenCalledTimes(1);expect(hub.sample(30).shot).toBeNull();
    active=[pad(1,'spare',false)];hub.poll(40);
    expect(hub.sample(40).shot).toBeNull();
  });
});
