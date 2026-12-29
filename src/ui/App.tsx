import { useEffect } from 'react';
import { bootQuality } from '../app/bootShell';
import { useGame } from '../app/store';
import type { GameController } from '../app/controller';
import { translate } from '../i18n';
import { Dock } from './Dock';
import { Ctl } from './hooks';
import { Play } from './Hud';
import { ProfileScreen } from './Profile';
import { Practice, Setup, Solo, Title } from './Menus';
import {FreeKickPractice} from './FreeKickPractice';
import { HeaderPractice } from './HeaderPractice';
import { PracticeSummaryScreen } from './PracticeSummaryScreen';
import { DuelResult, Lobby } from './Online';
import { Ranking } from './Ranking';
import { Road } from './Road';
import { Shop } from './Shop';
import { Team } from './Team';
import { Result, SettingsScreen, Stats } from './Reports';

export function App({ controller }: { controller: GameController | null }) {
  const screen = useGame((s) => s.screen), lang = useGame((s) => s.lang), duel = useGame((s) => s.duel !== null),bootFailure=useGame(s=>s.bootFailure),quality=useGame(s=>s.settings.quality),graphicsLost=useGame(s=>s.graphicsLost);
  useEffect(() => { document.title = translate(lang, 'appName'); }, [lang]);
  if(screen==='error'){
    const graphics=bootFailure==='graphics',retryLow=graphics&&bootQuality(quality,location.search)!=='low';
    return <div className="boot"><h1>{translate(lang,'appName')}</h1>
      <p role="alert">{translate(lang,graphics?'noGl':'bootFailed')}</p>
      <button className="big" onClick={()=>location.reload()}><b>{translate(lang,'bootRetry')}</b></button>
      {retryLow&&<button className="big" onClick={()=>{const url=new URL(location.href);url.searchParams.set('quality','low');location.replace(url.href);}}><b>{translate(lang,'qualitySafe')}</b></button>}
    </div>;
  }
  if (screen === 'boot' || !controller) return <div className="boot"><h1>{translate(lang, 'appName')}</h1><p>{translate(lang, 'loading')}</p><i /></div>;
  return (
    <Ctl.Provider value={controller}>
      {screen === 'title' && <Title />}{screen === 'road' && <Road />}{screen === 'setup' && <Setup />}{screen === 'practice' && <Practice />}{screen==='practiceSummary'&&<PracticeSummaryScreen/>}{screen==='freeKickPractice'&&<FreeKickPractice/>}{screen==='headerPractice'&&<HeaderPractice/>}{screen === 'play' && <Play />}
      {screen === 'solo' && <Solo />}{screen === 'team' && <Team />}{screen === 'shop' && <Shop />}{screen === 'lobby' && <Lobby />}{screen === 'ranking' && <Ranking />}
      {screen === 'result' && (duel ? <DuelResult /> : <Result />)}{screen === 'stats' && <Stats />}{screen === 'settings' && <SettingsScreen />}{screen === 'profile' && <ProfileScreen />}
      {graphicsLost&&screen!=='play'&&<p className="graphics-warning" role="status">{translate(lang,'graphicsWaiting')}</p>}
      <Dock />
    </Ctl.Provider>
  );
}
