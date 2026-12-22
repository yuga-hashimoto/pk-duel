import { useGame } from '../app/store';
import type { GameController } from '../app/controller';
import { translate } from '../i18n';
import { Ctl } from './hooks';
import { Play } from './Hud';
import { Practice, Setup, Title } from './Menus';
import { Result, SettingsScreen, Stats } from './Reports';

export function App({ controller }: { controller: GameController | null }) {
  const screen = useGame((s) => s.screen), lang = useGame((s) => s.lang);
  if (screen === 'error') return <div className="boot"><h1>PK DUEL</h1><p>{translate(lang, 'noGl')}</p></div>;
  if (screen === 'boot' || !controller) return <div className="boot"><h1>PK DUEL</h1><p>{translate(lang, 'loading')}</p><i /></div>;
  return (
    <Ctl.Provider value={controller}>
      {screen === 'title' && <Title />}{screen === 'setup' && <Setup />}{screen === 'practice' && <Practice />}{screen === 'play' && <Play />}
      {screen === 'result' && <Result />}{screen === 'stats' && <Stats />}{screen === 'settings' && <SettingsScreen />}
    </Ctl.Provider>
  );
}
