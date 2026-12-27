import type { Foot, Shot, Technique, Vec2 } from '../core/types';
import { idleInput, type Input } from '../core/session';
import { directionShot, readDrag, readFlick, type PathPoint, type Sight } from './flick';
import { rumbleGamepad } from './rumble';
import { cursorDive, directionDive, KEY_DIVES, swipeDive, SWIPE_START, SWIPE_SURE } from './mapping';

type Role = 'shooter' | 'keeper' | 'none';
type ChargeSource = 'Space'|'Enter'|'gamepad';
const pointerDevice=(): 'mouse'|'touch'=>typeof matchMedia==='function'&&matchMedia('(pointer: fine)').matches?'mouse':'touch';
const padIdentity=(pad:Gamepad|null):string|null=>pad&&Number.isInteger(pad.index)?`${pad.index}:${pad.id}`:null;
type Ev = { at: number; type: 'start' } | { at: number; type: 'stay' } | { at: number; type: 'shot'; shot: Shot } | { at: number; type: 'dive'; target: Vec2 } | { at: number; type: 'feint'; dir: -1 | 1 } | { at: number; type: 'look'; dir: -1 | 1 };
/** What the hands did since the last step. Whether the moment is right for it is decided in `intent.ts`. */
export interface Asked extends Input { /** a tap by the keeper: hold the middle */ stay: boolean }
/** One finger (or the mouse button) from the first contact to the last. */
interface Touch {
  id: number; at: number;
  /** where the present swipe began, and when: a finger that rests starts again from there */
  from: Vec2; since: number;
  last: { x: number; y: number; t: number; vx: number; vy: number }; path: PathPoint[];
  /** it began on a button: only a swipe is ours, a tap belongs to the button */
  on: boolean; feint: -1 | 0 | 1;
  /** it was down before this kick opened: a swipe counts, letting go does not */
  old: boolean;
  /** this swipe was already used */
  spent: boolean;
  /** it began after the first step of the run-up */
  running: boolean;
}
const ARROWS: Readonly<Record<string, readonly [number, number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
const WASD: Readonly<Record<string, readonly [number, number]>> = { KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, 1], KeyS: [0, -1] };

/**
 * Collects raw events with their hardware timestamps; the simulation asks for the input that was true
 * at each 1/120 s step, so a late frame never shifts the moment of a release or a dive.
 */
export class InputHub {
  role: Role = 'none';
  sensitivity = 1;
  foot: Foot = 'right';
  /** the kind of kick used with keys and gamepads; a flick chooses its own */
  kind: Technique = 'inside';
  /** last pointer kind, so the UI can show matching help */
  device: 'touch' | 'mouse' | 'keyboard' | 'gamepad' = pointerDevice();
  cursor: Vec2 | null = null;
  /** finger path being drawn on the HUD, CSS pixels */
  swipe: PathPoint[] = [];
  onSkip: (() => void) | null = null;
  /** Interactive result menus handle confirm keys themselves; stage taps remain unchanged. */
  menuOwnsSkip: () => boolean = () => false;
  onPause: (() => void) | null = null;
  /** An actively used controller vanished or was replaced during gameplay. */
  onGamepadLost: (() => void) | null = null;
  /** direct choice (index) or a step through the list of kicks */
  onKick: ((index: number | null, step: number) => void) | null = null;

  /** where ball and goal are on the screen, for lines drawn from one to the other */
  sight: (() => Sight) | null = null;
  /** While true only lifting the finger ends a flick; otherwise resting it does as well. */
  patient = false;

  private events: Ev[] = []; private started = false; private held: {at:number;source:ChargeSource}|null = null;
  private touch: Touch | null = null; private stick: readonly [number, number] = [0, 0]; private open = false; private paused = false; private guide=false;
  private padIdentity:string|null=null;
  private padPresent = false; private padEverSeen = false; private padWas = false; private padStart = false; private padSide = 0; private wheel = 0;
  private readonly keys = new Set<string>();
  private readonly guideKeys=new Set<string>();
  private readonly off: (() => void)[] = [];
  private w = 1; private h = 1;

