import {
  ACESFilmicToneMapping, BasicShadowMap, Mesh, MeshBasicMaterial, PCFShadowMap, PerspectiveCamera, Quaternion, Scene, Vector2, Vector3, WebGLRenderer, type BufferGeometry, type Light,
} from 'three';
import type { BallState, BoneName, Pose, Vec2, Vec3 } from '../core/types';
import { Fk } from '../core/pose';
import type { AmbienceName } from './ambience';
import { Backdrop } from './backdrop';
import { blobShadow, ballMesh, SHADOW_Y, Trail } from './ballMesh';
import type { Shot } from './cameras';
import { Character, type CharacterSpec } from './character';
import { Extras } from './extras';
import { Sparks } from './fx';
import { MaxAura } from './maxAura';
import type { Fx } from '../core/cards/art';
import type { Kit } from '../core/roster';
import { GoalNet } from './goalNet';
import { MotionMarks } from './motionMarks';
import { HANDS, type Own } from './ownHands';
import { Post } from './post';
import { AdaptiveResolution, isWebKit, supportsHalfFloatTarget,effectiveRenderTier,QUALITY, type QualitySpec, type Tier } from './quality';
import { buildStadium, type Stadium } from './stadium';

export interface Marker { bone: BoneName; mode: 'arrow' | 'ground'; on: boolean; /** points here instead of along the bone */ yaw?: number; lie?: boolean }

/** Everything visible in 3D. Owns the renderer; knows nothing about rules, input or UI. */
export class GameView {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(30, 1, 0.1, 260);
  readonly net: GoalNet;
  readonly stadium: Stadium;
  shooter: Character | null = null;
  keeper: Character | null = null;
  readonly q: QualitySpec;
  readonly tier:Tier;
  readonly hdrAvailable:boolean;
  private readonly backdrop: Backdrop; private readonly post: Post | null; private readonly extras: Extras;
  private readonly ball: Mesh; private readonly trail = new Trail();
  readonly sparks = new Sparks();
  private readonly mastery=new MaxAura();
  private readonly grass = new Sparks();
  readonly own: Own = { show: 0, lean: 0, drop: 0, to: null };
  /** trail of the kick in the air */
  kickFx: Fx = 'none';
  private readonly blobs: Mesh[]; private readonly markStyle = new MotionMarks(); private readonly marks: Mesh<BufferGeometry, MeshBasicMaterial>[]; private readonly soles: Mesh[]; private readonly fk = new Fk();
  private readonly adapt = new AdaptiveResolution();
  private width = 1; private height = 1;
  private shakeAmt = 0; private time = 0;
  private lost=false;
  onContextChange:((lost:boolean)=>void)|null=null;
  get contextLost():boolean{return this.lost;}
  private contextLoss=(e:Event)=>{e.preventDefault();this.lost=true;this.onContextChange?.(true);};
  private contextRestore=()=>{this.lost=false;this.invalidate();this.onContextChange?.(false);};

  constructor(canvas: HTMLCanvasElement, readonly requestedTier: Tier) {
    this.renderer = new WebGLRenderer({ canvas, antialias: !QUALITY[requestedTier].glow, powerPreference: 'high-performance', stencil: false });
    const r = this.renderer;this.hdrAvailable=supportsHalfFloatTarget(r);this.tier=effectiveRenderTier(requestedTier,this.hdrAvailable);this.q=QUALITY[this.tier];
    r.domElement.addEventListener('webglcontextlost',this.contextLoss);r.domElement.addEventListener('webglcontextrestored',this.contextRestore); document.addEventListener('visibilitychange', this.visibleAgain); r.toneMapping = ACESFilmicToneMapping; r.toneMappingExposure = 1;
    r.shadowMap.enabled = this.q.shadow > 0; r.shadowMap.type = isWebKit(navigator.userAgent) ? BasicShadowMap : PCFShadowMap;
    this.stadium = buildStadium(this.scene, this.q, r);
    this.backdrop = new Backdrop(this.q.taps, this.q.backdrop,this.hdrAvailable); this.scene.add(this.backdrop.quad);
    this.post = this.q.glow ? new Post(this.q.glow, 4) : null;
    this.extras = new Extras(this.scene, this.stadium.far, this.q.backdrop, this.q.taps, this.q.glow > 0); this.extras.setAmbience('night');
    this.net = new GoalNet(this.q.netCell); this.scene.add(this.net.group);
    this.ball = ballMesh(this.tier !== 'low'); this.scene.add(this.ball, this.trail.mesh, this.sparks.points, this.grass.points,this.mastery.root);
    this.scene.traverse((o) => { if ((o as Light).isLight) o.layers.enable(HANDS); });
    this.blobs = [blobShadow(0.16, 0.55), blobShadow(0.42, this.q.shadow ? 0.25 : 0.6), blobShadow(0.5, this.q.shadow ? 0.25 : 0.6)]; this.scene.add(...this.blobs);
    this.soles = [0, 1, 2, 3].map(() => blobShadow(0.17, 0.5)); this.scene.add(...this.soles);
    this.marks = [0, 1, 2].map(() => { const m = this.markStyle.create(); m.renderOrder = 9; m.visible = false; this.scene.add(m); return m; });
  }

