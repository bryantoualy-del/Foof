import {identity, spellById, spells, slotMax, techniques, elements, statusList} from './catalogue.js';
import {openStore, armor, mod, economyReason, disabled, adjustMode, key} from './moteur.js';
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
let network, tab='Combat', active='fouet', filter='all', query='', lastNotice=0, cleanup=0, stage, submitForm, extraForm;
const state=()=>store.getState(), view=()=>network?.view()??{targets:[]};
const tabs=['Combat','Grimoire','Social','Groupe','Personnage','Inventaire','Notes'];
const damageTypes=['acide','contondant','force','feu','foudre','froid','nécrotique','perforant','poison','psychique','radiant','tonnerre','tranchant'];
const spellIcons=Object.fromEntries(spells.map(({id})=>[id,id+(['main','mains','contre','bouclier'].includes(id)?'.webp':'.svg')]));
Object.assign(spellIcons,{regard:'regard.svg',maintien:'regard.svg',tele:'tele.svg',instinct:'instinct.svg'});
const times={action:'Action',bonus:'Action bonus',reaction:'Réaction'};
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
function showResult(result,banner='Résolution confirmée'){
 if(!result)return;
 const token=++lastNotice;clearTimeout(cleanup);stage?.stop();window.CompanionResultFocus.hide();ribbon.hidden=false;
 const finish=()=>{
  if(token!==lastNotice)return;
  stage?.stop();
  const damages=(result.marks??[]).map(({damage,...part})=>({...part,amount:damage}));
  const title=result.verdict?`${result.title} · ${result.verdict}`:result.title;
  if((damages.length||result.attack||result.outcomes||result.pool)&&window.CompanionResultFocus.showStructured({
   title,damages,attack:result.attack,outcomes:result.outcomes,pool:result.pool
  })){
   ribbon.hidden=true;
   return;
  }
  ribbon.innerHTML=`<strong>${escape(result.title)}</strong><p>${escape(result.summary)}</p>`;
  cleanup=setTimeout(()=>{if(token===lastNotice)ribbon.hidden=true;},5400);
 };
 if(!result.fx||state().reduce||matchMedia('(prefers-reduced-motion: reduce)').matches){finish();return;}
 ribbon.innerHTML=`<strong>${escape(result.title)}</strong><p>${escape(banner)}</p>`;
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  if(token!==lastNotice)return;
  stage=playSpellFX(result.fx,finish);
 }));
}
function message(title,summary){showResult({title,summary,marks:[]});}
function go(type,payload,banner){
 const result=store.run(type,payload).result;
 const fx=result?.fx||(type==='cast'?payload.id:'');
 showResult(fx?{...result,fx}:result,banner);
 return result;
}
function open(title,body,save,cta='Valider',extra='',variant=''){
 const cancel=variant==='hit'?button('Annuler le jet','cancel-attack',state().pendingAttack.operation):button('Fermer','close');
 dialog.classList.toggle('hit-box',variant==='hit');
 dialog.setAttribute('aria-label',title);
 submitForm=save;extraForm=null;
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
 <div class="stat"><small>CA</small><button data-cmd="effects"><strong>${armor(s)}</strong></button></div>
 <div class="stat"><small>Initiative</small><button data-cmd="initiative"><strong>${s.initiative??'+0'}</strong></button></div>
 <div class="stat"><small>Concentration</small><button data-cmd="effects"><strong class="word">${escape(s.concentration?.name||'Aucune')}${s.checks.length?' · JdS':''}</strong></button></div>
 <div class="stat"><small>États actifs</small><button data-cmd="conditions"><strong class="word">${s.statuses.length||s.exhaustion?`${s.statuses.length} état${s.statuses.length!==1?'s':''}${s.exhaustion?' · Fatigue '+s.exhaustion:''}`:'Aucun'}</strong></button></div></section>`;
}
function slots(){
 return `<section class="panel panel-body combat-slots"><div class="panel-head"><h2>Emplacements</h2></div><div class="slot-grid">${slotMax.slice(1).map((max,i)=>`<div class="slot"><small style="text-align:left">Niv. ${i+1}</small><div class="pips" aria-hidden="true">${Array.from({length:max},(_,j)=>`<i class="pip ${j>=state().slots[i+1]?'used':''}"></i>`).join('')}</div><small>${state().slots[i+1]}/${max}</small></div>`).join('')}</div></section>`;
}
const combatActions={fouet:['Fouet mental de Tasha','INT DD 16 · 3d6 psychique'],regard:['Regard hypnotique','SAG DD 16 · 1,5 m'],maintien:['Maintenir le regard','Action · prolonger'],tele:['Télékinésiste','FOR · Attraction ou répulsion'],trait:['Trait de feu','+8 · 2d10 feu'],piqure:['Piqûre mentale','INT DD 16 · 2d6 psychique'],boule:['Boule de feu','DEX DD 16 · 8d6 feu'],staff:['Bâton','+2 · 1d6 − 1 contondant'],bouclier:['Bouclier','+5 CA · Jusqu’au prochain tour'],contre:['Contresort','Interrompre une incantation'],instinct:['Charme instinctif','SAG DD 16 · Avant la touche'],absorption:['Absorption des éléments','Résistance · Sur dégâts élémentaires']};
function cost(id){
 const spell=spellById[id];
 const time=techniques[id]?.time??spell?.time??'action';
 return times[time]+(spell?.level?' · Empl. '+spell.level+'+':'');
}
function abilityReason(id){
 const s=state(), spell=spellById[id], time=techniques[id]?.time??spell?.time??'action';
 if(id==='maintien'&&s.gaze?.endTurn!==s.turn)return 'Maintien au prochain tour.';
 if(id==='tele'&&!s.teleAbility)return 'Caractéristique à régler.';
 return economyReason(s,time)||(spell?.level&&!s.prepared.includes(id)?'Sort non préparé.':
  spell?.level&&!s.slots.slice(spell.level).some(Boolean)?'Aucun emplacement utilisable.':'');
}
function quick(id){
 const [title,subtitle]=combatActions[id], type=id==='staff'?'contondant':spellById[id]?.element;
 const reason=abilityReason(id), economy=techniques[id]?.time??spellById[id]?.time??'action';
 return `<button ${reason?'':`data-rpg-economy-glow="${economy}"`} class="action ${id==='regard'||id==='maintien'?'selected':''} ${reason?'unavailable':''}" data-cmd="ability" data-id="${id}">
 ${glyph(id,type)}<span><b>${title}</b><small>${subtitle}</small><small class="action-cost">${cost(id)}${reason?' · '+reason:''}</small></span></button>`;
}
function turnbar(){
 const s=state(), able=!disabled(s);
 return `<section id="cc-turnbar-standard" class="turn-strip" aria-label="Économie du tour">
 ${Object.entries(times).map(([id,name])=>{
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
 const s=state(), n=view(), watch=s.gaze;
 const focus=[
  ...s.checks.map(c=>`<div class="tracked"><div><strong>Concentration · DD ${c.dc}</strong><small>${c.damage} dégâts confirmés · Constitution +1</small></div>${button('Faire le JdS','conc',c.id)}</div>`),
  ...(watch?[`<div class="tracked"><div><strong>Regard hypnotique · ${escape(watch.targetName)}</strong><small>1,5 m · fin du tour ${watch.endTurn} · maintien par une action</small></div>
  ${button('Maintenir','ability','maintien','quiet',!!abilityReason('maintien'))}${button('Interrompre','gaze-end')}</div>`]:[]),
  ...s.effects.filter(e=>['piqure','fouet'].includes(e.id)).map(e=>`<div class="tracked"><div><strong>${e.id==='piqure'?'Piqûre mentale':'Fouet mental'} · ${escape(e.targetName)}</strong><small>${escape(e.name)}</small></div>
  ${e.id==='piqure'?button('Jet −1d4','consume',e.key):button('Tour de la cible terminé','expire',e.key)}</div>`)
 ].join('');
 return `<div class="layout"><aside class="panel portrait" aria-label="Portrait de Foof Houn"><div class="portrait-copy"><h2>L’Ermite<br>des Arcanes</h2><small>Humain · Loyal Neutre</small></div></aside><div class="center">
 <section class="panel panel-body"><div class="panel-head"><h2>Actions rapides</h2><small>${s.closed?'Tour terminé':n.turnKey?'Tour ouvert par le MJ':n.session?.name?escape(n.session.name):'Tour local'}</small></div>
 <div class="combat-roll-mode">${button('Jet · '+(choices.find(([id])=>id===(nextAttack.mode??s.style))?.[1]??'Normal'),'attack-options')}</div>

 ${s.pendingAttack?button('Reprendre le jet · '+escape(s.pendingAttack.target.name),'resume-attack','','pending-attack'):''}
 <div class="action-grid">${[s.gaze?'maintien':'regard','trait','piqure','fouet','boule','staff'].map(quick).join('')}</div>
 <div class="bonus-row">${quick('tele')}</div>
 <div class="subactions">${['Esquive','Désengagement','Course','Aide'].map(n=>button(n,'basic',n,'')).join('')}${button('Autres','more','','')}</div></section>
 <section class="panel panel-body focus"><div class="panel-head"><h3>Effets suivis</h3>${button('Gérer les effets','effects')}</div>${focus||'<p class="detail-text">Aucun effet à résoudre.</p>'}</section></div><div class="side">${slots()}
 <section class="panel panel-body"><div class="panel-head"><h2>Réactions</h2></div><div class="reaction-list">${['bouclier','contre','instinct','absorption'].map(quick).join('')}</div></section></div></div>`;
}
function spellSummary(s){
 const hit=s.kind==='save'?'JdS '+s.ability+' · DD 16':s.kind==='attack'?'Attaque de sort +8':s.kind==='counter'?'Test d’INT +5':s.kind==='pool'?'Réserve de PV':s.targets;
 const dice=s.dice?` · ${s.dice[0]}d${s.dice[1]}${s.element?' '+s.element:''}`:'';
 return hit+dice;
}
const filters=[['all','Tous'],['star','Favoris'],['control','Contrôle'],['damage','Dégâts'],['reaction','Réactions'],['focus','Concentration'],...slotMax.map((_,i)=>[String(i),i?'Niv. '+i:'Mineurs'])];
const normalize=value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function book(){
 const s=state();
 const matches={
  all:()=>true,star:x=>s.favorites.includes(x.id),control:x=>!!x.effect||x.kind==='pool',
  damage:x=>!!x.element,reaction:x=>x.time==='reaction',focus:x=>x.concentration
 };
 const visible=spells.filter(x=>(matches[filter]?.(x)??x.level===Number(filter))&&
  normalize([x.name,x.school,x.notes].join(' ')).includes(normalize(query.trim())));
 const chosen=visible.find(x=>x.id===active)??visible[0];
 return `<div class="book"><section class="panel book-list"><div class="panel-head"><h2>Grimoire</h2>${button(s.prepared.length+' / 13 préparés','prepare','','quiet')}</div>
 ${field('spell-query','Rechercher un sort',`type="search" value="${escape(query)}" autocomplete="off"`)}
 <div class="filters">${filters.map(([id,n])=>`<button class="${filter===id?'on':''}" aria-pressed="${filter===id}" data-cmd="filter" data-id="${id}">${n}</button>`).join('')}</div>
 <div class="records">${visible.map(x=>`<div class="spell-record">
  <button data-cmd="spell" data-id="${x.id}" class="record ${x.id===chosen?.id?'on':''}">${glyph(x.id,x.element)}<span><b>${x.name}</b><small>${times[x.time]} · ${x.concentration?'Concentration':spellSummary(x)}</small></span><small>${x.level?'Niv. '+x.level:'Mineur'}</small></button>
  <button class="quiet favorite" data-cmd="favorite" data-id="${x.id}" aria-pressed="${s.favorites.includes(x.id)}" aria-label="Favori · ${x.name}">${s.favorites.includes(x.id)?'★':'☆'}</button>
 </div>`).join('')||'<p class="detail-text">Aucun sort trouvé.</p>'}</div></section>
 ${!chosen?'<article class="paper"><h2>Aucun sort sélectionné</h2></article>':`
 <article class="paper"><div class="spellhead"><div><small>${chosen.level?'NIVEAU '+chosen.level:'SORT MINEUR'} · ${chosen.school.toUpperCase()}</small><h2>${chosen.name}</h2></div>${glyph(chosen.id,chosen.element)}</div>
 <div class="spellfacts">${[['Incantation',times[chosen.time]],['Portée',chosen.range],['Composantes',chosen.components],['Durée',(chosen.concentration?'Concentration · ':'')+chosen.duration],['Cibles',chosen.targets],['Résolution',spellSummary(chosen)]].map(([n,v])=>`<div><small>${n}</small>${v}</div>`).join('')}</div><hr>
 <h3>${chosen.ability?'Sauvegarde '+({INT:'d’intelligence',SAG:'de sagesse',CHA:'de charisme',DEX:'de dextérité'}[chosen.ability])+' · DD 16':'Effet'}</h3><p>${chosen.notes}</p>
 ${chosen.plus||chosen.extraTarget?'<hr><h3>À un niveau supérieur</h3><p>'+(chosen.extraTarget?'Une cible supplémentaire par niveau au-delà du niveau du sort.':`+${chosen.plus}d${chosen.dice[1]} par niveau d’emplacement supérieur.`)+'</p>':''}
 <div class="cast-row"><div><small>${cost(chosen.id)}</small>${abilityReason(chosen.id)||
 (chosen.level?'Disponibles · '+s.slots.slice(1).map((count,i)=>'N'+(i+1)+' '+count).join(' · '):'À volonté')}</div>${button('Lancer le sort','ability',chosen.id,'primary',!!abilityReason(chosen.id))}</div></article>`}</div>`;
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
 <div class="box"><h3>Caractéristiques</h3><ul class="compact">${Object.entries(identity.scores).map(([id,value])=>`<li><strong>${id} · ${value}</strong><span>JdS ${mod(identity.saves[id])} ${['INT','SAG'].includes(id)?'•':''}</span></li>`).join('')}</ul><p>Maîtrise +3 · Magie +8 · DD 16 · ${s.hitDice}/8 dés de vie d6</p><p>Inspiration : ${s.inspiration?'disponible':'aucune'} ${button(s.inspiration?'Retirer':'Ajouter','inspire')}</p></div>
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
 const footer=`<footer class="bottom"><p><small>${escape(store.warning()||n.delivery?.text||n.status||'Autonome')} · Tour ${s.turn}${s.closed?' terminé':''}</small></p>${s.hp===0?button('Sauvegarde contre la mort','death'):button('Jets et sauvegardes','roll')}${button('Repos','rest')}${button(label,'turn','','primary',shared&&(!n.turnKey||s.closed))}</footer>`;
 if(textarea&&document.activeElement===textarea)return;
 root.innerHTML=head()+stats()+turnbar()+({Combat:combat,Grimoire:book,Social:social,Personnage:person,Inventaire:inventory,Groupe:group,Notes:notes}[tab])()+footer;
 if(draft!==undefined&&tab==='Notes')document.querySelector('#notes').value=draft;
 const records=document.querySelector('.records');if(records&&old!=null)records.scrollTop=old;
}
const verdicts=[['','À confirmer par le MJ'],['fail','Échec'],['pass','Réussite'],['immune','Immunité'],['roll','Lancer ici']];
const localSaveFields=(i='')=>`<div class="data-grid" data-local-save hidden>${field('save-mod'+i,'Modificateur JdS','type="number" min="-20" max="20" value="0"')}${select('save-mode'+i,'Mode du JdS',choices.slice(0,3),'normal')}</div>`;
const hitBanners={critical:'Critique confirmé',hit:'Touché confirmé',miss:'Raté confirmé'};
function decideAttack(pending,verdict,target=pending.target){
 if(!Object.hasOwn(hitBanners,verdict))throw Error('Choisis la décision du MJ.');
 go('resolve-attack',{operation:pending.operation,verdict,target},hitBanners[verdict]);
}
function resumeAttack(){
 const pending=state().pendingAttack;
 if(!pending)throw Error('Aucun jet en attente.');
 const {id,rolled}=pending, bonus=id==='trait'?identity.attack:2;
 const title=spellById[id]?.name??'Bâton';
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
function rowChoices(name,options){
 return `<div class="save-choices" role="group" aria-label="Décision de sauvegarde">${options.map(([id,text])=>
 `<label class="save-choice"><input type="radio" name="${name}" value="${id}"><span>${text}</span></label>`).join('')}</div>`;
}
function sleepRow(index){
 return `<fieldset class="cast-target" data-index="${index}"><legend>Créature ${index+1}</legend>
 <div class="data-grid">${field('hp-'+index,'PV actuels','type="number" min="0" max="9999"')}${check('immune-'+index,'Immunisée')}</div></fieldset>`;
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
   resist:f.get('defense')==='resist',vulnerable:f.get('defense')==='vulnerable'}]},'Sauvegarde confirmée');
 },null);
}
const areaDamage=new Set(['boule','mains']);
const counts=[['fail','Échecs'],['pass','Réussites'],['immune','Immunités']];
function areaCounts(){
 return `<div class="target-counts" aria-label="Nombre de cibles">${counts.map(([id,label])=>
 `<div class="count-group">${field('count-'+id,label,'type="number" min="0" max="16" inputmode="numeric" value="0" required')}
 <div class="count-steps"><button type="button" class="quiet" data-cmd="count-down" data-id="${id}" aria-label="Retirer · ${label}">−</button>
 <button type="button" class="quiet" data-cmd="count-up" data-id="${id}" aria-label="Ajouter · ${label}">+</button></div></div>`).join('')}</div>
 <p data-target-total class="detail-text" aria-live="polite">0 cible</p>
`;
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
 const s=state(), l=spell.level, available=l?slotMax.flatMap((_,i)=>i>=l&&s.slots[i]>0?[[i,'Niveau '+i+' · '+s.slots[i]+' disponible(s)']]:[]):[];
 if(l&&(!available.length||!s.prepared.includes(spell.id)))throw Error(s.prepared.includes(spell.id)?'Aucun emplacement utilisable.':'Ce sort n’est pas préparé.');
 const area=areaDamage.has(spell.id)||spell.extraTarget&&available.some(([level])=>level>l);
 let body=`<details class="cast-details"><summary>Description du sort</summary><p class="summary">${spell.notes}</p></details>
 ${l?select('level','Emplacement',available,available[0][0]):''}`;
 if(spell.kind==='save')body+=`<p class="spell-cost">JdS ${spell.ability} · DD ${identity.dc}</p>`;
 if(spell.concentration&&s.concentration)body+=check('replace','Remplacer la concentration sur '+escape(s.concentration.name));
 if(area)body+=areaCounts();
 else if(spell.kind==='save')body+=rowChoices('verdict',verdicts.slice(1))+localSaveFields();
 if(spell.id==='banni')body+=check('native','Originaire de ce plan',true);
 if(spell.kind==='pool')body+=`<div data-rows>${sleepRow(0)}</div><div class="buttons">${button('Retirer les derniers PV saisis','remove-target')}${button('+ Ajouter des PV','add-target')}</div>`;
 if(spell.kind==='armor')body+=check('eligible','Le bénéficiaire est consentant et sans armure.')+check('ally','Appliquer à un allié');
 if(spell.kind==='shield')body+=check('eligible','J’ai été touché ou ciblé par Projectile magique.');
 if(spell.kind==='absorb')body+=`<div class="data-grid">${select('element','Type de dégâts déclencheur',elements.map(x=>[x,x]),'feu')}${field('amount','Dégâts bruts (facultatif)','type="number" min="0" max="999"')}</div>`;
 if(spell.kind==='counter')body+=`${field('enemyLevel','Niveau du sort adverse (0 à 9)','type="number" min="0" max="9" required')}${modeForm()}`;
 if(['suggestion','presti','amis'].includes(spell.id))body+=field('note','Effet déclaré à la table','maxlength="100"');
 if(spell.id==='main')body+=check('invisible','Rendre la main invisible');
 open(spell.name,body,f=>{
  const castLevel=l?numeric(f,'level'):0;
  let targets=[];
  if(area)targets=readCounts(f,spell.extraTarget?1+castLevel-l:16);
  else if(spell.kind==='save'){
   const result=f.get('verdict');
   if(!result)throw Error('Indique la décision de sauvegarde.');
   targets=[{...announced(),result,native:f.has('native'),modifier:numeric(f,'save-mod'),advantage:f.get('save-mode')}];
  }else if(spell.kind==='pool'){
   targets=[...dialog.querySelectorAll('.cast-target')].map((row,index)=>{
    const i=row.dataset.index, immune=f.has('immune-'+i);
    if(!immune&&!String(f.get('hp-'+i)).length)throw Error('Indique les PV ou l’immunité de la créature '+(index+1)+'.');
    return {...announced(),name:'Créature '+(index+1),immune,hp:numeric(f,'hp-'+i)};
   });
  }else if(spell.kind==='armor'&&f.has('ally'))targets=[{...announced(),name:'Allié'}];
  if(spell.id==='suggestion'&&!String(f.get('note')??'').trim())throw Error('Indique la suggestion annoncée.');
  go('cast',{id:spell.id,level:castLevel,replace:f.has('replace'),eligible:f.has('eligible'),targets,
   element:f.get('element'),amount:f.get('amount'),enemyLevel:numeric(f,'enemyLevel'),mode:f.get('mode'),manual:numeric(f,'manual'),note:f.get('note'),invisible:f.has('invisible')},
   spell.kind==='save'?'Sauvegardes confirmées':spell.kind==='shield'?'Réaction confirmée':'Incantation confirmée');
 },'Lancer le sort');
 extraForm=()=>{
  const rows=dialog.querySelector('[data-rows]');
  if(!rows)return;
  if(rows.children.length>=16)throw Error('Limite de cibles atteinte pour ce niveau.');
  rows.insertAdjacentHTML('beforeend',sleepRow(rows.children.length));
 };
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
   modifier:numeric(f,'save-mod'),advantage:f.get('save-mode')},'Sauvegarde confirmée');
 },null);
}
function ability(id){
 if(id==='tele'&&!state().teleAbility){settings();return;}
 const reason=abilityReason(id);
 if(reason)throw Error(reason);
 if(id==='staff')attackDialog();
 else if(techniques[id])techniqueDialog(id);
 else if(spellById[id])spellDialog(spellById[id]);
}
function rest(){
 const s=state();
 open('Repos',`<p class="summary">Dés de vie : ${s.hitDice}/8. Restauration arcanique : ${s.recoveryUsed?'déjà utilisée':s.recoveryOpen?'disponible':'après un repos court'}.</p>
 <div class="data-grid">${select('kind','Type de repos',[['short','Repos court · 1 h'],['long','Repos long · 8 h']],'short')}
 ${field('dice','Dés de vie à dépenser (repos court)',`type="number" min="0" max="${s.hitDice}" value="0"`)}</div>
 ${check('supplies','Repos long avec nourriture et boisson',true)}
 ${s.recoveryOpen?button('Restauration arcanique','recovery'):''}`,f=>{const kind=f.get('kind');go(kind,{dice:numeric(f,'dice'),supplies:f.has('supplies')});if(kind==='short'&&state().recoveryOpen){recovery();return false;}},'Confirmer le repos');
}
function recovery(){
 const s=state();
 if(!s.recoveryOpen)throw Error('Termine un repos court pour restaurer des emplacements.');
 open('Restauration arcanique',`<p class="summary">Tu peux récupérer jusqu’à quatre niveaux cumulés parmi les emplacements dépensés.</p><div class="data-grid">${slotMax.slice(1).map((max,i)=>field('l'+(i+1),'Niveau '+(i+1),`type="number" min="0" max="${max-s.slots[i+1]}" value="0"`)).join('')}</div>`,f=>go('recovery',{plan:[1,2,3,4].map(i=>numeric(f,'l'+i))}),'Récupérer');
}
function effects(){
 const s=state();
 open('Effets et concentration',`${s.concentration?`<p>Concentration : <strong>${escape(s.concentration.name)}</strong></p>${button('Arrêter la concentration','drop')}`:'<p>Aucune concentration en cours.</p>'}
 ${s.checks.map(c=>button('JdS CON · DD '+c.dc,'conc',c.id)).join('')}
 <ul class="compact">${s.effects.map(e=>`<li><div><strong>${escape(e.name)}</strong><small> · ${escape(e.targetName??(e.target==='self'?'Foof':nameTarget(e.target)))}${e.expires?' · '+Math.max(0,e.expires-s.time)+' s':''}</small>${e.instruction?'<p>'+escape(e.instruction)+'</p>':''}</div><div>${e.id==='piqure'?button('Jet −1d4','consume',e.key,'icon-btn'):''}${button(e.id==='immo'?'JdS réussi / fin':'Terminer','expire',e.key,'icon-btn')}</div></li>`).join('')}</ul>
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
function health(){
 const s=state();
 open('Points de vie',`<p>${s.hp}/${s.max} PV · ${s.temp} PV temporaires</p>
 ${select('kind','Opération',[['damage','Appliquer des dégâts'],['heal','Appliquer un soin'],['health','Corriger les PV et PV temporaires']],'damage')}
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
function prepare(){
 const s=state();
 open('Préparation du grimoire',`<p class="summary">Modifie ta liste après un repos long. Limite : 13 sorts à emplacement.</p><div class="data-grid">${spells.filter(x=>x.level).map(x=>check(x.id,x.name,s.prepared.includes(x.id))).join('')}</div>${check('rested','Je viens de terminer un repos long.')}`,f=>{
  if(!f.has('rested'))throw Error('Confirme le repos long.');
  go('prepare',{ids:spells.filter(x=>x.level&&f.has(x.id)).map(x=>x.id)});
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
 case 'tab':if(tab!==id){++lastNotice;clearTimeout(cleanup);stage?.stop();ribbon.hidden=true;window.CompanionResultFocus?.hide();}tab=id;render();break;
 case 'filter':filter=id;render();break;
 case 'favorite':store.run('favorite',{id});break;
 case 'resume-attack':resumeAttack();break;
 case 'local-attack':localAttack();break;
 case 'attack-options':attackOptions();break;
 case 'cancel-attack':store.run('cancel-attack',{operation:id});dialog.close();break;
 case 'spell':active=id;render();break;
 case 'ability':ability(id);break;
 case 'count-up':case 'count-down':{
  const field=dialog.querySelector(`[name="count-${id}"]`);
  if(!field||field.disabled)break;
  cmd==='count-up'?field.stepUp():field.stepDown();
  field.dispatchEvent(new Event('input',{bubbles:true}));
  break;
 }
 case 'add-target':extraForm?.();break;
 case 'remove-target':{
  const rows=dialog.querySelector('[data-rows]');
  if(rows?.children.length>1)rows.lastElementChild.remove();
  break;
 }
 case 'health':health();break;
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
 if(field.name==='verdict'||/^save-[0-9]+$/.test(field.name)){
  const group=(field.closest('.cast-target')??dialog).querySelector('[data-local-save]');
  if(group)group.hidden=field.value!=='roll';
 }
});
dialog.addEventListener('input',e=>{
 const name=e.target.name;
 if(!name?.startsWith('count-'))return;
 const total=[...dialog.querySelectorAll('[name^="count-"]')].reduce((sum,field)=>sum+Number(field.value),0);
 dialog.querySelector('[data-target-total]').textContent=total+' cible'+(total>1?'s':'');
});
dialog.addEventListener('keydown',e=>{
 if(e.key==='Enter'&&e.target.matches('input:not([type="radio"]):not([type="checkbox"])')&&dialog.querySelector('.hit-actions'))e.preventDefault();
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