  constructor(private readonly el: HTMLElement) {
    const on = <K extends keyof HTMLElementEventMap>(t: EventTarget, n: K, f: (e: HTMLElementEventMap[K]) => void) => { t.addEventListener(n, f as EventListener, { passive: false }); this.off.push(() => t.removeEventListener(n, f as EventListener)); };
    // Swipes may begin on the buttons of the HUD as well, so everything after the first contact is heard on the window.
    on(window, 'pointerdown', (e) => this.down(e)); on(window, 'pointermove', (e) => this.move(e)); on(window, 'pointerup', (e) => this.up(e)); on(window, 'pointercancel', (e) => this.cancelPointer(e.pointerId)); on(window, 'lostpointercapture', (e) => this.cancelPointer(e.pointerId));
    on(el, 'contextmenu', (e) => e.preventDefault());
    on(el, 'wheel', (e) => { e.preventDefault(); this.wheel += (e as WheelEvent).deltaY; if (Math.abs(this.wheel) > 40) { if (this.enabled && !this.suspended && this.role === 'shooter') this.onKick?.(null, Math.sign(this.wheel)); this.wheel = 0; } });
    on(window, 'keydown', (e) => this.key(e, true)); on(window, 'keyup', (e) => this.key(e, false));
    on(window, 'blur', () => this.interrupt());
    const hidden = () => { if (document.hidden) this.interrupt(); };
    document.addEventListener('visibilitychange', hidden); this.off.push(() => document.removeEventListener('visibilitychange', hidden));
  }
  dispose(): void { this.off.forEach((f) => f()); }
  /** Only the controller that the gameplay polls, and only while it owns input. */
  rumble(ms:number):void { if(this.device==='gamepad'&&!this.suspended)rumbleGamepad(pads(),ms); }

  /** New kick: forget everything that happened before it. A finger that is still down may swipe in the new one. */
  reset(role: Role): void {
    this.role = role; this.guide=false; this.events = []; this.started = false; this.held = null; this.stick = [0, 0]; this.swipe = []; this.patient = false; this.renew();
  }
  get enabled(): boolean { return this.open; }
  set enabled(v: boolean) { if (v && !this.open) this.renew(); this.open = v; }
  /** A pause menu owns the controls, even in an online match that keeps ticking. */
  get suspended(): boolean { return this.paused||this.guide; }
  /** The swipe-help sheet owns input without pausing an online match or fighting the frame's pause flag. */
  get guideOpen():boolean{return this.guide;}
  set guideOpen(v:boolean){
    if(v===this.guide)return;
    if(v){for(const key of this.keys)this.guideKeys.add(key);}
    this.guide=v;this.interrupt();
  }
  set suspended(v: boolean) {
    if (v === this.paused) return;
    this.paused = v; this.interrupt();
  }
  /** Cancel uncommitted gestures on focus loss, not a shot or dive already queued before it. */
  private interrupt(): void {
    const g = this.touch; this.touch = null; this.swipe = []; this.cursor = null;
    if (g) try { if (this.el.hasPointerCapture(g.id)) this.el.releasePointerCapture(g.id); } catch { /* capture may be gone */ }
    this.keys.clear(); this.held = null; this.stick = [0, 0]; this.wheel = 0;
    const pad = pads(); this.syncPad(pad);
  }
  private padReplaced(pad:Gamepad|null):boolean {
    const identity=padIdentity(pad);
    return this.padPresent&&(!pad||(this.padIdentity!==null&&identity!==null&&identity!==this.padIdentity));
  }
  /** Take the current button state without treating it as a gameplay edge. */
  private syncPad(pad: Gamepad | null): void {
    if(this.padReplaced(pad)){
      this.stick=[0,0];if(this.held?.source==='gamepad')this.held=null;
      if(this.device==='gamepad')this.device=pointerDevice();
    }
    this.padPresent=!!pad;this.padEverSeen ||= !!pad;this.padIdentity=padIdentity(pad);
    if(!pad){this.stick=[0,0];if(this.held?.source==='gamepad')this.held=null;}
    this.padWas = !!pad?.buttons[0]?.pressed || (pad?.buttons[7]?.value ?? 0) > 0.4;
    this.padStart = !!pad?.buttons[9]?.pressed;
    this.padSide = (pad?.buttons[5]?.pressed ? 1 : 0) - (pad?.buttons[4]?.pressed ? 1 : 0);
  }
  private renew(): void {
    const g = this.touch; if (!g) return; const { x, y, t } = g.last;
    g.from = { x, y }; g.since = t; g.path = [{ x, y, t }]; g.old = true; g.spent = g.running = false; if (!g.on) this.swipe = g.path;
  }
  /** a finger is on the screen */
  get touching(): boolean { return this.touch !== null && !this.touch.on; }
  /** a finger is drawing right now */
  get drawing(): boolean { return !!this.touch && !this.touch.spent && moved(this.touch) > TAP; }

