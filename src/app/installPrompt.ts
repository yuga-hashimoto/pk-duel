interface InstallEvent extends Event {prompt():Promise<void>}

/** Capture the browser's one-use install prompt even before the heavy game module loads. */
export class InstallPromptCache {
  private target:EventTarget|null=null;
  private pending:InstallEvent|null=null;
  private changed:((available:boolean)=>void)|null=null;
  attach(target:EventTarget):void {
    if(this.target===target)return;
    this.target?.removeEventListener('beforeinstallprompt',this.onPrompt);
    this.target?.removeEventListener('appinstalled',this.onInstalled);
    this.target=target;
    target.addEventListener('beforeinstallprompt',this.onPrompt);
    target.addEventListener('appinstalled',this.onInstalled);
  }
  private onPrompt=(e:Event)=>{e.preventDefault();this.pending=e as InstallEvent;this.changed?.(true);};
  private onInstalled=()=>{this.pending=null;this.changed?.(false);};
  watch(fn:(available:boolean)=>void):void {this.changed=fn;fn(this.pending!==null);}
  async prompt():Promise<void>{
    const event=this.pending;
    if(!event)return;
    // The browser only allows one prompt call for each event.
    this.pending=null;this.changed?.(false);
    try{await event.prompt();}catch{ /* A dismissed or unavailable prompt is not a game error. */ }
  }
}
export const installPrompt = new InstallPromptCache();
