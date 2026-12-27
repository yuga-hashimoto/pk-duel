/** Auto follows the device, while existing explicit on/off choices stay explicit. */
export type CameraShakePreference = 'auto' | boolean;

export const cameraShakeEnabled = (preference: CameraShakePreference, reducedMotion: boolean): boolean =>
  preference === 'auto' ? !reducedMotion : preference;

/** MediaQueryList.matches stays current if the device setting changes during play. */
export function reducedMotionQuery(): MediaQueryList | null {
  try { return typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null; }
  catch { return null; }
}