  private get short(): number { return Math.min(this.w, this.h); }
  /** A changed coordinate system invalidates an unfinished pointer gesture,
   * not a shot/dive already queued or a keyboard/gamepad charge. */
  resize(w:number,h:number):void {
    const width=Math.max(1,w),height=Math.max(1,h);
    if(Math.abs(width-this.w)>1||Math.abs(height-this.h)>1){
      if(this.touch)this.cancelPointer(this.touch.id);
      this.cursor=null;
    }
    this.w=width;this.h=height;
  }
  private bounds(): DOMRect {const r=this.el.getBoundingClientRect();this.resize(r.width,r.height);return r;}
  private local(e: PointerEvent,r=this.bounds()): Vec2 { return { x: e.clientX - r.left, y: e.clientY - r.top }; }

  private down(e: PointerEvent): void {
    if (this.suspended) return;
    const target = e.target instanceof Element ? e.target : null, stage = !!target && this.el.contains(target), button = stage ? null : target?.closest<HTMLElement>('[data-swipe]') ?? null;
    if (!stage && !button) return;
    this.device = e.pointerType === 'mouse' ? 'mouse' : 'touch';
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const p = this.local(e), t = e.timeStamp, now = this.touch;
    // Another finger takes over, unless this one is in the middle of a swipe. So a resting thumb never blocks the other hand.
    if (now && now.id !== e.pointerId && t - now.last.t < BUSY && moved(now) > TAP && !now.spent) return;
    const g: Touch = { id: e.pointerId, at: t, from: p, since: t, last: { ...p, t, vx: 0, vy: 0 }, path: [{ ...p, t }], on: !!button, feint: (Number(button?.dataset.feint) || 0) as Touch['feint'], old: !this.enabled, spent: false, running: this.started };
    this.touch = g;
    if (!this.enabled) { if (stage) this.onSkip?.(); return; }
    if (stage) { e.preventDefault(); try { this.el.setPointerCapture(e.pointerId); } catch { /* synthetic events */ } this.swipe = g.path; }
    if (this.role === 'keeper' && this.device === 'mouse' && !g.on) { g.spent = true; this.dive(cursorDive(p.x / this.w, p.y / this.h), t); }
  }

  private move(e: PointerEvent): void {
    if (this.suspended) return;
    let rect: DOMRect|undefined;
    if (e.pointerType === 'mouse' && this.enabled) { this.device = 'mouse'; rect=this.bounds();this.cursor = this.local(e,rect); if (this.role !== 'shooter') return; }
    if (e.pointerId !== this.touch?.id) return;
    if (this.enabled) e.preventDefault();
    const list = e.getCoalescedEvents?.() ?? [];
    // Coalesced hardware samples share one synchronous browser event. Read layout
    // once, preserve every sample/timestamp, and refresh on the next native event.
    rect??=this.bounds();
    // Geometry can change before the ResizeObserver callback is delivered.
    if(e.pointerId!==this.touch?.id)return;
    for (const c of list.length ? list : [e]) this.touchMove(this.local(c,rect), c.timeStamp);
  }

  private touchMove(p: Vec2, t: number): void {
    const g = this.touch!, was = g.last, dt = Math.max(1, t - was.t), k = Math.min(1, dt / 24);
    if (this.role === 'keeper' && this.rested(g, t)) { g.from = { x: was.x, y: was.y }; g.since = t; g.spent = false; g.path.splice(0, g.path.length, { x: was.x, y: was.y, t }); }
    g.last = { x: p.x, y: p.y, t, vx: was.vx + ((p.x - was.x) / dt - was.vx) * k, vy: was.vy + ((p.y - was.y) / dt - was.vy) * k };
    if (!this.enabled) return;
    if (g.path !== this.swipe && moved(g) > TAP) this.swipe = g.path;
    if (!g.spent || this.role === 'keeper') g.path.push({ ...p, t });
    if (this.role !== 'keeper' || g.spent || this.device === 'mouse') return;
    // A few samples more than the first jerk of the finger: they say much better where it goes.
    const far = moved(g); if (far > this.short * SWIPE_START && (t - g.since >= SETTLE || far > this.short * SWIPE_SURE)) this.throwSelf(g, t);
  }
  /** The finger lay still until now, so this is the start of something new. */
  private rested(g: Touch, t: number): boolean {
    if (t - g.last.t > REST / 2) return true;
    let i = g.path.length - 1; while (i >= 0 && g.path[i]!.t > t - REST) i--;
    const old = g.path[i]; return !!old && Math.hypot(g.last.x - old.x, g.last.y - old.y) < TAP;
  }
  private throwSelf(g: Touch, t: number): void {
    g.spent = true; this.dive(swipeDive(g.last.x - g.from.x, g.last.y - g.from.y, Math.hypot(g.last.vx, g.last.vy), this.short, this.sensitivity), t);
  }

