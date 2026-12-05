/* Extract unchanged pure functions from the original tile app for the Edge runtime.
   Fail if function boundaries change; --check verifies the committed artifact. */
const fs=require('node:fs'),path=require('node:path');const root=path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(root,'burkolat/app.js'),'utf8').replace(/\r\n/g,'\n');
const names=['cm','squareM','escapeHtml','resultRow','aggregatePiecesFromRows','estimateYieldFromFullTile','renderOptimizationOriginal','getSurfaceTotals','getMaterialGroups'];
const functions=names.map(name=>{const start=source.indexOf('function '+name+'(');if(start<0)throw Error('Missing original tile function '+name);const end=source.indexOf('\nfunction ',start+1);if(end<0)throw Error('Missing function boundary '+name);return source.slice(start,end).trim()});
const content=`/* Generated from burkolat/app.js; run node scripts/sync-tile-pro-engine.cjs --check. */
(function(root){'use strict';
const {calculateBoxEstimate}=root.CalculationCore;
${functions.join('\n')}
function calculate(action,p){
 if(!p||typeof p!=='object')throw Error('payload');
 if(action==='tile-summary'){
  if(!Array.isArray(p.surfaces)||p.surfaces.length>500)throw Error('surfaces');
  const surfaceList=p.surfaces;
  const numeric=['materialAreaM2','adhesiveKg','groutKg','clips','wedges','boxPieces','boxM2','tileAreaM2','bagSize','joint','buyTiles'];
  for(const item of surfaceList)for(const key of numeric)if(item[key]!=null&&(!Number.isFinite(Number(item[key]))||Number(item[key])<0||Number(item[key])>1e9))throw Error('invalid surface');
  // Original functions close over surfaceList; bind the request locally, never globally.
  const totals=(${functions[names.indexOf('getSurfaceTotals')]} )();
  const groups=(${functions[names.indexOf('getMaterialGroups')]} )();
  return {totals,groups};
 }
 const {rows,tileLength,tileWidth,minCut,pattern,lengthLayout,widthLayout}=p;
 if(!Array.isArray(rows)||rows.length>2000||!rows.every(r=>Array.isArray(r.cols)&&r.cols.length<=2000)||rows.reduce((n,r)=>n+r.cols.length,0)>10000)throw Error('rows');
 for(const n of [tileLength,tileWidth,minCut])if(!Number.isFinite(n)||n<0||n>100000)throw Error('dimension');
 if(!lengthLayout||!widthLayout)throw Error('layout');
 for(const r of rows){if(!Number.isFinite(r.height)||r.height<0||r.height>100000)throw Error('height');for(const c of r.cols)if(!Number.isFinite(c.size)||c.size<0||c.size>100000)throw Error('size')}
 const output={innerHTML:''};const $=()=>output;
 (${functions[names.indexOf('renderOptimizationOriginal')]})(rows,tileLength,tileWidth,minCut,pattern,lengthLayout,widthLayout);
 return {html:output.innerHTML};
}
root.SP360_TILE_ENGINE={calculate};
})(globalThis);
`;
const target=path.join(root,'supabase/functions/premium-planner/tile-engine.js');
if(process.argv.includes('--check')){if(fs.readFileSync(target,'utf8').replace(/\r\n/g,'\n')!==content)throw Error('Tile server engine is out of sync')}else fs.writeFileSync(target,content);
