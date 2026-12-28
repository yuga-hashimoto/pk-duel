import {MAX_LEVEL,strengthOf,type Card} from '../core/cards';
import {cardText,translate,type Lang} from '../i18n';

const COLORS=[
  ['#dbe6f5','#46566f'],['#5dffc0','#04694f'],['#59c8ff','#0a3fae'],['#d08bff','#4a0fa8'],['#ffd75e','#b01238'],
] as const;
export const CARD_IMAGE_SIZE=1080;

/** An owned-card snapshot, with no account, match or payment information. */
export function cardImageModel(card:Card,level:number|undefined,lang:Lang){
  if(level===undefined||!Number.isInteger(level)||level<1||level>MAX_LEVEL)return null;
  return {id:card.id,name:cardText(lang,card.profile,'name'),rarity:card.rarity,role:translate(lang,card.kind==='keeper'?'keeper':'shooter'),
    level,max:level===MAX_LEVEL,strength:strengthOf(card,level),levelLabel:translate(lang,'levelN',{n:level}),strengthLabel:translate(lang,'strength')};
}
export type CardImageModel=NonNullable<ReturnType<typeof cardImageModel>>;
const font=(size:number,weight=700)=>`${weight} ${size}px system-ui, sans-serif`;
function loadPortrait(src:string):Promise<HTMLImageElement>{
  return new Promise((resolve,reject)=>{
    const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error('Portrait unavailable'));img.src=src;
  });
}

/** Draw a collectible-style square image from the bundled original portrait.
 *  Canvas never reads the game's live WebGL scene or any personal data. */
export async function createCardImage(model:CardImageModel,brand:string,portraitSrc:string):Promise<File>{
  const img=await loadPortrait(portraitSrc);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=CARD_IMAGE_SIZE;
  const c=canvas.getContext('2d');if(!c)throw Error('Canvas unavailable');
  const [bright,deep]=COLORS[model.rarity-1]??COLORS[0];
  const metal=c.createLinearGradient(0,0,1080,1080);metal.addColorStop(0,model.max?'#fff5c7':bright);metal.addColorStop(.35,model.max?'#b58835':deep);metal.addColorStop(.64,model.max?'#f9f7ef':bright);metal.addColorStop(1,model.max?'#9c6818':deep);
  c.fillStyle='#09111e';c.fillRect(0,0,1080,1080);c.fillStyle=metal;c.fillRect(24,24,1032,1032);
  const bg=c.createLinearGradient(0,0,900,1080);bg.addColorStop(0,deep);bg.addColorStop(.7,'#111b30');bg.addColorStop(1,'#070b14');
  c.fillStyle=bg;c.fillRect(46,46,988,988);
  const light=c.createRadialGradient(337,493,10,337,493,405);light.addColorStop(0,bright);light.addColorStop(1,'#0000');
  c.globalAlpha=.5;c.fillStyle=light;c.fillRect(46,46,988,988);c.globalAlpha=1;
  c.strokeStyle='#ffffff26';c.lineWidth=2;
  for(let i=0;i<7;i++){c.beginPath();c.moveTo(500+i*70,46);c.lineTo(1034,580+i*65);c.stroke();}
  c.fillStyle='#f4f6fb';c.font=font(48,900);c.textAlign='left';c.fillText(brand,86,126,760);
  c.strokeStyle=bright;c.lineWidth=3;c.beginPath();c.moveTo(86,157);c.lineTo(994,157);c.stroke();
  // Preserve original portrait aspect; reserved area leaves the card data unobscured.
  const scale=Math.min(550/img.naturalWidth,690/img.naturalHeight);
  const w=img.naturalWidth*scale,h=img.naturalHeight*scale;
  c.drawImage(img,340-w/2,198+(690-h)/2,w,h);
  c.textAlign='center';c.fillStyle=model.max?'#fff2b4':bright;c.font=font(48,900);c.fillText('★'.repeat(model.rarity),765,273,415);
  c.fillStyle='#f4f6fb';c.font=font(64,900);c.fillText(model.name,765,359,405);
  c.fillStyle='#d0daec';c.font=font(32,700);c.fillText(model.role,765,416,405);
  c.fillStyle='#111e30';c.fillRect(562,470,405,218);
  c.fillStyle=bright;c.font=font(33,700);c.fillText(model.strengthLabel,765,520,360);
  c.fillStyle='#f4f6fb';c.font=font(122,900);c.fillText(String(model.strength),765,650,365);
  c.fillStyle='#f4f6fb';c.font=font(43,800);c.fillText(model.levelLabel,765,754,405);
  if(model.max){c.fillStyle=metal;c.fillRect(623,792,284,76);c.fillStyle='#251a08';c.font=font(48,900);c.fillText('MAX',765,847,255);}
  c.fillStyle=metal;c.fillRect(86,927,908,5);
  c.fillStyle='#c6d2e4';c.font=font(32,700);c.fillText(brand,540,988,850);
  const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!blob)throw Error('Image unavailable');
  return new File([blob],`pk-card-${model.id}.png`,{type:'image/png'});
}
