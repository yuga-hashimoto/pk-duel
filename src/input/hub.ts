import type { Foot, Shot, Technique, Vec2 } from '../core/types';
import { idleInput, type Input } from '../core/session';
import { directionShot, readFlick, type PathPoint } from './flick';
import { cursorDive, directionDive, KEY_DIVES, swipeDive, SWIPE_START } from './mapping';

type Role = 'shooter' | 'keeper' | 'none';
type Ev = { at: number; type: 'start' } | { at: number; type: 'shot'; shot: Shot } | { at: number; type: 'dive'; target: Vec2 } | { at: number; type: 'feint'; dir: -1 | 1 } | { at: number; type: 'look'; dir: -1 | 1 };
const ARROWS: Readonly<Record<string, readonly [number, number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
const WASD: Readonly<Record<string, readonly [number, number]>> = { KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, 1], KeyS: [0, -1] };

/**
 * Collects raw events with their hardware timestamps; the simulation asks for the input that was true
 * at each 1/120 s step, so a late frame never shifts the moment of a release or a dive.
 */
export class InputHub {
  role: Role = 'none';
  enabled = false;
  sensitivity = 1;
  foot: Foot = 'right';
  /** the kind of kick used with keys and gamepads; a flick chooses its own */
  kind: Technique = 'inside';
  /** last pointer kind, so the UI can show matching help */
  device: 'touch' | 'mouse' | 'keyboard' | 'gamepad' = typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches ? 'mouse' : 'touch';
  cursor: Vec2 | null = null;
  /** finger path being drawn on the HUD, CSS pixels */
  swipe: PathPoint[] = [];
  onSkip: (() => void) | null = null;
  onPause: (() => void) | null = null;
  /** direct choice (index) or a step through the list of kicks; run-ups only step */
  onKick: ((index: number | null, step: number) => void) | null = null;
  onRunUp: ((step: number) => void) | null = null;

  private events: Ev[] = []; private started = false; private heldFrom: number | null = null;
  private pointer: number | null = null; private from: Vec2 = { x: 0, y: 0 }; private stick: readonly [number, number] = [0, 0]; private flicked = false; /** this touch began after the start */ private running = false;
  private last = { x: 0, y: 0, t: 0, vx: 0, vy: 0 }; private dived = false; private padWas = false; private padStart = false; private padSide = 0; private padUp = 0; private wheel = 0;
  private readonly keys = new Set<string>();
  private readonly off: (() => void)[] = [];
  private w = 1; private h = 1;

  constructor(private readonly el: HTMLElement) {
    const on = <K extends keyof HTMLElementEventMap>(t: EventTarget, n: K, f: (e: HTMLElementEventMap[K]) => void) => { t.addEventListener(n, f as EventListener, { passive: false }); this.off.push(() => t.removeEventListener(n, f as EventListener)); };
    on(el, 'pointerdown', (e) => this.down(e)); on(el, 'pointermove', (e) => this.move(e)); on(el, 'pointerup', (e) => this.up(e, false)); on(el, 'pointercancel', (e) => this.up(e, true));
    on(el, 'contextmenu', (e) => e.preventDefault());
    on(el, 'wheel', (e) => { e.preventDefault(); this.wheel += (e as WheelEvent).deltaY; if (Math.abs(this.wheel) > 40) { if (this.enabled && this.role === 'shooter') this.onKick?.(null, Math.sign(this.wheel)); this.wheel = 0; } });
    on(window, 'keydown', (e) => this.key(e, true)); on(window, 'keyup', (e) => this.key(e, false));
  }
  dispose(): void { this.off.forEach((f) => f()); }

  /** New kick: forget everything that happened before it. */
  reset(role: Role): void {
    this.role = role; this.events = []; this.started = this.dived = this.flicked = this.running = false; this.pointer = null; this.heldFrom = null; this.stick = [0, 0]; this.swipe = [];
  }

  private get short(): number { return Math.min(this.w, this.h); }
  private local(e: PointerEvent): Vec2 { const r = this.el.getBoundingClientRect(); this.w = r.width; this.h = r.height; return { x: e.clientX - r.left, y: e.clientY - r.top }; }

