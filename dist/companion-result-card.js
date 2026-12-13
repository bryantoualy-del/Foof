/* Companion Result Focus V1 — presentation only. Never writes combat state, journal or history. */
(function(root){
  'use strict';
  const config=root.CompanionResultFocusConfig||{};
  const semanticColors=Object.freeze({"fire":"#FF6538","cold":"#65D9F5","lightning":"#F6D44B","thunder":"#568BEB","acid":"#A4D64F","poison":"#39B87B","necrotic":"#9461BC","radiant":"#FFE19A","psychic":"#E577D6","force":"#B18BFF","bludgeoning":"#B49B7B","piercing":"#A9BAC8","slashing":"#E17A80","healing":"#34D399","temporary":"#38BDF8","regeneration":"#86EFAC","blocked":"#94A3B8","attack":"#E5B963"});
  const damageLabels=Object.freeze({fire:'FEU',cold:'FROID',lightning:'FOUDRE',thunder:'TONNERRE',acid:'ACIDE',poison:'POISON',necrotic:'NÉCROTIQUE',radiant:'RADIANT',psychic:'PSYCHIQUE',force:'FORCE',bludgeoning:'CONTONDANT',piercing:'PERFORANT',slashing:'TRANCHANT'});
  const aliases=Object.fromEntries("feu:fire,froid:cold,foudre:lightning,tonnerre:thunder,acide:acid,nécrotique:necrotic,necrotique:necrotic,psychique:psychic,contondant:bludgeoning,perforant:piercing,tranchant:slashing".split(',').map(x=>x.split(':')));
  function normalizeType(v){const s=String(v||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/s$/,'');return aliases[s]|| (semanticColors[s]?s:null);}
  const socialName=/^(?:jet\s+)?(?:social|persuasion|tromperie|representation|représentation|intimidation|charisme|performance|deception)\b/i;
  function isSocial(title,source){return socialName.test(String(title||'').trim())||!!source?.closest?.('[data-roll-domain="social"],[data-roll-kind="social"],#socialDice,#social-dice,.social-dice');}

  const number=(value)=>{const n=Number(value);return Number.isFinite(n)&&n>=0&&n<=9999?Math.trunc(n):null};
  function read(source){
    const s=String(source||'').replace(/\s+/g,' ').trim();
    const find=(expressions)=>{for(const re of expressions){const m=re.exec(s);if(m){const n=number(m[1]);if(n!==null)return n;}}return null;};
    const statedDamage=find([/\b(\d{1,4})\s*(?:dégâts?|dommages?)\b/i,/\bdégâts?\s*(?:obtenus?|infligés?|potentiels?|bruts?)?\s*[:=+]\s*(\d{1,4})\b/i]);
    const typedAmounts=[...s.matchAll(/\b(\d{1,4})\s+(?:feu|froid|foudre|acide|poison|radiants?|nécrotiques?|psychiques?|contondants?|tranchants?|perforants?)\b/gi)].map(m=>number(m[1]));
    const damage=statedDamage??(typedAmounts.length?typedAmounts.reduce((total,value)=>total+value,0):null);
    const heal=/PV\s*temp(?:oraires?)?\b/i.test(s)?null:find([/\+?(\d{1,4})\s*(?:PV\s*(?:soignés?|récupérés?|rendus?)|soins?)\b/i,/\b(?:soins?|guérison|PV\s*récupérés?)\s*(?:reçus?|obtenus?|effectués?)?\s*[:=+]\s*\+?(\d{1,4})(?:\s*PV)?\b/i,/\b\+?(\d{1,4})\s*PV\b/i]);
    const roll=find([/\battaque\s+\d{1,2}\s*[+−-]\s*\d{1,2}\s*=\s*(\d{1,3})\b/i,/\b(?:jet(?:\s+d.attaque)?|attaque|toucher)\s*[:=]\s*[^\n]{0,55}?\s=\s*(\d{1,3})\b/i,/\bd20\s*\d{1,2}(?:\s*[+−-]\s*\d{1,2})?\s*=\s*(\d{1,3})\b/i,/\b(?:jet(?:\s+d.attaque)?|attaque|toucher)\s*[:=]\s*(\d{1,3})\b/i]);
    const parts=[...s.matchAll(/\b(\d{1,4})\s+(feu|froid|foudre|tonnerre|acide|poison|n[eé]crotiques?|radiants?|psychiques?|force|contondants?|tranchants?|perforants?|fire|cold|lightning|thunder|acid|necrotic|radiant|psychic|bludgeoning|piercing|slashing)\b/gi)].map(m=>({amount:number(m[1]),type:normalizeType(m[2])})).filter(x=>x.type&&x.amount!==null);
    const temp=find([/\b(\d{1,4})\s*PV\s*temp(?:oraires?)?\b/i,/\bPV\s*temp(?:oraires?)?\s*[:=+]\s*(\d{1,4})/i]);
    const resolvedDamage=statedDamage??(parts.length?parts.reduce((total,p)=>total+p.amount,0):damage);
    return {roll,damage:resolvedDamage,heal,temp,parts,potential:/potentiel(?:le)?s?/i.test(s),hasValue:roll!==null||resolvedDamage!==null||heal!==null||temp!==null};
  }
  if(typeof module!=='undefined'&&module.exports)module.exports={read,semanticColors,normalizeType,isSocial};
  if(!root.document)return;
  const doc=root.document;
  const sources=config.sources||['#ribbon .rb','#resultText','#resultRibbonText','#lastResult','#ribbonText','#rb'];
  const labels=config.labels||['#rtitle','#resultTitle','#resultRibbonTitle','#kentaro-ribbon .title','#rt'];
  const safe=(s)=>String(s||'').trim().slice(0,200);
  let card=null,body=null,heading=null,close=null,clock=0,lastSignature='',source=null;
  function create(){
    if(card)return;
    card=doc.createElement('aside');card.id='companion-result-focus';card.setAttribute('role','status');card.setAttribute('aria-label','Résultat de l’action');
    const head=doc.createElement('div');head.className='crf-head';
    const eyebrow=doc.createElement('span');eyebrow.textContent=config.name||'RÉSULTAT';head.appendChild(eyebrow);
    close=doc.createElement('button');close.type='button';close.textContent='×';close.setAttribute('aria-label','Fermer ce résultat');close.onclick=hide;head.appendChild(close);
    heading=doc.createElement('strong');heading.className='crf-title';
    body=doc.createElement('div');body.className='crf-figures';
    const notice=doc.createElement('small');notice.className='crf-note';notice.textContent='Résultat à annoncer à la table';
    card.append(head,heading,body,notice);doc.body.appendChild(card);
  }
  function hide(){if(card)card.hidden=true;root.clearTimeout(clock);doc.body.classList?.remove?.('cc-result-fx-pending');}
  // Kobe always paints the result before the visual effect, even in cinematic mode.
  function revealResult(){
    doc.body.classList?.remove?.('cc-result-fx-pending');
    card.hidden=false;
  }

  function figure(label,value,kind,type){
    const box=doc.createElement('div');box.className='crf-figure crf-'+kind;
    const caption=doc.createElement('span');caption.textContent=label;
    const icon=root.RPGVisualTypes?.damageIcon(type);
    const amount=doc.createElement('strong');amount.textContent=String(value);
    if(type&&semanticColors[type]){box.style?.setProperty('--crf-semantic',semanticColors[type]);box.classList?.add('crf-typed');}
    if(icon){
      const valueRow=doc.createElement('div');valueRow.className='crf-damage-value';
      icon.alt=''; // The visible caption already names this type.
      valueRow.append(icon,amount);
      box.append(caption,valueRow);
    }else box.append(caption,amount);
    return box;
  }
  function show(title,parsed,raw){
    if(!parsed.hasValue)return;
    create();body.replaceChildren();
    heading.textContent=safe(title)||'Résultat de combat';
    if(parsed.roll!==null)body.appendChild(figure('JET D’ATTAQUE',parsed.roll,'roll','attack'));
    if(parsed.damage!==null&&!parsed.parts?.length)body.appendChild(figure(parsed.potential?'DÉGÂTS POTENTIELS':'TOTAL DÉGÂTS',parsed.damage,'damage'));
    for(const part of parsed.parts||[])body.appendChild(figure((damageLabels[part.type]||part.type.toUpperCase()),part.amount,'damage',part.type));
    if(parsed.heal!==null)body.appendChild(figure(parsed.potential?'SOINS POTENTIELS':'SOINS OBTENUS',parsed.heal,'heal','healing'));
    if(parsed.temp!==null)body.appendChild(figure('PV TEMPORAIRES',parsed.temp,'temp','temporary'));
    // Never claim an effect or HP delta was applied: only the underlying Companion can do that.
    revealResult();root.clearTimeout(clock);clock=0;
  }
  function activeSource(){
    for(const selector of sources){const el=doc.querySelector(selector);if(el)return el;}return null;
  }
  function sourceTitle(){
    for(const selector of labels){const el=doc.querySelector(selector);if(el&&el.textContent.trim())return el.textContent.trim();}
    return config.name||'Résultat';
  }
  function onChange(){
    if(!source)return;
    const raw=source.textContent||'',sig=raw.trim();
    if(!sig||sig===lastSignature)return;
    lastSignature=sig;
    const parent=source.closest('[hidden]');
    if(parent)return;
    if(isSocial(sourceTitle(),source)){hide();return;}
    // Configuration toggles (notably Great Weapon Master / Cogneur lourd)
    // must never be interpreted as a resolved attack merely because their
    // description contains numeric damage modifiers.
    const title=sourceTitle();
    const configuration=/(?:cogneur lourd|great weapon master|attaque t[eé]m[eé]raire|rage\s*(?:activ[eé]e|fr[eé]n[eé]tique)|cible\s+[àa]\s+0\s*PV|posture|mode d.attaque)/i.test(title+' '+raw);
    const resolved=/(?:\bd20\b|\bjet\s*[:=]|touch[eé](?!r)|rat[eé](?!e)|critique|d[eé]g[aâ]ts?\s*(?:inflig[eé]s?|obtenus?)\s*[:=])/i.test(raw);
    if(configuration&&!resolved)return;
    const value=read(raw);
    if(value.hasValue)show(sourceTitle(),value,raw);
  }
  function attach(){
    source=activeSource();
    if(!source)return false;
    lastSignature=source.textContent.trim();
    const parent=source.parentElement||source;
    new MutationObserver(onChange).observe(parent,{childList:true,characterData:true,subtree:true});
    return true;
  }
  if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',attach,{once:true});else attach();

  const renderedActionIds=new Set();
  function detailLine(host,description) {
    if(!description)return;
    const line=doc.createElement('small');
    line.className='crf-dice-detail';
    line.textContent=String(description);
    host.appendChild(line);
  }
  // Consumes numbers and individual dice from the already executed action.
  // Never rolls a die, infers missing dice, logs an action, or mutates combat.
  function showStructured(action) {
    if(!action||typeof action!=='object')return false;
    if(action.domain==='social'||isSocial(action.title)){hide();return false;}
    const id=action.eventId==null?'':String(action.eventId);
    if(id&&renderedActionIds.has(id))return false;
    if(!Array.isArray(action.damages)&&!Array.isArray(action.heals)&&!action.attack&&!Array.isArray(action.protections)&&!action.pool&&!Array.isArray(action.outcomes))return false;
    create();
    body.replaceChildren();
    heading.textContent=safe(action.title)||'Résultat de combat';
    const roll=action.attack;
    if(roll&&Number.isFinite(roll.total)) {
      const entry=figure(roll.target?'ATTAQUE · '+roll.target:'JET D’ATTAQUE',roll.total,'roll','attack');
      const natural=Array.isArray(roll.dice)?roll.dice.filter(Number.isFinite):[];
      detailLine(entry,[
        natural.length?'d20 : ['+natural.join(', ')+']':'',
        Number.isFinite(roll.bonus)?'Bonus : '+(roll.bonus>=0?'+':'')+roll.bonus:'',
        Number.isFinite(roll.extra)&&roll.extra!==0?'Autres bonus : '+(roll.extra>=0?'+':'')+roll.extra:'',
        roll.mode==='adv'?'Avantage':roll.mode==='dis'?'Désavantage':'',
        roll.verdict||(roll.critical?'Critique':'')
      ].filter(Boolean).join(' · '));
      body.appendChild(entry);
    }
    for(const part of action.damages||[]) {
      if(!Number.isFinite(part.amount)||part.amount<0)continue;
      const type=root.RPGVisualTypes?.damage(part.type)?.id||normalizeType(part.type);
      const label=type?damageLabels[type]:'DÉGÂTS';
      const entry=figure(part.target?part.target+' · '+label:label,part.amount,'damage',type);
      detailLine(entry,part.detail);
      if(part.roll)detailLine(entry,'JdS '+part.roll.total+' / DD '+part.roll.dc+' · d20 ['+part.roll.dice.join(', ')+'] · bonus '+part.roll.bonus);
      const rolls=Array.isArray(part.dice)?part.dice.filter(Number.isFinite):[];
      detailLine(entry,[
        part.formula?String(part.formula):'',
        rolls.length?'['+rolls.join(', ')+']':'',
        Number.isFinite(part.bonus)?'Bonus '+(part.bonus>=0?'+':'')+part.bonus:''
      ].filter(Boolean).join(' · '));
      body.appendChild(entry);
    }
    if(action.pool){
      const pool=action.pool;
      const entry=figure('RÉSERVE DE PV',pool.amount,'roll');
      detailLine(entry,pool.formula+' · ['+pool.dice.join(', ')+'] · '+pool.remaining+' PV restants');
      body.appendChild(entry);
    }
    for(const outcome of action.outcomes||[]){
      const entry=doc.createElement('div');
      entry.className='crf-figure';
      const target=doc.createElement('span');
      target.textContent=outcome.target;
      entry.appendChild(target);
      detailLine(entry,outcome.verdict);
      if(outcome.roll)detailLine(entry,'JdS '+outcome.roll.total+' / DD '+outcome.roll.dc);
      body.appendChild(entry);
    }
    for(const heal of action.heals||[]){
      if(!Number.isFinite(heal.amount)||heal.amount<0)continue;
      const temp=heal.kind==='temporary',type=temp?'temporary':heal.kind==='regeneration'?'regeneration':heal.kind==='blocked'?'blocked':'healing';
      const entry=figure(temp?'PV TEMPORAIRES':type==='regeneration'?'RÉGÉNÉRATION':type==='blocked'?'SOINS BLOQUÉS':'SOINS',heal.amount,temp?'temp':'heal',type);
      detailLine(entry,[heal.formula||'',Array.isArray(heal.dice)&&heal.dice.length?'['+heal.dice.join(', ')+']':'',Number.isFinite(heal.bonus)?'Bonus '+(heal.bonus>=0?'+':'')+heal.bonus:''].filter(Boolean).join(' · '));
      body.appendChild(entry);
    }
    for(const effect of action.protections||[]){
      if(!Number.isFinite(effect.amount))continue;
      body.appendChild(figure(safe(effect.label)||'PROTECTION',effect.amount,'temp','temporary'));
    }
    if(!body.children.length)return false;
    if(id) { renderedActionIds.add(id);if(renderedActionIds.size>300)renderedActionIds.delete(renderedActionIds.values().next().value); }
    // The ribbon observer runs in a later microtask. Mark this action's ribbon text
    // as already presented so it cannot replace the structured result.
    if(source)lastSignature=String(source.textContent||'').trim();
    revealResult();root.clearTimeout(clock);clock=0;
    return true;
  }
  root.CompanionResultFocus={show:(title,description)=>{if(!isSocial(title))show(title,read(description),description);},read,hide,semanticColors,normalizeType,showStructured};
})(typeof window!=='undefined'?window:globalThis);
