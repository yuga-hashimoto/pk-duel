interface OfflineProbe {
  controlled:boolean;
  scope:string;
  entry:string;
  resources:readonly string[];
  cache:Pick<CacheStorage,'match'>;
}

/** A controlling worker alone does not prove the current app can start offline.
 * Check the actual cached HTML and hashed startup files, not merely online status. */
export async function offlineFilesReady(probe:OfflineProbe):Promise<boolean>{
  if(!probe.controlled)return false;
  try{
    const scope=new URL(probe.scope),prefix=new URL('assets/',scope).pathname,entry=new URL(probe.entry,scope);
    if(entry.origin!==scope.origin||!entry.pathname.startsWith(prefix)||!/\/[^/]+\.js$/.test(entry.pathname))return false;
    const urls=[...new Set([entry.href,...probe.resources.map(r=>new URL(r,scope)).filter(u=>u.origin===scope.origin&&u.pathname.startsWith(prefix)&&/\.(?:js|css)$/.test(u.pathname)).map(u=>u.href)])];
    const names=urls.map(u=>new URL(u).pathname.split('/').at(-1)!);
    // Avoid saying ready on an incomplete page load. The production build separates both engines.
    if(!names.some(n=>n.startsWith('main-')&&n.endsWith('.js'))||!names.some(n=>n.startsWith('physics-engine-')&&n.endsWith('.js'))||!names.some(n=>n.startsWith('renderer-engine-')&&n.endsWith('.js')))return false;
    const opts={ignoreSearch:true}; // Workbox adds revision query parameters to unhashed HTML.
    const html=await probe.cache.match(new URL('index.html',scope).href,opts);
    if(!html?.ok||!(await html.text()).includes(entry.pathname.slice(scope.pathname.length)))return false;
    const cached=await Promise.all(urls.map(u=>probe.cache.match(u,opts)));
    return cached.every(r=>!!r?.ok);
  }catch{return false;}
}