  /** `mates`: what the taker's and the keeper's team wear in the field. */
  setBallStyle(style: 'classic'|'ocean'|'sunset'): void {
    const mat = this.ball.material;
    if (!Array.isArray(mat)) mat.userData.accent?.value.set(style === 'ocean' ? '#00c9f5' : style === 'sunset' ? '#ff8224' : '#0d52bf');
  }
  setPlayers(s: CharacterSpec, k: CharacterSpec, mates: readonly [Kit, Kit]): void {
    this.extras.dress(...mates);
    // A shootout often rotates takers while the keeper stays the same. Avoid rebuilding
    // the unchanged body, skeleton and textures on the main thread at every transition.
    this.shooter = this.player(this.shooter, s);
    this.keeper = this.player(this.keeper, k);
  }
  private player(old: Character | null, spec: CharacterSpec): Character {
    if (old?.appearanceKey === JSON.stringify(spec)) { old.resetForKick(); return old; }
    old?.dispose();
    const character = new Character(spec, this.q.detail); this.scene.add(character.root);
    return character;
  }

  resize(w: number, h: number): void {
    this.width = Math.max(1, w); this.height = Math.max(1, h);
    this.camera.aspect = this.width / this.height; this.invalidate();
  }
  private resized = false;
  private readonly invalidate = (): void => { this.resized = true; };
  private readonly visibleAgain = (): void => { if (!document.hidden) this.invalidate(); };
  /** Sample only continuous live-gameplay intervals, supplied by the controller.
   * A resize is deferred until drawing so no cleared/black canvas is exposed. */
  sampleResolution(seconds:number):void {
    if(Number.isFinite(seconds)&&seconds>0&&this.adapt.sample(seconds))this.invalidate();
  }
  /** Even a paused game must repaint after the canvas changes or is restored. */
  get needsDraw(): boolean { return this.resized; }
  get aspect(): number { return this.width / this.height; }
  private applyScale(): void {
    this.renderer.setPixelRatio(Math.min(this.q.dpr, window.devicePixelRatio || 1) * this.adapt.scale);
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.getDrawingBufferSize(size); this.backdrop.resize(size.x, size.y); this.extras.resize(size.x, size.y); this.post?.resize(size.x, size.y);
  }

  /** Draws one person only (card viewer and entrances). */
  only(who: 'shooter' | 'keeper' | null): void {
    if (this.shooter) this.shooter.root.visible = who !== 'keeper'; if (this.keeper) this.keeper.root.visible = who !== 'shooter';
    this.ball.visible = who === null; this.blobs[0]!.visible = who === null; this.solo = who; if(!who)this.mastery.show(false);
  }
  maxShowcase(on:boolean):void{this.mastery.show(on);this.invalidate();}
  private solo: 'shooter' | 'keeper' | null = null;

  /** Compiles every shader before play so the first kick does not stutter. */
  warmUp(): void {
    const r = this.renderer; // a shader belongs to the kind of picture it draws into
    r.setRenderTarget(this.post?.target ?? null); r.compile(this.scene, this.camera);
    r.setRenderTarget(this.backdrop.target); r.compile(this.stadium.far, this.camera); if (this.extras.target) { r.setRenderTarget(this.extras.target); r.compile(this.extras.people, this.camera); } r.setRenderTarget(null); this.post?.warmUp(r);
  }

