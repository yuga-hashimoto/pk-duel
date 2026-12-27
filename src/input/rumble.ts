/** Optional hardware feedback. It must never block the input or physics loop. */
export function rumbleGamepad(pad:Gamepad|null|undefined,ms:number):boolean {
  if(!pad?.connected||!Number.isFinite(ms)||ms<=0)return false;
  try{
    const actuator=pad.vibrationActuator;
    if(typeof actuator?.playEffect!=='function')return false;
    const duration=Math.round(Math.min(120,Math.max(24,ms*1.5)));
    void Promise.resolve(actuator.playEffect('dual-rumble',{startDelay:0,duration,
      strongMagnitude:Math.min(1,.15+ms/90),weakMagnitude:Math.min(1,.2+ms/80)})).catch(()=>undefined);
    return true;
  }catch{return false;}
}
