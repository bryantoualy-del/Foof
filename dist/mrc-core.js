/* RPG Connect — Manual Resource Control v1.1.0; pure bounded pool helpers.
 * Native adapters own state mutations, storage, rendering and network authority.
 * No game action, effects, dispatch or persistence occurs here.
 */
(function(root){
  'use strict';
  function integer(value, label='Valeur'){
    if(typeof value==='string' && !/^[+-]?\d+$/.test(value.trim())) throw new RangeError(label+' : entier attendu');
    if(typeof value!=='number' && typeof value!=='string') throw new RangeError(label+' : entier attendu');
    const n=Number(value);
    if(!Number.isSafeInteger(n)) throw new RangeError(label+' : entier attendu');
    return n;
  }
  function bounded(value,min,max,label='Valeur'){
    const n=integer(value,label), lo=integer(min,'Minimum'), hi=integer(max,'Maximum');
    if(lo>hi || n<lo || n>hi) throw new RangeError(label+' : valeur hors limites ('+lo+'–'+hi+')');
    return n;
  }
  function updatePool(pool, patch={}, options={}){
    const limit=options.limit??9999;
    const max=bounded(Object.hasOwn(patch,'max')?patch.max:pool.max,0,limit,'Maximum');
    const current=integer(Object.hasOwn(patch,'current')?patch.current:pool.current,'Valeur courante');
    if(current>max && options.clamp===true && !Object.hasOwn(patch,'current')) return {current:max,max};
    return {current:bounded(current,0,max,'Valeur courante'),max};
  }
  root.RPGMRC=Object.freeze({version:'1.1.0',integer,bounded,updatePool});
})(globalThis);
