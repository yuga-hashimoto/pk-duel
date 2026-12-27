import {localizeBootShell,showBootError} from './app/bootShell';
import {installPrompt} from './app/installPrompt';

const languages=navigator.languages??[navigator.language];
localizeBootShell(document,languages);
installPrompt.attach(window);
void import('./main').catch((error:unknown)=>{
  console.error('Game download failed',error);
  showBootError(document,languages,()=>location.reload());
});