  pose(shooter: Pose, keeper: Pose, ball: BallState): void {
    if(this.mastery.root.visible&&this.solo){const p=this.solo==='shooter'?shooter:keeper;this.mastery.place(p.root[0],p.root[2]);}
    this.shooter?.apply(shooter); this.keeper?.apply(keeper);
    this.ball.position.set(ball.pos.x, ball.pos.y, ball.pos.z); this.ball.quaternion.set(...ball.quat);
    const put = (m: Mesh, x: number, z: number, h: number) => { m.position.set(x, SHADOW_Y, z); const s = 1 + h * 0.5; m.scale.set(s, 1, s); m.visible = h < 3; };
    put(this.blobs[0]!, ball.pos.x, ball.pos.z, ball.pos.y - 0.11);
    put(this.blobs[1]!, shooter.root[0], shooter.root[2], Math.max(0, shooter.root[1] - 0.95));
    put(this.blobs[2]!, keeper.root[0], keeper.root[2], Math.max(0, keeper.root[1] - 0.95));
    this.blobs[2]!.visible &&= this.keeper?.mesh.visible ?? false;
    // Where a boot meets the grass it is dark, whatever the lamps do.
    [shooter, keeper].forEach((p, i) => { this.fk.update(p); const seen = (i ? this.keeper : this.shooter)?.mesh.visible && this.solo !== (i ? 'shooter' : 'keeper'); (['footL', 'footR'] as const).forEach((f, j) => { const m = this.soles[i * 2 + j]!, at = this.fk.point(f, 0, 0, 0.055, hit), up = Math.max(0, at.y - 0.06); m.visible = !!seen && up < 0.4; m.position.set(at.x, SHADOW_Y, at.z); (m.material as MeshBasicMaterial).opacity = 0.62 * (1 - up / 0.4) ** 2; m.scale.setScalar(1 + up * 1.4); }); });
    if (this.solo) { this.blobs[0]!.visible = false; this.blobs[this.solo === 'shooter' ? 2 : 1]!.visible = false; }
  }

  shake(amount: number): void { this.shakeAmt = Math.max(this.shakeAmt, amount); }
  clearShake(): void { this.shakeAmt = 0; }
  setAmbience(n: AmbienceName): void { this.stadium.setAmbience(n); this.post?.grade(n); this.extras.setAmbience(n); this.wet = n === 'rain'; }
  private wet = false;
  /** Blades and soil, or water in the rain, thrown up by a foot or a body. */
  turf(at: Vec3, n: number, push: number): void { this.grass.burst(this.wet ? 'spray' : 'turf', { x: at.x, y: 0.03, z: at.z }, Math.round(n * (this.wet ? 3 : 1.8)), push, 1.1 + push * 0.75); }
  excite(v: number): void { this.stadium.excite(v); }
  /** The team that has just won the kick jumps on the halfway line. */
  cheer(who: 'taker' | 'keeper' | null): void { this.extras.cheer(who); }
  resetBall(): void { this.restoreReplayEffects([]); }
  /** A discontinuous replay cursor has no live trail/particles to retain. Net
   * deformation is rebuilt only from the actual recorded trajectory. */
  restoreReplayEffects(path:readonly {dt:number;position:Vec3}[]):void {
    this.trail.reset();this.net.restoreReplayPath(path);this.sparks.clear();this.grass.clear();this.kickFx='none';
  }

