import {identity, spellById, spells, slotMax, techniques, elements, statusList} from './catalogue.js';
import {openStore, armor, mod, economyReason, disabled, adjustMode, key, spellCatalog, lookupSpell} from './moteur.js';
import {tableClient} from './connect.js';
import {playSpellFX} from './spell-fx.js';

const root=document.querySelector('#mock'), dialog=document.querySelector('#dialogue'), ribbon=document.querySelector('#resolution');
const store=openStore(localStorage);
let submitting=false, nextAttack={};
let socialPane='skills', socialMode='normal', physical=false, socialInspiration=false;
const abilityNames={FOR:'Force',DEX:'Dextérité',CON:'Constitution',INT:'Intelligence',SAG:'Sagesse',CHA:'Charisme'};
const socialGroups={
 skills:Object.entries(identity.skills).map(([name,bonus])=>({name,bonus,kind:'test'})),
 abilities:Object.entries(identity.scores).flatMap(([code,score])=>[
  {name:abilityNames[code],bonus:Math.floor((score-10)/2),kind:'test'},
  {name:'Sauvegarde · '+abilityNames[code],bonus:identity.saves[code],kind:'save'},
 ]),
};
const socialDice=[...socialGroups.skills,...socialGroups.abilities];
let network, tab='Combat', active='fouet', filter='all', query='', lastNotice=0, cleanup=0, stage, submitForm;
const state=()=>store.getState(), view=()=>network?.view()??{targets:[]};
window.FoofTablet={profile:()=>Object.entries(identity.scores).map(([id,score])=>({name:abilityNames[id],abbr:id,score,check:Math.floor((score-10)/2),save:identity.saves[id],saveProf:['INT','SAG'].includes(id)})),roll:(a,kind,mode)=>{const s=state();if(kind==='save'&&['FOR','DEX'].includes(a.abbr)&&s.statuses.some(x=>['Paralysé','Étourdi','Inconscient','Pétrifié'].includes(x))){message('JdS '+a.abbr,'Échec automatique · état actif');return;}if(kind==='save'&&a.abbr==='DEX'&&s.statuses.includes('Entravé'))mode=mode==='adv'?'normal':'dis';const result=store.run('roll',{kind,name:(kind==='save'?'JdS ':'Test ')+a.name,bonus:kind==='save'?a.save:a.check,mode}).result;if(kind==='save')message(result.title,result.summary);else window.CompanionSocialDice?.show({label:result.title,dice:result.roll.dice,bonus:result.bonus,total:result.total,mode:result.mode});render()},mode:()=>nextAttack.mode??state().style,setMode:m=>{nextAttack={...nextAttack,mode:m,manual:undefined};render()},state};
const tabs=['Combat','Grimoire','Social','Groupe','Personnage','Inventaire','Notes'];
const damageTypes=['acide','contondant','force','feu','foudre','froid','nécrotique','perforant','poison','psychique','radiant','tonnerre','tranchant'];
const sharedSvgIcons=new Set(['boule','monstre','presti','suggestion','trait']);
const spellIcons=Object.fromEntries(spells.map(({id})=>[id,id+(sharedSvgIcons.has(id)?'.svg':'.webp')]));
Object.assign(spellIcons,{regard:'regard.webp',maintien:'regard.webp',tele:'tele.webp',instinct:'instinct.webp'});
const times={action:'Action',bonus:'Action bonus',reaction:'Réaction',rituel:'Rituel'};
const grimoire=()=>spellCatalog(state());
const known=id=>lookupSpell(state(),id);
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(text,cmd,id='',style='quiet',off=false)=>`<button type="button" class="${style}" data-cmd="${cmd}" data-id="${escape(id)}"${off?' disabled':''}>${text}</button>`;
const icon=type=>{
 const entry=window.RPGVisualTypes.damage(type);
 return entry?`<img alt="" src="./assets/${entry.filename_64}">`:'';
};
const glyph=(id,type)=>`<span class="glyph ${type==='feu'||type==='contondant'?'amber':''}" aria-hidden="true">${spellIcons[id]?
 `<img alt="" src="./assets/sorts/${spellIcons[id]}">`:icon(type)}</span>`;
