import type {DailyScoreModel,SurvivalScoreModel,SoloScoreModel,PracticeScoreModel} from './shareScore';
const LIMIT=20;
export const SCORE_IMAGE_SIZE=1080;

/** Only generic labels and the two sequences of outcomes enter the image. */
export function scoreImageModel(you:readonly boolean[],them:readonly boolean[],ownLabel:string,otherLabel:string) {
  const from=Math.max(0,Math.max(you.length,them.length)-LIMIT);
  const side=(kicks:readonly boolean[],label:string)=>({label,total:kicks.filter(Boolean).length,kicks:kicks.slice(from)});
  return {from,home:side(you,ownLabel),away:side(them,otherLabel)};
}
interface Target {
  canShare?: (data:ShareData)=>boolean;
  share?: (data:ShareData)=>Promise<void>;
}
export const imageShareSupported=(target:Target,file:File):boolean=>{
  try{return !!target.share&&!!target.canShare?.({files:[file]});}catch{return false;}
};
/** The words go with the picture where the device takes both; otherwise the picture goes alone. */
export async function shareScoreImage(target:Target,file:File,text?:string):Promise<'shared'|'cancelled'|'unavailable'> {
  if(!imageShareSupported(target,file))return 'unavailable';
  const aborted=(e:unknown)=>e instanceof DOMException&&e.name==='AbortError';
  try{
    if(text&&target.canShare!({files:[file],text})){
      try{await target.share!({files:[file],text});return 'shared';}
      catch(e){if(aborted(e))throw e;}
    }
    await target.share!({files:[file]});return 'shared';
  }catch(e){return aborted(e)?'cancelled':'unavailable';}
}

type Model=ReturnType<typeof scoreImageModel>;
const lime='#d5ff42',ink='#09111e',muted='#aabed0',paper='#f5f9fb';
const font=(n:number,weight=700)=>`${weight} ${n}px system-ui, sans-serif`;
function rounded(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number) {
  c.beginPath();c.moveTo(x+r,y);c.lineTo(x+w-r,y);c.quadraticCurveTo(x+w,y,x+w,y+r);c.lineTo(x+w,y+h-r);c.quadraticCurveTo(x+w,y+h,x+w-r,y+h);c.lineTo(x+r,y+h);c.quadraticCurveTo(x,y+h,x,y+h-r);c.lineTo(x,y+r);c.quadraticCurveTo(x,y,x+r,y);c.closePath();
}
function drawSide(c:CanvasRenderingContext2D,side:Model['home'],y:number) {
  rounded(c,56,y,968,202,20);c.fillStyle='#142339';c.fill();c.strokeStyle='#2c425b';c.lineWidth=2;c.stroke();
  c.fillStyle=paper;c.font=font(37);c.textAlign='left';c.fillText(side.label,88,y+48,850);
  for(let i=0;i<side.kicks.length;i++){
    const x=103+(i%10)*96,y0=y+96+Math.floor(i/10)*64;
    c.beginPath();c.arc(x,y0,22,0,Math.PI*2);c.lineWidth=4;
    if(side.kicks[i]){c.fillStyle=lime;c.fill();}
    else{c.strokeStyle=muted;c.stroke();}
  }
}

/** Render a self-contained, square, anonymous scorecard; no portraits, account data or network. */
export async function createScoreImage(model:Model,brand:string,windowLabel:string):Promise<File> {
  const canvas=document.createElement('canvas');canvas.width=canvas.height=SCORE_IMAGE_SIZE;
  const c=canvas.getContext('2d');if(!c)throw Error('Canvas unavailable');
  const gradient=c.createLinearGradient(0,0,1080,1080);gradient.addColorStop(0,'#1a3550');gradient.addColorStop(.58,ink);gradient.addColorStop(1,'#101c2e');
  c.fillStyle=gradient;c.fillRect(0,0,1080,1080);
  // Original stadium-inspired field markings, not a club crest or branded card.
  c.save();c.globalAlpha=.09;c.strokeStyle=paper;c.lineWidth=4;
  c.strokeRect(30,26,1020,1028);c.beginPath();c.moveTo(540,26);c.lineTo(540,1054);c.stroke();
  c.beginPath();c.arc(540,540,170,0,Math.PI*2);c.stroke();
  for(const x of [30,870])c.strokeRect(x,338,180,404);
  c.restore();
  c.fillStyle=lime;c.fillRect(56,52,12,84);
  c.fillStyle=paper;c.font=font(60,900);c.textAlign='left';c.fillText(brand.trim().slice(0,48)||'PK Stars',88,112,910);
  c.fillStyle='#334c66';c.fillRect(56,156,968,3);
  const [home,away]=[model.home,model.away];
  c.font=font(188,900);c.textAlign='center';c.fillStyle=home.total>away.total?lime:paper;c.fillText(String(home.total),290,351,320);
  c.fillStyle=away.total>home.total?lime:paper;c.fillText(String(away.total),790,351,320);
  c.fillStyle=muted;c.font=font(84,700);c.fillText('–',540,324);
  c.font=font(38,750);c.fillStyle=paper;c.fillText(home.label,290,409,365);c.fillText(away.label,790,409,365);
  drawSide(c,home,458);drawSide(c,away,684);
  if(model.from>0){c.fillStyle=muted;c.textAlign='center';c.font=font(30,500);c.fillText(windowLabel,540,927,950);}
  c.fillStyle=lime;c.beginPath();c.moveTo(56,987);c.lineTo(1024,987);c.lineTo(993,1001);c.lineTo(56,1001);c.closePath();c.fill();
  const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!blob)throw Error('Image unavailable');
  return new File([blob],'pk-score.png',{type:'image/png'});
}

