import {identity, spellById, spells, slotMax, startingGear, techniques, elements, statusList} from './catalogue.js';
import './mrc-core.js';
const {updatePool,bounded}=globalThis.RPGMRC;

export const key='foof-houn.sauvegarde.v1';
export const mod=n=>(n<0?'−':'+')+Math.abs(n);
const speed=identity.speed;
const require=(valid,message)=>{if(!valid)throw Error(message);};
const whole=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
const label=v=>String(v??'').trim().slice(0,100);
const blocked=new Set(['Incapable d’agir','Neutralisé','Inconscient','Paralysé','Pétrifié','Étourdi']);
const movementSpeed=s=>(s?.speed??speed)/(s?.exhaustion>=2?2:1);
const economy=s=>({action:true,bonus:true,reaction:true,movement:movementSpeed(s)});
export function initial(){
 return {version:2,revision:0,turn:1,closed:false,economy:economy(),hp:42,max:42,temp:0,hitDice:8,hitDiceMax:8,slots:[...slotMax],slotCaps:[...slotMax],acBase:10,acAdjustment:0,speed,resources:[],spellEdits:{},removedSpells:[],statuses:[],
 exhaustion:0,inspiration:false,death:{success:0,fail:0},concentration:null,checks:[],effects:[],gaze:null,locks:{regard:[],instinct:[]},
 recoveryUsed:false,recoveryOpen:false,time:0,teleAbility:null,handKnown:null,style:'normal',initiative:null,
 targets:[],targetId:null,prepared:spells.filter(s=>s.level).map(s=>s.id),gear:startingGear.map((name,i)=>({id:String(i),name,qty:name==='Parchemin'?10:1})),
 notes:'',history:[],reduce:false,favorites:[],pendingAttack:null,tableTurns:{},tableKeys:[],endedKeys:[],initiativeKeys:[]};
}
export function spellCatalog(s){
 return [...spells.map(sp=>s.spellEdits?.[sp.id]??sp),...Object.values(s.spellEdits??{}).filter(sp=>!spellById[sp.id])].filter(sp=>!s.removedSpells?.includes(sp.id));
}
export const lookupSpell=(s,id)=>spellCatalog(s).find(sp=>sp.id===id);
export function decode(raw){
 const s=typeof raw==='string'?JSON.parse(raw):raw;
 require([1,2].includes(s?.version)&&whole(s.revision,0,Number.MAX_SAFE_INTEGER)&&whole(s.hp,0,999)&&whole(s.max,1,999)&&s.hp<=s.max&&whole(s.temp,0,999),'Sauvegarde incompatible.');
 require(['effects','statuses','history','targets','prepared','gear','checks','tableKeys','endedKeys','initiativeKeys'].every(k=>Array.isArray(s[k]))&&s.economy&&s.locks&&s.death,'Sauvegarde incomplète.');
 const next={...initial(),...s,version:2};
 require(next.slotCaps.length===5&&next.slotCaps[0]===0&&next.slotCaps.every(n=>whole(n,0,99))&&next.slots?.length===5&&next.slots.every((n,i)=>whole(n,0,next.slotCaps[i])),'Emplacements invalides.');
 require(whole(next.hitDiceMax,0,99)&&whole(next.hitDice,0,next.hitDiceMax)&&whole(next.acBase,0,99)&&whole(next.acAdjustment,-99,99)&&Number.isFinite(next.speed)&&next.speed>=0&&next.speed<=999,'Ressources invalides.');
 require(Array.isArray(next.resources)&&Array.isArray(next.removedSpells)&&next.spellEdits&&typeof next.spellEdits==='object'&&Object.entries(next.spellEdits).every(([id,x])=>(Object.hasOwn(spellById,id)||/^mrc-[0-9a-f-]{36}$/i.test(id))&&x.id===id&&x.manualOnly===true&&typeof x.name==='string'&&whole(x.level,0,9)),'Grimoire invalide.');
 require(next.resources.every(x=>typeof x.id==='string'&&/^[0-9a-f-]{36}$/i.test(x.id)&&typeof x.name==='string'&&whole(x.max,0,999)&&whole(x.current,0,x.max)),'Ressources personnalisées invalides.');
 const spellFields=['id','name','school','range','components','duration','targets','notes','source'];
 for(const [id,x] of Object.entries(next.spellEdits)){
  require(spellFields.every(k=>typeof x[k]==='string')&&['action','bonus','reaction','rituel'].includes(x.time)&&typeof x.concentration==='boolean','Fiche personnalisée invalide.');
  next.spellEdits[id]={...Object.fromEntries(spellFields.map(k=>[k,x[k]])),level:x.level,time:x.time,concentration:x.concentration,kind:'manual',manualOnly:true};
 }
 require(next.resources.length<=100&&Object.keys(next.spellEdits).length<=150,'Sauvegarde trop volumineuse.');
 require(next.prepared.every(id=>lookupSpell(next,id)?.level>0)&&new Set(next.prepared).size<=identity.prepared,'Préparation invalide.');
 return next;
}
export const armor=s=>Math.max(0,(s.acBase??10)+(s.acAdjustment??0)+(s.effects.some(e=>e.id==='armure'&&e.target==='self')?3:0)+(s.effects.some(e=>e.id==='bouclier')?5:0));
export const disabled=s=>s.hp<=0||s.death.fail>=3||s.statuses.some(x=>blocked.has(x));
export const concentrationDC=damage=>Math.max(10,Math.floor(damage/2));
function clearConcentration(s){
 if(!s.concentration)return;
 const id=s.concentration.instance;
 s.effects=s.effects.filter(e=>e.instance!==id);
 s.checks=s.checks.filter(c=>c.instance!==id);
 s.concentration=null;
}
function loseConcentrationForState(s){if(disabled(s)&&s.concentration)clearConcentration(s);}
const die=faces=>1+Math.floor(Math.random()*faces);
export function d20(mode='normal',manual,rng=die){
 if(mode==='manual'){require(whole(manual,1,20),'Saisis un d20 entre 1 et 20.');return {natural:manual,dice:[manual]};}
 const dice=Array.from({length:mode==='adv'||mode==='dis'?2:1},()=>rng(20));
 return {natural:mode==='adv'?Math.max(...dice):Math.min(...dice),dice};
}
function rolls(count,faces,rng){return Array.from({length:count},()=>rng(faces));}
function spec(spell,level,crit=false){const [n,f]=spell.dice??[0,6];return [(n+(spell.plus??0)*Math.max(0,level-spell.level))*(crit?2:1),f];}
const total=values=>values.reduce((a,b)=>a+b,0);
export function economyReason(s,time){
 if(disabled(s))return 'Foof est incapable d’agir.';
 if(time!=='reaction'&&s.closed)return 'Le tour est terminé.';
 if(!s.economy[time])return {action:'Action utilisée.',bonus:'Action bonus utilisée.',reaction:'Réaction utilisée.'}[time];
 return '';
}
function spend(s,time){
 const reason=economyReason(s,time);
 require(!reason,reason);
 s.economy[time]=false;
}
function effect(s,id,target,name,extra={}){
 const row={key:crypto.randomUUID(),id,target,name,...extra};s.effects.push(row);return row;
}
export const attackRoll=(s,mode,manual)=>d20(adjustMode(s,mode??s.style,'attack'),manual);
export function adjustMode(s,mode,type){return mode!=='manual'&&(s.exhaustion>=3||type==='test'&&s.exhaustion>=1)?(mode==='adv'?'normal':'dis'):mode;}
function logged(s,title,summary,fx='',marks=[]){return {title,summary,fx,marks};}
function timeBudget(duration){
 return {'1 min':60,'1 h':3600,'8 h':28800,'Jusqu’à 1 h':3600}[duration]??0;
}
function strike(s,p,rng,spell=null,level=0){
 const mode=adjustMode(s,p.mode??s.style,'attack'), roll=p.rolled??d20(mode,p.manual,rng);
 require(whole(roll.natural,1,20)&&Array.isArray(roll.dice)&&roll.dice.includes(roll.natural),'Jet d’attaque invalide.');
 const bonus=spell?identity.attack:2, crit=p.verdict==='critical';
 const hit=p.verdict!=='miss';
 const name=spell?.name??'Bâton';
 const subtotal=roll.natural+bonus;
 const type=spell?.element??'contondant';
 const attack={...roll,bonus,total:subtotal,mode,target:label(p.target?.name),verdict:hit?(crit?'Critique':'Touché'):'Raté'};
 if(!hit)return {...logged(s,name,`Attaque ${subtotal} [${roll.dice.join(', ')}] · raté`,'',[{type,damage:0}]),verdict:'Raté',attack};
 const [count,faces]=spell?spec(spell,level,crit):[crit?2:1,p.twoHands?8:6];
 const dice=rolls(count,faces,rng);
 const extra=s.effects.find(e=>e.id==='absorption'&&e.meleeTurn===s.turn&&!e.used&&!spell);
 const add=extra?rolls(extra.dice[0]*(crit?2:1),extra.dice[1],rng):[];
 if(extra)extra.used=true;
 const damage=Math.max(0,total(dice)-(spell?0:1));
 const marks=[{type,damage,dice,formula:`${count}d${faces}${spell?'':' − 1'}`}];
 if(extra)marks.push({type:extra.element,damage:total(add),dice:add,formula:`${add.length}d${extra.dice[1]}`});
 return {...logged(s,name,`Attaque ${subtotal} [${roll.dice.join(', ')}] · ${crit?'critique':'touché'} · ${damage} ${type}${extra?' + '+total(add)+' '+extra.element:''}`,spell?.id??'',marks),verdict:attack.verdict,attack};
}
function removeGaze(s){
 if(!s.gaze)return;
 s.effects=s.effects.filter(e=>e.key!==s.gaze.key);
 s.gaze=null;
}
function lockGaze(s,id){if(!s.locks.regard.includes(id))s.locks.regard.push(id);}
function dieHit(s,amount,critical=false){
 if(!amount)return;
 if(s.death.success===3)s.death.success=0;
 s.death.fail=Math.min(3,s.death.fail+(critical?2:1));
}
function damage(s,p){
 require(whole(p.amount,0,999),'Dégâts invalides.');
 const type=p.element||'', raw=p.amount;
 const absorbed=s.effects.some(e=>e.id==='absorption'&&e.resistUntil>s.turn&&e.element===type);
 const resist=Boolean(p.resist)||absorbed;
 const shield=s.effects.some(e=>e.id==='bouclier');
 const amount=p.missile&&shield?0:Math.floor(raw/(resist?2:1))*(p.vulnerable?2:1);
 const buffer=Math.min(s.temp,amount), before=s.hp;
 s.temp-=buffer;s.hp=Math.max(0,s.hp-amount+buffer);
 if(amount>0&&amount-buffer>=before+s.max){s.death.fail=3;s.death.success=0;}
 else if(before===0&&amount>0)dieHit(s,amount,p.critical);
 loseConcentrationForState(s);
 if(amount>0&&s.concentration)s.checks.push({id:crypto.randomUUID(),instance:s.concentration.instance,dc:concentrationDC(amount),damage:amount});
 const detail=`${buffer} PV temporaires absorbés · ${s.hp}/${s.max} PV${resist?' · résistance':''}`;
 return logged(s,'Dégâts reçus',`${amount} ${type||'dégâts'} · ${detail}`,'',[{type,damage:amount,detail}]);
}
function cast(s,p,rng){
 const spell=lookupSpell(s,p.id);require(spell&&!spell.manualOnly,'Sort inconnu ou à résolution manuelle.');
 const l=spell.level?Number(p.level):0;
 if(spell.level){require(s.prepared.includes(spell.id),'Prépare ce sort après un repos long.');require(whole(l,spell.level,4)&&s.slots[l]>0,'Emplacement indisponible.');}
 if(spell.concentration&&s.concentration)require(p.replace,'Confirme le remplacement de la concentration.');
 spend(s,spell.time);if(l)s.slots[l]--;
 if(p.tablePreview){
  require(['boule','mains','sommeil'].includes(spell.id)&&!spell.concentration,'Sort de zone indisponible.');
  const [count,faces]=spec(spell,l);
  const dice=rolls(count,faces,rng), value=total(dice), formula=`${count}d${faces}`;
  const preview={id:crypto.randomUUID(),level:l,notes:spell.notes,duration:spell.duration};
  if(spell.kind==='pool'){
   return {...logged(s,spell.name,`Réserve ${value} PV · ${spell.duration}`,spell.id),
    preview,pool:{amount:value,dice,formula}};
  }
  const success=spell.half?Math.floor(value/2):0;
  return {...logged(s,spell.name,`JdS ${spell.ability} · DD ${identity.dc} · Échec ${value} · Réussite ${success} · ${spell.element}`,spell.id),
   preview:{...preview,ability:spell.ability,dc:identity.dc,type:spell.element,dice,formula,failure:value,success}};
 }
 const selection=(p.targets??[]).map(t=>({...t,name:label(t.name),id:label(t.id||t.name)})).filter(t=>t.name&&t.id);
 const targets=[...new Map(selection.map(t=>[t.id,t])).values()];
 if(spell.extraTarget)require(targets.length<=1+l-spell.level,'Trop de cibles pour cet emplacement.');
 if(['save','pool'].includes(spell.kind))require(targets.length>0,'Ajoute au moins une cible.');
 if(['piqure','suggestion'].includes(spell.id))require(targets.length===1,'Ce sort vise une seule cible.');
 if(spell.kind==='attack'){require(['hit','miss','critical'].includes(p.verdict),'Indique la décision de touche.');return strike(s,p,rng,spell,l);}
 let concentration;
 if(spell.concentration){
  clearConcentration(s);
  concentration={name:spell.name,id:spell.id,instance:crypto.randomUUID(),expires:s.time+timeBudget(spell.duration),targets:[]};
  s.concentration=concentration;
 }
 if(spell.kind==='save'){
  require(targets.every(t=>['fail','pass','immune','roll'].includes(t.result)),'Renseigne chaque sauvegarde.');
  for(const t of targets.filter(t=>t.result==='roll')){
   require(whole(t.modifier,-20,20),'Modificateur de sauvegarde invalide.');
   const result=d20(t.advantage??'normal',undefined,rng);t.save=result.natural+t.modifier;t.roll={...result,bonus:t.modifier,total:t.save,dc:identity.dc};t.result=t.save>=identity.dc?'pass':'fail';
  }
  const [count,faces]=spec(spell,l), dice=rolls(count,faces,rng), value=total(dice), notes=[], marks=[], outcomes=[];
  for(const t of targets){
   const fail=t.result==='fail';
   const base=t.result==='immune'?0:fail?value:spell.half?Math.floor(value/2):0;
   const dealt=Math.floor(base/(t.resist?2:1))*(t.vulnerable?2:1);
   const outcome=t.result==='immune'?'Immunité':fail?'JdS échoué':'JdS réussi';
   outcomes.push({target:t.name,verdict:outcome,roll:t.roll});
   if(count)marks.push({type:spell.element,damage:dealt,target:t.name,dice,formula:`${count}d${faces}`,detail:outcome,...(t.roll?{roll:t.roll}:{})});
   if(fail&&spell.effect){
    const instance=concentration?.instance;
    effect(s,spell.id,t.id,spell.effect,{targetName:t.name,instance,expires:instance?concentration.expires:timeBudget(spell.duration)?s.time+timeBudget(spell.duration):null,
      ...(spell.id==='piqure'?{endTurn:s.turn+1}:{}),...(spell.id==='fouet'?{targetTurn:true}:{}),
      ...(spell.id==='banni'?{native:!!t.native}:{}),...(spell.id==='suggestion'?{instruction:label(p.note)}:{})});
    concentration?.targets.push(t.id);
   }
   notes.push(t.name+(t.save===undefined?'':' ('+t.save+' / DD '+identity.dc+')')+' : '+(t.result==='immune'?'immunité':fail?'échec':'réussite')+(count?' · '+dealt+' '+spell.element:''));
  }
  if(concentration&&!concentration.targets.length)clearConcentration(s);
  return {...logged(s,spell.name,notes.join(' / '),spell.id,marks),outcomes:count?undefined:outcomes};
 }
 if(spell.kind==='pool'){
  require(targets.every(t=>t.immune||whole(t.hp,0,9999)),'PV de cible invalides.');
  const [n,f]=spec(spell,l), dice=rolls(n,f,rng);let pool=total(dice);
  const hits=new Set();
  for(const t of targets.filter(t=>!t.immune&&t.hp>0).sort((a,b)=>a.hp-b.hp)){
   require(whole(t.hp,1,9999),'PV de cible invalides.');
   if(t.hp>pool)break;
   pool-=t.hp;hits.add(t.id);effect(s,spell.id,t.id,'Endormi',{targetName:t.name,expires:s.time+60});
  }
  return {...logged(s,spell.name,`Réserve ${total(dice)} PV · ${targets.filter(t=>hits.has(t.id)).sort((a,b)=>a.hp-b.hp).map(t=>t.name).join(', ')||'aucune cible endormie'} · ${pool} PV restants`),
   pool:{amount:total(dice),remaining:pool,dice,formula:`${n}d${f}`},
   outcomes:targets.map(t=>({target:t.name,verdict:t.immune?'Immunité':hits.has(t.id)?'Endormi':'Éveillé'}))};
 }
 if(spell.kind==='armor'){
  require(p.eligible,'Confirme le consentement et l’absence d’armure.');
  const t=targets[0],target=t?.id??'self';
  s.effects=s.effects.filter(e=>e.id!=='armure'||e.target!==target);
  effect(s,'armure',target,'Armure de mage',{targetName:t?.name,expires:s.time+28800});
  return logged(s,spell.name,target==='self'?'CA de base 13 · 8 h':`${t.name} · CA de base 13 + DEX · 8 h`);
 }
 if(spell.kind==='shield'){
  require(p.eligible,'Confirme une attaque qui touche ou un Projectile magique.');
  effect(s,'bouclier','self','Bouclier',{startTurn:s.turn+1});
  return logged(s,spell.name,`CA ${armor(s)} · Projectile magique bloqué`,'bouclier');
 }
 if(spell.kind==='absorb'){
  require(elements.includes(p.element),'Type de dégâts invalide.');
  s.effects=s.effects.filter(e=>e.id!=='absorption');
  effect(s,'absorption','self','Absorption des éléments',{element:p.element,dice:spec(spell,l),resistUntil:s.turn+1,meleeTurn:s.turn+1,endTurn:s.turn+1});
  const received=p.amount!==''&&p.amount!=null?damage(s,{amount:Number(p.amount),element:p.element}):null;
  return logged(s,spell.name,`Résistance ${p.element}${received?' · '+received.summary:''}`);
 }
 if(spell.kind==='counter'){
  require(whole(p.enemyLevel,0,9),'Indique le niveau du sort à contrer.');
  const dc=10+p.enemyLevel;
  if(l>=p.enemyLevel)return logged(s,spell.name,'Sort interrompu automatiquement.','contre');
  const r=d20(adjustMode(s,p.mode??s.style,'test'),p.manual,rng), value=r.natural+5;
  return logged(s,spell.name,`INT ${value} contre DD ${dc} · ${value>=dc?'sort interrompu':'sort maintenu'}`,'contre');
 }
 const target=targets[0];
 if(concentration){concentration.targets=target?[target.id]:[];
  effect(s,spell.id,target?.id??'self',spell.name,{targetName:target?.name,instance:concentration.instance,expires:concentration.expires});}
 else if(timeBudget(spell.duration)){
  if(spell.id==='presti'&&p.note){
   require(s.effects.filter(e=>e.id==='presti').length<3,'Trois effets de Prestidigitation sont déjà actifs.');
   effect(s,spell.id,'self',spell.name,{expires:s.time+3600,instruction:label(p.note)});
  }
  if(spell.id==='main'){
   s.effects=s.effects.filter(e=>e.id!=='main');
   effect(s,spell.id,'self',spell.name,{expires:s.time+60,instruction:p.invisible?'Main invisible':''});
  }
 }
 return logged(s,spell.name,label(p.note)||spell.duration);
}
function technique(s,p,rng){
 const a=techniques[p.id];require(a,'Aptitude inconnue.');
 if(p.id==='maintien'){
  require(s.gaze&&s.gaze.endTurn===s.turn&&p.eligible,'Le maintien se fait au tour suivant, si la cible est encore à portée et peut te voir ou t’entendre.');
  spend(s,a.time);s.gaze.endTurn=s.turn+1;
  return logged(s,a.name,s.gaze.targetName);
 }
 const t=p.target, id=label(t?.id||t?.name), name=label(t?.name);
 require(id&&name&&p.eligible,'Choisis une cible et confirme les conditions à la table.');
 require(['fail','pass','immune','roll'].includes(p.verdict),'Confirme le résultat du JdS.');
 if(p.id==='tele')require(s.teleAbility,'Configure la caractéristique du don Télékinésiste.');
 if(p.verdict==='roll'){
  require(whole(p.modifier,-20,20),'Modificateur de sauvegarde invalide.');
  const dc=p.id==='tele'?11+Math.floor((identity.scores[s.teleAbility]-10)/2):identity.dc;
  p={...p,verdict:d20(p.advantage??'normal',undefined,rng).natural+p.modifier>=dc?'pass':'fail'};
 }
 require(!s.locks[p.id]?.includes(id),'Cible indisponible jusqu’au repos long.');
 spend(s,a.time);
 if(p.id==='regard'){
  if(p.verdict==='immune')return logged(s,a.name,name+' · immunisée');
  lockGaze(s,id);
  if(p.verdict==='pass')return logged(s,a.name,name+' · SAG réussie');
  removeGaze(s);
  const row=effect(s,'regard',id,'Charmé, neutralisé · vitesse 0',{targetName:name});
  s.gaze={key:row.key,target:id,targetName:name,endTurn:s.turn+1};
  return logged(s,a.name,name+' · charmé et neutralisé · vitesse 0','regard');
 }
 if(p.id==='instinct'){
  if(p.verdict==='pass')s.locks.instinct.push(id);
  return logged(s,a.name,p.verdict==='fail'?name+' redirige son attaque vers '+(label(p.note)||'la cible la plus proche')+' · à confirmer au MJ':name+(p.verdict==='immune'?' · immunisé':' · SAG réussie'));
 }
 return logged(s,a.name,name+(p.verdict==='fail'?(p.direction==='away'?' · repoussé de 1,5 m':' · attiré de 1,5 m')+' · à annoncer au MJ':p.verdict==='immune'?' · immunisé':' · FOR réussie'),p.verdict==='fail'?'tele':'');
}
function clock(s,seconds){
 s.time+=seconds;
 if(s.concentration?.expires<=s.time)clearConcentration(s);
 s.effects=s.effects.filter(e=>!e.expires||e.expires>s.time);
}
function closeTurn(s){
 if(s.closed)return;
 s.closed=true;
 if(!s.pendingAttack?.reaction)s.pendingAttack=null;
 if(s.gaze?.endTurn<=s.turn)removeGaze(s);
 s.effects=s.effects.filter(e=>!e.endTurn||e.endTurn>s.turn);
}
function nextTurn(s){
 closeTurn(s);s.pendingAttack=null;s.turn++;s.closed=false;s.economy=economy(s);
 clock(s,6);s.effects=s.effects.filter(e=>!e.startTurn||e.startTurn>s.turn);
}
function apply(s,type,p,rng){
 switch(type){
 case 'prepare-attack':{
  require(!s.pendingAttack,'Reprends ou annule le jet en attente.');
  require(p.id==='staff'||p.id==='trait'&&!lookupSpell(s,'trait')?.manualOnly&&lookupSpell(s,'trait'),'Attaque inconnue ou manuelle.');
  const reaction=p.id==='staff'&&!!p.reaction;
  const reason=economyReason(s,reaction?'reaction':'action');
  require(!reason,reason);
  require(label(p.target?.name),'Choisis une cible.');
  const mode=adjustMode(s,p.mode??s.style,'attack');
  s.pendingAttack={id:p.id,operation:crypto.randomUUID(),target:{id:label(p.target.id),name:label(p.target.name)},
   mode,rolled:d20(mode,p.manual,rng),twoHands:!!p.twoHands,reaction};
  return null;
 }
 case 'cancel-attack':
  require(s.pendingAttack?.operation===p.operation,'Jet en attente introuvable.');
  s.pendingAttack=null;return null;
 case 'resolve-attack':{
  const pending=s.pendingAttack;
  require(pending?.operation===p.operation,'Ce jet a déjà été résolu ou annulé.');
  require(['hit','miss','critical'].includes(p.verdict),'Indique la décision de touche.');
  s.pendingAttack=null;
  const target=p.target&&label(p.target.name)?{id:label(p.target.id),name:label(p.target.name)}:pending.target;
  const payload={...pending,target,verdict:p.verdict};
  if(pending.id==='trait')return cast(s,payload,rng);
  spend(s,pending.reaction?'reaction':'action');
  return strike(s,payload,rng);
 }
 case 'favorite':
  require(lookupSpell(s,p.id),'Sort inconnu.');
  s.favorites=s.favorites.includes(p.id)?s.favorites.filter(id=>id!==p.id):[...s.favorites,p.id];
  return null;
 case 'cast':return cast(s,p,rng);
 case 'technique':return technique(s,p,rng);
 case 'weapon':require(['hit','miss','critical'].includes(p.verdict),'Indique la décision de touche.');spend(s,p.reaction?'reaction':'action');return strike(s,p,rng);
 case 'basic':spend(s,'action');if(p.id==='Course')s.economy.movement+=movementSpeed(s);return logged(s,p.id,label(p.note)||'Action dépensée');
 case 'move':require(!s.closed&&!disabled(s)&&!s.statuses.some(x=>['Agrippé','Entravé'].includes(x))&&Number.isFinite(p.meters)&&p.meters>0&&p.meters<=s.economy.movement,'Déplacement indisponible.');s.economy.movement-=p.meters;if(p.breakGaze)removeGaze(s);return logged(s,'Déplacement',p.meters+' m');
 case 'damage':return damage(s,p);
 case 'heal':require(whole(p.amount,0,999)&&s.death.fail<3,'Soin invalide ou personnage mort.');s.hp=Math.min(s.max,s.hp+p.amount);if(s.hp)s.death={success:0,fail:0};return logged(s,'Soin',s.hp+'/'+s.max+' PV');
 case 'health':require(whole(p.hp,0,999)&&p.hp<=s.max&&whole(p.temp,0,999),'PV invalides.');s.hp=p.hp;s.temp=p.temp;if(s.hp)s.death={success:0,fail:0};loseConcentrationForState(s);return logged(s,'PV ajustés',s.hp+' PV · '+s.temp+' temporaires');
 case 'statuses':s.statuses=[...new Set(p.values.filter(x=>statusList.includes(x)))];require(whole(p.exhaustion,0,6),'Épuisement invalide.');s.exhaustion=p.exhaustion;if(s.exhaustion>=6){s.hp=0;s.death.fail=3;}loseConcentrationForState(s);return logged(s,'États',s.statuses.join(', ')||'Aucun');
 case 'roll':{
  const bonus=Number(p.bonus??0);require(whole(bonus,-20,20),'Modificateur invalide.');
  const mode=adjustMode(s,p.mode??s.style,p.kind);
  if(p.dice!==undefined)require(Array.isArray(p.dice)&&p.dice.length===(mode==='adv'||mode==='dis'?2:1)&&p.dice.every(n=>whole(n,1,20)),
   'Saisis un résultat de d20 entre 1 et 20 pour chaque dé.');
  let index=0;
  const r=d20(mode,p.manual,p.dice?()=>p.dice[index++]:rng), result=r.natural+bonus;
  if(p.useInspiration){require(s.inspiration,'Inspiration indisponible.');s.inspiration=false;}
  if(p.kind==='initiative'){s.initiative=result;if(p.requestId){require(!s.initiativeKeys.includes(p.requestId),'Initiative déjà envoyée.');s.initiativeKeys=[...s.initiativeKeys,p.requestId].slice(-50);}}
  return {...logged(s,label(p.name)||'Jet',`${result} · d20 [${r.dice.join(', ')}] ${mod(bonus)}`),roll:r,total:result,mode,bonus};
 }
 case 'concentration':{
  const c=s.checks.find(x=>x.id===p.id);require(c&&s.concentration?.instance===c.instance,'Sauvegarde de concentration expirée.');
  const r=d20(adjustMode(s,p.mode??s.style,'save'),p.manual,rng), ok=r.natural+1>=c.dc;
  s.checks=s.checks.filter(x=>x.id!==c.id);if(!ok)clearConcentration(s);
  return logged(s,'Concentration',`${r.natural+1} contre DD ${c.dc} · ${ok?'maintenue':'perdue'}`);
 }
 case 'economy':{
  require(['action','bonus','reaction'].includes(p.key)&&typeof p.available==='boolean','Économie invalide.');
  if(p.available)s.economy[p.key]=true;
  else spend(s,p.key);
  return null;
 }
 case 'death':{
  require(s.hp===0&&s.death.fail<3&&s.death.success<3,'JdS contre la mort indisponible.');
  const r=d20(p.mode??s.style,p.manual,rng);
  if(r.natural===20){s.hp=1;s.death={success:0,fail:0};}else if(r.natural>=10)s.death.success++;else s.death.fail+=r.natural===1?2:1;
  s.death.fail=Math.min(3,s.death.fail);return logged(s,'Sauvegarde contre la mort',`${r.natural} · ${s.death.success} réussites, ${s.death.fail} échecs`);
 }
 case 'drop':clearConcentration(s);return logged(s,'Concentration interrompue','Effets liés retirés.');
 case 'gaze-end':removeGaze(s);return logged(s,'Regard interrompu','La restriction reste valable jusqu’au repos long.');
 case 'effect':{
  const e=s.effects.find(x=>x.key===p.key);require(e,'Effet introuvable.');
  if(p.consume){
   require(e.id==='piqure','Cet effet ne fournit pas de dé.');
   s.effects=s.effects.filter(x=>x.key!==e.key);return logged(s,'Piqûre mentale','Malus au JdS : −'+rng(4));
  }
  if(e.key===s.gaze?.key)removeGaze(s);else{
   s.effects=s.effects.filter(x=>x.key!==e.key);
   if(e.instance&&e.instance===s.concentration?.instance){s.concentration.targets=s.concentration.targets.filter(x=>x!==e.target);if(!s.concentration.targets.length)clearConcentration(s);}
  }
  return logged(s,'Effet terminé',e.name);
 }
 case 'start-turn':{
  if(p.key){
   if(p.scope&&Number.isSafeInteger(p.turnStartRevision)){
    if((s.tableTurns[p.scope]??-1)>=p.turnStartRevision)return null;
    s.tableTurns[p.scope]=p.turnStartRevision;
   }
   if(s.tableKeys.includes(p.key))return null;
   s.tableKeys=[...s.tableKeys,p.key].slice(-250);s.recoveryOpen=false;
  }
  nextTurn(s);return logged(s,'Nouveau tour','Tour '+s.turn);
 }
 case 'end-turn':if(s.closed||p.key&&s.endedKeys.includes(p.key))return null;closeTurn(s);if(p.key)s.endedKeys=[...s.endedKeys,p.key].slice(-250);return logged(s,'Fin de tour','Tour '+s.turn);
 case 'short':{
  require(s.hp>0&&whole(p.dice,0,s.hitDice),'Nombre de dés de vie invalide.');
  const rolled=rolls(p.dice,6,rng);s.hitDice-=p.dice;s.hp=Math.min(s.max,s.hp+total(rolled)+p.dice);
  clock(s,3600);s.recoveryOpen=!s.recoveryUsed;return logged(s,'Repos court',`${s.hp}/${s.max} PV · ${s.hitDice} dés de vie`);
 }
 case 'recovery':{
  const plan=p.plan??[];require(s.recoveryOpen&&!s.recoveryUsed,'Restauration indisponible.');
  require(plan.length===4&&plan.every((n,i)=>whole(n,0,s.slotCaps[i+1]-s.slots[i+1])),'Choisis des emplacements dépensés.');
  const cost=plan.reduce((sum,n,i)=>sum+n*(i+1),0);require(cost>0&&cost<=4,'Récupération limitée à quatre niveaux cumulés.');
  plan.forEach((n,i)=>s.slots[i+1]+=n);s.recoveryUsed=true;s.recoveryOpen=false;
  return logged(s,'Restauration arcanique',cost+' niveaux récupérés');
 }
 case 'long':require(s.hp>0&&s.death.fail<3,'Un repos long requiert au moins 1 PV.');clock(s,28800);clearConcentration(s);removeGaze(s);s.effects=s.effects.filter(e=>e.expires>s.time);s.hp=s.max;s.temp=0;s.hitDice=Math.min(s.hitDiceMax,s.hitDice+4);s.slots=[...s.slotCaps];s.recoveryUsed=false;s.recoveryOpen=false;s.locks={regard:[],instinct:[]};if(p.supplies)s.exhaustion=Math.max(0,s.exhaustion-1);s.economy=economy(s);s.closed=false;return logged(s,'Repos long','PV, emplacements et jusqu’à quatre dés de vie récupérés.');
 case 'time':require(whole(p.seconds,1,86400),'Durée invalide.');clock(s,p.seconds);return logged(s,'Temps écoulé',p.seconds+' s');
 case 'settings':s.teleAbility=['INT','SAG','CHA'].includes(p.ability)?p.ability:null;s.handKnown=p.handKnown==='yes'?true:p.handKnown==='no'?false:null;s.reduce=!!p.reduce;s.style=['normal','adv','dis','manual'].includes(p.style)?p.style:'normal';return null;
 case 'inspiration':s.inspiration=!!p.active;return null;
 case 'mrc-economy':{require(['action','bonus','reaction'].includes(p.key)&&typeof p.available==='boolean','Économie invalide.');require(!s.pendingAttack||p.key!==(s.pendingAttack.reaction?'reaction':'action'),'Reprends ou annule le jet avant correction.');s.economy[p.key]=p.available;return logged(s,'Économie ajustée',p.key);}
 case 'mrc-pool':{
   const kind=p.kind,patch={},options={limit:kind==='hp'||kind==='resource'?999:99};
   if(p.current!==undefined)patch.current=p.current;if(p.max!==undefined)patch.max=p.max;
   if(kind==='hp'){
    const next=updatePool({current:s.hp,max:s.max},patch,options);require(next.max>0,'PV maximum doit être positif.');s.hp=next.current;s.max=next.max;
    if(s.hp)s.death={success:0,fail:0};loseConcentrationForState(s);
   }else if(kind==='slot'){
    require(whole(p.level,1,4),'Niveau d’emplacement invalide.');
    const next=updatePool({current:s.slots[p.level],max:s.slotCaps[p.level]},patch,options);
    s.slots[p.level]=next.current;s.slotCaps[p.level]=next.max;
   }else if(kind==='hitDice'){
    const next=updatePool({current:s.hitDice,max:s.hitDiceMax},patch,options);s.hitDice=next.current;s.hitDiceMax=next.max;
   }else if(kind==='resource'){
    const row=s.resources.find(r=>r.id===p.id);require(row,'Ressource inconnue.');Object.assign(row,updatePool(row,patch,options));
   }else if(kind==='temp'){require(p.max===undefined,'Pas de plafond de PV temporaires.');s.temp=bounded(p.current,0,999,'PV temporaires');}
   else throw Error('Ressource inconnue.');
   return logged(s,'Correction manuelle',kind==='slot'?'Emplacement N'+p.level:kind);
 }
 case 'mrc-resource':{
   const id=p.id||crypto.randomUUID(),name=label(p.name);require(name&&/^[0-9a-f-]{36}$/i.test(id),'Nom ou identifiant de ressource invalide.');
   const prev=s.resources.find(r=>r.id===id);require(prev||s.resources.length<100,'Trop de ressources.');
   const next=updatePool(prev??{current:0,max:0},{current:p.current,max:p.max},{limit:999});
   s.resources=s.resources.filter(r=>r.id!==id).concat({id,name,...next});return logged(s,'Ressource ajustée',name);
 }
 case 'mrc-resource-remove':require(p.confirm,'Confirme la suppression.');s.resources=s.resources.filter(r=>r.id!==p.id);return logged(s,'Ressource supprimée','Correction manuelle');
 case 'mrc-ac':s.acBase=bounded(p.base,0,99,'CA de base');s.acAdjustment=bounded(p.adjustment,-99,99,'Bonus / malus manuel');return logged(s,'CA ajustée',String(armor(s)));
 case 'mrc-movement':{
   require(Number.isFinite(p.current)&&p.current>=0&&p.current<=999,'Déplacement invalide.');
   if(p.speed!==undefined){require(Number.isFinite(p.speed)&&p.speed>=0&&p.speed<=999,'Vitesse invalide.');s.speed=p.speed;}
   s.economy.movement=p.current;return logged(s,'Déplacement ajusté',p.current+' m');
 }
 case 'mrc-death':{
   require(s.hp===0,'Les sauvegardes contre la mort ne sont actives qu’à 0 PV.');
   const success=bounded(p.success,0,3,'Succès'),fail=bounded(p.fail,0,3,'Échecs');require(success<3||fail<3,'Résultat incompatible.');s.death={success,fail};return logged(s,'JdS mort ajustés',success+' réussites / '+fail+' échecs');
 }
 case 'mrc-recovery':{
   require(typeof p.used==='boolean'&&typeof p.open==='boolean'&&!(p.used&&p.open),'Restauration incohérente.');s.recoveryUsed=p.used;s.recoveryOpen=p.open;return logged(s,'Restauration arcanique ajustée','État de disponibilité');
 }
 case 'mrc-locks':{
   const updates=p.locks??{[p.kind]:p.ids};
   require(Object.keys(updates).length>0&&Object.entries(updates).every(([k,ids])=>['regard','instinct'].includes(k)&&Array.isArray(ids)&&ids.length<=100),'Cibles invalides.');
   for(const [k,ids] of Object.entries(updates))s.locks[k]=[...new Set(ids.map(label).filter(Boolean))];return logged(s,'Restrictions de cibles ajustées',Object.keys(updates).join(', '));
 }
 case 'mrc-concentration':{
   require(!disabled(s),'Concentration indisponible.');
   const name=label(p.name),seconds=bounded(p.seconds,1,86400,'Durée restante');
   require(name,'Nom de concentration requis.');
   if(s.concentration&&p.edit===true){s.concentration.name=name;s.concentration.expires=s.time+seconds;for(const e of s.effects.filter(e=>e.instance===s.concentration.instance))e.expires=s.concentration.expires;}
   else{require(!s.concentration||p.replace===true,'Confirme le remplacement de la concentration.');clearConcentration(s);s.concentration={name,id:'mrc-manual',instance:crypto.randomUUID(),expires:s.time+seconds,targets:[]};}
   return logged(s,'Concentration ajustée',name);
 }
 case 'mrc-effect':{
   const name=label(p.name),seconds=bounded(p.seconds,1,86400,'Durée restante');require(name,'Nom d’effet requis.');
   if(p.key){const e=s.effects.find(e=>e.key===p.key);require(e&&!e.instance&&e.key!==s.gaze?.key,'Corrige une concentration ou un Regard actif depuis son contrôle dédié.');e.name=name;e.expires=s.time+seconds;}
   else effect(s,'mrc-manual','self',name,{expires:s.time+seconds});
   return logged(s,'Effet ajusté',name);
 }
 case 'mrc-spell':{
   const id=p.id||'mrc-'+crypto.randomUUID(),prior=lookupSpell(s,id);
   require(!p.id||prior,'Sort introuvable.');require(!prior||!(s.concentration?.id===id||s.pendingAttack?.id===id||s.effects.some(e=>e.id===id)),'Termine ou annule l’effet / le jet actif avant modification.');
   const name=label(p.name),level=bounded(p.level,0,9,'Niveau');require(name&&['action','bonus','reaction','rituel'].includes(p.time),'Sort invalide.');
   require(prior||Object.keys(s.spellEdits).length<150,'Trop de sorts personnalisés.');
   s.spellEdits[id]={id,name,level,time:p.time,school:label(p.school)||'Non renseignée',range:label(p.range)||'Non renseignée',components:label(p.components)||'Non renseignées',duration:label(p.duration)||'Non renseignée',targets:label(p.targets)||'À confirmer',concentration:!!p.concentration,notes:String(p.notes??'').slice(0,2000),source:label(p.source),kind:'manual',manualOnly:true};
   if(!level)s.prepared=s.prepared.filter(x=>x!==id);
   return logged(s,'Grimoire modifié',name+' · résolution manuelle');
 }
 case 'mrc-spell-remove':{
   const id=p.id;require(p.confirm&&lookupSpell(s,id),'Confirme le retrait du sort.');
   require(s.concentration?.id!==id&&s.pendingAttack?.id!==id&&!s.effects.some(e=>e.id===id),'Termine ou annule l’effet / le jet actif avant retrait.');
   s.removedSpells=[...new Set([...s.removedSpells,id])];delete s.spellEdits[id];s.prepared=s.prepared.filter(x=>x!==id);s.favorites=s.favorites.filter(x=>x!==id);
   return logged(s,'Sort retiré',id);
 }
 case 'mrc-spell-native':{
   const id=p.id;require(spellById[id]&&p.confirm,'Confirme la restauration du sort natif.');
   require(s.concentration?.id!==id&&s.pendingAttack?.id!==id&&!s.effects.some(e=>e.id===id),'Termine ou annule l’effet / le jet actif avant restauration.');
   delete s.spellEdits[id];s.removedSpells=s.removedSpells.filter(x=>x!==id);if(!spellById[id].level)s.prepared=s.prepared.filter(x=>x!==id);
   return logged(s,'Sort natif restauré',spellById[id].name);
 }
 case 'prepare':require(p.ids.every(id=>lookupSpell(s,id)?.level>0)&&new Set(p.ids).size<=identity.prepared,'Liste de préparation invalide.');s.prepared=[...new Set(p.ids)];return logged(s,'Grimoire préparé',s.prepared.length+' sorts préparés (après repos long)');
 case 'target':{
  require(label(p.name),'Nom de cible requis.');
  const id=p.id||crypto.randomUUID(), target={id,name:label(p.name),distance:Number.isFinite(p.distance)?p.distance:null};
  s.targets=s.targets.filter(t=>t.id!==id).concat(target);s.targetId=id;return null;
 }
 case 'select-target':s.targetId=label(p.id);return null;
 case 'notes':s.notes=String(p.text??'').slice(0,30000);return null;
 case 'gear':{
  const id=label(p.id)||crypto.randomUUID(),name=label(p.name);require(name&&whole(p.qty,0,999),'Inventaire invalide.');
  s.gear=s.gear.filter(x=>x.id!==id);if(p.qty)s.gear.push({id,name,qty:p.qty});return null;
 }
 default:throw Error('Commande inconnue.');
 }
}
export function transition(state,type,payload={},rng=die){
 const s=structuredClone(state);
 const result=apply(s,type,payload,rng);
 if(!result&&['start-turn','end-turn'].includes(type))return {state,result,replay:true};
 if(result){s.history.push({...result,time:s.time,turn:s.turn});s.history=s.history.slice(-100);}
 s.revision++;return {state:s,result};
}
export function openStore(storage){
 let state=initial(),warning='',previous=null,savedRaw=null,dirty=false;
 try{savedRaw=storage.getItem(key);if(savedRaw)state=decode(savedRaw);}catch{warning='Sauvegarde locale illisible. Exporte tes données avant de les remplacer.';}
 const listeners=new Set(), notify=()=>{for(const listener of listeners)listener(state);};
 function write(next,{force=false}={}){
  try{
   if(!force&&storage.getItem(key)!==savedRaw)throw Error('Conflit de sauvegarde · recharge cet onglet ou exporte avant de continuer.');
   const raw=JSON.stringify(next);storage.setItem(key,raw);savedRaw=raw;warning='';dirty=false;
  }catch(e){if(String(e?.message).startsWith('Conflit de sauvegarde')){warning=e.message;notify();throw e;}warning='Sauvegarde indisponible · réessaie ou exporte avant de fermer.';dirty=true;}
  state=next;notify();
 }
 return {
  getState:()=>state, warning:()=>warning, dirty:()=>dirty,
  retry(){write(state);return !dirty;},
  subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn);},
  run(type,p){const out=transition(state,type,p);if(!out.replay){previous=state;write(out.state);}return out;},
  canUndo:()=>Boolean(previous&&state.pendingAttack?.operation===previous.pendingAttack?.operation&&JSON.stringify(state.tableKeys)===JSON.stringify(previous.tableKeys)&&JSON.stringify(state.endedKeys)===JSON.stringify(previous.endedKeys)&&JSON.stringify(state.initiativeKeys)===JSON.stringify(previous.initiativeKeys)),
  undo(){require(this.canUndo(),'Cette opération ne peut plus être annulée.');const next={...previous,revision:state.revision+1};previous=null;write(next);},
  import(raw){const next=decode(raw);previous=null;write({...next,revision:Math.max(state.revision,next.revision)+1},{force:true});}
 };
}
