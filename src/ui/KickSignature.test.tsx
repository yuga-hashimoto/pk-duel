// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {KickPicker,kickKey} from './Kicks';
import {Ctl} from './hooks';
import {emptyHud,useGame} from '../app/store';
import type {GameController} from '../app/controller';
import {translate} from '../i18n';

it('shows the actual signature technique in touch guidance and keyboard selection, never a plain drill',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const ctl={hub:{device:'touch'},choose:vi.fn()} as unknown as GameController;
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  try{
    useGame.getState().set({lang:'en',paused:false,hud:{...emptyHud,choosing:true,signatureTechnique:'curl'}});
    act(()=>root.render(<Ctl.Provider value={ctl}><KickPicker/></Ctl.Provider>));
    expect(host.querySelector('.signature-coach')?.textContent).toContain(translate('en',kickKey('curl')));
    act(()=>host.querySelector<HTMLButtonElement>('.tools button')!.click());
    expect(ctl.hub.guideOpen).toBe(true);expect(host.querySelector('.sheet li[data-signature]')?.textContent).toContain(translate('en',kickKey('curl')));
    act(()=>useGame.getState().patchHud({keys:true}));expect(ctl.hub.guideOpen).toBe(false);
    const sig=host.querySelector<HTMLButtonElement>('.kicks button[data-signature]')!;
    expect(sig.textContent).toContain(translate('en',kickKey('curl')));
    expect(sig.getAttribute('aria-description')).toBe('Signature kick');
    act(()=>useGame.getState().patchHud({signatureTechnique:null}));
    expect(host.querySelector('[data-signature]')).toBeNull();
  }finally{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();}
});
