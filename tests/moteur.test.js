import test from 'node:test';
import assert from 'node:assert/strict';
import {initial, transition, armor, decode, openStore, key} from '../dist/moteur.js';
import {spells, slotMax} from '../dist/catalogue.js';
const die=faces=>Math.ceil(faces/2);
const go=(s,k,p)=>transition(s,k,p,die).state;
const a={id:'a',name:'A',hp:4,result:'fail'};
const b={id:'b',name:'B',hp:9,result:'pass'};
test('Les 18 sorts inscrits se résolvent par le moteur normal',()=>{
 assert.equal(spells.length,18);
 for(const spell of spells){
  const first=initial();
  const out=transition(first,'cast',{id:spell.id,level:spell.level,targets:[a],note:'Texte déclaré',eligible:true,element:'feu',enemyLevel:3,verdict:'hit'},die);
  assert.equal(out.result.title,spell.name);
  assert.equal(out.state.economy[spell.time],false);
  if(spell.level)assert.equal(out.state.slots[spell.level],slotMax[spell.level]-1);
  assert.deepEqual(first.slots,slotMax);
 }
});
test('Sommeil trie les cibles par PV et ignore les immunités',()=>{
 const out=transition(initial(),'cast',{id:'sommeil',level:1,targets:[{...b,hp:18},{...a,id:'i',hp:1,immune:true},a]},die);
 assert.deepEqual(out.state.effects.map(x=>x.target),['a']);
 assert.match(out.result.summary,/16 PV restants/);
});
test('Le malus de Piqûre persiste au tour suivant et se consomme une fois',()=>{
 let s=go(initial(),'time',{seconds:20});
 s=go(s,'cast',{id:'piqure',targets:[a]});s=go(s,'start-turn');
 const effect=s.effects.find(x=>x.id==='piqure');
 assert(effect);
 s=go(s,'effect',{key:effect.key,consume:true});
 assert.throws(()=>go(s,'effect',{key:effect.key,consume:true}),/introuvable/);
});
test('Fouet mental surclassé cible deux créatures et applique les défenses',()=>{
 const {state,result}=transition(initial(),'cast',{id:'fouet',level:3,targets:[a,{...b,resist:true}]},die);
 assert.equal(state.effects.length,1);assert.deepEqual(result.marks.map(m=>m.damage),[9,2]);
 assert.throws(()=>go(initial(),'cast',{id:'fouet',level:2,targets:[a,b]}),/Trop de cibles/);
});
test('Concentration multicible • dégâts et remplacement atomique',()=>{
 let s=go(initial(),'cast',{id:'immo',level:3,targets:[a,{...b,result:'fail'}]});
 assert.equal(s.effects.length,2);
 s=go(s,'start-turn');
 assert.throws(()=>go(s,'cast',{id:'banni',level:4,targets:[a]}),/Confirme/);
 assert.equal(s.slots[4],2);
 s=go(s,'damage',{amount:30});assert.equal(s.checks[0].dc,15);
 s=go(s,'concentration',{id:s.checks[0].id,mode:'manual',manual:1});
 assert.equal(s.concentration,null);assert.equal(s.effects.length,0);
});
test('Résistance déclenchante, dégâts de mêlée et expiration',()=>{
 let s=go(initial(),'cast',{id:'absorption',level:2,element:'feu',amount:11});
 assert.equal(s.hp,37);assert.equal(s.economy.reaction,false);
 s=go(s,'start-turn');
 const out=transition(s,'weapon',{verdict:'hit',mode:'manual',manual:12},die);
 assert.deepEqual(out.result.marks.map(m=>m.damage),[2,6]);
 assert.equal(out.state.effects.find(x=>x.id==='absorption').used,true);
});
test('Armure de mage et Bouclier se combinent avec échéances séparées',()=>{
 let s=go(initial(),'cast',{id:'armure',level:1,eligible:true});
 assert.equal(armor(s),13);
 s=go(s,'cast',{id:'bouclier',level:1,eligible:true});assert.equal(armor(s),18);
 s=go(s,'damage',{amount:15,missile:true});assert.equal(s.hp,42);
 s=go(s,'start-turn');assert.equal(armor(s),13);
 s=go(s,'time',{seconds:28800});assert.equal(armor(s),10);
});
test('Regard se maintient au tour suivant puis échoue sur la même cible jusqu’au repos',()=>{
 let s=go(initial(),'technique',{id:'regard',target:a,verdict:'fail',eligible:true});
 s=go(s,'start-turn');
 s=go(s,'technique',{id:'maintien',eligible:true});assert.equal(s.gaze.endTurn,3);
 s=go(s,'start-turn');s=go(s,'end-turn');assert.equal(s.gaze,null);
 s=go(s,'start-turn');
 assert.throws(()=>go(s,'technique',{id:'regard',target:a,verdict:'fail',eligible:true}),/repos long/);
 s=go(s,'long',{supplies:true});assert.deepEqual(s.locks.regard,[]);
});
test('Contresort automatique ou test d’INT selon l’emplacement',()=>{
 const auto=transition(initial(),'cast',{id:'contre',level:4,enemyLevel:4},die);
 assert.match(auto.result.summary,/automatiquement/);
 const fail=transition(initial(),'cast',{id:'contre',level:3,enemyLevel:7,mode:'manual',manual:10},die);
 assert.match(fail.result.summary,/sort maintenu/);
});
test('Restauration arcanique plafonnée à quatre niveaux et une fois par cycle',()=>{
 let s={...initial(),slots:[0,1,1,1,0]};
 s=go(s,'short',{dice:2});
 assert.throws(()=>go(s,'recovery',{plan:[1,0,0,1]}),/quatre niveaux/);
 s=go(s,'recovery',{plan:[2,1,0,0]});
 assert.deepEqual(s.slots,[0,3,2,1,0]);assert.equal(s.hitDice,6);
 assert.throws(()=>go(s,'recovery',{plan:[1,0,0,0]}),/indisponible/);
 s=go(s,'long',{});assert.equal(s.recoveryUsed,false);assert.equal(s.hitDice,8);
});
test('Clé de tour et fin de tour dédupliquées, y compris à la reprise',()=>{
 const start=go(initial(),'start-turn',{key:'tour-mj'});
 const end=go(start,'end-turn',{key:'tour-mj'});
 const persisted=decode(JSON.stringify(end));
 assert.equal(transition(persisted,'start-turn',{key:'tour-mj'}).state,persisted);
 assert.equal(transition(persisted,'end-turn',{key:'tour-mj'}).state,persisted);
});
test('Rechargement et annulation locale conservent une révision monotone',()=>{
 const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
 const store=openStore(storage);
 store.run('damage',{amount:5});assert.equal(openStore(storage).getState().hp,37);
 store.undo();assert.equal(JSON.parse(values.get(key)).hp,42);
 assert.equal(store.getState().revision,2);
 store.run('start-turn',{key:'remote'});assert.equal(store.canUndo(),false);
});

