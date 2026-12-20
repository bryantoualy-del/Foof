import test from 'node:test';
import assert from 'node:assert/strict';
import {initial,transition,decode,openStore,armor,spellCatalog,lookupSpell} from '../dist/moteur.js';
import {tacticalState} from '../dist/connect.js';
const go=(state,type,payload)=>transition(state,type,payload,()=>{throw Error('dé inattendu lors d’une correction')}).state;
const memory=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}};
const draft={name:'Brume déclarative',level:2,time:'action',school:'Illusion',range:'9 m',components:'V',duration:'1 min',targets:'1 créature',notes:'Résolution à la table',source:'Fiche joueur',concentration:true};
test('MRC slots N1–4 correction rapide et avancée, limites, aucun coût/jet/turn',()=>{
 let s=initial();
 for(let level=1;level<=4;level++){
  const prior=s; s=go(s,'mrc-pool',{kind:'slot',level,current:0});assert.equal(s.slots[level],0);
  assert.throws(()=>go(s,'mrc-pool',{kind:'slot',level,current:-1}),RangeError);
  s=go(s,'mrc-pool',{kind:'slot',level,current:5,max:5});
  assert.equal(s.slots[level],5);assert.equal(s.slotCaps[level],5);
  assert.throws(()=>go(s,'mrc-pool',{kind:'slot',level,max:4}),RangeError);
  assert.deepEqual(s.economy,prior.economy);assert.equal(s.turn,prior.turn);
 }
 const restored=decode(JSON.stringify(s));assert.deepEqual(restored.slots,[0,5,5,5,5]);
 const rested=go(restored,'long',{});assert.deepEqual(rested.slots,[0,5,5,5,5]);
});
test('MRC PV/max/temp, dés de vie, économie, CA et mouvement',()=>{
 let s=initial();
 s=go(s,'mrc-pool',{kind:'hp',current:30,max:50});s=go(s,'mrc-pool',{kind:'temp',current:4});s=go(s,'mrc-pool',{kind:'hitDice',current:5,max:9});
 s=go(s,'mrc-ac',{base:12,adjustment:2});assert.equal(armor(s),14);
 s=go(s,'mrc-movement',{current:4.5,speed:12});s=go(s,'mrc-economy',{key:'reaction',available:false});
 assert.deepEqual([s.hp,s.max,s.temp,s.hitDice,s.hitDiceMax,s.economy.movement,s.speed,s.economy.reaction],[30,50,4,5,9,4.5,12,false]);
 assert.equal(s.turn,1);s=go(s,'mrc-economy',{key:'reaction',available:true});assert.equal(s.economy.reaction,true);
 const next=go(s,'start-turn',{});assert.equal(next.economy.movement,12);
});
test('MRC ressources personnalisées et restauration/locks sans coûts annexes',()=>{
 let s=go(initial(),'mrc-resource',{name:'Charges perso',current:2,max:4});const id=s.resources[0].id;
 s=go(s,'mrc-pool',{kind:'resource',id,current:3});
 s=go(s,'mrc-recovery',{used:true,open:false});s=go(s,'mrc-locks',{locks:{regard:['t1'],instinct:['t2']}});
 assert.equal(s.resources[0].current,3);assert.equal(s.recoveryUsed,true);assert.deepEqual(s.locks,{regard:['t1'],instinct:['t2']});
 s=go(s,'mrc-resource-remove',{id,confirm:true});assert.equal(s.resources.length,0);
});
test('MRC grimoire dynamique, préparation, retrait, sauvegarde; édition ne lance rien',()=>{
 let s=go(initial(),'mrc-spell',draft),sp=spellCatalog(s).find(x=>x.name===draft.name);assert.equal(sp.manualOnly,true);
 s=go(s,'prepare',{ids:[sp.id]});assert.equal(s.prepared[0],sp.id);
 const before=structuredClone(s);assert.throws(()=>go(s,'cast',{id:sp.id,level:2}),/résolution manuelle/);
 s=go(s,'mrc-spell',{...draft,id:sp.id,name:'Brume corrigée'});
 assert.equal(lookupSpell(s,sp.id).name,'Brume corrigée');assert.deepEqual(s.slots,before.slots);assert.deepEqual(s.economy,before.economy);
 assert.equal(lookupSpell(decode(JSON.stringify(s)),sp.id).name,'Brume corrigée');
 s=go(s,'mrc-spell-remove',{id:sp.id,confirm:true});assert.equal(lookupSpell(s,sp.id),undefined);assert.equal(s.prepared.includes(sp.id),false);
});
test('MRC native edit/remove/restore conflict guard preserves native engine',()=>{
 let s=initial();s=go(s,'mrc-spell',{...draft,id:'trait',name:'Trait déclaré',level:0});
 assert.equal(lookupSpell(s,'trait').manualOnly,true);s=go(s,'mrc-spell-native',{id:'trait',confirm:true});assert.equal(lookupSpell(s,'trait').kind,'attack');
 s=go(s,'mrc-spell-remove',{id:'trait',confirm:true});assert.throws(()=>go(s,'cast',{id:'trait'}),/inconnu/);
 s=go(s,'mrc-spell-native',{id:'trait',confirm:true});assert.equal(lookupSpell(s,'trait').kind,'attack');
 const pending=transition(s,'prepare-attack',{id:'trait',target:{id:'t',name:'T'},mode:'manual',manual:10}).state;
 assert.throws(()=>go(pending,'mrc-spell-remove',{id:'trait',confirm:true}),/actif/);
 assert.throws(()=>go(pending,'mrc-economy',{key:'action',available:false}),/jet/);
});
test('MRC concentration manuelle sans coût et édition de durée, effet manuel',()=>{
 let s=go(initial(),'mrc-concentration',{name:'Brume',seconds:60});assert.equal(s.concentration.name,'Brume');
 s=go(s,'mrc-concentration',{name:'Brume corrigée',seconds:120,edit:true});assert.equal(s.concentration.expires,120);assert.equal(s.economy.action,true);
 s=go(s,'mrc-effect',{name:'Marque',seconds:30});assert.ok(s.effects.some(e=>e.name==='Marque'));
 s=go(s,'drop',{});assert.equal(s.concentration,null);
});
test('MRC migration V1, persistance, undo et projection privée',()=>{
 const legacy=initial();legacy.version=1;for(const k of ['slotCaps','hitDiceMax','acBase','acAdjustment','speed','resources','spellEdits','removedSpells'])delete legacy[k];
 const migrated=decode(JSON.stringify(legacy));assert.equal(migrated.version,2);assert.deepEqual(migrated.slotCaps,[0,4,3,3,2]);
 const storage=memory(),a=openStore(storage);a.run('mrc-pool',{kind:'slot',level:1,current:2});assert.equal(openStore(storage).getState().slots[1],2);
 a.undo();assert.equal(a.getState().slots[1],4);const projection=tacticalState(a.getState(),'epoch','');
 for(const k of ['slots','slotCaps','prepared','spellEdits','resources','hitDice','gear','notes','locks'])assert.equal(projection[k],undefined);
});
test('MRC quota: non sauvegardé explicite et retry; deux onglets conflit explicite',()=>{
 const storage=memory(),write=storage.setItem;let fail=true;storage.setItem=(k,v)=>{if(fail)throw Error('quota');write(k,v)};
 const a=openStore(storage);a.run('mrc-pool',{kind:'hp',current:30});assert.equal(a.dirty(),true);assert.match(a.warning(),/réessaie/);
 fail=false;assert.equal(a.retry(),true);assert.equal(openStore(storage).getState().hp,30);
 const b=openStore(storage);a.run('mrc-pool',{kind:'hp',current:31});assert.throws(()=>b.run('mrc-pool',{kind:'hp',current:32}),/Conflit/);assert.equal(openStore(storage).getState().hp,31);
});
test('MRC grimoire import refuse identifiants invalides et champs mal formés',()=>{
 let s=go(initial(),'mrc-spell',draft),id=Object.keys(s.spellEdits)[0],sp=s.spellEdits[id];
 assert.throws(()=>decode({...s,spellEdits:{['bad"']: {...sp,id:'bad"'}}}),/Grimoire invalide/);
 assert.throws(()=>decode({...s,spellEdits:{[id]:{...sp,school:{}}}}),/Fiche personnalisée invalide/);
});
