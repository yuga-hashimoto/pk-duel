import { HalfFloatType, LinearFilter, Mesh, NoBlending, NormalBlending, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderTarget, type WebGLRenderer } from 'three';
import type { AmbienceName } from './ambience';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }';

/** How a camera crew would grade this evening: tint of shadows and highlights, contrast, colourfulness, darkening towards the corners. */
interface Grade { low: readonly [number, number, number]; high: readonly [number, number, number]; contrast: number; colour: number; edge: number; bloom: number }
export const GRADES: Readonly<Record<AmbienceName, Grade>> = {
  night: { low: [0.955, 1.0, 1.075], high: [1.02, 1.0, 0.965], contrast: 1.07, colour: 1.03, edge: 0.24, bloom: 0.085 },
  dusk: { low: [1.0, 0.975, 1.06], high: [1.045, 1.0, 0.93], contrast: 1.05, colour: 1.04, edge: 0.22, bloom: 0.075 },
  day: { low: [0.985, 1.0, 1.03], high: [1.015, 1.005, 0.97], contrast: 1.05, colour: 1.02, edge: 0.15, bloom: 0.045 },
  rain: { low: [0.95, 1.0, 1.06], high: [0.99, 1.0, 1.0], contrast: 1.03, colour: 0.93, edge: 0.24, bloom: 0.11 },
};

/**
 * The lens and the film: the picture is drawn with more brightness than a screen can show; light spills from bright spots,
 * the corners darken, colours are graded and a trace of grain is added. Off on weak devices.
 */
export class Post {
  readonly target: WebGLRenderTarget;
  private readonly levels: WebGLRenderTarget[]; private readonly scene = new Scene(); private readonly flat = new OrthographicCamera(); private readonly plane: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly down: ShaderMaterial; private readonly up: ShaderMaterial; private readonly film: ShaderMaterial;
  private time = 0;