/** Shared anonymous one-player field-styled score card. */
function challengeCanvas(brand:string){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=SCORE_IMAGE_SIZE;
  const c=canvas.getContext('2d');if(!c)throw Error('Canvas unavailable');
  const gradient=c.createLinearGradient(0,0,1080,1080);gradient.addColorStop(0,'#1a3550');gradient.addColorStop(.58,ink);gradient.addColorStop(1,'#101c2e');
  c.fillStyle=gradient;c.fillRect(0,0,1080,1080);
  c.save();c.globalAlpha=.09;c.strokeStyle=paper;c.lineWidth=4;c.strokeRect(30,26,1020,1028);
  c.beginPath();c.moveTo(540,26);c.lineTo(540,1054);c.arc(540,540,170,0,Math.PI*2);c.stroke();c.restore();
  c.fillStyle=lime;c.fillRect(56,52,12,84);
  c.fillStyle=paper;c.font=font(60,900);c.textAlign='left';c.fillText(brand.trim().slice(0,48)||'PK Stars',88,112,910);
  c.fillStyle='#334c66';c.fillRect(56,156,968,3);
  return {canvas,c};
}

/** One-player cards use actual outcomes and scale the marks to the series length. */
async function createSeriesScoreImage(model:Pick<DailyScoreModel,'score'|'metric'|'kicks'>,brand:string,heading:string,subtitle:string,filename:string):Promise<File> {
  const {canvas,c}=challengeCanvas(brand);
  c.textAlign='center';c.fillStyle=paper;c.font=font(48,800);c.fillText(heading,540,240,960);
  c.fillStyle=muted;c.font=font(34,600);c.fillText(subtitle,540,308,950);
  c.fillStyle=lime;c.font=font(200,900);c.fillText(`${model.score}/${model.kicks.length}`,540,550,920);
  c.fillStyle=paper;c.font=font(46,700);c.fillText(model.metric,540,620,950);
  rounded(c,56,674,968,200,20);c.fillStyle='#142339';c.fill();c.strokeStyle='#2c425b';c.lineWidth=2;c.stroke();
  const spacing=Math.min(180,900/model.kicks.length);
  model.kicks.forEach((won,i)=>{
    const x=540+(i-(model.kicks.length-1)/2)*spacing;c.beginPath();c.arc(x,774,Math.min(36,spacing*.4),0,Math.PI*2);c.lineWidth=5;
    if(won){c.fillStyle=lime;c.fill();}else{c.strokeStyle=muted;c.stroke();}
  });
  c.fillStyle=lime;c.fillRect(56,987,968,12);
  const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!blob)throw Error('Image unavailable');
  return new File([blob],filename,{type:'image/png'});
}

/** A daily keeper no-goal is not a fabricated save. */
export function createDailyScoreImage(model:DailyScoreModel,brand:string):Promise<File> {
  return createSeriesScoreImage(model,brand,model.challenge,`${model.date} · ${model.role}`,`pk-daily-${model.date}.png`);
}

/** Normal keeper scores count actual saves, not every no-goal. */
export function createSoloScoreImage(model:SoloScoreModel,brand:string):Promise<File>{
  return createSeriesScoreImage(model,brand,model.role,model.difficulty,'pk-solo.png');
}

/** Clearly label training and the actual single pace; the marks represent
 * the chosen practice objective, not automatically goals or saves. */
export function createPracticeScoreImage(model:PracticeScoreModel,brand:string):Promise<File>{
  const subtitle=`${model.role} · ${model.difficulty} · ${model.paceLabel} ${Math.round(model.pace*100)}%`;
  return createSeriesScoreImage(model,brand,model.practice,subtitle,'pk-practice.png');
}

/** A large, readable streak score without stuffing up to one hundred dots into an image. */
export async function createSurvivalScoreImage(model:SurvivalScoreModel,brand:string):Promise<File>{
  const {canvas,c}=challengeCanvas(brand);
  c.textAlign='center';c.fillStyle=paper;c.font=font(48,800);c.fillText(model.challenge,540,240,960);
  c.fillStyle=muted;c.font=font(34,600);c.fillText(`${model.role} · ${model.difficulty}`,540,310,950);
  c.fillStyle=lime;c.font=font(244,900);c.fillText(String(model.score),540,590,920);
  c.fillStyle=paper;c.font=font(46,700);c.fillText(model.metric,540,660,950);
  rounded(c,116,731,848,140,20);c.fillStyle='#142339';c.fill();c.strokeStyle='#2c425b';c.lineWidth=2;c.stroke();
  c.fillStyle=muted;c.font=font(40,700);c.fillText(`${model.kicksLabel} ${model.attempts}`,540,817,800);
  c.fillStyle=lime;c.fillRect(56,987,968,12);
  const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!blob)throw Error('Image unavailable');
  return new File([blob],'pk-streak.png',{type:'image/png'});
}
