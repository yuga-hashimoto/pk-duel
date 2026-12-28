import { createRoot } from 'react-dom/client';
import { bootQuality } from './app/bootShell';
import { Club, useClub } from './app/club';
import { GameController, setHaptics } from './app/controller';
import { countEvent, countOpen } from './app/count';
import { HudCanvas } from './app/hudCanvas';
import { parseInvite, stripInvite } from './app/invite';
import { keysOf, useMoney } from './app/money';
import { useGame } from './app/store';
import { GameAudio } from './audio/audio';
import { initPhysics, PkWorld } from './core/world';
import { detectLang, loadLang, RTL, type Lang } from './i18n';
import { InputHub } from './input/hub';
import { GameView } from './render/gameView';
import { detectTier, type Tier } from './render/quality';
import { Storage } from './storage/db';
import { App } from './ui/App';
import { watchInstall } from './ui/Install';
import './ui/style.css';
import './ui/club.css';
import './ui/result.css';

const ui = createRoot(document.getElementById('root')!), $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const draw = (c: GameController | null) => ui.render(<App controller={c} />);
let wanted: Lang | null = null, failed = false;
const chosenLang = (): Lang => { const { language } = useGame.getState().settings; return language === 'auto' ? detectLang(navigator.languages ?? [navigator.language]) : language; };
/** Show the chosen language once its texts are here; English if they cannot be fetched. */
async function applyLang(): Promise<void> {
  const lang = chosenLang();
  wanted = lang;
  const ok = await loadLang(lang).then(() => true, (e: unknown) => { console.error(e); return false; });
  if (wanted !== lang) return; // another one was chosen meanwhile
  failed = !ok;
  const shown = ok ? lang : 'en';
  useGame.getState().set({ lang: shown });
  document.documentElement.lang = shown; document.documentElement.toggleAttribute('data-rtl', RTL.includes(shown));
}

function pickTier(want: string): Tier {
  if (want === 'low' || want === 'medium' || want === 'high') return want;
  let gpu = '';
  try { const gl = document.createElement('canvas').getContext('webgl2'), e = gl?.getExtension('WEBGL_debug_renderer_info'); gpu = gl && e ? String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)) : ''; gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* unknown GPU */ }
  return detectTier({ cores: navigator.hardwareConcurrency || 4, memory: (navigator as { deviceMemory?: number }).deviceMemory ?? 8, mobile: matchMedia('(pointer: coarse)').matches, gpu });
}

async function boot(): Promise<void> {
  const q = new URLSearchParams(location.search), g = useGame.getState();
  watchInstall(); g.set({ lang: chosenLang() === 'ja' ? 'ja' : 'en' }); draw(null); // the loading screen needs no download
  const storage = await Storage.open(q.get('db') ?? undefined), settings = await storage.loadSettings();
  g.set({ settings, records: storage.all(), persistent: storage.durable });
  storage.onDurabilityLost=()=>useGame.getState().set({persistent:false});
  // Initialization doesn't need to serialize independent locale, physics and local profile reads.
  const club=new Club(storage);
  await Promise.all([applyLang(),initPhysics(),club.open()]);
  useGame.subscribe((s, p) => { if (s.settings !== p.settings && (failed || s.settings.language !== p.settings.language)) void applyLang(); });
  window.addEventListener('online', () => {
    if(failed)void applyLang();
    // Reconcile pending offline lineup edits as soon as the browser reconnects.
    if(!q.has('offline'))void club.connect();
  });
  const savedQuality=settings.quality,quality=bootQuality(savedQuality,location.search);
  let view: GameView;
  try { view = new GameView($<HTMLCanvasElement>('gl'), pickTier(quality)); } catch (error) { console.error(error);g.set({ screen: 'error',bootFailure:'graphics' }); return; }
  const stage = $('stage'), audio = new GameAudio(), hub = new InputHub(stage), hud = new HudCanvas($<HTMLCanvasElement>('hud'));
  audio.volumes(settings);
  const size = () => { const w = stage.clientWidth, h = stage.clientHeight; view.resize(w, h); hud.resize(w, h); hub.resize(w,h); };
  size(); new ResizeObserver(size).observe(stage);
  const c = new GameController(view, audio, storage, hub, hud, new PkWorld(), club, savedQuality);
  view.onContextChange=lost=>c.graphicsChanged(lost);
  if(view.contextLost||view.renderer.getContext().isContextLost())c.graphicsChanged(true);
  if (q.has('seed')) c.setSeed(Number(q.get('seed')));
  c.frame(performance.now()); if(!useGame.getState().graphicsLost)view.warmUp();
  for (const e of ['pointerdown', 'keydown', 'touchend'] as const) window.addEventListener(e, () => audio.unlock(), { passive: true });
  document.addEventListener('visibilitychange', () => { c.interruptFrameMeasurement(); if (document.hidden) { const g = useGame.getState(); if (g.screen === 'play' && !g.duel && !g.paused) c.pause(); else if(g.screen==='headerPractice')c.interruptHeaderPractice(); audio.suspend(); } else audio.resume(); });
  // Read only once the game has started, so that a failed load can be retried with the link intact.
  const invite=parseInvite(location.search);
  if(q.has('d')||q.has('join')||q.has('l'))history.replaceState(history.state,'',stripInvite(location));
  g.set({ screen: 'title', invite }); draw(c); c.run();
  const returning=settings.tutorialDone||storage.all().length>0||club.token!==null;
  countOpen(returning);
  if(invite)countEvent(invite.kind==='dare'?'dare_open':'join_open');
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)countOpen(returning);});
  void nativeShell(club); if (!q.has('offline')) void club.connect();
  (window as unknown as { __pk: object }).__pk = { controller: c, store: useGame, club: useClub, money: useMoney, view };
}

/** Native extras (vibration, full screen, stores and videos); on the web the standard API is used. */
async function nativeShell(club: Club): Promise<void> {
  setHaptics((ms) => { try { navigator.vibrate?.(ms); } catch { /* not supported */ } });
  const { Capacitor } = await import('@capacitor/core');
  if (!Capacitor.isNativePlatform()) return;
  const [{ Haptics, ImpactStyle }, { StatusBar }] = await Promise.all([import('@capacitor/haptics'), import('@capacitor/status-bar')]);
  setHaptics((ms) => void Haptics.impact({ style: ms > 30 ? ImpactStyle.Heavy : ImpactStyle.Medium }).catch(() => undefined));
  await StatusBar.hide().catch(() => undefined);
  const keys = keysOf(Capacitor.getPlatform(), import.meta.env);
  if (!keys.rc && !keys.ad) return;
  const { nativeMoney } = await import('./app/money.native'), money = nativeMoney(keys);
  useMoney.setState({ money });
  // A sign-in that came first has not read the purchases yet.
  club.sells = money.shop; if (money.shop && useClub.getState().net === 'online') void club.sync();
}

boot().catch((e: unknown) => { console.error(e); useGame.getState().set({ screen: 'error',bootFailure:'engine' }); draw(null); });