  private down(e: PointerEvent): void {
    this.device = e.pointerType === 'mouse' ? 'mouse' : 'touch';
    const p = this.local(e);
    if (!this.enabled) { this.onSkip?.(); return; }
    e.preventDefault();
    if (this.pointer !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
    this.pointer = e.pointerId; try { this.el.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
    this.from = p; this.last = { ...p, t: e.timeStamp, vx: 0, vy: 0 };
    if (this.role === 'shooter') { this.running = this.started; this.begin(e.timeStamp); this.flicked = false; this.swipe = [{ ...p, t: e.timeStamp }]; }
    if (this.role === 'keeper') { if (this.device === 'mouse') this.dive(cursorDive(p.x / this.w, p.y / this.h), e.timeStamp); else this.swipe = [{ ...p, t: e.timeStamp }]; }
  }

  private move(e: PointerEvent): void {
    if (e.pointerType === 'mouse') { this.device = 'mouse'; this.cursor = this.local(e); if (this.role !== 'shooter') return; }
    if (e.pointerId !== this.pointer) return;
    e.preventDefault();
    const list = e.getCoalescedEvents?.() ?? [];
    for (const c of list.length ? list : [e]) this.touchMove(this.local(c), c.timeStamp);
  }

  private touchMove(p: Vec2, t: number): void {
    const dt = Math.max(1, t - this.last.t), k = Math.min(1, dt / 24);
    this.last = { x: p.x, y: p.y, t, vx: this.last.vx + ((p.x - this.last.x) / dt - this.last.vx) * k, vy: this.last.vy + ((p.y - this.last.y) / dt - this.last.vy) * k };
    const dx = p.x - this.from.x, dy = p.y - this.from.y;
    if (this.role === 'shooter') { if (!this.flicked) this.swipe.push({ ...p, t }); return; }
    if (this.role !== 'keeper' || this.dived) return;
    this.swipe.push({ ...p, t });
    if (Math.hypot(dx, dy) > this.short * SWIPE_START) this.dive(swipeDive(dx, dy, Math.hypot(this.last.vx, this.last.vy), this.short, this.sensitivity), t);
  }

  private up(e: PointerEvent, cancelled: boolean): void {
    if (e.pointerId !== this.pointer) return;
    this.pointer = null;
    if (this.role === 'shooter') { if (!cancelled && !this.flicked) { this.flick(e.timeStamp); if (!this.flicked) this.tap(e.timeStamp); } }
    else if (this.role === 'keeper' && !this.dived && !cancelled && this.device === 'touch') this.dive({ x: 0, y: 1 }, e.timeStamp);
  }

  private begin(at: number): void { if (!this.started) { this.started = true; this.events.push({ at, type: 'start' }); } }
  private flick(at: number): void {
    const shot = readFlick(this.swipe, this.short, this.sensitivity, this.foot);
    if (shot) { this.flicked = true; this.events.push({ at, type: 'shot', shot }); }
  }
  /** A tap that is no flick, once the run-up has begun: the eyes go to that side. */
  private tap(at: number): void { if (this.running && Math.hypot(this.last.x - this.from.x, this.last.y - this.from.y) < 12) this.look(this.from.x < this.w / 2 ? -1 : 1, at); }
  look(side: -1 | 1, at = performance.now()): void { if (this.enabled && this.role === 'shooter' && !this.flicked) this.events.push({ at, type: 'look', dir: side }); }
  /** The button is let go: direction keys or stick say where, the time it was held says how hard. */
  private keyShot(at: number): Shot | null {
    if (this.heldFrom === null) return null;
    const [x, y] = this.device === 'gamepad' ? this.stick : this.direction(ARROWS, WASD);
    return directionShot(x, y, Math.max(0, at - this.heldFrom) / 1000, this.kind);
  }
  private button(down: boolean, at: number): void {
    if (down) { if (this.started) this.heldFrom = at; else this.begin(at); return; }
    const shot = this.keyShot(at); this.heldFrom = null; if (shot) this.events.push({ at, type: 'shot', shot });
  }
  private dive(target: Vec2, at: number): void { if (this.dived) return; this.events.push({ at, type: 'dive', target }); }

  /** Fake step towards a side of the screen (-1 left, 1 right). */
  feint(side: -1 | 1, at = performance.now()): void {
    if (this.enabled && this.role === 'keeper' && !this.dived) this.events.push({ at, type: 'feint', dir: side === 1 ? -1 : 1 });
  }
  /** Kick selection and fake steps. True when the key was one of them. */
  private extra(e: KeyboardEvent, down: boolean): boolean {
    const n = /^(?:Digit|Numpad)([1-7])$/.exec(e.code);
    if (this.role === 'shooter' && (n || e.code === 'KeyR')) { if (down && !e.repeat) { this.device = 'keyboard'; if (n) this.onKick?.(Number(n[1]) - 1, 0); else this.onRunUp?.(e.shiftKey ? -1 : 1); } return true; }
    if (e.code === 'KeyZ' || e.code === 'KeyC') { if (down && !e.repeat) { const s = e.code === 'KeyZ' ? -1 : 1; this.device = 'keyboard'; if (this.role === 'keeper') this.feint(s, e.timeStamp); else if (this.started) this.look(s, e.timeStamp); } return true; }
    return false;
  }

  private key(e: KeyboardEvent, down: boolean): void {
    if (e.code === 'Escape' && down) { this.onPause?.(); return; }
    if (e.target instanceof HTMLElement && e.target.closest('button,input,select') && !this.enabled) return;
    if (this.enabled && this.extra(e, down)) { e.preventDefault(); return; }
    const strike = e.code === 'Space' || e.code === 'Enter';
    if (!strike && !(e.code in ARROWS) && !(e.code in KEY_DIVES)) return;
    if (!this.enabled) { if (down && !e.repeat && strike && this.onSkip) { e.preventDefault(); this.onSkip(); } return; }
    e.preventDefault(); this.device = 'keyboard';
    if (e.repeat) return;
    if (down) this.keys.add(e.code); else this.keys.delete(e.code);
    if (this.role === 'shooter' && strike) this.button(down, e.timeStamp);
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

  /** Once per frame: the gamepad, and a finger that stopped without being lifted. */
  poll(now: number): void {
    if (!this.enabled) { this.padSkip(); return; }
    if (this.role === 'shooter' && this.pointer !== null && !this.flicked && now - this.last.t > FINISHED && Math.hypot(this.last.x - this.from.x, this.last.y - this.from.y) > this.short * 0.2) this.flick(now);
    const pad = pads();
    if (pad) {
      const px = dead(pad.axes[0] ?? 0), py = -dead(pad.axes[1] ?? 0), a = !!pad.buttons[0]?.pressed || (pad.buttons[7]?.value ?? 0) > 0.4;
      if (px || py || a) this.device = 'gamepad';
      this.stick = [px, py];
      if (a !== this.padWas) { this.padWas = a; if (this.role === 'shooter') this.button(a, now); else if (this.role === 'keeper' && a) this.dive(directionDive(px, py), now); }
      const side = (pad.buttons[5]?.pressed ? 1 : 0) - (pad.buttons[4]?.pressed ? 1 : 0), up = (pad.buttons[13]?.pressed ? 1 : 0) - (pad.buttons[12]?.pressed ? 1 : 0);
      if (side && side !== this.padSide) { this.device = 'gamepad'; if (this.role === 'shooter') { if (this.started) this.look(side > 0 ? 1 : -1, now); else this.onKick?.(null, side); } else this.feint(side > 0 ? 1 : -1, now); }
      if (up && up !== this.padUp && this.role === 'shooter') this.onRunUp?.(up);
      this.padSide = side; this.padUp = up;
      const st = !!pad.buttons[9]?.pressed; if (st && !this.padStart) this.onPause?.(); this.padStart = st;
    }
  }
  private padSkip(): void { const a = !!pads()?.buttons[0]?.pressed; if (a && !this.padWas) this.onSkip?.(); this.padWas = a; }

  /** The input that was valid at wall-clock time `at` (same clock as event.timeStamp). */
  sample(at: number): Input {
    const out = idleInput();
    if (this.role === 'shooter') out.pending = () => this.keyShot(at) ?? (this.pointer !== null && !this.flicked ? readFlick(this.swipe, this.short, this.sensitivity, this.foot) : null);
    while (this.events.length && this.events[0]!.at <= at) {
      const e = this.events.shift()!;
      if (e.type === 'dive') { this.dived = true; out.dive = e.target; continue; }
      if (e.type === 'feint') { out.feint = e.dir; continue; }
      if (e.type === 'look') { out.look = e.dir; continue; }
      if (e.type === 'start') { out.start = true; continue; }
      out.shot = e.shot; break;
    }
    return out;
  }
}
/** a finger resting this long after a flick has finished it, ms */
const FINISHED = 70;
const dead = (v: number) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84);
const pads = (): Gamepad | null => { try { return navigator.getGamepads?.().find((p) => p?.connected) ?? null; } catch { return null; } };
