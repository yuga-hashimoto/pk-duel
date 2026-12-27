// @vitest-environment jsdom
import {afterEach,beforeEach,expect,it,vi,type Mock} from 'vitest';
import {copyReplayStill} from './replayStill';
import {GameController} from './controller';
import {useGame,emptyHud} from './store';

let source:HTMLCanvasElement,draw:ReturnType<typeof vi.fn>,encode:Mock<(cb:BlobCallback)=>void>;
beforeEach(()=>{
  source=document.createElement('canvas');source.width=3200;source.height=1600;
  draw=vi.fn();encode=vi.fn((cb:BlobCallback)=>cb(new Blob(['png'],{type:'image/png'})));
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({drawImage:draw} as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype,'toBlob').mockImplementation(encode);
  useGame.getState().set({paused:false,hud:emptyHud,screen:'play'});
});
afterEach(()=>{vi.restoreAllMocks();useGame.getState().set({screen:'title',paused:false,hud:emptyHud});});
it('copies the live framebuffer synchronously before asynchronous PNG encoding, bounding the image size and preserving aspect',async()=>{
  const promise=copyReplayStill(source);
  expect(draw).toHaveBeenCalledExactlyOnceWith(source,0,0,2160,1080);
  expect(encode).toHaveBeenCalled();
  const file=await promise;
  expect(file.name).toBe('pk-replay.png');expect(file.type).toBe('image/png');expect(file.size).toBeGreaterThan(0);
});
it('does not produce an empty or invalid PNG',async()=>{
  encode.mockImplementation((cb:BlobCallback)=>cb(null));
  await expect(copyReplayStill(source)).rejects.toThrow();
  source.width=0;await expect(copyReplayStill(source)).rejects.toThrow();
});
it('renders only a paused practice replay at its current cursor before capturing, without resuming or changing state',async()=>{
  const playReplay=vi.fn(),fake={flow:{kind:'practice'},stage:'replay',reviewPaused:true,replayT:-.2,sim:{result:{}},view:{renderer:{domElement:source}},playReplay};
  const c=Object.assign(Object.create(GameController.prototype) as object,fake) as unknown as GameController;
  const state=c as unknown as typeof fake;
  const file=await c.practiceCaptureFrame();expect(file?.type).toBe('image/png');
  expect(playReplay).toHaveBeenCalledExactlyOnceWith(0);expect(state.replayT).toBe(-.2);expect(state.reviewPaused).toBe(true);
  state.reviewPaused=false;expect(await c.practiceCaptureFrame()).toBeNull();
  state.reviewPaused=true;state.flow.kind='match';expect(await c.practiceCaptureFrame()).toBeNull();
  state.flow.kind='practice';state.stage='live';expect(await c.practiceCaptureFrame()).toBeNull();
  expect(playReplay).toHaveBeenCalledTimes(1);
});
