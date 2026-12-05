/* Gipszkarton 1.8.1: validated portable plans. No network or external dependency. */
(function(root){
'use strict';
const engine=typeof module==='object'&&module.exports?require('./engine.js'):root.DrywallEngine;
const FORMAT='gipszkarton-terv',SCHEMA=1,MAX_BYTES=262144,MAX_PLANS=50,APP_VERSION='2.0.0';
function object(value){return value!==null&&typeof value==='object'&&!Array.isArray(value);}
function name(value){if(typeof value!=='string'||!value.trim()||value.trim().length>80)throw Error('Adj a tervnek 1–80 karakter hosszú nevet.');return value.trim();}
function parameters(value,allowUnsupported=false){
  if(!object(value))throw Error('A tervből hiányoznak a számítási beállítások.');
  const input={};
  for(const [key,def] of Object.entries(engine.defaults)){
    if(!Object.hasOwn(value,key)){
      // Új 1.8 mezők nélkül is beolvasható a régi terv; a falanyag ismételt
      // megadása szükséges. Régi fagerendás födém új felmérés nélkül NEM tervezhető.
      if(key==='layoutMode'){input[key]='manual';continue;}
      if(key==='profileDirection'){input[key]=value.direction==='rotate'?'length':'width';continue;}
      if(['floorType','wallBase','beamOrientation','beamPositions','beamWidth','supportPositions'].includes(key))continue;
      throw Error('Hiányos vagy hibás tervbeállítás: '+key+'.');
    }
    if(typeof value[key]!==typeof def)throw Error('Hibás tervbeállítás: '+key+'.');
    input[key]=value[key];
  }
  const checked=allowUnsupported?engine.validate(input):engine.calculate({...input,layoutMode:'manual'}).p;
  checked.layoutMode=input.layoutMode;
  return Object.fromEntries(Object.keys(engine.defaults).map(key=>[key,checked[key]]));
}
function mode(value){if(value!=='simple'&&value!=='detailed')throw Error('Ismeretlen megjelenítési mód.');return value;}
function snapshot(value,allowUnsupported=false){
  if(!object(value))throw Error('Hibás tervadat.');
  return{name:name(value.name),parameters:parameters(value.parameters,allowUnsupported),viewMode:mode(value.viewMode)};
}
function makeFile(value){return JSON.stringify({format:FORMAT,schema:SCHEMA,appVersion:APP_VERSION,...snapshot(value)},null,2);}
function readFile(text){
  if(typeof text!=='string'||text.length>MAX_BYTES)throw Error('A tervfájl túl nagy (legfeljebb 256 KB lehet).');
  let value;try{value=JSON.parse(text.replace(/^\uFEFF/,''));}catch{throw Error('A fájl nem olvasható JSON-tervfájlként.');}
  if(!object(value)||value.format!==FORMAT||value.schema!==SCHEMA)throw Error('Ez nem támogatott Gipszkarton-terv. Az 1.6-os vagy újabb verzióval mentett tervfájlt válaszd.');
  try{return snapshot(value);}
  catch(err){
    // A régi 1.6/1.7-es tervben még nem voltak gerendatengelyek.
    // Csak a hiányzó fagerenda-felmérés miatt engedjük be szerkesztésre;
    // az eredményrajzot a számítómotor az adatok pótlásáig továbbra is tiltja.
    const oldTimber=object(value.parameters)&&!Object.hasOwn(value.parameters,'floorType')&&value.parameters.base==='timber';
    if(oldTimber&&/Fagerendás födém/.test(String(err.message)))return snapshot(value,true);
    throw err;
  }
}
function empty(){return{schema:SCHEMA,viewMode:'simple',draft:null,plans:[]};}
function migrateLegacyDraft(draft,version){
  if(version||!object(draft)||!object(draft.parameters))return{draft,migrated:false};
  const p=draft.parameters;
  if(p.layoutMode!=='manual'||p.waste!==10||(typeof p.supportPositions==='string'&&p.supportPositions.trim()))return{draft,migrated:false};
  return{draft:{...draft,parameters:{...p,layoutMode:'auto',waste:0}},migrated:true};
}
function library(text){
  if(text===null)return empty();
  let value;try{value=JSON.parse(text);}catch{throw Error('A böngészőben tárolt tervek nem olvashatók.');}
  if(!object(value)||value.schema!==SCHEMA||!Array.isArray(value.plans)||value.plans.length>MAX_PLANS)throw Error('Hibás vagy nem támogatott tervtár.');
  const ids=new Set();
  const plans=value.plans.map(plan=>{
    if(!object(plan)||typeof plan.id!=='string'||!plan.id||plan.id.length>100||ids.has(plan.id)||typeof plan.updatedAt!=='string'||!Number.isFinite(Date.parse(plan.updatedAt)))throw Error('Hibás bejegyzés a tervtárban.');
    ids.add(plan.id);return{id:plan.id,updatedAt:plan.updatedAt,...snapshot(plan,true)};
  });
  return{schema:SCHEMA,viewMode:mode(value.viewMode),draft:value.draft===null?null:snapshot(value.draft,true),plans};
}
const api={FORMAT,SCHEMA,MAX_BYTES,MAX_PLANS,APP_VERSION,name,parameters,snapshot,makeFile,readFile,empty,migrateLegacyDraft,library};
if(typeof module==='object'&&module.exports)module.exports=api;else root.DrywallPlans=api;
})(typeof window!=='undefined'?window:globalThis);
