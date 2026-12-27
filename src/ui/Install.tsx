import { useGame } from '../app/store';
import { installPrompt } from '../app/installPrompt';
import { useT } from './hooks';

export function watchInstall(): void {
  installPrompt.attach(window);
  installPrompt.watch(canInstall=>useGame.getState().set({canInstall}));
}
const native = () => 'Capacitor' in window && (window as unknown as { Capacitor: { isNativePlatform?: () => boolean } }).Capacitor.isNativePlatform?.() === true;
export const isStandalone = () => native() || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone === true;
const ios = () => /iphone|ipad/i.test(navigator.userAgent) || (/mac/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

export function InstallHint() {
  const t = useT(), can = useGame((s) => s.canInstall);
  if (isStandalone()) return null;
  if (can) return <p className="install">{t('installT')} <button onClick={() => void installPrompt.prompt()}>{t('install')}</button></p>;
  return ios() ? <p className="install">{t('installT')} {t('installIos')}</p> : null;
}
