import {
  HalfFloatType, UnsignedByteType, LinearFilter, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderTarget, type Camera, type PerspectiveCamera, type WebGLRenderer,
} from 'three';
import { clamp } from '../core/mathx';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }';
/** Lens opening in metres. A 200 mm broadcast lens at f/2.8 has about 0.07. */
const APERTURE = 0.27;
const BOX = { x: 41, near: -13, far: 113, top: 40 };

/** Distance from the camera to the stands along the view direction. */
export function standsDistance(cam: { x: number; z: number }, dx: number, dz: number): number {
  const tx = Math.abs(dx) < 1e-4 ? Infinity : ((dx > 0 ? BOX.x : -BOX.x) - cam.x) / dx;
  const tz = Math.abs(dz) < 1e-4 ? Infinity : ((dz > 0 ? BOX.far : BOX.near) - cam.z) / dz;
  return clamp(Math.min(tx, tz), 4, 200);
}
/** Radius of the blur disc as a share of the picture height, for a lens focused at `focus` metres. */
export function blurRadius(distance: number, focus: number, fovDeg: number): number {
  return clamp((APERTURE * Math.abs(distance - focus)) / distance / (4 * Math.tan((fovDeg * Math.PI) / 360) * focus), 0, 0.022);
}

/**
 * Stands, crowd and sky are drawn into a small picture, thrown out of focus like a long lens does, and laid behind the play.
 * That is what makes it look filmed, and it costs less than drawing the crowd at full size.
 */
export class Backdrop {
  readonly quad: Mesh;
  private readonly sharp:WebGLRenderTarget;
  private readonly soft:WebGLRenderTarget;
  private readonly even:WebGLRenderTarget;
  private readonly blur: ShaderMaterial; private readonly fill: ShaderMaterial; private readonly disc: Mesh<PlaneGeometry, ShaderMaterial>; private readonly pass = new Scene(); private readonly flat = new OrthographicCamera();
  private aspect = 1; private readonly gap: number;
  private readonly fwd = new Vector3();

  constructor(taps: number, private readonly scale: number,hdr=true) {
    const options={type:hdr?HalfFloatType:UnsignedByteType,minFilter:LinearFilter,magFilter:LinearFilter};
    this.sharp=new WebGLRenderTarget(4,4,options);
    this.soft=new WebGLRenderTarget(4,4,{...options,depthBuffer:false});
    this.even=new WebGLRenderTarget(4,4,{...options,depthBuffer:false});
    this.blur = new ShaderMaterial({
      depthTest: false, depthWrite: false, uniforms: { map: { value: this.sharp.texture }, radius: { value: new Vector2() } }, vertexShader: VERT,
      fragmentShader: `varying vec2 vUv; uniform sampler2D map; uniform vec2 radius;
        void main() {
          vec3 sum = vec3(0.0); float total = 0.0;
          for (int i = 0; i < ${taps}; i++) {
            float r = sqrt((float(i) + 0.5) / ${taps.toFixed(1)}), a = float(i) * 2.39996;
            vec3 c = min(texture2D(map, vUv + vec2(cos(a), sin(a)) * r * radius).rgb, vec3(24.0));
            float w = 1.0 + 1.2 * smoothstep(1.0, 5.0, max(c.r, max(c.g, c.b))); // lamps open into discs
            sum += c * w; total += w;
          }
          gl_FragColor = vec4(sum / total, 1.0);
        }`,
    });
    // Few samples leave holes inside the disc of a small lamp: a second, narrow blur closes them.
    this.fill = new ShaderMaterial({
      depthTest: false, depthWrite: false, uniforms: { map: { value: this.soft.texture }, radius: { value: new Vector2() } }, vertexShader: VERT,
      fragmentShader: `varying vec2 vUv; uniform sampler2D map; uniform vec2 radius;
        void main() { vec3 sum = texture2D(map, vUv).rgb; for (int i = 0; i < 8; i++) { float a = float(i) * 2.39996, r = i < 3 ? 0.5 : 1.0; sum += texture2D(map, vUv + vec2(cos(a), sin(a)) * r * radius).rgb; } gl_FragColor = vec4(sum / 9.0, 1.0); }`,
    });
    const plane = new PlaneGeometry(2, 2); this.disc = new Mesh(plane, this.blur); this.disc.frustumCulled = false; this.pass.add(this.disc); this.gap = 1.15 / Math.sqrt(taps);
    this.quad = new Mesh(plane, new ShaderMaterial({
      depthTest: false, depthWrite: false, uniforms: { map: { value: this.even.texture } }, vertexShader: VERT,
      fragmentShader: `varying vec2 vUv; uniform sampler2D map;
        void main() { gl_FragColor = vec4(texture2D(map, vUv).rgb, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.quad.renderOrder = -1000; this.quad.frustumCulled = false;
  }

  /** what the stands are drawn into */
  get target(): WebGLRenderTarget { return this.sharp; }

  /** Size of the final picture in device pixels. */
  resize(w: number, h: number): void {
    const s = Math.min(this.scale, 900 / Math.max(w, h)), x = Math.max(2, Math.round(w * s)), y = Math.max(2, Math.round(h * s));
    this.aspect = w / h; this.sharp.setSize(x, y); this.soft.setSize(x, y); this.even.setSize(x, y);
  }

  render(r: WebGLRenderer, far: Scene, cam: PerspectiveCamera, focus: number): void {
    cam.getWorldDirection(this.fwd);
    const k = blurRadius(standsDistance(cam.position, this.fwd.x, this.fwd.z), focus, cam.fov);
    (this.blur.uniforms.radius!.value as Vector2).set(k / this.aspect, k); (this.fill.uniforms.radius!.value as Vector2).set((k * this.gap) / this.aspect, k * this.gap);
    const was = r.getRenderTarget();
    r.setRenderTarget(this.sharp); r.render(far, cam as Camera);
    this.disc.material = this.blur; r.setRenderTarget(this.soft); r.render(this.pass, this.flat);
    this.disc.material = this.fill; r.setRenderTarget(this.even); r.render(this.pass, this.flat);
    r.setRenderTarget(was);
  }
  dispose(): void { this.sharp.dispose(); this.soft.dispose(); this.even.dispose(); this.blur.dispose(); this.fill.dispose(); }
}