  constructor(levels: number, samples: number) {
    const soft = { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false } as const;
    this.target = new WebGLRenderTarget(4, 4, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, samples });
    this.levels = Array.from({ length: levels }, () => new WebGLRenderTarget(4, 4, soft));
    const pass = (fragmentShader: string, uniforms: Record<string, { value: unknown }>, over = false) => new ShaderMaterial({ depthTest: false, depthWrite: false, blending: over ? NormalBlending : NoBlending, transparent: over, uniforms, vertexShader: VERT, fragmentShader });
    this.down = pass(`varying vec2 vUv; uniform sampler2D map; uniform vec2 texel;
      vec3 at(float x, float y) { return min(texture2D(map, vUv + vec2(x, y) * texel).rgb, vec3(24.0)); }
      void main() {
        vec3 c = at(0.0, 0.0) * 0.125 + (at(-1.0, 1.0) + at(1.0, 1.0) + at(-1.0, -1.0) + at(1.0, -1.0)) * 0.125;
        c += (at(-2.0, 0.0) + at(2.0, 0.0) + at(0.0, 2.0) + at(0.0, -2.0)) * 0.0625 + (at(-2.0, 2.0) + at(2.0, 2.0) + at(-2.0, -2.0) + at(2.0, -2.0)) * 0.03125;
        gl_FragColor = vec4(c, 1.0);
      }`, { map: { value: null }, texel: { value: new Vector2() } });
    this.up = pass(`varying vec2 vUv; uniform sampler2D map; uniform vec2 texel; uniform float power;
      vec3 at(float x, float y) { return texture2D(map, vUv + vec2(x, y) * texel).rgb; }
      void main() { gl_FragColor = vec4((at(0.0, 0.0) * 4.0 + (at(-1.0, 0.0) + at(1.0, 0.0) + at(0.0, 1.0) + at(0.0, -1.0)) * 2.0 + at(-1.0, 1.0) + at(1.0, 1.0) + at(-1.0, -1.0) + at(1.0, -1.0)) / 16.0, power); }`,
    { map: { value: null }, texel: { value: new Vector2() }, power: { value: 0.62 } }, true);
    this.film = pass(`varying vec2 vUv; uniform sampler2D map; uniform sampler2D glow; uniform vec2 texel; uniform vec3 low; uniform vec3 high; uniform vec4 look; uniform float time; uniform float aspect;
      float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main() {
        vec3 c = texture2D(map, vUv).rgb;
        // A touch of sharpening, as every broadcast camera does; bright edges are left alone.
        vec3 around = (texture2D(map, vUv + vec2(texel.x, 0.0)).rgb + texture2D(map, vUv - vec2(texel.x, 0.0)).rgb + texture2D(map, vUv + vec2(0.0, texel.y)).rgb + texture2D(map, vUv - vec2(0.0, texel.y)).rgb) * 0.25;
        c = max(c + clamp(c - around, -0.06, 0.06) * 0.5, 0.0);
        c = mix(c, texture2D(glow, vUv).rgb, look.w);
        vec2 e = (vUv - 0.5) * vec2(mix(1.0, aspect, 0.45), 1.0); c *= 1.0 - look.z * smoothstep(0.16, 0.95, dot(e, e) * 2.2);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        c = gl_FragColor.rgb; float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, look.y) * mix(low, high, smoothstep(0.02, 0.6, l));
        c = clamp(c, 0.0, 1.0); c = mix(c, pow(c, vec3(look.x)) * 1.02, 0.85);
        gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
        #include <colorspace_fragment>
        float g = hash(floor(vUv / texel) + fract(time) * 517.0) - 0.5; gl_FragColor.rgb += g * mix(0.026, 0.010, l);
      }`, { map: { value: this.target.texture }, glow: { value: this.levels[0]!.texture }, texel: { value: new Vector2() }, low: { value: new Vector3() }, high: { value: new Vector3() }, look: { value: [1, 1, 0, 0] }, time: { value: 0 }, aspect: { value: 1 } });
    this.plane = new Mesh(new PlaneGeometry(2, 2), this.film); this.plane.frustumCulled = false; this.scene.add(this.plane);
    this.grade('night');
  }

  grade(n: AmbienceName): void {
    const g = GRADES[n], u = this.film.uniforms; (u.low!.value as Vector3).set(...g.low); (u.high!.value as Vector3).set(...g.high); u.look!.value = [g.contrast, g.colour, g.edge, g.bloom];
  }

  /** Size of the picture in device pixels. */
  resize(w: number, h: number): void {
    this.target.setSize(w, h); (this.film.uniforms.texel!.value as Vector2).set(1 / w, 1 / h); this.film.uniforms.aspect!.value = w / h;
    // The glow is wide and soft: its first level never needs more than a few hundred lines.
    let k = Math.min(0.5, 480 / Math.max(w, h)); for (const l of this.levels) { l.setSize(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))); k /= 2; }
  }

  /** Develops what has been drawn into `target` onto the screen. */
  render(r: WebGLRenderer, dt: number): void {
    const { down, up, film, levels, plane } = this, texel = (m: ShaderMaterial, t: WebGLRenderTarget) => { m.uniforms.map!.value = t.texture; (m.uniforms.texel!.value as Vector2).set(1 / t.width, 1 / t.height); };
    const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    plane.material = down; levels.forEach((l, i) => { texel(down, i ? levels[i - 1]! : this.target); if (!i) (down.uniforms.texel!.value as Vector2).set(0.5 / l.width, 0.5 / l.height); r.setRenderTarget(l); r.render(this.scene, this.flat); });
    plane.material = up; r.autoClear = false; for (let i = levels.length - 1; i > 0; i--) { texel(up, levels[i]!); r.setRenderTarget(levels[i - 1]!); r.render(this.scene, this.flat); } r.autoClear = true;
    this.time = (this.time + dt) % 64; film.uniforms.time!.value = this.time; plane.material = film; r.setRenderTarget(null); r.render(this.scene, this.flat);
    r.shadowMap.autoUpdate = auto;
  }
  /** Compiles the passes ahead of play. */
  warmUp(r: WebGLRenderer): void { this.render(r, 0); }
  dispose(): void { this.target.dispose(); this.levels.forEach((l) => l.dispose()); for (const m of [this.down, this.up, this.film]) m.dispose(); this.plane.geometry.dispose(); }
}