  /** System cancellation or lost capture cannot commit a swipe or leave its guide on screen. */
  private cancelPointer(id:number):void {
    if(this.touch?.id!==id)return;
    this.touch=null;this.swipe=[];this.cursor=null;
  }

  private up(e: PointerEvent): void {
    const g = this.touch; if (e.pointerId !== g?.id) return;
    const t = e.timeStamp;
    // A fast swipe can end before a move event delivers its final position.
    if (this.enabled && !g.spent) {
      const p = this.local(e);
      if(this.touch!==g)return;
      if (p.x !== g.last.x || p.y !== g.last.y) this.touchMove(p, t);
    }
    this.touch = null;
    if (!this.enabled || g.spent) return;
    if (this.role === 'keeper') {
      // The whole swipe may have happened between two frames.
      if (moved(g) > this.short * SWIPE_START * 0.7) this.throwSelf(g, t);
      else if (g.feint) this.feint(g.feint, t);
      else if (!g.on && !g.old) this.enqueue({ at: t, type: 'stay' });
    }
    if (this.role === 'shooter') {
      const shot = this.read(g.path);
      if (shot) { g.spent = true; this.begin(t); this.enqueue({ at: t, type: 'shot', shot }); }
      else if (g.on || g.old) return;
      else if (!this.started) this.begin(t);
      // A tap that is no flick, once the run-up has begun: the eyes go to that side.
      else if (g.running && moved(g) < TAP) this.look(g.from.x < this.w / 2 ? -1 : 1, t);
    }
  }

  /** Hardware delivery order can differ from timestamps across pointer,
   * keyboard and gamepad. Keep chronological order without moving already
   * processed steps; normal in-order events remain an O(1) append.
   * Equal timestamps preserve arrival order (including start before shot). */
  private enqueue(event:Ev):void {
    const queue=this.events;
    if(!queue.length||queue[queue.length-1]!.at<=event.at){queue.push(event);return;}
    let lo=0,hi=queue.length;
    while(lo<hi){const mid=(lo+hi)>>>1;if(queue[mid]!.at<=event.at)lo=mid+1;else hi=mid;}
    queue.splice(lo,0,event);
  }

  private begin(at: number): void { if (!this.started) { this.started = true; this.enqueue({ at, type: 'start' }); } }
  private read(path: readonly PathPoint[]): Shot | null { const sight = this.sight?.() ?? null; return readFlick(path, this.short, this.sensitivity, this.foot, sight) ?? (this.patient ? readDrag(path, this.short, this.sensitivity, sight) : null); }
  /** The kick that would come from lifting the finger now. */
  preview(): Shot | null { return this.role === 'shooter' && this.touch && !this.touch.spent && moved(this.touch) > TAP ? this.read(this.touch.path) : null; }
  look(side: -1 | 1, at = performance.now()): void { if (this.enabled && !this.suspended && this.role === 'shooter') this.enqueue({ at, type: 'look', dir: side }); }
  /** The button is let go: direction keys or stick say where, the time it was held says how hard. */
  private keyShot(at: number): Shot | null {
    if (this.held === null) return null;
    const [x, y] = this.held.source === 'gamepad' ? this.stick : this.direction(ARROWS, WASD);
    return directionShot(x, y, Math.max(0, at - this.held.at) / 1000, this.kind);
  }
  private button(down: boolean, at: number, source:ChargeSource): void {
    if(down){if(!this.started)this.begin(at);else if(!this.held)this.held={at,source};return;}
    if(this.held?.source!==source)return;
    const shot=this.keyShot(at);this.held=null;if(shot)this.enqueue({at,type:'shot',shot});
  }
  private dive(target: Vec2, at: number): void { this.enqueue({ at, type: 'dive', target }); }