const field=(name,title,options='')=>`<label class="field">${title}<input name="${name}" ${options}></label>`;
const check=(name,title,selected=false)=>`<label class="check"><input type="checkbox" name="${name}" ${selected?'checked':''}>${title}</label>`;
const select=(name,title,options,value)=>`<label class="field">${title}<select name="${name}">${options.map(([id,n])=>`<option value="${escape(id)}"${String(value)===String(id)?' selected':''}>${escape(n)}</option>`).join('')}</select></label>`;
const choices=[['normal','Normal'],['adv','Avantage'],['dis','Désavantage'],['manual','Jet manuel']];
const modeForm=(mode=state().style)=>`<div class="data-grid">${select('mode','Mode de jet',choices,mode)}${field('manual','d20 manuel','type="number" min="1" max="20" inputmode="numeric"')}</div>`;
const numeric=(f,key)=>Number(f.get(key));
const announced=()=>({id:crypto.randomUUID(),name:'Cible annoncée'});
const submitChoice=(text,name,value,style='quiet')=>`<button type="submit" class="${style}" name="${name}" value="${value}">${text}</button>`;
function nameTarget(id){return state().targets.find(t=>t.id===id)?.name??id;}
function showResult(result){
 if(!result)return;
 const token=++lastNotice;
 clearTimeout(cleanup);
 stage?.stop();
 stage=null;
 window.CompanionResultFocus.hide();
 if(result.preview){
  const show=()=>{
   if(token!==lastNotice)return;
   stage=null;
   const a=result.preview;
   const transmission=result.sent?'Déclaration envoyée au MJ':view().connected?'Résultat local · transmission à Encounter indisponible.':'Mode local';
   window.CompanionResultFocus.showStructured({
    eventId:a.id,
    title:`${result.title} · N${a.level}${a.ability?` · JdS ${abilityNames[a.ability]} DD ${a.dc}`:` · ${a.duration}`}`,
    pool:result.pool,
    damages:a.ability?[
     {target:'Échec',type:a.type,amount:a.failure,formula:a.formula,dice:a.dice},
     {target:'Réussite',type:a.type,amount:a.success},
    ]:undefined,
    outcomes:[{target:transmission,verdict:a.notes}],
   });
  };
  ribbon.hidden=true;
  if(!result.fx||state().reduce||matchMedia('(prefers-reduced-motion: reduce)').matches){show();return;}
  requestAnimationFrame(()=>{
   if(token===lastNotice)stage=playSpellFX(result.fx,show);
  });
  return;
 }
 const damages=(result.marks??[]).map(({damage,...part})=>({...part,amount:damage}));
 const title=result.verdict?`${result.title} · ${result.verdict}`:result.title;
 const structured=(damages.length||result.attack||result.outcomes||result.pool)&&window.CompanionResultFocus.showStructured({
  title,damages,attack:result.attack,outcomes:result.outcomes,pool:result.pool
 });
 ribbon.hidden=!!structured;
 if(!structured){
  ribbon.innerHTML=`<strong>${escape(title)}</strong><p>${escape(result.summary)}</p>`;
  cleanup=setTimeout(()=>{if(token===lastNotice)ribbon.hidden=true;},5400);
 }
 if(!result.fx||state().reduce||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  if(token!==lastNotice)return;
  stage=playSpellFX(result.fx,()=>{if(token===lastNotice)stage=null;});
 }));
}
function message(title,summary){showResult({title,summary,marks:[]});}
function go(type,payload){
 const result=store.run(type,payload).result;
 if(store.dirty?.()){message('Correction non sauvegardée',store.warning());return result;}
 const fx=result?.fx==='trait'&&result.verdict==='Critique'?'trait-critique':result?.fx||(type==='cast'?payload.id:'');
 const sent=result?.preview?network?.spellIntent(result):false;
 showResult(fx?{...result,fx,sent}:result);
 return result;
}
function open(title,body,save,cta='Valider',extra='',variant=''){
 const cancel=variant==='hit'?button('Annuler le jet','cancel-attack',state().pendingAttack.operation):button('Fermer','close');
 dialog.classList.toggle('hit-box',variant==='hit');
 dialog.setAttribute('aria-label',title);
 submitForm=save;
 dialog.innerHTML=`<form><h2>${escape(title)}</h2>${body}<div class="form-error" data-error role="alert"></div><div class="buttons">${extra}${cancel}${save&&cta?`<button class="primary" type="submit">${cta}</button>`:''}</div></form>`;
 if(!dialog.open)dialog.showModal();
}
function head(){
 const n=view();
 const label=n.connected?'● Table Libre':'○ Autonome';
 return `<header class="apphead"><div class="brand"><img src="./assets/embleme.webp" alt=""><div><h1>Foof Houn</h1><small>Magicien 8 · École de l’enchantement</small></div></div><nav class="tabs" aria-label="Onglets">${tabs.map(n=>`<button data-cmd="tab" data-id="${n}" class="${tab===n?'on':''}" ${tab===n?'aria-current="page"':''}>${n}</button>`).join('')}</nav><button class="connected" data-cmd="connect">${label}<small>${n.connected?escape(n.room||'RPG Connect'):'RPG Connect'}</small></button></header>`;
}
function stats(){
 const s=state(), hp=100*s.hp/s.max;
 return `<section class="stats" aria-label="État du personnage">
 <div class="stat"><small>Points de vie</small><button data-cmd="health"><strong>${s.hp} <small>/ ${s.max}</small></strong></button><div class="hpbar" style="width:${hp}%"></div></div>
 <div class="stat"><small>PV temporaires</small><button data-cmd="health"><strong>${s.temp}</strong></button></div>
 <div class="stat"><small>CA</small><button data-cmd="mrc-ac"><strong>${armor(s)}</strong></button></div>
 <div class="stat"><small>Initiative</small><button data-cmd="initiative"><strong>${s.initiative??'+0'}</strong></button></div>
 <div class="stat"><small>Concentration</small><button data-cmd="effects"><strong class="word">${escape(s.concentration?.name||'Aucune')}${s.checks.length?' · JdS':''}</strong></button></div>
 <div class="stat"><small>États actifs</small><button data-cmd="conditions"><strong class="word">${s.statuses.length||s.exhaustion?`${s.statuses.length} état${s.statuses.length!==1?'s':''}${s.exhaustion?' · Fatigue '+s.exhaustion:''}`:'Aucun'}</strong></button></div></section>`;
}
function poolRow(name,id,current,max,step=1){
 return `<div class="mrc-row"><span>${escape(name)}</span>${button('−','mrc-minus',id,'mrc-step',current<step)}<output aria-live="polite">${current}${max!=null?'/'+max:''}</output>${button('+','mrc-plus',id,'mrc-step',max!=null&&current+step>max||max==null&&current+step>999)}</div>`;
}
function slots(){
 const s=state();
 return `<section class="panel panel-body combat-slots"><div class="panel-head"><h2>Emplacements</h2>${button('Modifier','mrc-edit','','quiet')}</div>
 <div class="slot-grid">${s.slotCaps.slice(1).map((max,i)=>poolRow('Niv. '+(i+1),'slot:'+String(i+1),s.slots[i+1],max)).join('')}</div>
 <div class="mrc-resources"><h3>Corrections</h3>${poolRow('PV','hp',s.hp,s.max)}${poolRow('PV temp.','temp',s.temp,null)}${poolRow('Dés de vie','hitDice',s.hitDice,s.hitDiceMax)}${s.resources.map(r=>poolRow(r.name,'custom:'+r.id,r.current,r.max)).join('')}
 ${button(s.inspiration?'Retirer inspiration':'Ajouter inspiration','inspire')}${button('Économie, états, classe','mrc-edit')}</div></section>`;
}
function poolInfo(key){
 const s=state(),[kind,id]=key.split(':');
 if(kind==='slot'){const level=Number(id);return {kind,level,current:s.slots[level],max:s.slotCaps[level]};}
 if(kind==='custom'){const r=s.resources.find(r=>r.id===id);if(!r)throw Error('Ressource inconnue.');return {...r,kind:'resource'};}
 if(kind==='hp')return {kind,current:s.hp,max:s.max};
 if(kind==='temp')return {kind,current:s.temp,max:null};
 if(kind==='hitDice')return {kind,current:s.hitDice,max:s.hitDiceMax};
 throw Error('Ressource inconnue.');
}
function adjustPool(key,delta){
 const row=poolInfo(key);go('mrc-pool',{kind:row.kind,id:row.id,level:row.level,current:row.current+delta});
}
function mrcEdit(){
 const s=state();
 const fields=[['PV','hp'],['PV temporaires','temp'],['Dés de vie','hitDice'],...s.slotCaps.slice(1).map((_,i)=>['Emplacement N'+(i+1),'slot:'+(i+1)]),...s.resources.map(r=>[r.name,'custom:'+r.id])];
 open('Édition des ressources',`<p class="summary">Correction seule, sans lancer ni dépenser d’action. Les valeurs d’emplacement et ressources privées restent sur cet appareil.</p>
 <div class="mrc-advanced">${fields.map(([name,id])=>{const r=poolInfo(id);return button(escape(name)+' · '+r.current+(r.max==null?'':'/'+r.max),'mrc-pool-edit',id);}).join('')}</div>
 <div class="mrc-advanced">${button('CA · '+armor(s),'mrc-ac')}${button('Déplacement · '+s.economy.movement+' m','mrc-movement')}${button('Actions / bonus / réaction','mrc-economy')}${button('États et épuisement','conditions')}${button('Concentration et effets','effects')}${s.hp===0?button('JdS mort · correction','mrc-death'):''}${button('Restauration arcanique','mrc-recovery')}${button('Restrictions Regard / Charme','mrc-locks')}${button('Ajouter ressource personnalisée','mrc-resource')}${button('Inventaire','tab','Inventaire')}</div>
 ${store.dirty()?button('Réessayer la sauvegarde','mrc-retry'):''}${button('Annuler dernière opération','undo','','quiet',!store.canUndo())}`);
}
function directNumber(f,name){const raw=f.get(name);if(raw===null||String(raw).trim()==='')throw Error('Valeur requise : '+name);return Number(raw);}
function mrcPoolEdit(key){
 const r=poolInfo(key);
 open('Valeur et maximum',`<p class="summary">Indique les valeurs finales. Si tu abaisses le maximum sous la valeur courante, corrige aussi cette dernière explicitement.</p>
 ${field('current','Valeur actuelle',`type="number" min="0" max="999" required value="${r.current}"`)}
 ${r.max!=null?field('max','Maximum',`type="number" min="0" max="999" required value="${r.max}"`):''}
 ${r.kind==='resource'?button('Renommer','mrc-resource',r.id)+button('Supprimer','mrc-remove-resource',r.id):''}`,
 f=>{const current=directNumber(f,'current'),max=r.max==null?undefined:directNumber(f,'max');go('mrc-pool',{kind:r.kind,id:r.id,level:r.level,current,max});mrcEdit();return false;},'Appliquer',button('Retour','mrc-edit'));
}
function mrcResource(id){
 const r=state().resources.find(x=>x.id===id);
 open(r?'Modifier la ressource':'Ajouter une ressource',`${field('name','Nom',`required value="${escape(r?.name??'')}"`)}${field('current','Valeur',`type="number" min="0" max="999" required value="${r?.current??0}"`)}${field('max','Maximum',`type="number" min="0" max="999" required value="${r?.max??1}"`)}`,f=>{go('mrc-resource',{id:r?.id,name:f.get('name'),current:directNumber(f,'current'),max:directNumber(f,'max')});mrcEdit();return false;},'Appliquer',button('Retour','mrc-edit'));
}
function mrcAC(){
 const s=state();
 open('Correction de CA',`<p class="summary">CA finale : ${armor(s)}. Armure de mage / Bouclier restent calculés séparément.</p>${field('base','CA de base',`type="number" min="0" max="99" required value="${s.acBase}"`)}${field('adjustment','Bonus / malus manuel',`type="number" min="-99" max="99" required value="${s.acAdjustment}"`)}`,
 f=>go('mrc-ac',{base:directNumber(f,'base'),adjustment:directNumber(f,'adjustment')}));
}
function mrcMovement(){
 const s=state();open('Correction de déplacement',`${field('current','Mètres restants',`type="number" min="0" max="999" step="0.5" required value="${s.economy.movement}"`)}${field('speed','Vitesse de base',`type="number" min="0" max="999" step="0.5" required value="${s.speed}"`)}`,f=>go('mrc-movement',{current:directNumber(f,'current'),speed:directNumber(f,'speed')}));
}
function mrcEconomy(){
 const s=state();open('Correction d’économie',`<p>Modifie les disponibilités sans ouvrir ni fermer de tour.</p>${Object.keys(s.economy).filter(k=>k!=='movement').map(k=>button(times[k]+' · '+(s.economy[k]?'disponible':'utilisée'),'mrc-economy-toggle',k)).join('')}`);
}
function mrcDeath(){
 const d=state().death;open('JdS contre la mort · correction',`${field('success','Réussites',`type="number" min="0" max="3" required value="${d.success}"`)}${field('fail','Échecs',`type="number" min="0" max="3" required value="${d.fail}"`)}`,f=>go('mrc-death',{success:directNumber(f,'success'),fail:directNumber(f,'fail')}));
}
function mrcRecovery(){
 const s=state();open('Restauration arcanique · correction',select('mode','État',[['locked','Pas encore disponible'],['open','Disponible'],['used','Utilisée']],s.recoveryUsed?'used':s.recoveryOpen?'open':'locked'),f=>go('mrc-recovery',{used:f.get('mode')==='used',open:f.get('mode')==='open'}));
}
function mrcLocks(){
 const s=state();open('Restrictions de cibles',`<p class="summary">Identifiants des cibles bloquées jusqu’au repos long. Retire une entrée pour annuler son verrou ou ajoute un identifiant connu.</p>
 ${field('regard','Regard hypnotique (virgules)',`value="${escape(s.locks.regard.join(', '))}"`)}${field('instinct','Charme instinctif (virgules)',`value="${escape(s.locks.instinct.join(', '))}"`)}`,
 f=>{go('mrc-locks',{locks:{regard:String(f.get('regard')).split(','),instinct:String(f.get('instinct')).split(',')}});});
}
function mrcConcentration(){
 const c=state().concentration;open('Concentration · correction',`${field('name','Nom',`required value="${escape(c?.name??'')}"`)}${field('seconds','Durée restante (secondes)',`type="number" min="1" max="86400" required value="${Math.max(1,c?c.expires-state().time:60)}"`)}`,
 f=>go('mrc-concentration',{name:f.get('name'),seconds:directNumber(f,'seconds'),edit:!!c}));
}
function mrcEffect(key){
 const e=state().effects.find(x=>x.key===key);open(e?'Corriger un effet':'Ajouter un effet manuel',`${field('name','Nom',`required value="${escape(e?.name??'')}"`)}${field('seconds','Durée restante (secondes)',`type="number" min="1" max="86400" required value="${Math.max(1,e?.expires?e.expires-state().time:60)}"`)}`,
 f=>go('mrc-effect',{key:e?.key,name:f.get('name'),seconds:directNumber(f,'seconds')}));
}
function cost(id){
 const spell=known(id);
 const time=techniques[id]?.time??spell?.time??'action';
 return times[time]+(spell?.level?' · Empl. '+spell.level+'+':'');
}
function abilityReason(id){
 const s=state(), spell=known(id), time=techniques[id]?.time??spell?.time??'action';
 if(spell?.manualOnly)return 'Résolution manuelle — aucun débit automatique.';
 if(id==='maintien'&&s.gaze?.endTurn!==s.turn)return 'Maintien au prochain tour.';
 if(id==='tele'&&!s.teleAbility)return 'Caractéristique à régler.';
 return economyReason(s,time)||(spell?.level&&!s.prepared.includes(id)?'Sort non préparé.':
  spell?.level&&!s.slots.slice(spell.level).some(Boolean)?'Aucun emplacement utilisable.':'');
}
function quick(id){
 if(spellById[id]&&!known(id))return '';
 const title=known(id)?.name??techniques[id]?.name??'Bâton', type=id==='staff'?'contondant':known(id)?.element;
 const reason=abilityReason(id), economy=techniques[id]?.time??known(id)?.time??'action';
 return `<button ${reason?'':`data-rpg-economy-glow="${economy}"`} class="action ${id==='regard'||id==='maintien'?'selected':''} ${reason?'unavailable':''}" data-cmd="ability" data-id="${id}">
 ${glyph(id,type)}<span><b>${escape(title)}</b>${known(id)?.level?`<small class="action-cost">Niv. ${known(id).level}</small>`:''}
 ${reason&&!economyReason(state(),economy)?`<small>${escape(reason)}</small>`:''}</span></button>`;
}
function turnbar(){
 const s=state(), able=!disabled(s);
 return `<section id="cc-turnbar-standard" class="turn-strip" aria-label="Économie du tour">
 ${Object.entries(times).filter(([id])=>id!=='rituel').map(([id,name])=>{
  const available=s.economy[id], blocked=!able||(s.closed&&id!=='reaction');
  const label=available?(blocked?'Indisponible':'Disponible'):'Utilisée · ↻';
  const action=available?'consommer':'restaurer';
  return `<button type="button" class="turn-resource ${available&&!blocked?'':'is-used'}" ${available&&!blocked?`data-rpg-economy-glow="${id}"`:''} data-cmd="toggle-economy" data-id="${id}" aria-label="${name} : ${label}${available&&blocked?'':', toucher pour '+action}" ${available&&blocked?'disabled':''}>${name}<small>${label}</small></button>`;
 }).join('')}
 ${button(`Déplacement<small>${s.economy.movement} m restants</small>`,'move','','turn-resource',!able||s.closed||s.economy.movement<=0||s.statuses.some(x=>['Agrippé','Entravé'].includes(x)))}
 <button type="button" class="turn-resource" data-cmd="effects" ${s.concentration?'data-rpg-economy-glow="concentration"':''}>Concentration<small>${escape(s.concentration?.name??'Aucune')}</small></button>
 </section>`;
}
function combat(){
 const s=state(), watch=s.gaze;
 const focus=[
  ...s.checks.map(c=>`<div class="tracked"><div><strong>Concentration · DD ${c.dc}</strong><small>${c.damage} dégâts confirmés · Constitution +1</small></div>${button('Faire le JdS','conc',c.id)}</div>`),
  ...(watch?[`<div class="tracked"><div><strong>Regard hypnotique · ${escape(watch.targetName)}</strong><small>1,5 m · fin du tour ${watch.endTurn} · maintien par une action</small></div>
  ${button('Maintenir','ability','maintien','quiet',!!abilityReason('maintien'))}${button('Interrompre','gaze-end')}</div>`]:[]),
  ...s.effects.filter(e=>['piqure','fouet'].includes(e.id)).map(e=>`<div class="tracked"><div><strong>${e.id==='piqure'?'Piqûre mentale':'Fouet mental'} · ${escape(e.targetName)}</strong><small>${escape(e.name)}</small></div>
  ${e.id==='piqure'?button('Jet −1d4','consume',e.key):button('Tour de la cible terminé','expire',e.key)}</div>`)
 ].join('');
 return `<div class="layout"><aside class="panel portrait" aria-label="Portrait de Foof Houn"><div class="portrait-copy"><h2>L’Ermite<br>des Arcanes</h2><small>Humain · Loyal Neutre</small></div></aside><div class="center">
 <section class="panel panel-body"><div class="panel-head"><h2>Actions</h2>
 ${button('Jet · '+(choices.find(([id])=>id===(nextAttack.mode??s.style))?.[1]??'Normal'),'attack-options')}</div>
 ${s.pendingAttack?button('Reprendre le jet','resume-attack','','pending-attack'):''}
 <div class="action-grid">${[s.gaze?'maintien':'regard','trait','piqure','fouet','boule','staff'].map(quick).join('')}</div>
 <div class="bonus-row">${quick('tele')}</div>
 <div class="subactions">${['Esquive','Désengagement','Course','Aide'].map(n=>button(n,'basic',n,'')).join('')}${button('Autres','more','','')}</div></section>
 <section class="panel panel-body focus"><div class="panel-head"><h3>Effets</h3>${button('Gérer','effects')}</div>${focus}</section></div><div class="side">${slots()}
 <section class="panel panel-body"><div class="panel-head"><h2>Réactions</h2></div><div class="reaction-list">${['bouclier','contre','instinct','absorption'].map(quick).join('')}</div></section></div></div>`;
}
function spellSummary(s){
 if(s.manualOnly)return 'Résolution manuelle';
 const hit=s.kind==='save'?'JdS '+s.ability+' · DD 16':s.kind==='attack'?'Attaque de sort +8':s.kind==='counter'?'Test d’INT +5':s.kind==='pool'?'Réserve de PV':s.targets;
 const dice=s.dice?` · ${s.dice[0]}d${s.dice[1]}${s.element?' '+s.element:''}`:'';
 return hit+dice;
}
const filters=[['all','Tous'],['star','Favoris'],['control','Contrôle'],['damage','Dégâts'],['reaction','Réactions'],['focus','Concentration'],...Array.from({length:10},(_,i)=>[String(i),i?'Niv. '+i:'Mineurs'])];
const normalize=value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function spellReference(spell){
 const slug=normalize(spell.name).replace(/[^a-z0-9]+/g,'-');
 return `https://www.aidedd.org/dnd/sorts.php?vf=${slug}`;
}
function book(){
 const s=state();
 const matches={
  all:()=>true,star:x=>s.favorites.includes(x.id),control:x=>!!x.effect||x.kind==='pool',
  damage:x=>!!x.element,reaction:x=>x.time==='reaction',focus:x=>x.concentration
 };
 const visible=grimoire().filter(x=>(matches[filter]?.(x)??x.level===Number(filter))&&
  normalize([x.name,x.school,x.notes].join(' ')).includes(normalize(query.trim())));
 const chosen=visible.find(x=>x.id===active)??visible[0];
 return `<div class="book"><section class="panel book-list"><div class="panel-head"><h2>Grimoire</h2>${button(s.prepared.length+' / 13 préparés','prepare','','quiet')}${button('Éditer','mrc-book')}</div>
 ${field('spell-query','Rechercher un sort',`type="search" value="${escape(query)}" autocomplete="off"`)}
 <div class="filters">${filters.map(([id,n])=>`<button class="${filter===id?'on':''}" aria-pressed="${filter===id}" data-cmd="filter" data-id="${id}">${n}</button>`).join('')}</div>
 <div class="records">${visible.map(x=>`<div class="spell-record">
  <button data-cmd="spell" data-id="${escape(x.id)}" class="record ${x.id===chosen?.id?'on':''}">${glyph(x.id,x.element)}<span><b>${escape(x.name)}</b><small>${escape(times[x.time])} · ${x.concentration?'Concentration':escape(spellSummary(x))}</small></span><small>${x.level?'Niv. '+x.level:'Mineur'}</small></button>
  <button class="quiet favorite" data-cmd="favorite" data-id="${escape(x.id)}" aria-pressed="${s.favorites.includes(x.id)}" aria-label="Favori · ${escape(x.name)}">${s.favorites.includes(x.id)?'★':'☆'}</button>
 </div>`).join('')||'<p class="detail-text">Aucun sort trouvé.</p>'}</div></section>
 ${!chosen?'<article class="paper"><h2>Aucun sort sélectionné</h2></article>':`
 <article class="paper"><div class="spellhead"><div><small>${chosen.level?'NIVEAU '+chosen.level:'SORT MINEUR'} · ${escape(chosen.school.toUpperCase())}</small><h2>${escape(chosen.name)}</h2></div>${glyph(chosen.id,chosen.element)}</div>
 <div class="spellfacts">${[['Incantation',times[chosen.time]],['Portée',chosen.range],['Composantes',chosen.components],['Durée',(chosen.concentration?'Concentration · ':'')+chosen.duration],['Cibles',chosen.targets],['Résolution',spellSummary(chosen)]].map(([n,v])=>`<div><small>${escape(n)}</small>${escape(v)}</div>`).join('')}</div><hr>
 <h3>${chosen.ability?'Sauvegarde '+({INT:'d’intelligence',SAG:'de sagesse',CHA:'de charisme',DEX:'de dextérité'}[chosen.ability])+' · DD 16':'Effet'}</h3><p>${escape(chosen.notes)}</p>
 ${chosen.plus||chosen.extraTarget?'<hr><h3>À un niveau supérieur</h3><p>'+(chosen.extraTarget?'Une cible supplémentaire par niveau au-delà du niveau du sort.':`+${chosen.plus}d${chosen.dice[1]} par niveau d’emplacement supérieur.`)+'</p>':''}
 ${chosen.manualOnly?`<p class="detail-text">Résolution manuelle, à confirmer avec le MJ : aucun jet/action/emplacement n’est automatiquement consommé. Source : ${escape(chosen.source||'à renseigner')}</p>`:`<p><a class="spell-source" href="${spellReference(chosen)}" target="_blank" rel="noopener noreferrer">Fiche AideDD ↗</a></p>`}
  <div class="buttons">${button('Modifier la fiche','mrc-spell',chosen.id)}${button('Retirer','mrc-remove-spell',chosen.id)}${chosen.manualOnly&&spellById[chosen.id]?button('Restaurer version native','mrc-native-spell',chosen.id):''}</div>
 <div class="cast-row"><div><small>${cost(chosen.id)}</small>${abilityReason(chosen.id)||
 (chosen.level?'Disponibles · '+s.slots.slice(1).map((count,i)=>'N'+(i+1)+' '+count).join(' · '):'À volonté')}</div>${chosen.manualOnly?button('Corriger ressources','mrc-edit','','quiet'):button('Lancer le sort','ability',chosen.id,'primary',!!abilityReason(chosen.id))}</div></article>`}</div>`;
}
function group(){
 const rows=view().group??[];
 return `<section class="panel utility"><div class="panel-head"><h2>Groupe</h2>${button('RPG Connect','connect')}</div>
 ${rows.length?`<div class="group-grid">${rows.map(actor=>{
  const hp=actor.health;
  const conditions=(Array.isArray(actor.conditions)?actor.conditions:[]).map(c=>{
   const name=typeof c==='string'?c:c?.name;
   const icon=window.RPGVisualTypes.condition(name);
   return name?`<span>${icon?`<img src="./assets/icons/conditions/${icon.file}.png" alt="">`:''}${escape(icon?.label??name)}</span>`:'';
  }).join('');
  return `<article class="box group-actor"><h3>${escape(actor.name)}</h3>
   <p>${hp?`${escape(hp.current)} / ${escape(hp.max)} PV · ${escape(hp.temp??0)} temporaires`:'PV indisponibles'}
   ${Number.isFinite(actor.ac)?' · CA '+actor.ac:''}</p>
   ${actor.concentration?'<p>Concentration'+(typeof actor.concentration==='string'?' · '+escape(actor.concentration):'')+'</p>':''}
   ${actor.activeTurn?'<p>Tour actif</p>':''}<div class="group-conditions">${conditions||'Aucun état partagé'}</div></article>`;
 }).join('')}</div>`:'<p class="detail-text">En attente du groupe partagé par le MJ.</p>'}</section>`;
}