  frame(s: Shot, ball: BallState, dt: number, o: { netTouch: boolean; hand: number; real: number }): void {
    if(this.lost)return;
    // A new size wipes the canvas, so it may only change right before something is drawn: afterwards the screen would be black for a frame.
    if (this.resized) { this.resized = false; this.applyScale(); }
    this.shooter?.swing(dt); this.keeper?.swing(dt);
    if(this.tier!=='low')this.mastery.update(dt);this.time += dt; this.shakeAmt *= Math.exp(-7 * dt);
    const c = this.camera, w = this.time, j = o.hand * 0.012 + this.shakeAmt;
    c.position.set(s.pos.x + Math.sin(w * 1.1) * o.hand * 0.012, s.pos.y + Math.sin(w * 1.7 + 1) * o.hand * 0.01, s.pos.z);
    look.set(s.look.x + Math.sin(w * 0.9) * j + Math.sin(w * 53) * this.shakeAmt, s.look.y + Math.cos(w * 1.3) * j + Math.sin(w * 47) * this.shakeAmt, s.look.z);
    if (Math.abs(c.fov - s.fov) > 0.001) c.fov = s.fov;
    c.lookAt(look); if (s.roll) c.rotateZ(s.roll); c.updateProjectionMatrix();
    // A net right in front of the lens must not hide the play.
    this.net.netMaterial.opacity = (s.pos.z < -2 ? 0.24 : 0.55) * (this.post ? 0.5 : 1);
    this.net.update(dt, o.netTouch ? ball.pos : null);
    this.trail.update(ball, c, dt); this.sparks.trail(this.kickFx, ball.pos, dt); this.sparks.update(dt, c, this.height * this.renderer.getPixelRatio()); this.grass.update(dt, c, this.height * this.renderer.getPixelRatio()); this.stadium.update(dt); this.extras.update(dt);
    this.backdrop.render(this.renderer, this.stadium.far, c, c.position.distanceTo(look));
    this.extras.render(this.renderer, c, c.position.distanceTo(look));
    this.renderer.setRenderTarget(this.post?.target ?? null); this.renderer.render(this.scene, c);
    if (this.keeper?.own && !this.solo) this.keeper.own.draw(this.renderer, this.scene, this.own, c, o.real);
    this.post?.render(this.renderer, o.real);
  }

  /** Solid body arrows and broken deceptive-gaze arrows (tutorial and practice). */
  mark(target: 'shooter' | 'keeper', list: readonly Marker[]): void {
    const body = target === 'shooter' ? this.shooter : this.keeper;
    this.marks.forEach((m, i) => {
      const k = list[i]; m.visible = !!k?.on && !!body;
      if (!k || !body) return;
      const b = body.bone(k.bone); b.getWorldPosition(m.position); b.getWorldQuaternion(quat);
      fwd.set(0, 0, 1).applyQuaternion(quat); const yaw = k.yaw ?? Math.atan2(fwd.x, fwd.z);
      this.markStyle.apply(m, !!k.lie);
      if (k.mode === 'ground') m.position.y = 0.05;
      m.rotation.set(0, yaw, 0); m.scale.setScalar(k.mode === 'ground' ? 0.95 : 1.1);
    });
  }
  dispose(): void { this.mastery.dispose();this.shooter?.dispose(); this.keeper?.dispose(); this.backdrop.dispose(); this.extras.dispose(); this.post?.dispose(); this.marks.forEach(m => m.material.dispose()); this.markStyle.dispose(); this.renderer.domElement.removeEventListener('webglcontextlost',this.contextLoss);this.renderer.domElement.removeEventListener('webglcontextrestored',this.contextRestore);this.onContextChange=null; document.removeEventListener('visibilitychange', this.visibleAgain); this.renderer.dispose(); }
  clearMarks(): void { for (const m of this.marks) m.visible = false; }

  /** Screen position of a world point in CSS pixels. */
  /** Where a sound comes from, as the camera hears it: -1 left .. 1 right. */
  side(p: Vec3): number { hit.set(p.x, p.y, p.z).applyMatrix4(this.camera.matrixWorldInverse); return Math.max(-0.8, Math.min(0.8, hit.x / Math.max(2, hit.length()) * 1.3)); }
  /** The other way round: which spot in the plane of the goal lies behind a point of the screen. */
  onGoal(p: Vec2): Vec2 {
    const { camera } = this, from = camera.position; hit.set((p.x / this.width) * 2 - 1, 1 - (p.y / this.height) * 2, 0.5).unproject(camera).sub(from);
    const k = from.z / Math.max(1e-6, -hit.z); return { x: from.x + hit.x * k, y: from.y + hit.y * k };
  }
  project(x: number, y: number, z: number, out: Vec2): Vec2 {
    hit.set(x, y, z).project(this.camera); out.x = (hit.x * 0.5 + 0.5) * this.width; out.y = (-hit.y * 0.5 + 0.5) * this.height; return out;
  }
}

const size = new Vector2(), look = new Vector3(), fwd = new Vector3(), hit = new Vector3(), quat = new Quaternion();
