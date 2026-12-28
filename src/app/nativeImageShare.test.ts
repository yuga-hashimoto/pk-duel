// @vitest-environment jsdom
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {Directory,Filesystem} from '@capacitor/filesystem';
import {Share} from '@capacitor/share';
import {shareNativeImage} from './nativeImageShare';

vi.mock('@capacitor/filesystem',()=>({Directory:{Cache:'CACHE'},Filesystem:{readdir:vi.fn(),rmdir:vi.fn(),writeFile:vi.fn()}}));
vi.mock('@capacitor/share',()=>({Share:{canShare:vi.fn(),share:vi.fn()}}));
const file=()=>new File([new Uint8Array([137,80,78,71])],'pk-card-astra.png',{type:'image/png'});
const info=(name:string,mtime:number,type:'directory'|'file'='directory')=>({name,mtime,type,size:0,uri:'file:///unused'});
describe('native image export',()=>{
  beforeEach(()=>{
    vi.resetAllMocks();
    vi.mocked(Share.canShare).mockResolvedValue({value:true});
    vi.mocked(Share.share).mockResolvedValue({});
    vi.mocked(Filesystem.readdir).mockResolvedValue({files:[]});
    vi.mocked(Filesystem.writeFile).mockResolvedValue({uri:'file:///cache/pk-card-astra.png'});
  });
  it('writes only the original PNG bytes to private cache and opens the native sharesheet with that file',async()=>{
    expect(await shareNativeImage(file())).toBe('shared');
    expect(Filesystem.writeFile).toHaveBeenCalledExactlyOnceWith({path:expect.stringMatching(/^pk-duel-share\/[a-f0-9]{32}\/pk-card-astra\.png$/),data:'iVBORw==',directory:Directory.Cache,recursive:true});
    expect(Share.share).toHaveBeenCalledExactlyOnceWith({files:['file:///cache/pk-card-astra.png']});
    expect(Filesystem.rmdir).not.toHaveBeenCalled(); // recipient may still be reading the URI
  });
  it('cleans only old directories created by this exporter, and tolerates a missing cache',async()=>{
    const old='a'.repeat(32),fresh='b'.repeat(32);
    vi.mocked(Filesystem.readdir).mockResolvedValue({files:[info(old,Date.now()-90_000_000),info(fresh,Date.now()),info('unrelated',0),info('c'.repeat(32),0,'file')]});
    expect(await shareNativeImage(file())).toBe('shared');
    expect(Filesystem.rmdir).toHaveBeenCalledExactlyOnceWith({path:'pk-duel-share/'+old,directory:Directory.Cache,recursive:true});
    vi.mocked(Filesystem.readdir).mockRejectedValue(Error('not found'));
    expect(await shareNativeImage(file())).toBe('shared');
  });
  it('does not write or share unsafe paths, non-PNGs, or when native sharing is unavailable',async()=>{
    expect(await shareNativeImage(new File(['x'],'../secret.png',{type:'image/png'}))).toBe('unavailable');
    expect(await shareNativeImage(new File(['x'],'pk-score.png',{type:'text/plain'}))).toBe('unavailable');
    vi.mocked(Share.canShare).mockResolvedValue({value:false});
    expect(await shareNativeImage(file())).toBe('unavailable');
    expect(Filesystem.writeFile).not.toHaveBeenCalled();expect(Share.share).not.toHaveBeenCalled();
  });
  it('distinguishes cancellation from failure, and never opens a share sheet if writing fails',async()=>{
    vi.mocked(Share.share).mockRejectedValueOnce(Error('Share canceled'));
    expect(await shareNativeImage(file())).toBe('cancelled');
    vi.mocked(Share.share).mockClear();
    vi.mocked(Filesystem.writeFile).mockRejectedValueOnce(Error('disk full'));
    expect(await shareNativeImage(file())).toBe('unavailable');
    expect(Share.share).not.toHaveBeenCalled();
  });
  it('sends the words with the picture, the picture alone when refused, and nothing more after a dismissal',async()=>{
    expect(await shareNativeImage(file(),'words')).toBe('shared');
    expect(Share.share).toHaveBeenCalledExactlyOnceWith({files:['file:///cache/pk-card-astra.png'],text:'words'});
    vi.mocked(Share.share).mockClear().mockRejectedValueOnce(Error('unsupported'));
    expect(await shareNativeImage(file(),'words')).toBe('shared');
    expect(Share.share).toHaveBeenLastCalledWith({files:['file:///cache/pk-card-astra.png']});
    vi.mocked(Share.share).mockClear().mockRejectedValueOnce(Error('Share canceled'));
    expect(await shareNativeImage(file(),'words')).toBe('cancelled');
    expect(Share.share).toHaveBeenCalledOnce();
  });
});
