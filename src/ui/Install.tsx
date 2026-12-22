import { useGame } from '../app/store';
import { useT } from './hooks';

interface InstallEvent extends Event { prompt(): Promise<void> }
let pending: InstallEvent | null = null;
export function watchInstall(): void {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); pending = e as InstallEvent; useGame.getState().set({ canInstall: true }); });
  window.addEventListener('appinstalled', () => { pending = null; useGame.getState().set({ canInstall: false }); });
}
const native = () => 'Capacitor' in window && (window as unknown as { Capacitor: { isNativePlatform?: () => boolean } }).Capacitor.isNativePlatform?.() === true;
export const isStandalone = () => native() || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone === true;
const ios = () => /iphone|ipad/i.test(navigator.userAgent) || (/mac/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

export function InstallHint() {
  const t = useT(), can = useGame((s) => s.canInstall);
  if (isStandalone()) return null;
  if (can) return <p className="install">{t('installT')} <button onClick={() => void pending?.prompt()}>{t('install')}</button></p>;
  return ios() ? <p className="install">{t('installT')} {t('installIos')}</p> : null;
}