  /** Fake step towards a side of the screen (-1 left, 1 right). */
  feint(side: -1 | 1, at = performance.now()): void {
    if (this.enabled && !this.suspended && this.role === 'keeper') this.enqueue({ at, type: 'feint', dir: side === 1 ? -1 : 1 });
  }
  /** Kick selection and fake steps. True when the key was one of them. */
  private extra(e: KeyboardEvent, down: boolean): boolean {
    const n = /^(?:Digit|Numpad)([1-7])$/.exec(e.code);
    if (this.role === 'shooter' && n) { if (down && !e.repeat) { this.device = 'keyboard'; this.onKick?.(Number(n[1]) - 1, 0); } return true; }
    if (e.code === 'KeyZ' || e.code === 'KeyC') { if (down && !e.repeat) { const s = e.code === 'KeyZ' ? -1 : 1; this.device = 'keyboard'; if (this.role === 'keeper') this.feint(s, e.timeStamp); else if (this.started) this.look(s, e.timeStamp); } return true; }
    return false;
  }

  private key(e: KeyboardEvent, down: boolean): void {
    // Enter may close the guide on keydown; its later keyup still belongs to
    // the guide, not to gameplay or the gameplay device selector.
    if(this.guide){if(down)this.guideKeys.add(e.code);else this.guideKeys.delete(e.code);return;}
    if(!down&&this.guideKeys.delete(e.code)){this.keys.delete(e.code);return;}
    if(down&&!e.repeat)this.guideKeys.delete(e.code);
    if (e.code === 'Escape' && down) { if (!e.repeat&&!this.guide) this.onPause?.(); return; }
    // Releases must clear held controls even during an introduction or a menu.
    if (!down) {
      this.keys.delete(e.code);
      if ((!this.enabled || this.suspended) && (e.code === 'Space' || e.code === 'Enter') && this.held?.source===e.code) this.held = null;
    }
    if (this.suspended) return;
    // Native interactive controls must receive their normal keyboard action.
    // In particular, a focused <summary> is a disclosure button rather than a
    // request to skip the game introduction.
    if (e.target instanceof HTMLElement && e.target.closest('button,input,select,textarea,a[href],details > summary:first-of-type') && !this.enabled) return;
    if (this.enabled && this.extra(e, down)) { e.preventDefault(); return; }
    const strike = e.code === 'Space' || e.code === 'Enter';
    if (!strike && !(e.code in ARROWS) && !(e.code in KEY_DIVES)) return;
    if (!this.enabled) { if (!this.menuOwnsSkip() && down && !e.repeat && strike && this.onSkip) { e.preventDefault(); this.onSkip(); } return; }
    e.preventDefault(); this.device = 'keyboard';
    if (e.repeat) return;
    if (down) this.keys.add(e.code); else this.keys.delete(e.code);
    if (this.role === 'shooter' && strike) this.button(down, e.timeStamp,e.code as 'Space'|'Enter');
    if (this.role === 'keeper' && down) {
      const q = KEY_DIVES[e.code];
      if (q) this.dive(directionDive(q[0], q[1]), e.timeStamp);
      else if (strike) { const [x, y] = this.direction(ARROWS); this.dive(directionDive(x, y), e.timeStamp); }
    }
  }

  private direction(...maps: Readonly<Record<string, readonly [number, number]>>[]): [number, number] {
    let x = 0, y = 0; for (const m of maps) for (const k of this.keys) { const d = m[k]; if (d) { x += d[0]; y += d[1]; } }
    return [Math.sign(x), Math.sign(y)];
  }

