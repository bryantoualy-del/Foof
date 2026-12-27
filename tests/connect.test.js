import test from 'node:test';
import assert from 'node:assert/strict';
import {openStore} from '../dist/moteur.js';
import {tableClient, id} from '../dist/connect.js';

test('Table Libre reprend le tour courant et ignore les commandes anciennes ou répétées',()=>{
 const values=new Map();
 const storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 const room='FOOFTEST';
 const invitation=`RPGCONNECT|ws://localhost:3000|${room}|${id}|invitation`;
 const sent=[];
 let socket, retry;
 class FakeSocket{
  constructor(){this.readyState=1;socket=this;}
  send(text){sent.push(JSON.parse(text));}
  close(){}
 }
 const receive=data=>socket.onmessage({data:JSON.stringify({v:1,...data})});
 const welcome=()=>{
  socket.onopen();
  receive({type:'welcome',room,protocolVersion:1,capabilities:['table-free-v5'],payload:{sessionMode:'table-free'}});
  receive({type:'table-presence',payload:{gmOnline:true}});
 };
 const snapshot=(rev,turnRevision,{epoch='epoch1',markerOnly=false,combatId='fight'}={})=>receive({
  type:'command',room,characterId:id,event:{id:`${epoch}-${rev}`,type:'state:sync',characterId:id,payload:{
   syncEpoch:epoch,groupRevision:rev,conditionActors:[{id:'cc-foof-houn',kind:'player',name:'Foof Houn',health:{current:42,max:42,temp:0}}],
   session:{phase:'fight',combatId,activeCharacterId:id,activeParticipantId:'cc-foof-houn',turnStartRevision:turnRevision,sessionRevision:rev,markerOnly}
  }}
 });
 const store=openStore(storage);
 const client=tableClient({store,storage,Socket:FakeSocket,schedule:cb=>{retry=cb;}});
 client.connect(invitation);
 welcome();
 snapshot(11,7);
 assert.equal(store.getState().turn,2);
 assert.equal(client.view().group[0].health.current,42);
 store.run('economy',{key:'action',available:false});
 socket.onclose({code:1006});
 retry();
 welcome();
 snapshot(10,6,{combatId:'old-fight'});
 assert.equal(client.view().turnKey,null);
 snapshot(11,7);
 assert.equal(store.getState().economy.action,false);
 client.end();
 const end=sent.findLast(m=>m.event?.type==='turn:end-request').event;
 assert.equal(end.combatId,'fight');
 assert.equal(end.payload.participantId,'cc-foof-houn');
 assert.equal(end.payload.turnStartRevision,7);
 snapshot(12,7);
 assert.equal(store.getState().closed,true);
 snapshot(13,8,{markerOnly:true});
 assert.equal(store.getState().turn,2);
 snapshot(14,8);
 assert.equal(store.getState().turn,3);
 assert.equal(store.getState().economy.action,true);
 const restored=openStore(storage);
 const reloaded=tableClient({store:restored,storage,Socket:FakeSocket});
 reloaded.resume();
 welcome();
 snapshot(12,7,{combatId:'old-fight'});
 assert.equal(reloaded.view().turnKey,null);
 snapshot(14,8);
 assert.equal(restored.getState().turn,3);
});

test('Une déclaration sans ACK est rejouée avec le même ID et seulement dans son combat',()=>{
 const values=new Map();
 const storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 const room='FOOFTEST';
 const invitation=`RPGCONNECT|ws://localhost:3000|${room}|${id}|invitation`;
 const sent=[];
 let socket,retry;
 class FakeSocket{
  constructor(){this.readyState=1;socket=this;}
  send(text){sent.push(JSON.parse(text));}
  close(){}
 }
 const receive=data=>socket.onmessage({data:JSON.stringify({v:1,...data})});
 const ready=(combatId='fight',epoch='epoch1')=>{
  socket.onopen();
  receive({type:'welcome',room,protocolVersion:1,capabilities:['table-free-v5'],payload:{sessionMode:'table-free'}});
  receive({type:'table-presence',payload:{gmOnline:true,spellIntents:true}});
  receive({type:'command',room,characterId:id,event:{id:'session-'+combatId,type:'state:sync',characterId:id,payload:{
   syncEpoch:epoch,groupRevision:1,session:{phase:'fight',combatId,sessionRevision:1}
  }}});
 };
 const makeClient=()=>tableClient({store:openStore(storage),storage,Socket:FakeSocket,schedule:cb=>{retry=cb;},cancel:()=>{}});
 const client=makeClient();
 client.connect(invitation);
 ready();
 const first=crypto.randomUUID();
 const cast=spellId=>client.spellIntent({title:'Boule de feu',preview:{id:spellId,ability:'DEX',dc:16,type:'feu',failure:21,success:10,level:3,notes:'Zone'}});
 const declarations=()=>sent.filter(message=>message.event?.type==='spell:intent').map(message=>message.event);
 assert.equal(cast(first),true);
 retry();
 assert.deepEqual(declarations().map(event=>event.id),[first,first]);
 client.disconnect();
 const resumed=makeClient();
 resumed.connect(invitation);
 ready();
 assert.deepEqual(declarations().map(event=>event.id),[first,first,first]);
 receive({type:'ack',id:first});
 retry();
 assert.equal(declarations().length,3);
 const second=crypto.randomUUID();
 assert.equal(resumed.spellIntent({title:'Boule de feu',preview:{id:second,ability:'DEX',dc:16,type:'feu',failure:21,success:10,level:3,notes:'Zone'}}),true);
 resumed.disconnect();
 makeClient().connect(invitation);
 ready('new-fight','epoch2');
 assert.deepEqual(declarations().map(event=>event.id),[first,first,first,second]);
});
