/* Manufacturer geometry: Rigips handbook 2026-03, printed pp. 9 and 11.
   These rows do not constitute a fire-resistance or structural certificate. */
(function(root){
'use strict';
const source='https://www.rigips.hu/sites/mac3.rigips.hu/files/2026-03/Rigips%20%C3%A1llmennyezetek%20fejezet%20%E2%80%93%20nagyt%C3%A1bl%C3%A1s%20%C3%A1lmennyezetek_v2_260301.pdf';
const rows=[
  {id:'RB12-single',grid:'single',boardType:'normál',layers:1,thickness:12.5,board:'Rigips RB 12,5',hanger:'direct',hangerSpacing:1000,mainSpacing:0,insulation:null},
  {id:'RB12-double',grid:'double',boardType:'normál',layers:1,thickness:12.5,board:'Rigips RB 12,5',hanger:'rod',hangerSpacing:900,mainSpacing:1000,insulation:null},
  {id:'RF12-single',grid:'single',boardType:'tűzgátló',layers:1,thickness:12.5,board:'Rigips RF 12,5',hanger:'direct',hangerSpacing:1000,mainSpacing:0,insulation:[50,100]},
  {id:'RF12-double',grid:'double',boardType:'tűzgátló',layers:1,thickness:12.5,board:'Rigips RF 12,5',hanger:'nonius',hangerSpacing:900,mainSpacing:1000,insulation:[50]},
  {id:'RF15-double',grid:'double',boardType:'tűzgátló',layers:1,thickness:15,board:'Rigips RF 15',hanger:'nonius',hangerSpacing:850,mainSpacing:1000,insulation:[50]},
  {id:'RF2x12-single',grid:'single',boardType:'tűzgátló',layers:2,thickness:12.5,board:'Rigips RF 12,5',hanger:'direct',hangerSpacing:850,mainSpacing:0,insulation:null},
  {id:'RF2x12-double',grid:'double',boardType:'tűzgátló',layers:2,thickness:12.5,board:'Rigips RF 12,5',hanger:'nonius',hangerSpacing:750,mainSpacing:1000,insulation:null},
  {id:'RF2x15-single',grid:'single',boardType:'tűzgátló',layers:2,thickness:15,board:'Rigips RF 15',hanger:'direct',hangerSpacing:750,mainSpacing:0,insulation:[50]},
  {id:'RF2x15-double',grid:'double',boardType:'tűzgátló',layers:2,thickness:15,board:'Rigips RF 15',hanger:'nonius',hangerSpacing:750,mainSpacing:900,insulation:[50]}
];
function find(p){return rows.find(row=>row.grid===p.grid&&row.boardType===p.boardType&&row.layers===Number(p.layers)&&row.thickness===Number(p.thickness))||null;}
function resolve(p){
  const row=find(p);
  if(!row)throw Error('Ehhez a Rigips lap/rétegszám/váz összeállításhoz nincs beépített, ellenőrzött rendszeradat. Normál lapnál 1 × 12,5 mm RB használható; RF lapnál válassz a támogatott 12,5 / 15 mm-es rétegrendekből. A szimpla RF 15 egyrétegű változat nincs ebben a táblázatban.');
  if(p.base!=='concrete'&&!(row.boardType==='normál'&&p.grid==='double'&&p.base==='timber'))throw Error('Ez a Rigips rendszeradat vasbeton födémhez szerepel. A választott fogadó szerkezethez külön gyártói részlet szükséges; ehhez a program nem ad kivitelezési kiosztást.');
  if(row.insulation&&!row.insulation.includes(Number(p.insulation)))throw Error(row.board+' · '+row.layers+' réteg: a beépített Rigips rendszerhez '+row.insulation.join(' vagy ')+' mm Isover Akusto szigetelés szükséges. Eltérő rétegrendhez külön rendszeradat kell.');
  if(p.hanger!=='auto'&&p.hanger!==row.hanger)throw Error('A kiválasztott Rigips '+row.id+' rendszer függesztése: '+({direct:'direktfüggesztő',rod:'szemes szár + rugós gyorsfüggesztő',nonius:'nóniuszfüggesztő'}[row.hanger])+'. Válassz Automatikus választást vagy ezt a függesztőtípust.');
  return{...row,mountSpacing:400,source:source+'#page='+(row.grid==='single'?5:6),printedPage:row.grid==='single'?9:11,capacity:row.hanger==='rod'?.25:.4};
}
const api={rows,find,resolve,source};
if(typeof module==='object'&&module.exports)module.exports=api;else root.DrywallCeilingRules=api;
})(typeof window!=='undefined'?window:globalThis);
