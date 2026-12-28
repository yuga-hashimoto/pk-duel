const ROOT='pk-duel-share';
const DAY=24*60*60*1000;
const namePattern=/^pk-[a-zA-Z0-9_.-]+\.png$/;
const exportDir=/^[a-f0-9]{32}$/;
const randomDir=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
function base64(file:File):Promise<string>{
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>{
      const data=typeof reader.result==='string'?reader.result:'',split=data.indexOf(',');
      if(split<0||!data.startsWith('data:image/png;base64,')){reject(Error('Invalid image'));return;}
      resolve(data.slice(split+1));
    };
    reader.onerror=()=>reject(reader.error??Error('Image unreadable'));
    reader.readAsDataURL(file);
  });
}

const cancelled=(e:unknown)=>/cancel/i.test(`${(e as {code?:unknown})?.code} ${(e as Error)?.message}`);

/** Native OS share sheet. Only private cache files made by this exporter are
 * shared or cleaned up; no gallery/storage permission or network is needed.
 * Retain recent files because a receiving app may still be reading its URI. */
export async function shareNativeImage(file:File,text?:string):Promise<'shared'|'cancelled'|'unavailable'>{
  if(file.type!=='image/png'||!namePattern.test(file.name))return 'unavailable';
  try{
    const [{Filesystem,Directory},{Share}]=await Promise.all([import('@capacitor/filesystem'),import('@capacitor/share')]);
    if(!(await Share.canShare()).value)return 'unavailable';
    try{
      const {files}=await Filesystem.readdir({path:ROOT,directory:Directory.Cache});
      const old=files.filter(entry=>entry.type==='directory'&&exportDir.test(entry.name)&&Number.isFinite(entry.mtime)&&entry.mtime<Date.now()-DAY);
      await Promise.allSettled(old.map(entry=>Filesystem.rmdir({path:`${ROOT}/${entry.name}`,directory:Directory.Cache,recursive:true})));
    }catch{/* First export or OS cache purge. */}
    const {uri}=await Filesystem.writeFile({path:`${ROOT}/${randomDir()}/${file.name}`,data:await base64(file),directory:Directory.Cache,recursive:true});
    if(!uri.startsWith('file://'))return 'unavailable';
    if(text){
      try{await Share.share({files:[uri],text});return 'shared';}
      catch(e){if(cancelled(e))return 'cancelled';/* Refused with words: send the picture alone. */}
    }
    await Share.share({files:[uri]});
    return 'shared';
  }catch(e){
    return cancelled(e)?'cancelled':'unavailable';
  }
}
