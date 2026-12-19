import {playPremiumFX} from './premium-fx.js';

const ember=['trait','boule','mains'];
const ward=['bouclier','absorption','armure','contre'];
const gaze=['regard','maintien','instinct','charme','monstre','suggestion','amis','sommeil'];
const between=(lo,hi)=>lo+Math.random()*(hi-lo);

function smokeTexture(color){
 const sprite=document.createElement('canvas');
 sprite.width=sprite.height=96;
 const ctx=sprite.getContext('2d');
 for(let i=0;i<14;i++){
  const x=between(25,71), y=between(25,71), radius=between(12,27);
  const haze=ctx.createRadialGradient(x,y,0,x,y,radius);
  haze.addColorStop(0,`rgba(${color},.26)`);
  haze.addColorStop(.58,`rgba(${color},.11)`);
  haze.addColorStop(1,`rgba(${color},0)`);
  ctx.fillStyle=haze;
  ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
 }
 return sprite;
}

function playSmoke(id,onEnd,ambient=false){
 const layer=document.createElement('canvas');
 layer.className=ambient?'spell-fx spell-fx-ambient':'spell-fx';
 layer.setAttribute('aria-hidden','true');
 const ctx=layer.getContext('2d');
 if(!ctx){queueMicrotask(onEnd);return {stop(){}};}
 document.body.append(layer);
 const bounds=layer.getBoundingClientRect();
 const ratio=Math.min(devicePixelRatio||1,1.5);
 layer.width=Math.round(bounds.width*ratio);
 layer.height=Math.round(bounds.height*ratio);
 ctx.scale(ratio,ratio);
 const {width,height}=bounds;
 const scale=Math.min(width,height)/520;
 const x=width*.51, y=height*.44;
 const fire=ember.includes(id)||id==='trait-critique', barrier=ward.includes(id), eye=gaze.includes(id);
 const bolt=id==='trait'||id==='trait-critique', sliver=id==='piqure', duration=bolt||sliver?1040:1280;
 const light=fire?'255,175,84':barrier?'181,137,255':'207,122,250';
 const smoke=smokeTexture(fire?'103,52,119':'88,51,116');
 const mist=smokeTexture(fire?'238,101,63':'183,116,209');
 const particles=Array.from({length:87},(_,i)=>({
  angle:between(0,Math.PI*2),wind:between(-1,1),reach:between(72,320)*scale,
  size:between(35,145)*scale,spin:between(-1.6,1.6),life:between(.63,1),delay:i%5*.035,
  spark:i%3===0,
 }));
 let frame=0,ended=false;
 function stop(){
  ended=true;
  cancelAnimationFrame(frame);
  layer.remove();
 }
 const start=performance.now();
 function draw(now){
  if(ended)return;
  const t=(now-start)/duration;
  if(t>=1){stop();onEnd();return;}
  ctx.clearRect(0,0,width,height);
  const impact=bolt?Math.max(0,(t-.24)/.76):t;
  const strength=Math.sin(Math.PI*Math.min(impact,1));
  for(const [i,p] of particles.entries()){
   const t0=(impact-p.delay)/p.life;
   if(t0<=0||t0>=1)continue;
   const distance=p.reach*(barrier?.26+t0*.34:Math.pow(t0,.68));
   const angle=p.angle+t0*p.wind*1.1;
   const px=x+Math.cos(angle)*distance, py=y+Math.sin(angle)*distance*.68-t0*31*scale;
   ctx.save();
   ctx.translate(px,py);
   ctx.rotate(p.spin*t0);
   ctx.globalAlpha=Math.sin(t0*Math.PI)*(p.spark?.9:.7);
   if(p.spark){
    ctx.globalCompositeOperation='lighter';
    ctx.strokeStyle=`rgba(${light},.85)`;
    ctx.shadowColor=`rgb(${light})`;
    ctx.shadowBlur=6;
    ctx.beginPath();
    ctx.moveTo(0,0);
    ctx.lineTo(-p.wind*(4+15*t0)*scale,7*scale);
    ctx.stroke();
   }else{
    const size=p.size*(.55+t0*1.4);
    ctx.drawImage(i%2?mist:smoke,-size/2,-size/2,size,size);
   }
   ctx.restore();
  }
  ctx.save();
  ctx.translate(x,y);
  ctx.strokeStyle=`rgb(${light})`;
  ctx.shadowColor=ctx.strokeStyle;
  ctx.shadowBlur=13*scale;
  ctx.globalAlpha=.72*strength;
  if(eye){
   const w=(76+18*impact)*scale,h=31*scale*strength;
   ctx.beginPath();
   ctx.moveTo(-w,0);
   ctx.quadraticCurveTo(0,-h*2,w,0);
   ctx.quadraticCurveTo(0,h*2,-w,0);
   ctx.stroke();
   ctx.beginPath();
   ctx.ellipse(0,0,Math.max(1,h*.28),Math.max(1,h*.85),0,0,Math.PI*2);
   ctx.stroke();
  }
  if(sliver){
   const reach=105*scale*Math.min(1,t*5);
   ctx.beginPath();
   for(let i=0;i<=12;i++){
    const py=(i/6-1)*reach;
    const px=Math.sin(i*1.6)*9*scale+Math.sin(i*.65)*13*scale;
    if(i===0)ctx.moveTo(px,py);
    else ctx.lineTo(px,py);
   }
   ctx.stroke();
  }
  for(let i=0;i<3;i++){
   const radius=(36+i*17+impact*(barrier?33:101))*scale;
   ctx.beginPath();
   ctx.ellipse(0,0,radius,radius*(barrier?.89:.39),impact*.48+i*.63,i,Math.PI*1.74+i);
   ctx.stroke();
  }
  ctx.restore();
  if(bolt&&t<.35){
   const head=Math.min(1,t/.31), endX=x-(1-head)*width*.36, endY=y+(1-head)*height*.2;
   ctx.save();
   ctx.globalAlpha=Math.sin(Math.PI*t/.35);
   ctx.strokeStyle='rgb(255,217,161)';
   ctx.shadowBlur=20;
   ctx.shadowColor='#bc62f0';
   ctx.lineWidth=3*scale;
   ctx.beginPath();
   ctx.moveTo(endX-width*.17,endY+height*.065);
   ctx.quadraticCurveTo(endX-width*.05,endY-height*.07,endX,endY);
   ctx.stroke();
   ctx.restore();
  }
  frame=requestAnimationFrame(draw);
 }
 frame=requestAnimationFrame(draw);
 return {stop};
}


export function playSpellFX(id,onEnd){
 const shade=document.createElement('div');
 shade.className='spell-fx-shade';
 shade.setAttribute('aria-hidden','true');
 document.body.append(shade);
 let atmosphere;
 const done=()=>{shade.remove();atmosphere?.stop();onEnd();};
 const premium=playPremiumFX(id,done);
 if(premium)atmosphere=playSmoke(id,()=>{},true);
 const fx=premium??playSmoke(id,done);
 return {stop(){shade.remove();atmosphere?.stop();fx.stop();}};
}
