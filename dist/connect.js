/* RPG Connect protocol 1 · Table Libre V5. Projection and epochs follow Kobe's client. */
export const id='foof-houn';
export const capabilities=['table-free-v5','hybrid-resolution-v4','event-receipts','initiative-ack','attack-id-ledger','authoritative-save-v1','state-revisions','condition-revisions'];
import {armor} from './moteur.js';
const inviteKey='foof-houn.invitation.v1';
const cursorKey='foof-houn.table-cursor.v1';
export function parseInvite(raw){
 const [prefix,endpoint,room,characterId,token,...extra]=String(raw).trim().split('|');
 if(prefix!=='RPGCONNECT'||characterId!==id||!room||!token||extra.length)throw Error('Colle l’invitation RPG Connect destinée à Foof Houn.');
 const url=new URL(endpoint);
 if(url.username||url.password||url.hash||url.search||!(url.protocol==='wss:'||(url.protocol==='ws:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname))))throw Error('Une adresse wss:// est requise.');
 return {endpoint:url.href,room,token};
}
export function tacticalState(s,epoch,portrait){
 return {characterId:id,characterName:'Foof Houn',stateEpoch:epoch,stateRevision:s.revision,portrait,
 hp:{current:s.hp,max:s.max,temp:s.temp},ac:armor(s),statuses:s.statuses,concentration:!!s.concentration,
 turn:{action:!s.closed&&s.economy.action,bonus:!s.closed&&s.economy.bonus,reaction:s.economy.reaction}};
}
export function tableClient({store,portrait='',storage,Socket=WebSocket,change=()=>{},schedule=setTimeout,cancel=clearTimeout}){
 let socket,invite,epoch=crypto.randomUUID(),last='',timer,generation=0,attempt=0,targetRevision=-1,sessionRevision=-1,sessionEpoch=null;
 const retired=new Set();
 const outboxKey='foof-rpg-spell-outbox-v1';
 let spellRetry;
 let outbox=[];
 try{
  const saved=JSON.parse(storage?.getItem(outboxKey)??'[]');
  if(Array.isArray(saved))outbox=saved.filter(entry=>entry?.event?.type==='spell:intent').slice(-30);
 }catch{}
 function persistOutbox(){
  try{storage?.setItem(outboxKey,JSON.stringify(outbox));}catch{}
 }
 function flushSpellIntents(){
  cancel(spellRetry);
  if(!view.connected||!view.spellIntents||awaitingSession||view.session?.phase!=='fight'||!sessionEpoch)return;
  const entries=outbox.filter(entry=>entry.endpoint===invite.endpoint&&entry.room===invite.room&&
   entry.epoch===sessionEpoch&&entry.event.payload.combatId===view.session.combatId);
  for(const entry of entries)send({type:'event',event:entry.event});
  if(entries.length)spellRetry=schedule(flushSpellIntents,2000);
 }

 let awaitingSession=true;
 function saveCursor(){
  try{storage?.setItem(cursorKey,JSON.stringify({endpoint:invite.endpoint,room:invite.room,
   epoch:sessionEpoch,revision:sessionRevision,retired:[...retired].slice(-30)}));}catch{}
 }
 function restoreCursor(){
  try{
   const saved=JSON.parse(storage?.getItem(cursorKey)??'null');
   if(saved?.endpoint!==invite.endpoint||saved.room!==invite.room)return;
   sessionEpoch=saved.epoch;
   sessionRevision=saved.revision;
   for(const epoch of saved.retired)retired.add(epoch);
  }catch{}
 }

 const blank=(status='Autonome')=>({connected:false,gm:false,spellIntents:false,status,targets:[],group:[],session:null,turnKey:null,initiative:null,delivery:null});
 let view=blank();
 const publish=()=>change({...view});
 const note=status=>{view.status=String(status).slice(0,200);publish();};
 const send=data=>{if(socket?.readyState!==1)return false;try{socket.send(JSON.stringify({v:1,...data}));return true;}catch{return false;}};
 const ack=(command,result='received')=>send({type:'command-ack',id:command,result});
 const forget=()=>{try{storage?.removeItem(inviteKey);}catch{}};
 function disconnect(){
  generation++;cancel(timer);cancel(spellRetry);const prior=socket;socket=null;prior?.close();invite=null;forget();view=blank();publish();
 }
 function sync(){
  if(!view.connected||store.dirty?.())return;
  const state=tacticalState(store.getState(),epoch,portrait),{stateRevision,...projection}=state;
  const fingerprint=JSON.stringify(projection);
  if(last!==fingerprint&&send({type:'state',state}))last=fingerprint;
 }
 function receive(m,g){
  if(g!==generation||m.v!==1)return;
  if(m.type==='error'){disconnect();note(m.message||'Invitation refusée.');return;}
  if(m.type==='welcome'){
   if(m.room!==invite.room||m.protocolVersion!==1||!m.capabilities?.includes('table-free-v5')||m.payload?.sessionMode!=='table-free'){disconnect();note('Salle Table Libre V5 requise.');return;}
   view.connected=true;awaitingSession=true;attempt=0;last='';sync();note('Table Libre · en attente du MJ');return;
  }
  if(m.type==='session-mode'&&m.payload?.mode!=='table-free'){disconnect();note('La salle a quitté le Mode Table Libre.');return;}
  if(!view.connected)return;
  if(m.type==='table-presence'){view.gm=m.payload?.gmOnline===true;view.spellIntents=view.gm&&m.payload?.spellIntents===true;if(!view.gm){view.turnKey=null;awaitingSession=true;}note(view.gm?'Table Libre · MJ connecté':'Table Libre · MJ hors ligne');flushSpellIntents();return;}
  if(m.type==='ack'&&outbox.some(entry=>entry.event.id===m.id)){
   if(m.result!=='local-only'){
    outbox=outbox.filter(entry=>entry.event.id!==m.id);
    persistOutbox();
   }
   if(view.delivery?.id!==m.id)return;
  }
  if(m.type==='ack'&&view.delivery?.id===m.id){view.delivery={...view.delivery,text:m.result==='local-only'?'Résultat local · transmission indisponible':'Reçu par le serveur · validation MJ distincte'};publish();return;}
  if(m.type!=='command'||m.room!==invite.room||m.characterId!==id)return;
  const e=m.event;
  if(!e||e.characterId!==id||typeof e.id!=='string'||e.id.length>120)return;
  const p=e.payload??{};
  if(['initiative:request','initiative:retry'].includes(e.type)){
   if(typeof p.requestId==='string'&&view.session?.phase!=='fight'&&!store.getState().initiativeKeys.includes(p.requestId)){
    view.initiative={command:e.id,request:p.requestId};publish();
   }else ack(e.id,'stale');
   return;
  }
  if(e.type==='target:clear'&&!Number.isSafeInteger(p.groupRevision??p.syncRevision)){ack(e.id,'stale');return;}
  if(['state:sync','targets:set','message:gm','turn:grant','turn:close','target:clear'].includes(e.type)){
   const currentEpoch=p.syncEpoch??p.session?.syncEpoch;
   if(retired.has(currentEpoch)){ack(e.id,'stale');return;}
   if(currentEpoch!==undefined&&currentEpoch!==sessionEpoch){
    if(sessionEpoch!==null)retired.add(sessionEpoch);sessionEpoch=currentEpoch;targetRevision=-1;sessionRevision=-1;awaitingSession=true;view.turnKey=null;view.session=null;view.targets=[];view.group=[];
   }
   const gr=p.groupRevision??p.syncRevision;
   if(Number.isSafeInteger(gr)&&gr>=targetRevision){
    if(Array.isArray(p.conditionActors)){
     view.group=p.conditionActors.filter(t=>t?.id&&t?.name&&t.kind!=='enemy').slice(0,100);
    }
    const rows=[...(Array.isArray(p.targets)?p.targets:[]),...(Array.isArray(p.conditionActors)?p.conditionActors:[])];
    if(p.targets||p.conditionActors||e.type==='target:clear'){
     view.targets=e.type==='target:clear'?[]:[...new Map(rows.filter(t=>t?.id&&t?.name&&t.companionId!==id)
      .map(t=>[String(t.id),{id:String(t.id).slice(0,100),name:String(t.name).slice(0,100)}])).values()].slice(0,100);
     targetRevision=gr;
    }
   }
   const sr=p.session?.sessionRevision??p.syncRevision;
   if(p.session&&Number.isSafeInteger(sr)&&(sr>sessionRevision||(awaitingSession&&sr===sessionRevision))){
    awaitingSession=false;sessionRevision=sr;saveCursor();
    const s=p.session, {combatId,activeParticipantId:participantId,turnStartRevision}=s;
    const previousCombat=view.session?.combatId;
    view.session={phase:s.phase,name:String(s.activeName??''),round:s.round,combatId};
    if(previousCombat!==combatId||outbox.length){
     const retained=outbox.filter(entry=>entry.endpoint!==invite.endpoint||entry.room!==invite.room||
      (entry.epoch===sessionEpoch&&entry.event.payload.combatId===combatId));
     if(retained.length!==outbox.length){outbox=retained;persistOutbox()}
     flushSpellIntents();
    }
    if(s.phase==='fight'&&view.initiative){ack(view.initiative.command,'initiative-closed-by-gm');view.initiative=null;}
    view.turnKey=null;
    if(s.phase==='fight'&&!s.markerOnly&&s.activeCharacterId===id&&combatId&&participantId&&Number.isSafeInteger(turnStartRevision)&&turnStartRevision>=0){
     const scope=JSON.stringify([invite.endpoint,invite.room,combatId,participantId]);
     if((store.getState().tableTurns[scope]??-1)<=turnStartRevision){
      const key=JSON.stringify([invite.endpoint,invite.room,combatId,participantId,turnStartRevision]);
      store.run('start-turn',{key,scope,turnStartRevision});
      view.turnKey=key;
      view.session={...view.session,combatId,participantId,turnStartRevision};
     }
    }
   }
   if(p.text)view.status=String(p.text).slice(0,200);publish();
  }
  ack(e.id);
 }
 function open(){
  if(!invite)return;
  const g=++generation;socket=new Socket(invite.endpoint);
  socket.onopen=()=>{if(g===generation)send({type:'hello',protocolVersion:1,requiredCapabilities:['table-free-v5'],clientCapabilities:capabilities,role:'player',room:invite.room,characterId:id,token:invite.token});};
  socket.onmessage=event=>{try{receive(JSON.parse(event.data),g);}catch{if(g===generation)note('Message ignoré · état local conservé.');}};
  socket.onerror=()=>{if(g===generation)note('Connexion indisponible · jeu local possible');};
  socket.onclose=event=>{
   if(g!==generation)return;
   cancel(spellRetry);
   view.connected=false;view.gm=false;view.spellIntents=false;view.turnKey=null;view.targets=[];view.group=[];view.initiative=null;
   if(event.code>=4000){disconnect();note('Session fermée · vérifie ton invitation.');return;}
   if(view.delivery)view.delivery.text='Livraison incertaine · confirme oralement avec le MJ';
   note('Hors ligne · reconnexion automatique');timer=schedule(open,Math.min(30000,1000*2**Math.min(attempt++,5)));
  };
 }
 function connect(raw){
  const next=parseInvite(raw);disconnect();invite=next;epoch=crypto.randomUUID();sessionRevision=-1;targetRevision=-1;sessionEpoch=null;retired.clear();awaitingSession=true;restoreCursor();
  try{storage?.setItem(inviteKey,raw);}catch{}note('Connexion à RPG Connect…');open();
 }
 function event(type,payload,metadata={}){
  const event={id:crypto.randomUUID(),type,characterId:id,timestamp:new Date().toISOString(),payload,...metadata};
  if(!send({type:'event',event})){note('Envoi incertain · confirme oralement avec le MJ.');return false;}
  view.delivery={id:event.id,text:'Envoyé · confirmation en attente'};publish();return true;
 }
 function initiative(mode,manual){
  const request=view.initiative;
  if(!request||!view.connected||!view.gm)throw Error('Demande d’initiative ou MJ indisponible.');
  const result=store.run('roll',{kind:'initiative',name:'Initiative',mode,manual,requestId:request.request}).result;
  view.initiative=null;
  const sent=event('initiative:rolled',{requestId:request.request,total:result.total});
  ack(request.command,sent?'initiative-submitted':'manual-resolution');return result;
 }
 function end(){
  if(!view.connected||!view.gm||!view.turnKey)throw Error('Le MJ doit ouvrir le tour partagé ou confirme la fin à la table.');
  const key=view.turnKey, result=store.run('end-turn',{key});
  const {combatId,participantId,turnStartRevision}=view.session;
  if(!result.replay)event('turn:end-request',{participantId,turnStartRevision,actionId:crypto.randomUUID()},{combatId});
  return result;
 }
 store.subscribe(sync);
 function spellIntent(result){
  if(!view.connected||!view.spellIntents||awaitingSession||view.session?.phase!=='fight'||!view.session.combatId)return false;
  const a=result.preview;
  const effect=a.ability
   ?{kind:'save',ability:a.ability,dc:a.dc,damageType:a.type,failure:a.failure,success:a.success}
   :{kind:'pool',amount:result.pool.amount,duration:a.duration};
  if(!sessionEpoch||outbox.length>=30)return false;
  const event={id:a.id,type:'spell:intent',characterId:id,timestamp:new Date().toISOString(),
   payload:{version:1,combatId:view.session.combatId,spell:result.title,level:a.level,notes:a.notes,...effect}};
  if(!outbox.some(entry=>entry.event.id===event.id)){
   outbox.push({endpoint:invite.endpoint,room:invite.room,epoch:sessionEpoch,event});
   persistOutbox();
  }
  view.delivery={id:event.id,text:'Transmission · confirmation en attente'};
  flushSpellIntents();
  publish();
  return true;
 }
 return {connect,disconnect,sync,spellIntent,view:()=>({...view}),initiative,end,resume(){try{const saved=storage?.getItem(inviteKey);if(saved)connect(saved);}catch{forget();}}};
}

