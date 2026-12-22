import type { Vec2 } from '../core/types';
import { idleInput, type Input } from '../core/session';
import { AIM_LIMIT, clampAim, cursorDive, directionDive, dragAim, KEY_DIVES, START_AIM, swipeDive, SWIPE_START } from './mapping';

type Role = 'shooter' | 'keeper' | 'none';
type Ev = { at: number; type: 'down' | 'up' } | { at: number; type: 'dive'; target: Vec2 } | { at: number; type: 'feint'; dir: -1 | 1 };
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
  aim: Vec2 = { ...START_AIM };
  /** last pointer kind, so the UI can show matching help */
  device: 'touch' | 'mouse' | 'keyboard' | 'gamepad' = typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches ? 'mouse' : 'touch';
  cursor: Vec2 | null = null;
  /** swipe being drawn on the HUD, CSS pixels */
  swipe: { x: number; y: number }[] = [];
  /** screen → goal plane, supplied by the view */
  toGoal: (px: number, py: number) => Vec2 | null = () => null;
  onSkip: (() => void) | null = null;
  onPause: (() => void) | null = null;
  /** direct choice (index) or a step through the list of kicks; run-ups only step */
  onKick: ((index: number | null, step: number) => void) | null = null;
  onRunUp: ((step: number) => void) | null = null;

  private events: Ev[] = []; private holding = false; private started = false; private curl = 0;
  private pointer: number | null = null; private from: Vec2 = { x: 0, y: 0 }; private aimFrom: Vec2 = { ...START_AIM };
  private last = { x: 0, y: 0, t: 0, vx: 0, vy: 0 }; private dived = false; private padWas = false; private padStart = false; private padSide = 0; private padUp = 0; private wheel = 0;
  private readonly keys = new Set<string>(); private keyRate = 0;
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
    this.role = role; this.events = []; this.holding = this.started = this.dived = false; this.pointer = null; this.curl = 0; this.keyRate = 0;
    this.aim = { ...START_AIM }; this.swipe = [];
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
    this.from = p; this.aimFrom = { ...this.aim }; this.last = { ...p, t: e.timeStamp, vx: 0, vy: 0 };
    if (this.role === 'shooter') { if (this.device === 'mouse') this.point(p); this.events.push({ at: e.timeStamp, type: 'down' }); }
    if (this.role === 'keeper') { if (this.device === 'mouse') this.dive(cursorDive(p.x / this.w, p.y / this.h), e.timeStamp); else this.swipe = [p]; }
  }

  private move(e: PointerEvent): void {
    if (e.pointerType === 'mouse') { this.device = 'mouse'; const p = this.local(e); this.cursor = p; if (this.role === 'shooter' && this.enabled) this.point(p); return; }
    if (e.pointerId !== this.pointer) return;
    e.preventDefault();
    const list = e.getCoalescedEvents?.() ?? [];
    for (const c of list.length ? list : [e]) this.touchMove(this.local(c), c.timeStamp);
  }

  private touchMove(p: Vec2, t: number): void {
    const dt = Math.max(1, t - this.last.t), k = Math.min(1, dt / 24);
    this.last = { x: p.x, y: p.y, t, vx: this.last.vx + ((p.x - this.last.x) / dt - this.last.vx) * k, vy: this.last.vy + ((p.y - this.last.y) / dt - this.last.vy) * k };
    const dx = p.x - this.from.x, dy = p.y - this.from.y;
    if (this.role === 'shooter') { this.aim = dragAim(this.aimFrom, dx, dy, this.short, this.sensitivity); return; }
    if (this.role !== 'keeper' || this.dived) return;
    this.swipe.push(p);
    if (Math.hypot(dx, dy) > this.short * SWIPE_START) this.dive(swipeDive(dx, dy, Math.hypot(this.last.vx, this.last.vy), this.short, this.sensitivity), t);
  }

  private up(e: PointerEvent, cancelled: boolean): void {
    if (e.pointerId !== this.pointer) return;
    this.pointer = null;
    if (this.role === 'shooter') { this.curl = this.device === 'touch' && Math.abs(this.last.vx) > 0.7 ? Math.max(-1, Math.min(1, this.last.vx / 2.2)) : 0; this.events.push({ at: e.timeStamp, type: 'up' }); }
    else if (this.role === 'keeper' && !this.dived && !cancelled && this.device === 'touch') this.dive({ x: 0, y: 1 }, e.timeStamp);
  }

  private point(p: Vec2): void { const g = this.toGoal(p.x, p.y); if (g) this.aim = clampAim(g); }
  private dive(target: Vec2, at: number): void { if (this.dived) return; this.events.push({ at, type: 'dive', target }); }

  /** Fake step towards a side of the screen (-1 left, 1 right). */
  feint(side: -1 | 1, at = performance.now()): void {
    if (this.enabled && this.role === 'keeper' && !this.dived) this.events.push({ at, type: 'feint', dir: side === 1 ? -1 : 1 });
  }
  /** Kick selection and fake steps. True when the key was one of them. */
  private extra(e: KeyboardEvent, down: boolean): boolean {
    const n = /^(?:Digit|Numpad)([1-7])$/.exec(e.code);
    if (this.role === 'shooter' && (n || e.code === 'KeyR')) { if (down && !e.repeat) { this.device = 'keyboard'; if (n) this.onKick?.(Number(n[1]) - 1, 0); else this.onRunUp?.(e.shiftKey ? -1 : 1); } return true; }
    if (this.role === 'keeper' && (e.code === 'KeyZ' || e.code === 'KeyC')) { if (down && !e.repeat) { this.device = 'keyboard'; this.feint(e.code === 'KeyZ' ? -1 : 1, e.timeStamp); } return true; }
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
    if (this.role === 'shooter' && strike) this.events.push({ at: e.timeStamp, type: down ? 'down' : 'up' });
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

  /** Once per frame: held keys and the gamepad move the aim. */
  poll(now: number, dt: number): void {
    if (!this.enabled) { this.padSkip(); return; }
    let [x, y] = this.role === 'shooter' ? this.direction(ARROWS, WASD) : [0, 0];
    const pad = pads();
    if (pad) {
      const px = dead(pad.axes[0] ?? 0), py = -dead(pad.axes[1] ?? 0), a = !!pad.buttons[0]?.pressed || (pad.buttons[7]?.value ?? 0) > 0.4;
      if (px || py || a) this.device = 'gamepad';
      if (this.role === 'shooter' && (px || py)) { x = px * 1.35; y = py * 1.35; }
      if (a !== this.padWas) { this.padWas = a; if (this.role === 'shooter') this.events.push({ at: now, type: a ? 'down' : 'up' }); else if (this.role === 'keeper' && a) this.dive(directionDive(px, py), now); }
      const side = (pad.buttons[5]?.pressed ? 1 : 0) - (pad.buttons[4]?.pressed ? 1 : 0), up = (pad.buttons[13]?.pressed ? 1 : 0) - (pad.buttons[12]?.pressed ? 1 : 0);
      if (side && side !== this.padSide) { this.device = 'gamepad'; if (this.role === 'shooter') this.onKick?.(null, side); else this.feint(side > 0 ? 1 : -1, now); }
      if (up && up !== this.padUp && this.role === 'shooter') this.onRunUp?.(up);
      this.padSide = side; this.padUp = up;
      const st = !!pad.buttons[9]?.pressed; if (st && !this.padStart) this.onPause?.(); this.padStart = st;
    }
    if (this.role !== 'shooter' || (!x && !y)) { this.keyRate = 0; return; }
    this.keyRate = Math.min(1, this.keyRate + dt * 4.5);
    const v = (2.2 + 6.5 * this.keyRate) * this.sensitivity;
    this.aim = clampAim({ x: this.aim.x + x * v * dt, y: this.aim.y + y * v * dt * 0.62 });
  }
  private padSkip(): void { const a = !!pads()?.buttons[0]?.pressed; if (a && !this.padWas) this.onSkip?.(); this.padWas = a; }

  /** The input that was valid at wall-clock time `at` (same clock as event.timeStamp). */
  sample(at: number): Input {
    const out = idleInput(); out.aim = this.aim;
    while (this.events.length && this.events[0]!.at <= at) {
      const e = this.events.shift()!;
      if (e.type === 'dive') { this.dived = true; out.dive = e.target; continue; }
      if (e.type === 'feint') { out.feint = e.dir; continue; }
      if (e.type === 'down') { if (!this.started) { this.started = true; out.start = true; } else this.holding = true; } else {
        if (this.holding) { out.released = true; out.curl = this.curl; out.holding = true; }
        this.holding = false;
      }
      if (out.released) break; // a new press belongs to the next step
    }
    if (this.holding) out.holding = true;
    return out;
  }
  static readonly limits = AIM_LIMIT;
}
const dead = (v: number) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84);
const pads = (): Gamepad | null => { try { return navigator.getGamepads?.().find((p) => p?.connected) ?? null; } catch { return null; } };
