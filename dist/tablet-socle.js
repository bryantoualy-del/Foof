(()=>{'use strict';
const {q,qa,icon,goldIcon,menu,car}=window.TabletSocle;
const root=q('#mock');
function el(tag,cls,html){const b=document.createElement(tag);b.className=cls;b.innerHTML=html;return b}
function transform(){const old=q('.apphead',root),stats=q('.stats',root),bar=q('.turn-strip',root);if(!old||!stats||!bar||!window.FoofTablet)return;
const top=el('header','soc-top',''),brand=q('.brand',old),nav=q('nav.tabs',old),rpg=q('.connected',old),stat=qa('.stat',stats);
brand.classList.add('soc-identity');stats.classList.add('soc-vitals');top.append(brand,stats,car(window.FoofTablet.profile(),window.FoofTablet.roll));old.replaceWith(top);
const state=window.FoofTablet.state(),st=stat[5],conc=stat[4];st.classList.add('soc-states');st.innerHTML='<button data-cmd="conditions">'+icon('ui.warning.webp')+'États · '+(state.statuses.join(' · ')||'Aucun')+(state.exhaustion?' · Fatigue '+state.exhaustion:'')+'</button>';stats.append(st);
conc.remove();const hp=stat[0],temp=stat[1];hp.classList.add('soc-hp');temp.classList.add('soc-temp');q('button',temp).dataset.cmd='health-correct';
for(const [cmd,label] of [['health-damage','Dégâts'],['health-heal','Soins']].reverse()){const b=el('button','quiet soc-health',label);b.dataset.cmd=cmd;hp.after(b)}
for(const [n,t] of [['Vitesse',state.speed+' m'],['Maîtrise','+3'],['DD sorts','16'],['Att. sort','+8']]){const v=el('div','stat','<small>'+n+'</small><strong>'+t+'</strong>');st.before(v)}
nav.classList.add('soc-mainnav');const native=qa('button',nav);const ref=id=>native.find(b=>b.dataset.id===id);
for(const [id,label,file] of [['Combat','Combat','nav.combat.png'],['Grimoire','Sorts & pouvoirs','nav.grimoire.webp'],['Social','Social','nav.social.webp'],['Notes','Journal','nav.journal.webp'],['Groupe','Groupe','nav.group.webp']]){const b=ref(id);b.innerHTML=icon(file)+label;nav.append(b)}
const social=ref('Social'),person=ref('Personnage'),inv=ref('Inventaire'),ctx=el('nav','soc-context','');ctx.setAttribute('aria-label','Sous-sections');
const inSoc=[social,person,inv].some(x=>x.classList.contains('on'));ctx.hidden=!inSoc;if(inSoc)social.classList.add('on');
const sub=el('button','quiet','Social');sub.dataset.cmd='tab';sub.dataset.id='Social';if(social.getAttribute('aria-current')==='page')sub.classList.add('on');ctx.append(sub,person,inv);
rpg.innerHTML='RPG'+(rpg.querySelector('small')?.outerHTML||'');nav.append(rpg);
bar.classList.add('soc-turn');bar.after(nav,ctx);
const turn=el('div','turn-resource','Tour '+state.turn);bar.prepend(turn);
for(const [id,file] of [['action','action.economy.main.png'],['bonus','action.economy.bonus.png'],['reaction','action.economy.reaction.png']]){const b=q('[data-id='+id+']',bar);if(b)b.insertAdjacentHTML('afterbegin',icon(file))}
const move=q('[data-cmd=move]',bar);if(move)move.insertAdjacentHTML('afterbegin',goldIcon('statistics','speed'));
const effects=q('[data-cmd=effects]',bar);if(effects)effects.insertAdjacentHTML('afterbegin',icon('action.concentration.png'));
const tally=state.history.filter(r=>r.title==='Dégâts reçus'&&r.turn===state.turn).flatMap(r=>r.marks||[]).reduce((sum,m)=>sum+(Number(m.damage)||0),0);const damage=el('div','turn-resource',tally+' dégâts<small>ce tour</small>');effects?.before(damage);
const bottom=q('.bottom',root),rest=q('[data-cmd=rest]',bottom),next=q('[data-cmd=turn]',bottom);if(rest){rest.classList.add('turn-resource');rest.innerHTML=goldIcon('actions','short-rest')+'Repos';bar.append(rest)}if(next){next.classList.add('turn-resource','soc-next');if(next.textContent.includes('Nouveau tour'))next.textContent='Tour suivant';bar.append(next)}
const options=q('[data-cmd=attack-options]',root);if(options){const outer=el('div','soc-roll','');outer.setAttribute('aria-label','Mode de jet');for(const [id,label] of [['normal','Normal'],['adv','Avantage'],['dis','Désavantage']]){const b=el('button','quiet '+(window.FoofTablet.mode()===id?'on':''),label);b.type='button';b.setAttribute('aria-pressed',String(window.FoofTablet.mode()===id));b.onclick=()=>window.FoofTablet.setMode(id);outer.append(b)}
options.before(outer);options.classList.add('soc-manual');options.innerHTML=icon('ui.edit.webp');options.setAttribute('aria-label','Saisie manuelle et options du bâton');outer.append(options)}
}
new MutationObserver(transform).observe(root,{childList:true});transform();
})();