function person(){
 const s=state();
 return `<section class="panel utility"><div class="panel-head"><h2>Personnage</h2>${button('Réglages','settings')}</div><div class="info-grid">
 <div class="box"><h3>Caractéristiques</h3><ul class="compact">${Object.entries(identity.scores).map(([id,value])=>`<li><strong>${id} · ${value}</strong><span>JdS ${mod(identity.saves[id])} ${['INT','SAG'].includes(id)?'•':''}</span></li>`).join('')}</ul><p>Maîtrise +3 · Magie +8 · DD 16 · ${s.hitDice}/${s.hitDiceMax} dés de vie d6</p><p>Inspiration : ${s.inspiration?'disponible':'aucune'} ${button(s.inspiration?'Retirer':'Ajouter','inspire')}</p></div>
 <div class="box"><h3>Compétences</h3><ul class="compact">${Object.entries(identity.skills).map(([name,value])=>`<li><span>${identity.trained.includes(name)?'◆ ':''}${name}</span>${button(mod(value),'skill',name,'icon-btn')}</li>`).join('')}</ul></div>
 <div class="box"><h3>Origine et maîtrises</h3><p>Humain · Ermite · Loyal Neutre</p><p>Commun, elfique · Kit d’herboriste</p><p>${identity.weapons.join(', ')}</p><p>Passifs : Perception 12 · Intuition 12 · Investigation 15</p><h3>Aptitudes</h3><p><strong>Enchanteur érudit.</strong> Temps et coût de copie des enchantements divisés par deux.</p><p><strong>Découverte.</strong> La réclusion de Foof lui a révélé un secret à définir avec le MJ.</p><p><strong>Télékinésiste.</strong> ${s.teleAbility?'DD '+(11+Math.floor((identity.scores[s.teleAbility]-10)/2)):'Caractéristique à confirmer'}. ${s.handKnown===null?'Portée de Main de mage à confirmer.':s.handKnown?'Main de mage : 18 m.':'Main de mage : 9 m.'}</p></div></div></section>`;
}
function inventory(){return `<section class="panel utility"><div class="panel-head"><h2>Inventaire</h2>${button('Ajouter','gear')}</div><ul class="compact">${state().gear.map(x=>`<li><strong>${escape(x.name)}</strong><span>${button('× '+x.qty+' · Modifier','gear',x.id,'icon-btn')}</span></li>`).join('')}</ul></section>`;}
function notes(){return `<section class="panel utility"><div class="panel-head"><h2>Notes</h2>${button('Sauvegardes','backup')}</div><label class="field">Notes de session<textarea id="notes" placeholder="Secrets, lieux, pistes et idées de Foof…">${escape(state().notes)}</textarea></label><p id="notes-status" class="muted">Les notes restent sur cet appareil.</p><p><a class="doclink" href="./documentation/GUIDE.md" target="_blank" rel="noopener">Guide rapide</a></p><h3>Journal local</h3><ul class="compact journal">${state().history.slice(-15).reverse().map(x=>`<li><strong>${escape(x.title)}</strong><small>${escape(x.summary)}</small></li>`).join('')}</ul></section>`;}
function render(){
 const old=document.querySelector('.records')?.scrollTop, textarea=document.querySelector('#notes');
 const draft=textarea?.value;
 const n=view(), s=state(), shared=n.connected&&n.session?.phase==='fight';
 const label=shared?'Signaler la fin du tour':'Nouveau tour local';
 const footer=`<footer class="bottom"><p><small>${escape(store.warning()||n.delivery?.text||n.status||'Autonome')} · Tour ${s.turn}${s.closed?' terminé':''}</small></p>${store.dirty()?button('Réessayer','mrc-retry'):''}${s.hp===0?button('Sauvegarde contre la mort','death'):button('Jets et sauvegardes','roll')}${button('Repos','rest')}${button(label,'turn','','primary',shared&&(!n.turnKey||s.closed))}</footer>`;
 if(textarea&&document.activeElement===textarea)return;
 root.innerHTML=head()+stats()+turnbar()+({Combat:combat,Grimoire:book,Social:social,Personnage:person,Inventaire:inventory,Groupe:group,Notes:notes}[tab])()+footer;
 if(draft!==undefined&&tab==='Notes')document.querySelector('#notes').value=draft;
 const records=document.querySelector('.records');if(records&&old!=null)records.scrollTop=old;
}
const localSaveFields=(i='')=>`<div class="data-grid" data-local-save hidden>${field('save-mod'+i,'Modificateur JdS','type="number" min="-20" max="20" value="0"')}${select('save-mode'+i,'Mode du JdS',choices.slice(0,3),'normal')}</div>`;
function decideAttack(pending,verdict,target=pending.target){
 if(!['critical','hit','miss'].includes(verdict))throw Error('Choisis la décision du MJ.');
 go('resolve-attack',{operation:pending.operation,verdict,target});
}
function resumeAttack(){
 const pending=state().pendingAttack;
 if(!pending)throw Error('Aucun jet en attente.');
 const {id,rolled}=pending, bonus=id==='trait'?identity.attack:2;
 const title=known(id)?.name??'Bâton';
 const normal=rolled.natural>1&&rolled.natural<20;
 const miss=rolled.natural!==20?submitChoice('Raté','verdict','miss','hit-no'):'';
 const hit=rolled.natural!==1?submitChoice(normal?'Touché':'Critique','verdict',normal?'hit':'critical','hit-yes'):'';
 open(title,`<div class="hit-roll">${rolled.natural+bonus}</div>
 <p class="hit-detail">d20 [${rolled.dice.join(', ')}] · bonus ${mod(bonus)}</p>
 <p class="hit-question">Est-ce que l’attaque touche ?</p>
 <div class="hit-actions">${miss}${hit}</div>
 <details class="cast-details"><summary>Autre décision</summary><div class="buttons">
 ${normal?submitChoice('Critique confirmé','verdict','critical'):''}
 ${button('Résoudre avec la CA','local-attack')}</div></details>`,f=>{
  decideAttack(pending,f.get('verdict'));
 },null,'','hit');
}
function localAttack(){
 const pending=state().pendingAttack;
 if(!pending)throw Error('Aucun jet en attente.');
 const {id,rolled}=pending, target=pending.target, bonus=id==='trait'?identity.attack:2;
 open('Résoudre avec la CA',`<p class="summary">${escape(target.name)} · Attaque ${rolled.natural+bonus}</p>
 ${field('ac','CA de la cible','type="number" min="0" max="60" required')}`,f=>{
  const ac=numeric(f,'ac');
  decideAttack(pending,rolled.natural===20?'critical':rolled.natural!==1&&rolled.natural+bonus>=ac?'hit':'miss',target);
 },'Résoudre à partir de la CA',button('Revenir au verdict','resume-attack'));
}
function attackOptions(onRoll){
 const mode=nextAttack.mode??state().style;
 open('Jet d’attaque',`${modeForm(mode)}${check('twoHands','Bâton à deux mains',nextAttack.twoHands)}`,f=>{
  const picked=f.get('mode'), manual=numeric(f,'manual');
  if(picked==='manual'&&(!Number.isInteger(manual)||manual<1||manual>20))throw Error('Saisis un d20 entre 1 et 20.');
  nextAttack={mode:picked,manual,twoHands:f.has('twoHands')};
  if(onRoll){onRoll();return false;}
  render();
 },onRoll?'Lancer le d20':'Appliquer au prochain jet');
}
function attackDialog(spell,opportunity=false){
 const id=spell?.id??'staff';
 if(state().pendingAttack){resumeAttack();return;}
 const mode=nextAttack.mode??state().style;
 if(mode==='manual'&&!nextAttack.manual){attackOptions(()=>attackDialog(spell,opportunity));return;}
 store.run('prepare-attack',{id,target:announced(),mode,manual:nextAttack.manual,twoHands:nextAttack.twoHands,reaction:opportunity});
 nextAttack={};
 render();
 resumeAttack();
}
function resolvePiqure(spell){
 const target=announced();
 open(spell.name,`<p class="spell-cost">JdS INT · DD ${identity.dc}</p>
 <div class="hit-actions">${submitChoice('Échec','verdict','fail','hit-yes')}${submitChoice('Réussite','verdict','pass','hit-no')}</div>
 <details class="cast-details"><summary>Autre décision ou défense</summary>
 ${select('defense','Défense',[['normal','Normale'],['resist','Résistance'],['vulnerable','Vulnérabilité']],'normal')}
 <div class="data-grid">${field('modifier','Modificateur JdS','type="number" min="-20" max="20" value="0"')}${select('save-mode','Mode du JdS',choices.slice(0,3),'normal')}</div>
 <div class="buttons">${submitChoice('Immunité','verdict','immune')}${submitChoice('Lancer ici','verdict','roll')}</div></details>`,f=>{
  const verdict=f.get('verdict');
  if(!verdict)throw Error('Indique la décision de sauvegarde.');
  go('cast',{id:spell.id,targets:[{...target,result:verdict,modifier:numeric(f,'modifier'),advantage:f.get('save-mode'),
   resist:f.get('defense')==='resist',vulnerable:f.get('defense')==='vulnerable'}]});
 },null);
}
const tablePreviewSpells=new Set(['boule','mains','sommeil']);
const counts=[['fail','Échecs'],['pass','Réussites'],['immune','Immunités']];
function groupDecision(){
 const counters=counts.map(([id,label])=>`<div class="count-group">
 ${field('count-'+id,label,'type="number" min="0" max="16" inputmode="numeric" value="0"')}
 <div class="count-steps">
 <button class="quiet" type="button" data-cmd="count-down" data-id="${id}" aria-label="${label} : retirer une cible">−</button>
 <button class="quiet" type="button" data-cmd="count-up" data-id="${id}" aria-label="${label} : ajouter une cible">+</button>
 </div></div>`).join('');
 return `<div class="target-counts">${counters}</div>`;
}
function saveDecision(area){
 const primary=`<div class="hit-actions" data-save-quick>${submitChoice('Échec','verdict','fail','hit-yes')}${submitChoice('Réussite','verdict','pass','hit-no')}</div>`;
 const countsForm=area?`<details class="cast-details" data-save-mixed><summary>Plusieurs créatures</summary>
 ${groupDecision()}
 <div class="buttons">${submitChoice('Résoudre le groupe','verdict','group','primary')}</div></details>`:'';
 return primary+countsForm+`<details class="cast-details"><summary>Autre décision</summary>
 <div class="buttons">${submitChoice('Immunité','verdict','immune')}</div>
 ${!area?`${check('local-save','Lancer ici')}${localSaveFields()}<div data-local-save hidden class="buttons">${submitChoice('Lancer la sauvegarde','verdict','roll')}</div>`:''}
 </details>`;
}
function readCounts(f,maximum){
 const values=counts.map(([id])=>[id,numeric(f,'count-'+id)]);
 if(values.some(([,n])=>!Number.isInteger(n)||n<0)||values.reduce((sum,[,n])=>sum+n,0)>maximum)throw Error('Maximum à cet emplacement · '+maximum+' cible(s).');
 let index=0;
 const targets=values.flatMap(([result,n])=>Array.from({length:n},()=>({id:crypto.randomUUID(),name:'Cible '+(++index),result})));
 if(!targets.length)throw Error('Indique au moins une cible parmi les échecs, réussites ou immunités.');
 return targets;
}
function spellDialog(spell){
 if(spell.kind==='attack'){attackDialog(spell);return;}
 if(spell.id==='piqure'){resolvePiqure(spell);return;}
 const s=state(), l=spell.level, available=l?s.slotCaps.flatMap((_,i)=>i>=l&&s.slots[i]>0?[[i,'Niveau '+i+' · '+s.slots[i]+' disponible(s)']]:[]):[];
 if(l&&(!available.length||!s.prepared.includes(spell.id)))throw Error(s.prepared.includes(spell.id)?'Aucun emplacement utilisable.':'Ce sort n’est pas préparé.');
 if(tablePreviewSpells.has(spell.id)){
  const launch=level=>go('cast',{id:spell.id,level,tablePreview:true});
  if(available.length===1){launch(available[0][0]);return;}
  open(spell.name,select('level','Emplacement',available,available[0][0]),
   f=>launch(numeric(f,'level')),'Lancer le sort');
  return;
 }
 const optionalGroup=spell.extraTarget&&available.some(([level])=>level>l);
 let body=`${l?select('level','Emplacement',available,available[0][0]):''}`;
 if(spell.kind==='save')body+=`<p class="spell-cost">JdS ${spell.ability} · DD ${identity.dc}</p>`;
 if(spell.concentration&&s.concentration)body+=check('replace','Remplacer la concentration sur '+escape(s.concentration.name));
 if(spell.id==='banni')body+=check('native','Originaire de ce plan',true);
 if(spell.kind==='armor')body+=check('eligible','Le bénéficiaire est consentant et sans armure.')+check('ally','Appliquer à un allié');
 if(spell.kind==='shield')body+=check('eligible','J’ai été touché ou ciblé par Projectile magique.');
 if(spell.kind==='absorb')body+=`<div class="data-grid">${select('element','Type de dégâts déclencheur',elements.map(x=>[x,x]),'feu')}${field('amount','Dégâts bruts (facultatif)','type="number" min="0" max="999"')}</div>`;
 if(spell.kind==='counter')body+=`${field('enemyLevel','Niveau du sort adverse (0 à 9)','type="number" min="0" max="9" required')}${modeForm()}`;
 if(['suggestion','presti','amis'].includes(spell.id))body+=field('note','Effet déclaré à la table','maxlength="100"');
 if(spell.id==='main')body+=check('invisible','Rendre la main invisible');
 if(spell.kind==='save')body+=saveDecision(optionalGroup);
 open(spell.name,body,f=>{
  const castLevel=l?numeric(f,'level'):0;
  let targets=[];
  if(f.get('verdict')==='group')targets=readCounts(f,spell.extraTarget?1+castLevel-l:16);
  else if(spell.kind==='save'){
   const result=f.get('verdict');
   if(!result)throw Error('Indique la décision de sauvegarde.');
   targets=[{...announced(),result,native:f.has('native'),modifier:numeric(f,'save-mod'),advantage:f.get('save-mode')}];
  }else if(spell.kind==='armor'&&f.has('ally'))targets=[{...announced(),name:'Allié'}];
  if(spell.id==='suggestion'&&!String(f.get('note')??'').trim())throw Error('Indique la suggestion annoncée.');
  go('cast',{id:spell.id,level:castLevel,replace:f.has('replace'),eligible:f.has('eligible'),targets,
   element:f.get('element'),amount:f.get('amount'),enemyLevel:numeric(f,'enemyLevel'),mode:f.get('mode'),manual:numeric(f,'manual'),note:f.get('note'),invisible:f.has('invisible')});
 },spell.kind==='save'?null:'Lancer le sort');

}
function techniqueDialog(id){
 const a=techniques[id],s=state();
 if(id==='tele'&&!s.teleAbility){settings();return;}
 if(id==='maintien'){
  open(a.name,check('eligible','La cible peut toujours me voir ou m’entendre et reste à 1,5 m.'),
   f=>go('technique',{id,eligible:f.has('eligible')}),'Maintenir');
  return;
 }
 const target=announced();
 const dc=id==='tele'?11+Math.floor((identity.scores[s.teleAbility]-10)/2):identity.dc;
 const eligible=id==='instinct'?'L’attaque me vise, le résultat est inconnu et une autre cible est à portée.':
  id==='regard'?'La cible est à 1,5 m, je la vois et elle me voit ou m’entend.':'Je vois la cible et elle est à 9 m ou moins.';
 open(a.name,`<p class="spell-cost">JdS ${id==='tele'?'FOR':'SAG'} · DD ${dc}</p>
 ${check('eligible',eligible+(id==='regard'||id==='instinct'?' Éligibilité confirmée par le MJ.':''))}
 ${id==='tele'?select('direction','Déplacement',[['toward','Attirer de 1,5 m'],['away','Repousser de 1,5 m']],'toward'):''}
 <div class="hit-actions">${submitChoice('Échec','verdict','fail','hit-yes')}${submitChoice('Réussite','verdict','pass','hit-no')}</div>
 <details class="cast-details"><summary>Autre décision</summary>
 <div class="data-grid">${field('save-mod','Modificateur JdS','type="number" min="-20" max="20" value="0"')}${select('save-mode','Mode du JdS',choices.slice(0,3),'normal')}</div>
 <div class="buttons">${id==='tele'?submitChoice('Échec volontaire','verdict','fail'):submitChoice('Immunité','verdict','immune')}${submitChoice('Lancer ici','verdict','roll')}</div></details>`,f=>{
  go('technique',{id,target,eligible:f.has('eligible'),verdict:f.get('verdict'),direction:f.get('direction'),note:f.get('note'),
   modifier:numeric(f,'save-mod'),advantage:f.get('save-mode')});
 },null);
}
function ability(id){
 if(id==='tele'&&!state().teleAbility){settings();return;}
 const reason=abilityReason(id);
 if(reason)throw Error(reason);
 if(id==='staff')attackDialog();
 else if(techniques[id])techniqueDialog(id);
 else if(known(id)&&!known(id).manualOnly)spellDialog(known(id));
}
function rest(){
 const s=state();
 open('Repos',`<p class="summary">Dés de vie : ${s.hitDice}/${s.hitDiceMax}. Restauration arcanique : ${s.recoveryUsed?'déjà utilisée':s.recoveryOpen?'disponible':'après un repos court'}.</p>
 <div class="data-grid">${select('kind','Type de repos',[['short','Repos court · 1 h'],['long','Repos long · 8 h']],'short')}
 ${field('dice','Dés de vie à dépenser (repos court)',`type="number" min="0" max="${s.hitDice}" value="0"`)}</div>
 ${check('supplies','Repos long avec nourriture et boisson',true)}
 ${s.recoveryOpen?button('Restauration arcanique','recovery'):''}`,f=>{const kind=f.get('kind');go(kind,{dice:numeric(f,'dice'),supplies:f.has('supplies')});if(kind==='short'&&state().recoveryOpen){recovery();return false;}},'Confirmer le repos');
}
function recovery(){
 const s=state();
 if(!s.recoveryOpen)throw Error('Termine un repos court pour restaurer des emplacements.');
 open('Restauration arcanique',`<p class="summary">Tu peux récupérer jusqu’à quatre niveaux cumulés parmi les emplacements dépensés.</p><div class="data-grid">${s.slotCaps.slice(1).map((max,i)=>field('l'+(i+1),'Niveau '+(i+1),`type="number" min="0" max="${max-s.slots[i+1]}" value="0"`)).join('')}</div>`,f=>go('recovery',{plan:[1,2,3,4].map(i=>numeric(f,'l'+i))}),'Récupérer');
}
function effects(){
 const s=state();
 open('Effets et concentration',`${s.concentration?`<p>Concentration : <strong>${escape(s.concentration.name)}</strong></p>${button('Arrêter la concentration','drop')}`:'<p>Aucune concentration en cours.</p>'}
 ${button(s.concentration?'Corriger concentration':'Activer concentration manuelle','mrc-concentration')}${button('Ajouter un effet manuel','mrc-effect')}
  ${s.checks.map(c=>button('JdS CON · DD '+c.dc,'conc',c.id)).join('')}
 <ul class="compact">${s.effects.map(e=>`<li><div><strong>${escape(e.name)}</strong><small> · ${escape(e.targetName??(e.target==='self'?'Foof':nameTarget(e.target)))}${e.expires?' · '+Math.max(0,e.expires-s.time)+' s':''}</small>${e.instruction?'<p>'+escape(e.instruction)+'</p>':''}</div><div>${e.id==='piqure'?button('Jet −1d4','consume',e.key,'icon-btn'):''}${!e.instance&&e.key!==s.gaze?.key?button('Corriger','mrc-effect',e.key,'icon-btn'):''}${button(e.id==='immo'?'JdS réussi / fin':'Terminer','expire',e.key,'icon-btn')}</div></li>`).join('')}</ul>
 ${s.gaze?button('Interrompre le regard','gaze-end'):''}${button('Faire avancer le temps','clock')}`);
}
function settings(){
 const s=state();
 open('Réglages',`<p class="summary">La fiche ne précise pas quelle caractéristique le don a augmentée. Confirme-la avec le joueur.</p>
 ${select('ability','Télékinésiste · caractéristique',[['','À confirmer'],...['INT','SAG','CHA'].map(x=>[x,x])],s.teleAbility)}
 ${select('handKnown','Main de mage déjà connue avant le don',[['','À confirmer'],['yes','Oui · portée 18 m'],['no','Non · portée 9 m']],s.handKnown===null?'':s.handKnown?'yes':'no')}
 ${select('style','Mode de jet par défaut',choices,s.style)}
 ${check('reduce','Réduire les animations',s.reduce)}`,f=>store.run('settings',{ability:f.get('ability'),handKnown:f.get('handKnown'),reduce:f.has('reduce'),style:f.get('style')}));
}
function connection(){
 const n=view();
 open('RPG Connect',`<p class="summary">${escape(n.status??'Autonome')}. Le MJ valide les résultats à la table. Le serveur partage l’état tactique, l’initiative et les tours.</p>
 ${n.connected?button('Déconnecter','disconnect'):field('invite','Invitation Foof Houn','autocomplete="off" spellcheck="false" required placeholder="RPGCONNECT|wss://…|…"')}
 ${n.delivery?'<p>'+escape(n.delivery.text)+'</p>':''}`,n.connected?null:f=>network.connect(f.get('invite')),'Connecter');
}
function social(){
 const s=state();
 const buttons=(rows,cmd,current)=>rows.map(([id,text])=>`<button class="quiet" type="button" data-cmd="${cmd}" data-id="${id}" aria-pressed="${id===current}">${text}</button>`).join('');
 const rows=socialGroups[socialPane];
 return `<section class="panel utility"><h2>Social</h2><div class="social-controls"><div role="group" class="social-switch" aria-label="Type de jet">
 ${buttons([['skills','Compétences'],['abilities','Carac. & JdS'],['info','Infos utiles']],'social-pane',socialPane)}</div>
 <div role="group" class="social-modebar" aria-label="Mode du jet">${buttons(choices.slice(0,3),'social-mode',socialMode)}
 <button class="quiet" type="button" data-cmd="social-physical" aria-pressed="${physical}">Dé physique</button>
 ${s.inspiration?`<button class="quiet" type="button" data-cmd="social-inspiration" aria-pressed="${socialInspiration}">Inspiration</button>`:''}</div></div>
 ${rows?`<div class="social-rolls">${rows.map(row=>button(escape(row.name)+'<b>'+mod(row.bonus)+'</b>','social-roll',String(socialDice.indexOf(row)))).join('')}</div>`:
 `<p>Passifs · Perception ${identity.passive.Perception} · Intuition ${identity.passive.Intuition} · Investigation ${identity.passive.Investigation}</p>`}
 <output class="detail-text" aria-live="polite">${escape(window.CompanionSocialDice?.last()??'')}</output></section>`;
}
function playSocialRoll(row){
 if(!row)return;
 const useInspiration=socialInspiration&&state().inspiration;
 const mode=useInspiration?(socialMode==='dis'?'normal':'adv'):socialMode;
 const effective=adjustMode(state(),mode,row.kind);
 const count=effective==='normal'?1:2;
 const roll=dice=>{
  const result=store.run('roll',{...row,mode,dice,useInspiration}).result;
  socialInspiration=false;
  window.CompanionSocialDice.show({label:result.title,dice:result.roll.dice,bonus:result.bonus,total:result.total,mode:result.mode});
  render();
 };
 if(physical){
  const dice=Array.from({length:count},(_,i)=>'physical-'+(i+1));
  open(row.name,`<div class="data-grid">${dice.map((name,i)=>field(name,'D20 '+(i+1),'type="number" min="1" max="20" inputmode="numeric" required')).join('')}</div>`,
   f=>roll(dice.map(name=>numeric(f,name))),'Valider le jet');
 }
 else roll();
}
function initiativeDialog(){
 if(view().initiative){
  open('Initiative · demande du MJ',modeForm(),f=>showResult(network.initiative(f.get('mode'),numeric(f,'manual'))),'Envoyer au MJ');
  return;
 }
 open('Initiative',modeForm(),f=>go('roll',{kind:'initiative',name:'Initiative',bonus:0,mode:f.get('mode'),manual:numeric(f,'manual')}),'Lancer le d20');
}
function health(initial='damage'){
 const s=state();
 open('Points de vie',`<p>${s.hp}/${s.max} PV · ${s.temp} PV temporaires</p>
 ${select('kind','Opération',[['damage','Appliquer des dégâts'],['heal','Appliquer un soin'],['health','Corriger les PV et PV temporaires']],initial)}
 <div class="data-grid">${field('amount','Dégâts bruts / soin','type="number" min="0" max="999" value="0"')}${select('element','Type',[['','Non précisé'],...damageTypes.map(x=>[x,x])],'')}</div>
 <div class="data-grid">${check('resist','Résistance')}${check('vulnerable','Vulnérabilité')}${check('missile','Projectile magique')}${check('critical','Coup critique')}</div>
 <div class="data-grid">${field('hp','PV corrigés',`type="number" min="0" max="${s.max}" value="${s.hp}"`)}${field('temp','PV temporaires corrigés',`type="number" min="0" max="999" value="${s.temp}"`)}</div>`,f=>go(f.get('kind'),{amount:numeric(f,'amount'),element:f.get('element'),resist:f.has('resist'),vulnerable:f.has('vulnerable'),missile:f.has('missile'),critical:f.has('critical'),hp:numeric(f,'hp'),temp:numeric(f,'temp')}));
}
function more(){
 open('Autres actions',`<div class="actions">${['Se cacher','Chercher','Utiliser un objet','Préparer une action','Éteindre les flammes'].map(n=>button(n,'basic',n)).join('')}
 ${button('Attaque d’opportunité','opportunity')}${button('Gérer les effets','effects')}${button('Nouveau tour local','local-confirm')}${button('Annuler la dernière opération','undo','', 'quiet',!store.canUndo())}</div>`);
}
function backup(){
 open('Sauvegardes locales',`<p class="summary">L’export contient les notes et le personnage. Conserve-le dans un emplacement privé.</p>${button('Exporter le JSON','export')}<label class="field">Importer une sauvegarde JSON<input type="file" name="save" accept=".json,application/json"></label>${check('confirm','Remplacer la sauvegarde de cet appareil')}`,async f=>{
  if(!f.has('confirm')||!f.get('save')?.size)throw Error('Sélectionne un fichier et confirme son import.');
  store.import(await f.get('save').text());message('Sauvegarde chargée','Profil et ressources restaurés.');
 });
}
function mrcBook(){
 const s=state(),removed=s.removedSpells.filter(id=>spellById[id]);
 open('Édition du grimoire',`<p class="summary">Ajoute un sort ou modifie une fiche. Toute fiche personnalisée est à résolution manuelle, sans automatisme inventé. La préparation reste limitée à 13 sorts à emplacement après repos long.</p>
 ${button('Ajouter un sort','mrc-spell')}${button('Préparer les sorts','prepare')}
 ${removed.length?`<h3>Sorts natifs retirés</h3>${removed.map(id=>button('Restaurer '+escape(spellById[id].name),'mrc-native-spell',id)).join('')}`:''}`);
}
function mrcSpell(id){
 const sp=known(id),val=k=>escape(sp?.[k]??'');
 open(sp?'Modifier un sort':'Ajouter un sort',`<p class="summary">La fiche personnalisée sera déclarative : résolution à la table, emplacement à corriger séparément. La version native peut être restaurée.</p>
 ${field('name','Nom du sort',`required maxlength="100" value="${val('name')}"`)}
 <div class="data-grid">${field('level','Niveau',`type="number" required min="0" max="9" value="${sp?.level??0}"`)}${select('time','Type',[['action','Action'],['bonus','Action bonus'],['reaction','Réaction'],['rituel','Rituel']],sp?.time??'action')}</div>
 ${field('school','École',`value="${val('school')}"`)}${field('range','Portée',`value="${val('range')}"`)}${field('components','Composantes',`value="${val('components')}"`)}${field('duration','Durée',`value="${val('duration')}"`)}${field('targets','Cibles / conditions',`value="${val('targets')}"`)}
 ${check('concentration','Concentration',sp?.concentration)}
 <label class="field">Règles de résolution, jets/DD et effets<textarea name="notes" maxlength="2000">${val('notes')}</textarea></label>
 ${field('source','Source / règle de référence',`value="${val('source')}"`)}
 `,f=>{go('mrc-spell',{id:sp?.id,name:f.get('name'),level:directNumber(f,'level'),time:f.get('time'),school:f.get('school'),range:f.get('range'),components:f.get('components'),duration:f.get('duration'),targets:f.get('targets'),concentration:f.has('concentration'),notes:f.get('notes'),source:f.get('source')});},'Enregistrer');
}
function prepare(){
 const s=state();
 open('Préparation du grimoire',`<p class="summary">Modifie ta liste après un repos long. Limite : 13 sorts à emplacement.</p><div class="data-grid">${grimoire().filter(x=>x.level).map(x=>check(escape(x.id),escape(x.name),s.prepared.includes(x.id))).join('')}</div>${check('rested','Je viens de terminer un repos long.')}`,f=>{
  if(!f.has('rested'))throw Error('Confirme le repos long.');
  go('prepare',{ids:grimoire().filter(x=>x.level&&f.has(x.id)).map(x=>x.id)});
 });
}
function gear(id){
 const x=state().gear.find(item=>item.id===id);
 open(x?'Modifier l’objet':'Ajouter un objet',`${field('name','Nom',`required maxlength="100" value="${escape(x?.name??'')}"`)}${field('qty','Quantité (0 pour retirer)',`type="number" min="0" max="999" value="${x?.qty??1}" required`)}`,f=>store.run('gear',{id,name:f.get('name'),qty:numeric(f,'qty')}));
}
function action(cmd,id){
 const s=state();
 switch(cmd){
 case 'close':dialog.close();break;
 case 'tab':if(dialog.open)dialog.close();if(tab!==id){++lastNotice;clearTimeout(cleanup);stage?.stop();ribbon.hidden=true;window.CompanionResultFocus?.hide();}tab=id;render();break;
 case 'filter':filter=id;render();break;
 case 'favorite':store.run('favorite',{id});break;
 case 'resume-attack':resumeAttack();break;
 case 'local-attack':localAttack();break;
 case 'attack-options':attackOptions();break;
 case 'cancel-attack':store.run('cancel-attack',{operation:id});dialog.close();break;
 case 'spell':active=id;render();break;
 case 'ability':ability(id);break;
 case 'count-down':
 case 'count-up':{
  const field=dialog.querySelector(`[name="count-${id}"]`);
  const current=Number(field.value);
  field.value=Math.min(Number(field.max),Math.max(0,current+(cmd==='count-up'?1:-1)));
  dialog.querySelector('[data-error]').textContent='';
  break;
 }
 case 'mrc-plus':adjustPool(id,1);break;
 case 'mrc-minus':adjustPool(id,-1);break;
 case 'mrc-edit':mrcEdit();break;
 case 'mrc-pool-edit':mrcPoolEdit(id);break;
 case 'mrc-resource':mrcResource(id);break;
 case 'mrc-remove-resource':open('Supprimer cette ressource ?', '<p>Cette opération retire sa définition et sa valeur.</p>',()=>{go('mrc-resource-remove',{id,confirm:true});mrcEdit();return false;},'Supprimer');break;
 case 'mrc-ac':mrcAC();break;
 case 'mrc-movement':mrcMovement();break;
 case 'mrc-economy':mrcEconomy();break;
 case 'mrc-economy-toggle':go('mrc-economy',{key:id,available:!s.economy[id]});mrcEconomy();break;
 case 'mrc-death':mrcDeath();break;
 case 'mrc-recovery':mrcRecovery();break;
 case 'mrc-locks':mrcLocks();break;
 case 'mrc-concentration':mrcConcentration();break;
 case 'mrc-effect':mrcEffect(id);break;
 case 'mrc-book':mrcBook();break;
 case 'mrc-spell':mrcSpell(id);break;
 case 'mrc-remove-spell':open('Retirer ce sort ?', '<p>La préparation et les favoris associés sont retirés. L’historique est conservé.</p>',()=>go('mrc-spell-remove',{id,confirm:true}),'Retirer');break;
 case 'mrc-native-spell':open('Restaurer la fiche native ?', '<p>La définition personnalisée sera remplacée par la fiche initiale.</p>',()=>go('mrc-spell-native',{id,confirm:true}),'Restaurer');break;
 case 'mrc-retry':if(store.retry())message('Sauvegarde','État enregistré sur cet appareil.');else message('Sauvegarde indisponible',store.warning());break;
 case 'health':health();break;
 case 'health-damage':health('damage');break;
 case 'health-heal':health('heal');break;
 case 'health-correct':health('health');break;
 case 'settings':settings();break;
 case 'connect':connection();break;
 case 'disconnect':network.disconnect();dialog.close();break;
 case 'roll':tab='Social';render();break;
 case 'social-pane':socialPane=id;render();break;
 case 'social-mode':socialMode=id;render();break;
 case 'social-physical':physical=!physical;render();break;
 case 'social-inspiration':socialInspiration=!socialInspiration;render();break;
 case 'social-roll':playSocialRoll(socialDice[Number(id)]);break;
 case 'initiative':initiativeDialog();break;
 case 'skill':tab='Social';socialPane='skills';render();playSocialRoll(socialGroups.skills.find(row=>row.name===id));break;
 case 'inspire':store.run('inspiration',{active:!s.inspiration});break;
 case 'rest':rest();break;
 case 'recovery':recovery();break;
 case 'effects':effects();break;
 case 'drop':go('drop');effects();break;
 case 'expire':go('effect',{key:id});if(dialog.open)effects();break;
 case 'consume':go('effect',{key:id,consume:true});if(dialog.open)effects();break;
 case 'gaze-end':go('gaze-end');if(dialog.open)effects();break;
 case 'clock':open('Temps écoulé',field('seconds','Secondes écoulées','type="number" min="1" max="86400" value="60" required'),f=>go('time',{seconds:numeric(f,'seconds')}));break;
 case 'conc':{
  const c=s.checks.find(x=>x.id===id);if(!c)throw Error('Sauvegarde expirée.');
  open('Concentration · DD '+c.dc,modeForm(),f=>go('concentration',{id,mode:f.get('mode'),manual:numeric(f,'manual')}),'Lancer le JdS');break;
 }
 case 'death':open('Sauvegarde contre la mort',modeForm(),f=>go('death',{mode:f.get('mode'),manual:numeric(f,'manual')}),'Lancer le JdS');break;
 case 'conditions':open('États et épuisement',`<div class="data-grid">${statusList.map(x=>check(x,x,s.statuses.includes(x))).join('')}</div>${field('exhaustion','Épuisement',`type="number" min="0" max="6" value="${s.exhaustion}"`)}`,f=>go('statuses',{values:statusList.filter(x=>f.has(x)),exhaustion:numeric(f,'exhaustion')}));break;
 case 'basic':go('basic',{id});if(dialog.open)dialog.close();break;
 case 'more':more();break;
 case 'opportunity':attackDialog(null,true);break;
 case 'toggle-economy':store.run('economy',{key:id,available:!s.economy[id]});break;
 case 'move':open('Déplacement',`${field('meters',s.economy.movement+' m restants','type="number" min="0.5" step="0.5" required')}${s.gaze?check('break','La cible du regard sort de portée'):''}`,f=>go('move',{meters:numeric(f,'meters'),breakGaze:f.has('break')}));break;
 case 'turn':
  if(view().connected&&view().session?.phase==='fight'){
   if(!view().turnKey)throw Error('Le MJ n’a pas ouvert ton tour. Le tour local est disponible dans Autres.');
   if(s.closed)throw Error('Fin de tour déjà signalée. Attends le prochain tour du MJ.');
   showResult(network.end().result);
  }else go('start-turn');
  break;
 case 'local-confirm':open('Ouvrir un tour local', '<p>Cette commande réinitialise ton économie localement. À utiliser après confirmation avec la table.</p>',()=>go('start-turn'),'Ouvrir le tour');break;
 case 'undo':store.undo();if(dialog.open)dialog.close();message('Annulation','Dernière opération locale annulée.');break;
 case 'prepare':prepare();break;
 case 'gear':gear(id);break;
 case 'backup':backup();break;
 case 'export':{
  const url=URL.createObjectURL(new Blob([JSON.stringify(s,null,2)],{type:'application/json'})), a=document.createElement('a');
  a.href=url;a.download='Foof-Houn-sauvegarde.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);break;
 }
 }
}
document.addEventListener('click',e=>{
 const target=e.target.closest('[data-cmd]');if(!target||target.disabled)return;
 try{action(target.dataset.cmd,target.dataset.id);}catch(error){
  if(dialog.open)dialog.querySelector('[data-error]').textContent=error.message;else message('Action à vérifier',error.message);
 }
});
dialog.addEventListener('change',e=>{
 const field=e.target;
 if(field.name==='local-save'){
  for(const node of dialog.querySelectorAll('[data-local-save]'))node.hidden=!field.checked;
 }
});
dialog.addEventListener('toggle',e=>{
 if(e.target.matches('[data-save-mixed]'))dialog.querySelector('[data-save-quick]').hidden=e.target.open;
},true);
dialog.addEventListener('keydown',e=>{
 if(e.key!=='Enter'||!e.target.matches('input:not([type="radio"]):not([type="checkbox"])')||!dialog.querySelector('.hit-actions'))return;
 e.preventDefault();
 if(e.target.name?.startsWith('count-'))e.target.form.requestSubmit(dialog.querySelector('[value="group"]'));
});
dialog.addEventListener('submit',async e=>{
 e.preventDefault();const handler=submitForm;if(!handler||submitting)return;
 const f=new FormData(e.target);const submit=e.submitter;
 if(submit?.name)f.set(submit.name,submit.value);
 submitting=true;if(submit)submit.disabled=true;
 try{const result=await handler(f);if(result!==false&&handler===submitForm&&dialog.open)dialog.close();}
 catch(error){dialog.querySelector('[data-error]').textContent=error.message;}
 finally{submitting=false;if(submit)submit.disabled=false;}
});
let pendingNotes;
root.addEventListener('input',e=>{
 if(e.target.name==='spell-query'){
  query=e.target.value;
  const cursor=e.target.selectionStart;
  render();
  const search=root.querySelector('[name=spell-query]');
  search.focus({preventScroll:true});
  if(cursor!==null)search.setSelectionRange(cursor,cursor);
  return;
 }
 if(e.target.id!=='notes')return;
 clearTimeout(pendingNotes);const text=e.target.value;
 pendingNotes=setTimeout(()=>{store.run('notes',{text});document.querySelector('#notes-status')?.replaceChildren('Notes enregistrées sur cet appareil.');},220);
});
root.addEventListener('focusout',e=>{if(e.target.id==='notes'){clearTimeout(pendingNotes);const text=e.target.value;queueMicrotask(()=>{if(text!==state().notes)store.run('notes',{text});});}});
window.addEventListener('storage',e=>{if(e.key===key)message('Autre onglet', 'Une sauvegarde a changé ailleurs. Recharge avant de continuer sur cet onglet.');});
network=tableClient({store,portrait:new URL('./assets/embleme.webp',location.href).href,storage:sessionStorage,change:render});
store.subscribe(render);
render();network.resume();
if('serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./service-worker.js',{updateViaCache:'none'}).catch(()=>{});