test('Le résultat d’attaque distingue le raté, les dégâts et les dés du critique',()=>{
 const miss=transition(initial(),'cast',{id:'trait',verdict:'miss',mode:'manual',manual:8},die);
 assert.equal(miss.result.verdict,'Raté');
 assert.deepEqual(miss.result.marks,[{type:'feu',damage:0}]);
 const crit=transition(initial(),'cast',{id:'trait',verdict:'critical',mode:'manual',manual:20},die);
 assert.equal(crit.result.verdict,'Critique');
 assert.deepEqual(crit.result.marks[0],{type:'feu',damage:20,dice:[5,5,5,5],formula:'4d10'});
});

test('Les commandes d’économie consomment et restaurent sans renouveler le tour',()=>{
 let s=go(initial(),'economy',{key:'action',available:false});
 assert.equal(s.economy.action,false);
 s=go(s,'economy',{key:'action',available:true});
 assert.equal(s.economy.action,true);
 s=go(s,'end-turn');
 assert.throws(()=>go(s,'economy',{key:'action',available:false}),/terminé/);
 s=go(s,'economy',{key:'reaction',available:false});
 assert.equal(s.economy.reaction,false);
 s=go(s,'start-turn');
 assert.equal(s.economy.reaction,true);
 assert.equal(s.economy.movement,9);
});