  /** Once per frame: the gamepad, a finger that waits on the screen, and one that stopped without being lifted. */
  poll(now: number): void {
    if (this.suspended) {
      const pad = pads(), wasStart = this.padStart, fresh=(this.padPresent||!this.padEverSeen)&&!this.padReplaced(pad); this.syncPad(pad);
      if (fresh && this.padStart && !wasStart&&!this.guide) this.onPause?.();
      return;
    }
    if (!this.enabled) { this.padSkip(); return; }
    const g = this.touch;
    if (this.role === 'shooter' && g && !g.spent && !g.on) {
      if (!this.started && !g.old && now - g.at > HOLD && moved(g) < TAP) this.begin(now);
      else if (!this.patient && now - g.last.t > FINISHED && moved(g) > this.short * 0.2) { const shot = this.read(g.path); if (shot) { g.spent = true; this.begin(now); this.enqueue({ at: now, type: 'shot', shot }); } }
    }
    const pad = pads();
    if(this.padReplaced(pad)){
      const active=this.device==='gamepad';
      this.syncPad(pad);
      if(active)this.onGamepadLost?.();
      return;
    }
    if (!pad) return;
    if (pad) {
      if(!this.padPresent){if(this.padEverSeen)this.syncPad(pad);else{this.padPresent=true;this.padEverSeen=true;this.padIdentity=padIdentity(pad);}}
      let px=dead(pad.axes[0]??0),py=-dead(pad.axes[1]??0);
      // Compact controllers may have only a D-pad. Keep analogue aiming when
      // it is deflected; otherwise use the standard directional buttons.
      if(px===0&&py===0){
        px=Number(!!pad.buttons[15]?.pressed)-Number(!!pad.buttons[14]?.pressed);
        py=Number(!!pad.buttons[12]?.pressed)-Number(!!pad.buttons[13]?.pressed);
      }
      const a = !!pad.buttons[0]?.pressed || (pad.buttons[7]?.value ?? 0) > 0.4;
      if (px || py || a) this.device = 'gamepad';
      this.stick = [px, py];
      if (a !== this.padWas) { this.padWas = a; if (this.role === 'shooter') this.button(a, now,'gamepad'); else if (this.role === 'keeper' && a) this.dive(directionDive(px, py), now); }
      const side = (pad.buttons[5]?.pressed ? 1 : 0) - (pad.buttons[4]?.pressed ? 1 : 0);
      if (side && side !== this.padSide) { this.device = 'gamepad'; if (this.role === 'shooter') { if (this.started) this.look(side > 0 ? 1 : -1, now); else this.onKick?.(null, side); } else this.feint(side > 0 ? 1 : -1, now); }
      this.padSide = side;
      const st = !!pad.buttons[9]?.pressed; if (st && !this.padStart) this.onPause?.(); this.padStart = st;
    }
  }
  private padSkip():void {
    const pad=pads(),was=this.padWas,wasStart=this.padStart,present=(this.padPresent||!this.padEverSeen)&&!this.padReplaced(pad);
    this.syncPad(pad);
    if(present&&this.padStart&&!wasStart){this.onPause?.();return;}
    if(present&&pad?.buttons[0]?.pressed&&!was&&!this.menuOwnsSkip())this.onSkip?.();
  }

  /** The input that was valid at wall-clock time `at` (same clock as event.timeStamp). */
  sample(at: number): Asked {
    const out: Asked = { ...idleInput(), stay: false };
    if (this.role === 'shooter') out.pending = () => this.keyShot(at) ?? this.preview();
    while (this.events.length && this.events[0]!.at <= at) {
      const e = this.events.shift()!;
      if (e.type === 'dive') { out.dive ??= e.target; continue; }
      if (e.type === 'stay') { out.stay = true; continue; }
      if (e.type === 'feint') { out.feint = e.dir; continue; }
      if (e.type === 'look') { out.look = e.dir; continue; }
      if (e.type === 'start') { out.start = true; continue; }
      out.shot = e.shot; break;
    }
    return out;
  }
}
const moved = (g: Touch): number => Math.hypot(g.last.x - g.from.x, g.last.y - g.from.y);
/** CSS pixels: a finger that moves less was only put down */
const TAP = 12;
/** ms: held this long without moving, the finger starts the run-up and can flick later */
const HOLD = 220;
/** ms: how long a swipe is watched before it becomes a dive, unless it is long enough to be sure */
const SETTLE = 28;
/** ms without real movement after which a finger starts afresh; and since its last movement, for being in the middle of one */
const REST = 250, BUSY = 90;
/** a finger resting this long after a flick has finished it, ms */
const FINISHED = 70;
const dead = (v: number) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84);
const pads = (): Gamepad | null => { try { return navigator.getGamepads?.().find((p) => p?.connected) ?? null; } catch { return null; } };
